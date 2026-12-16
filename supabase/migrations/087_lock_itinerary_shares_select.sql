-- P0: Stop anon/authenticated clients from listing every active share_token.
-- Public share resolution must use token-scoped SECURITY DEFINER RPCs only.
-- Owners can still SELECT/UPDATE/DELETE their own share rows via RLS.

DROP POLICY IF EXISTS "Users or public can view itinerary shares" ON public.itinerary_shares;

CREATE POLICY "Owners can view itinerary shares"
  ON public.itinerary_shares
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.itineraries
      WHERE itineraries.id = itinerary_shares.itinerary_id
        AND itineraries.user_id = (SELECT auth.uid())
    )
  );

-- Authenticated join via collaborate share token (bypasses owner-only INSERT RLS).
CREATE OR REPLACE FUNCTION public.join_itinerary_via_share_token(share_token_param TEXT)
RETURNS TABLE (
  itinerary_id UUID,
  already_joined BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_itinerary_id UUID;
  v_share_type TEXT;
  v_owner_id UUID;
  v_pending_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '42501';
  END IF;

  SELECT ish.itinerary_id, ish.share_type, i.user_id
  INTO v_itinerary_id, v_share_type, v_owner_id
  FROM public.itinerary_shares ish
  INNER JOIN public.itineraries i ON i.id = ish.itinerary_id
  WHERE ish.share_token = share_token_param
    AND ish.revoked_at IS NULL;

  IF v_itinerary_id IS NULL THEN
    RETURN;
  END IF;

  IF v_share_type IS DISTINCT FROM 'collaborate' THEN
    RAISE EXCEPTION 'Not a collaboration link'
      USING ERRCODE = '22023';
  END IF;

  IF v_owner_id = v_uid THEN
    itinerary_id := v_itinerary_id;
    already_joined := true;
    RETURN NEXT;
    RETURN;
  END IF;

  SELECT lower(trim(coalesce(u.email, '')))
  INTO v_email
  FROM auth.users u
  WHERE u.id = v_uid;

  IF v_email IS NOT NULL AND v_email <> '' THEN
    SELECT c.id
    INTO v_pending_id
    FROM public.itinerary_collaborators c
    WHERE c.itinerary_id = v_itinerary_id
      AND c.user_id IS NULL
      AND lower(trim(c.invited_email)) = v_email
    LIMIT 1;

    IF v_pending_id IS NOT NULL THEN
      UPDATE public.itinerary_collaborators
      SET user_id = v_uid,
          joined_at = now()
      WHERE id = v_pending_id;

      itinerary_id := v_itinerary_id;
      already_joined := false;
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.itinerary_collaborators c
    WHERE c.itinerary_id = v_itinerary_id
      AND c.user_id = v_uid
  ) THEN
    itinerary_id := v_itinerary_id;
    already_joined := true;
    RETURN NEXT;
    RETURN;
  END IF;

  INSERT INTO public.itinerary_collaborators (
    itinerary_id,
    user_id,
    invited_by,
    joined_at
  )
  VALUES (
    v_itinerary_id,
    v_uid,
    v_owner_id,
    now()
  );

  itinerary_id := v_itinerary_id;
  already_joined := false;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.join_itinerary_via_share_token(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_itinerary_via_share_token(TEXT) TO authenticated;
