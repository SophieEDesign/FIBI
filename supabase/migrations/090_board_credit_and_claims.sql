-- Public board credit and claim requests.
-- Additive: existing boards keep showing "By {author_name}" until an approved credit is set.
-- Creator names, handles and emails never appear publicly until credit is approved.
-- Claimant emails stay on board_claim_requests and are never returned by public RPCs.

ALTER TABLE public.itineraries
  ADD COLUMN IF NOT EXISTS public_credit_label TEXT,
  ADD COLUMN IF NOT EXISTS public_credit_handle TEXT,
  ADD COLUMN IF NOT EXISTS public_credit_approved BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS claim_enabled BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.itineraries.public_credit_label IS
  'Public credit line, e.g. "Curated by FIBI" or an approved creator name. Shown only when public_credit_approved is true.';
COMMENT ON COLUMN public.itineraries.public_credit_handle IS
  'Optional handle or link label shown with approved public credit.';
COMMENT ON COLUMN public.itineraries.public_credit_approved IS
  'When true, public board pages may show public_credit_label and public_credit_handle. Unapproved credit stays hidden.';
COMMENT ON COLUMN public.itineraries.claim_enabled IS
  'When true, the public board may show a claim link and accept claim requests. Ordinary user boards stay false.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'itineraries_public_credit_label_len'
  ) THEN
    ALTER TABLE public.itineraries
      ADD CONSTRAINT itineraries_public_credit_label_len CHECK (
        public_credit_label IS NULL
        OR char_length(trim(public_credit_label)) BETWEEN 1 AND 80
      );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'itineraries_public_credit_handle_len'
  ) THEN
    ALTER TABLE public.itineraries
      ADD CONSTRAINT itineraries_public_credit_handle_len CHECK (
        public_credit_handle IS NULL
        OR char_length(trim(public_credit_handle)) BETWEEN 1 AND 80
      );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.board_claim_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id uuid NOT NULL REFERENCES public.itineraries(id) ON DELETE CASCADE,
  claimant_name text NOT NULL,
  claimant_email text NOT NULL,
  claimant_handle text,
  message text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,

  CONSTRAINT board_claim_requests_name_len CHECK (
    char_length(trim(claimant_name)) BETWEEN 1 AND 80
  ),
  CONSTRAINT board_claim_requests_email_len CHECK (
    char_length(trim(claimant_email)) BETWEEN 3 AND 254
  ),
  CONSTRAINT board_claim_requests_handle_len CHECK (
    claimant_handle IS NULL OR char_length(trim(claimant_handle)) BETWEEN 1 AND 80
  ),
  CONSTRAINT board_claim_requests_message_len CHECK (
    message IS NULL OR char_length(message) <= 800
  ),
  CONSTRAINT board_claim_requests_status_check CHECK (
    status IN ('pending', 'approved', 'declined')
  )
);

CREATE INDEX IF NOT EXISTS board_claim_requests_itinerary_idx
  ON public.board_claim_requests (itinerary_id, created_at DESC);

CREATE INDEX IF NOT EXISTS board_claim_requests_pending_idx
  ON public.board_claim_requests (created_at ASC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS board_claim_requests_reviewed_by_idx
  ON public.board_claim_requests (reviewed_by)
  WHERE reviewed_by IS NOT NULL;

ALTER TABLE public.board_claim_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS board_claim_requests_admin_select ON public.board_claim_requests;
CREATE POLICY board_claim_requests_admin_select
  ON public.board_claim_requests
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS board_claim_requests_admin_update ON public.board_claim_requests;
CREATE POLICY board_claim_requests_admin_update
  ON public.board_claim_requests
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
    )
  );

REVOKE ALL ON TABLE public.board_claim_requests FROM PUBLIC, anon;
GRANT SELECT, UPDATE ON TABLE public.board_claim_requests TO authenticated;
GRANT ALL ON TABLE public.board_claim_requests TO service_role;

-- Owner-only publish plus moderator-only credit/claim fields.
-- Keep existing directory_status and directory_featured checks.
CREATE OR REPLACE FUNCTION public.enforce_owner_only_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_uid uuid := (SELECT auth.uid());
  caller_is_admin boolean := false;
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

  IF (
    NEW.published_at IS DISTINCT FROM OLD.published_at
    OR NEW.public_slug IS DISTINCT FROM OLD.public_slug
    OR NEW.public_description IS DISTINCT FROM OLD.public_description
    OR NEW.directory_status IS DISTINCT FROM OLD.directory_status
    OR NEW.directory_submitted_at IS DISTINCT FROM OLD.directory_submitted_at
  ) AND NEW.user_id IS DISTINCT FROM caller_uid THEN
    RAISE EXCEPTION 'Only the board owner can change shareable settings';
  END IF;

  IF NEW.directory_status IS DISTINCT FROM OLD.directory_status
     AND NEW.directory_status NOT IN ('unlisted', 'pending_review') THEN
    RAISE EXCEPTION 'Only moderators can approve or reject public directory collections';
  END IF;

  IF (
    NEW.directory_featured IS DISTINCT FROM OLD.directory_featured
    OR NEW.directory_reviewed_at IS DISTINCT FROM OLD.directory_reviewed_at
    OR NEW.directory_reviewed_by IS DISTINCT FROM OLD.directory_reviewed_by
    OR NEW.directory_moderation_note IS DISTINCT FROM OLD.directory_moderation_note
  ) THEN
    RAISE EXCEPTION 'Only moderators can change directory review fields';
  END IF;

  IF (
    NEW.public_credit_label IS DISTINCT FROM OLD.public_credit_label
    OR NEW.public_credit_handle IS DISTINCT FROM OLD.public_credit_handle
    OR NEW.public_credit_approved IS DISTINCT FROM OLD.public_credit_approved
    OR NEW.claim_enabled IS DISTINCT FROM OLD.claim_enabled
  ) THEN
    RAISE EXCEPTION 'Only moderators can change board credit or claim settings';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_owner_only_publish() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_owner_only_publish ON public.itineraries;
CREATE TRIGGER trg_enforce_owner_only_publish
  BEFORE UPDATE ON public.itineraries
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_owner_only_publish();

-- Keep existing returned columns and order; append credit fields at the end.
-- Label and handle are returned only when credit is approved.
DROP FUNCTION IF EXISTS public.get_published_board(TEXT);
CREATE OR REPLACE FUNCTION public.get_published_board(slug_param TEXT)
RETURNS TABLE (
  id UUID,
  name TEXT,
  public_description TEXT,
  cover_image_url TEXT,
  start_date DATE,
  end_date DATE,
  published_at TIMESTAMPTZ,
  public_slug TEXT,
  author_name TEXT,
  place_count BIGINT,
  directory_status TEXT,
  public_credit_label TEXT,
  public_credit_handle TEXT,
  public_credit_approved BOOLEAN,
  claim_enabled BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    i.id,
    i.name,
    i.public_description,
    i.cover_image_url,
    i.start_date,
    i.end_date,
    i.published_at,
    i.public_slug,
    COALESCE(NULLIF(TRIM(p.full_name), ''), 'Traveller')::TEXT AS author_name,
    (SELECT COUNT(*) FROM public.saved_items si WHERE si.itinerary_id = i.id) AS place_count,
    i.directory_status,
    CASE WHEN i.public_credit_approved THEN i.public_credit_label ELSE NULL END,
    CASE WHEN i.public_credit_approved THEN i.public_credit_handle ELSE NULL END,
    i.public_credit_approved,
    i.claim_enabled
  FROM public.itineraries i
  LEFT JOIN public.profiles p ON p.id = i.user_id
  WHERE i.public_slug = slug_param
    AND i.published_at IS NOT NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_published_board(TEXT) TO anon, authenticated;

-- 081 dropped the numeric-to-float casts from 020. saved_items.latitude/longitude
-- are numeric, so RETURNS TABLE double precision fails and shared trips 500.
-- Restore the casts. Keep notes NULL and the 081 column list unchanged.
DROP FUNCTION IF EXISTS public.get_shared_itinerary_items(TEXT);
CREATE OR REPLACE FUNCTION public.get_shared_itinerary_items(share_token_param TEXT)
RETURNS TABLE (
  id UUID,
  url TEXT,
  platform TEXT,
  title TEXT,
  description TEXT,
  thumbnail_url TEXT,
  screenshot_url TEXT,
  location_country TEXT,
  location_city TEXT,
  place_name TEXT,
  place_id TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  formatted_address TEXT,
  category TEXT,
  status TEXT,
  notes TEXT,
  planned_date DATE,
  itinerary_id UUID,
  trip_position INTEGER,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  experience_id UUID,
  experience_kind TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.itinerary_shares
    WHERE share_token = share_token_param
    AND revoked_at IS NULL
  ) THEN
    RETURN QUERY
    SELECT
      si.id,
      si.url,
      si.platform,
      si.title,
      si.description,
      si.thumbnail_url,
      si.screenshot_url,
      si.location_country,
      si.location_city,
      si.place_name,
      si.place_id,
      si.latitude::double precision,
      si.longitude::double precision,
      si.formatted_address,
      si.category,
      si.status,
      NULL::TEXT AS notes,
      si.planned_date,
      si.itinerary_id,
      si.trip_position,
      si.created_at,
      si.updated_at,
      si.experience_id,
      si.experience_kind
    FROM public.saved_items si
    INNER JOIN public.itinerary_shares sh ON sh.itinerary_id = si.itinerary_id
    WHERE sh.share_token = share_token_param
      AND sh.revoked_at IS NULL
    ORDER BY si.trip_position NULLS LAST, si.created_at ASC;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_itinerary_items(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION public.get_shared_itinerary_items(TEXT) TO authenticated;
