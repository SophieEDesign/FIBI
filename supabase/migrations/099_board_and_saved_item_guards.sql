-- Close the board and saved-place gaps found in the 28 December 2026 audit.

-- 1. Apply the publish, moderation, credit and claim guard on INSERT as well as UPDATE.
--    A new trip is checked against the column defaults.
CREATE OR REPLACE FUNCTION public.enforce_owner_only_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_uid uuid := (SELECT auth.uid());
  caller_is_admin boolean := false;
  prev public.itineraries;
BEGIN
  IF NEW.published_at IS NULL THEN
    NEW.directory_status := 'unlisted';
    NEW.directory_featured := false;
  END IF;

  IF caller_uid IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = caller_uid AND p.role = 'admin'
  ) INTO caller_is_admin;

  IF caller_is_admin THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    prev := OLD;
  ELSE
    prev.directory_status := 'unlisted';
    prev.directory_featured := false;
    prev.public_credit_approved := false;
    prev.claim_enabled := false;
    prev.share_costs_visible := false;
  END IF;

  IF (
    NEW.published_at IS DISTINCT FROM prev.published_at
    OR NEW.public_slug IS DISTINCT FROM prev.public_slug
    OR NEW.public_description IS DISTINCT FROM prev.public_description
    OR NEW.directory_status IS DISTINCT FROM prev.directory_status
    OR NEW.directory_submitted_at IS DISTINCT FROM prev.directory_submitted_at
    OR NEW.share_costs_visible IS DISTINCT FROM prev.share_costs_visible
  ) AND NEW.user_id IS DISTINCT FROM caller_uid THEN
    RAISE EXCEPTION 'Only the board owner can change shareable settings';
  END IF;

  IF NEW.directory_status IS DISTINCT FROM prev.directory_status
     AND NEW.directory_status NOT IN ('unlisted', 'pending_review') THEN
    RAISE EXCEPTION 'Only moderators can approve or reject public directory collections';
  END IF;

  IF (
    NEW.directory_featured IS DISTINCT FROM prev.directory_featured
    OR NEW.directory_reviewed_at IS DISTINCT FROM prev.directory_reviewed_at
    OR NEW.directory_reviewed_by IS DISTINCT FROM prev.directory_reviewed_by
    OR NEW.directory_moderation_note IS DISTINCT FROM prev.directory_moderation_note
  ) THEN
    RAISE EXCEPTION 'Only moderators can change directory review fields';
  END IF;

  IF (
    NEW.public_credit_label IS DISTINCT FROM prev.public_credit_label
    OR NEW.public_credit_handle IS DISTINCT FROM prev.public_credit_handle
    OR NEW.public_credit_approved IS DISTINCT FROM prev.public_credit_approved
    OR NEW.claim_enabled IS DISTINCT FROM prev.claim_enabled
  ) THEN
    RAISE EXCEPTION 'Only moderators can change board credit or claim settings';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_owner_only_publish() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_owner_only_publish ON public.itineraries;
CREATE TRIGGER trg_enforce_owner_only_publish
  BEFORE INSERT OR UPDATE ON public.itineraries
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_owner_only_publish();

-- 2. A saved place can only be moved onto a trip the caller can access.
--    Checked only when the trip changes, so owners can still edit a place
--    left on a trip they no longer share, and can move it off.
CREATE OR REPLACE FUNCTION public.enforce_saved_item_itinerary_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  caller_uid uuid := (SELECT auth.uid());
BEGIN
  IF caller_uid IS NOT NULL
     AND NEW.itinerary_id IS NOT NULL
     AND NEW.itinerary_id IS DISTINCT FROM OLD.itinerary_id
     AND NOT public.user_can_access_itinerary(NEW.itinerary_id, caller_uid) THEN
    RAISE EXCEPTION 'You cannot add places to this trip' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_saved_item_itinerary_access() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_saved_item_itinerary_access ON public.saved_items;
CREATE TRIGGER trg_enforce_saved_item_itinerary_access
  BEFORE UPDATE OF itinerary_id ON public.saved_items
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_saved_item_itinerary_access();

-- 3. Only boards listed in Collections can be enumerated.
CREATE OR REPLACE FUNCTION public.list_published_board_slugs()
RETURNS TABLE (
  public_slug TEXT,
  published_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT i.public_slug, i.published_at
  FROM public.itineraries i
  WHERE i.published_at IS NOT NULL
    AND i.public_slug IS NOT NULL
    AND i.directory_status = 'approved'
  ORDER BY i.published_at DESC
  LIMIT 500;
$$;
