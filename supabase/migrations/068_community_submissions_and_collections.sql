-- Community experience submissions, report/correction queue, and moderated
-- public creator collections (extending itineraries public boards).
--
-- Privacy boundary:
-- - experience_submissions accepts ONLY public-safe facts (never private notes,
--   screenshots, social post URLs, planned_date, travel_profiles, or cost_scenarios).
-- - itineraries keep unmoderated direct-link sharing as directory_status = 'unlisted';
--   only admin-approved boards (directory_status = 'approved') appear in /collections,
--   and approved boards strip private screenshot_url from public item projections.

-- 1. Community Experience Submissions ---------------------------------------
CREATE TABLE IF NOT EXISTS public.experience_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Nullable + SET NULL: deleting an account keeps the suggested place but anonymises the contributor.
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  -- Optional public credit ("Suggested by Sophie"). Opt-in only; never the account email or user id.
  show_credit boolean NOT NULL DEFAULT false,
  credit_display_name text,
  submission_kind text NOT NULL DEFAULT 'new_experience',
  target_experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,
  venue_experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,

  name text NOT NULL,
  summary text,
  description text,
  category text NOT NULL DEFAULT 'day_out',
  experience_type text NOT NULL DEFAULT 'place',
  where_label text,
  venue_name text,
  formatted_address text,
  city text,
  country text NOT NULL DEFAULT 'United Kingdom',
  latitude double precision,
  longitude double precision,
  google_place_id text,

  official_url text,
  normalized_official_url text,
  booking_url text,

  schedule_type text NOT NULL DEFAULT 'permanent',
  start_date date,
  end_date date,
  recurrence_note text,

  adult_ticket_pence integer CHECK (adult_ticket_pence IS NULL OR adult_ticket_pence >= 0),
  child_ticket_pence integer CHECK (child_ticket_pence IS NULL OR child_ticket_pence >= 0),
  parking_pence integer CHECK (parking_pence IS NULL OR parking_pence >= 0),
  price_note text,
  verification_source_url text,

  status text NOT NULL DEFAULT 'pending',
  duplicate_of_experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,
  moderator_notes text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  published_experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT experience_submissions_credit_check CHECK (
    (show_credit = false) OR (credit_display_name IS NOT NULL AND char_length(trim(credit_display_name)) BETWEEN 1 AND 40)
  ),
  CONSTRAINT experience_submissions_kind_check CHECK (
    submission_kind IN ('new_experience', 'new_occurrence', 'correction')
  ),
  CONSTRAINT experience_submissions_category_check CHECK (
    category IN (
      'day_out', 'attraction', 'restaurant', 'activity', 'event',
      'festival', 'concert', 'sport', 'weekend_break', 'holiday', 'experience'
    )
  ),
  CONSTRAINT experience_submissions_type_check CHECK (
    experience_type IN ('place', 'venue', 'event', 'series', 'stay', 'activity', 'destination')
  ),
  CONSTRAINT experience_submissions_schedule_check CHECK (
    schedule_type IN ('permanent', 'fixed', 'recurring')
  ),
  CONSTRAINT experience_submissions_status_check CHECK (
    status IN ('pending', 'needs_changes', 'approved', 'rejected', 'duplicate')
  )
);

CREATE INDEX IF NOT EXISTS experience_submissions_submitted_by_idx
  ON public.experience_submissions (submitted_by, created_at DESC);

CREATE INDEX IF NOT EXISTS experience_submissions_pending_idx
  ON public.experience_submissions (created_at ASC)
  WHERE status IN ('pending', 'needs_changes');

CREATE INDEX IF NOT EXISTS experience_submissions_target_exp_idx
  ON public.experience_submissions (target_experience_id)
  WHERE target_experience_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_submissions_venue_exp_idx
  ON public.experience_submissions (venue_experience_id)
  WHERE venue_experience_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_submissions_duplicate_exp_idx
  ON public.experience_submissions (duplicate_of_experience_id)
  WHERE duplicate_of_experience_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_submissions_published_exp_idx
  ON public.experience_submissions (published_experience_id)
  WHERE published_experience_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_submissions_reviewed_by_idx
  ON public.experience_submissions (reviewed_by)
  WHERE reviewed_by IS NOT NULL;

DROP TRIGGER IF EXISTS experience_submissions_set_updated_at ON public.experience_submissions;
CREATE TRIGGER experience_submissions_set_updated_at
  BEFORE UPDATE ON public.experience_submissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Connect experience_match_candidates.submission_id FK now that experience_submissions exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'experience_match_candidates_submission_id_fkey'
  ) THEN
    ALTER TABLE public.experience_match_candidates
      ADD CONSTRAINT experience_match_candidates_submission_id_fkey
      FOREIGN KEY (submission_id) REFERENCES public.experience_submissions(id) ON DELETE CASCADE;
  END IF;
END $$;

ALTER TABLE public.experience_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS experience_submissions_select_own ON public.experience_submissions;
CREATE POLICY experience_submissions_select_own
  ON public.experience_submissions
  FOR SELECT
  TO authenticated
  USING (
    submitted_by = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

DROP POLICY IF EXISTS experience_submissions_insert_own ON public.experience_submissions;
CREATE POLICY experience_submissions_insert_own
  ON public.experience_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    submitted_by = (SELECT auth.uid())
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND published_experience_id IS NULL
  );

DROP POLICY IF EXISTS experience_submissions_admin_update ON public.experience_submissions;
CREATE POLICY experience_submissions_admin_update
  ON public.experience_submissions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

DROP POLICY IF EXISTS experience_submissions_admin_delete ON public.experience_submissions;
CREATE POLICY experience_submissions_admin_delete
  ON public.experience_submissions
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

REVOKE ALL ON TABLE public.experience_submissions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.experience_submissions TO authenticated, service_role;

-- Public, anonymous-safe credit for an approved community place.
-- Returns only an opt-in display name; never a user id. Hidden once the contributor's account is deleted.
CREATE OR REPLACE FUNCTION public.get_experience_suggested_by(experience_id_param uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.credit_display_name
  FROM public.experience_submissions s
  WHERE s.published_experience_id = experience_id_param
    AND s.status = 'approved'
    AND s.show_credit = true
    AND s.submitted_by IS NOT NULL
    AND s.credit_display_name IS NOT NULL
  ORDER BY s.reviewed_at DESC NULLS LAST
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_experience_suggested_by(uuid) TO anon, authenticated;

-- 2. Experience & Collection Reports / Corrections --------------------------
CREATE TABLE IF NOT EXISTS public.experience_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  reason text NOT NULL,
  details text,
  suggested_source_url text,
  status text NOT NULL DEFAULT 'open',
  moderator_notes text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT experience_reports_target_type_check CHECK (
    target_type IN ('experience', 'board')
  ),
  CONSTRAINT experience_reports_reason_check CHECK (
    reason IN (
      'outdated_price',
      'closed_or_cancelled',
      'wrong_location',
      'duplicate',
      'licensing_or_attribution',
      'inappropriate',
      'other'
    )
  ),
  CONSTRAINT experience_reports_status_check CHECK (
    status IN ('open', 'resolved', 'dismissed')
  )
);

CREATE INDEX IF NOT EXISTS experience_reports_reporter_idx
  ON public.experience_reports (reporter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS experience_reports_open_idx
  ON public.experience_reports (created_at ASC)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS experience_reports_target_idx
  ON public.experience_reports (target_type, target_id);

CREATE INDEX IF NOT EXISTS experience_reports_reviewed_by_idx
  ON public.experience_reports (reviewed_by)
  WHERE reviewed_by IS NOT NULL;

DROP TRIGGER IF EXISTS experience_reports_set_updated_at ON public.experience_reports;
CREATE TRIGGER experience_reports_set_updated_at
  BEFORE UPDATE ON public.experience_reports
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.experience_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS experience_reports_select_own_or_admin ON public.experience_reports;
CREATE POLICY experience_reports_select_own_or_admin
  ON public.experience_reports
  FOR SELECT
  TO authenticated
  USING (
    reporter_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

DROP POLICY IF EXISTS experience_reports_insert_own ON public.experience_reports;
CREATE POLICY experience_reports_insert_own
  ON public.experience_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (
    reporter_id = (SELECT auth.uid())
    AND status = 'open'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
  );

DROP POLICY IF EXISTS experience_reports_admin_update ON public.experience_reports;
CREATE POLICY experience_reports_admin_update
  ON public.experience_reports
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

REVOKE ALL ON TABLE public.experience_reports FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.experience_reports TO authenticated, service_role;

-- 3. Public Creator Collections Moderation on itineraries -------------------
ALTER TABLE public.itineraries
  ADD COLUMN IF NOT EXISTS directory_status text NOT NULL DEFAULT 'unlisted',
  ADD COLUMN IF NOT EXISTS directory_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS directory_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS directory_reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS directory_moderation_note text,
  ADD COLUMN IF NOT EXISTS directory_featured boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'itineraries_directory_status_check'
  ) THEN
    ALTER TABLE public.itineraries
      ADD CONSTRAINT itineraries_directory_status_check CHECK (
        directory_status IN ('unlisted', 'pending_review', 'approved', 'rejected')
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS itineraries_directory_pending_idx
  ON public.itineraries (directory_submitted_at ASC)
  WHERE directory_status = 'pending_review' AND published_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS itineraries_directory_approved_idx
  ON public.itineraries (directory_featured DESC, published_at DESC)
  WHERE directory_status = 'approved' AND published_at IS NOT NULL AND public_slug IS NOT NULL;

CREATE INDEX IF NOT EXISTS itineraries_directory_reviewed_by_idx
  ON public.itineraries (directory_reviewed_by)
  WHERE directory_reviewed_by IS NOT NULL;

-- Tighten publish & directory moderation trigger:
-- - service_role (auth.uid() IS NULL) and admins can moderate directory_status/featured/notes.
-- - non-admin board owners can share/unshare their board and opt in/out of 'pending_review',
--   but can never self-approve to 'approved' or set directory_featured.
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

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_owner_only_publish ON public.itineraries;
CREATE TRIGGER trg_enforce_owner_only_publish
  BEFORE UPDATE ON public.itineraries
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_owner_only_publish();

-- Update get_published_board to include directory_status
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
  directory_status TEXT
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
    i.directory_status
  FROM public.itineraries i
  LEFT JOIN public.profiles p ON p.id = i.user_id
  WHERE i.public_slug = slug_param
    AND i.published_at IS NOT NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_published_board(TEXT) TO anon, authenticated;

-- Update get_published_board_items:
-- - Never exposes private notes, user_id, planned_date, cost_scenarios, or travel_profiles.
-- - For directory_status = 'approved' public creator collections, omits user screenshot_url
--   and prefers licensed canonical experience media when linked.
-- - Includes experience_slug when linked to a published canonical experience.
DROP FUNCTION IF EXISTS public.get_published_board_items(TEXT);
CREATE OR REPLACE FUNCTION public.get_published_board_items(slug_param TEXT)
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
  trip_position INTEGER,
  created_at TIMESTAMPTZ,
  experience_slug TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  board_id UUID;
  board_dir_status TEXT;
BEGIN
  SELECT i.id, i.directory_status
  INTO board_id, board_dir_status
  FROM public.itineraries i
  WHERE i.public_slug = slug_param
    AND i.published_at IS NOT NULL;

  IF board_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    si.id,
    si.url,
    si.platform,
    si.title,
    si.description,
    COALESCE(
      (
        SELECT em.image_url
        FROM public.experience_media em
        WHERE em.experience_id = e.id
        ORDER BY em.display_order ASC, em.created_at ASC
        LIMIT 1
      ),
      si.thumbnail_url
    ) AS thumbnail_url,
    CASE
      WHEN board_dir_status = 'approved' THEN NULL::TEXT
      ELSE si.screenshot_url
    END AS screenshot_url,
    si.location_country,
    si.location_city,
    si.place_name,
    si.place_id,
    si.latitude::double precision,
    si.longitude::double precision,
    si.formatted_address,
    si.category,
    si.trip_position,
    si.created_at,
    e.slug AS experience_slug
  FROM public.saved_items si
  LEFT JOIN public.experiences e
    ON e.id = si.experience_id
    AND e.status = 'published'
  WHERE si.itinerary_id = board_id
  ORDER BY si.trip_position ASC NULLS LAST, si.created_at ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_published_board_items(TEXT) TO anon, authenticated;

-- Public creator collections listing RPC (only approved, published boards)
DROP FUNCTION IF EXISTS public.list_approved_directory_boards();
CREATE OR REPLACE FUNCTION public.list_approved_directory_boards()
RETURNS TABLE (
  id UUID,
  name TEXT,
  public_description TEXT,
  cover_image_url TEXT,
  published_at TIMESTAMPTZ,
  public_slug TEXT,
  author_name TEXT,
  place_count BIGINT,
  directory_featured BOOLEAN,
  primary_city TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    i.id,
    i.name,
    i.public_description,
    i.cover_image_url,
    i.published_at,
    i.public_slug,
    COALESCE(NULLIF(TRIM(p.full_name), ''), 'Traveller')::TEXT AS author_name,
    (SELECT COUNT(*) FROM public.saved_items si WHERE si.itinerary_id = i.id) AS place_count,
    i.directory_featured,
    (
      SELECT si2.location_city
      FROM public.saved_items si2
      WHERE si2.itinerary_id = i.id
        AND si2.location_city IS NOT NULL
        AND TRIM(si2.location_city) <> ''
      ORDER BY si2.trip_position ASC NULLS LAST, si2.created_at ASC
      LIMIT 1
    ) AS primary_city
  FROM public.itineraries i
  LEFT JOIN public.profiles p ON p.id = i.user_id
  WHERE i.published_at IS NOT NULL
    AND i.public_slug IS NOT NULL
    AND i.directory_status = 'approved'
  ORDER BY i.directory_featured DESC, i.published_at DESC
  LIMIT 100;
$$;

GRANT EXECUTE ON FUNCTION public.list_approved_directory_boards() TO anon, authenticated;
