-- Shared canonical experience directory.
-- Additive only: preserves saved_items, travel_profiles, cost_scenarios, travel_guides, itineraries, and share RPC projections.
-- Public experiences store no submitter or moderator user IDs so public SELECT never exposes user identities.

CREATE OR REPLACE FUNCTION public.recurring_months_valid(months smallint[])
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT coalesce(bool_and(m BETWEEN 1 AND 12), true)
  FROM unnest(months) AS m;
$$;

CREATE OR REPLACE FUNCTION public.transport_modes_valid(modes text[])
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT cardinality(modes) >= 1
    AND coalesce(
      bool_and(mode IN ('car', 'train', 'coach', 'flight', 'ferry', 'walk_or_local')),
      false
    )
  FROM unnest(modes) AS mode;
$$;

CREATE TABLE IF NOT EXISTS public.experiences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  venue_experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,
  name text NOT NULL,
  summary text,
  description text,
  category text NOT NULL,
  experience_type text NOT NULL DEFAULT 'place',
  featured boolean NOT NULL DEFAULT false,
  where_label text,
  venue_name text,
  formatted_address text,
  city text,
  region text,
  country text NOT NULL DEFAULT 'United Kingdom',
  country_code text DEFAULT 'GB',
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  road_estimate_reliable boolean NOT NULL DEFAULT true,
  google_place_id text,
  schedule_type text NOT NULL DEFAULT 'permanent',
  start_date date,
  end_date date,
  recurrence_note text,
  recurring_months smallint[] NOT NULL DEFAULT '{}',
  default_nights smallint NOT NULL DEFAULT 0,
  supported_transport text[] NOT NULL DEFAULT '{car}',
  official_url text,
  normalized_official_url text,
  booking_url text,
  currency text NOT NULL DEFAULT 'GBP',
  adult_ticket_pence integer,
  child_ticket_pence integer,
  age_free_under smallint,
  age_adult_from smallint,
  parking_pence integer,
  food_per_person_day_pence integer,
  stay_per_night_pence integer,
  extra_spend_pence integer,
  extra_unknown text[] NOT NULL DEFAULT '{}',
  price_note text,
  price_status text NOT NULL DEFAULT 'estimated',
  price_source text,
  price_source_url text,
  price_verified_at timestamptz,
  status text NOT NULL DEFAULT 'draft',
  origin_source text NOT NULL DEFAULT 'editorial',
  source_attribution text,
  has_affiliate_link boolean NOT NULL DEFAULT false,
  affiliate_disclosure_label text,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT experiences_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(slug) <= 120),
  CONSTRAINT experiences_no_self_venue CHECK (venue_experience_id IS DISTINCT FROM id),
  CONSTRAINT experiences_name_len CHECK (char_length(trim(name)) BETWEEN 1 AND 200),
  CONSTRAINT experiences_category_check CHECK (
    category IN (
      'day_out', 'attraction', 'restaurant', 'activity', 'event',
      'festival', 'concert', 'sport', 'weekend_break', 'holiday', 'experience'
    )
  ),
  CONSTRAINT experiences_type_check CHECK (
    experience_type IN ('place', 'venue', 'event', 'series', 'stay', 'activity', 'destination')
  ),
  CONSTRAINT experiences_lat_range CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  CONSTRAINT experiences_lng_range CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  CONSTRAINT experiences_schedule_check CHECK (schedule_type IN ('permanent', 'fixed', 'recurring')),
  CONSTRAINT experiences_dates_check CHECK (
    end_date IS NULL OR start_date IS NULL OR end_date >= start_date
  ),
  CONSTRAINT experiences_recurrence_len CHECK (
    recurrence_note IS NULL OR char_length(recurrence_note) <= 240
  ),
  CONSTRAINT experiences_months_len CHECK (cardinality(recurring_months) <= 12),
  CONSTRAINT experiences_months_valid CHECK (public.recurring_months_valid(recurring_months)),
  CONSTRAINT experiences_nights_range CHECK (default_nights >= 0 AND default_nights <= 60),
  CONSTRAINT experiences_transport_valid CHECK (public.transport_modes_valid(supported_transport)),
  CONSTRAINT experiences_currency_len CHECK (char_length(currency) = 3),
  CONSTRAINT experiences_adult_ticket_nonneg CHECK (adult_ticket_pence IS NULL OR adult_ticket_pence >= 0),
  CONSTRAINT experiences_child_ticket_nonneg CHECK (child_ticket_pence IS NULL OR child_ticket_pence >= 0),
  CONSTRAINT experiences_age_free_range CHECK (age_free_under IS NULL OR (age_free_under >= 0 AND age_free_under <= 18)),
  CONSTRAINT experiences_age_adult_range CHECK (age_adult_from IS NULL OR (age_adult_from >= 1 AND age_adult_from <= 25)),
  CONSTRAINT experiences_parking_nonneg CHECK (parking_pence IS NULL OR parking_pence >= 0),
  CONSTRAINT experiences_food_nonneg CHECK (food_per_person_day_pence IS NULL OR food_per_person_day_pence >= 0),
  CONSTRAINT experiences_stay_nonneg CHECK (stay_per_night_pence IS NULL OR stay_per_night_pence >= 0),
  CONSTRAINT experiences_extra_nonneg CHECK (extra_spend_pence IS NULL OR extra_spend_pence >= 0),
  CONSTRAINT experiences_price_status_check CHECK (price_status IN ('free', 'exact', 'estimated', 'unknown')),
  CONSTRAINT experiences_price_source_check CHECK (
    price_source IS NULL OR price_source IN ('editorial', 'official_site', 'community_verified', 'provider')
  ),
  CONSTRAINT experiences_status_check CHECK (status IN ('draft', 'pending_review', 'published', 'archived')),
  CONSTRAINT experiences_origin_source_check CHECK (
    origin_source IN ('editorial', 'catalogue_seed', 'community', 'provider')
  )
);

CREATE INDEX IF NOT EXISTS experiences_status_published_idx
  ON public.experiences (status, featured DESC, published_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS experiences_published_category_idx
  ON public.experiences (category)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS experiences_venue_experience_id_idx
  ON public.experiences (venue_experience_id)
  WHERE venue_experience_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experiences_normalized_official_url_idx
  ON public.experiences (normalized_official_url)
  WHERE normalized_official_url IS NOT NULL;

CREATE INDEX IF NOT EXISTS experiences_google_place_id_idx
  ON public.experiences (google_place_id)
  WHERE google_place_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experiences_coords_idx
  ON public.experiences (latitude, longitude)
  WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE OR REPLACE FUNCTION public.experiences_sync_published_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'published' THEN
      NEW.published_at = COALESCE(NEW.published_at, now());
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status = 'published' AND (OLD.status IS DISTINCT FROM 'published') THEN
    NEW.published_at = COALESCE(NEW.published_at, now());
  ELSIF NEW.status IN ('draft', 'pending_review') AND OLD.status = 'published' THEN
    NEW.published_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS experiences_set_updated_at ON public.experiences;
CREATE TRIGGER experiences_set_updated_at
  BEFORE UPDATE ON public.experiences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS experiences_sync_published_at ON public.experiences;
CREATE TRIGGER experiences_sync_published_at
  BEFORE INSERT OR UPDATE OF status ON public.experiences
  FOR EACH ROW EXECUTE FUNCTION public.experiences_sync_published_at();

CREATE TABLE IF NOT EXISTS public.experience_occurrences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  venue_experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,
  occurrence_key text,
  label text,
  starts_at timestamptz,
  start_date date NOT NULL,
  end_date date,
  official_url text,
  booking_url text,
  status text NOT NULL DEFAULT 'scheduled',
  adult_ticket_pence integer,
  child_ticket_pence integer,
  currency text NOT NULL DEFAULT 'GBP',
  price_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT experience_occurrences_dates_check CHECK (end_date IS NULL OR end_date >= start_date),
  CONSTRAINT experience_occurrences_status_check CHECK (
    status IN ('scheduled', 'cancelled', 'postponed', 'sold_out', 'past')
  ),
  CONSTRAINT experience_occurrences_adult_nonneg CHECK (adult_ticket_pence IS NULL OR adult_ticket_pence >= 0),
  CONSTRAINT experience_occurrences_child_nonneg CHECK (child_ticket_pence IS NULL OR child_ticket_pence >= 0),
  CONSTRAINT experience_occurrences_currency_len CHECK (char_length(currency) = 3)
);

CREATE INDEX IF NOT EXISTS experience_occurrences_experience_date_idx
  ON public.experience_occurrences (experience_id, start_date ASC);

CREATE INDEX IF NOT EXISTS experience_occurrences_venue_date_idx
  ON public.experience_occurrences (venue_experience_id, start_date ASC)
  WHERE venue_experience_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS experience_occurrences_unique_key_idx
  ON public.experience_occurrences (experience_id, occurrence_key)
  WHERE occurrence_key IS NOT NULL;

DROP TRIGGER IF EXISTS experience_occurrences_set_updated_at ON public.experience_occurrences;
CREATE TRIGGER experience_occurrences_set_updated_at
  BEFORE UPDATE ON public.experience_occurrences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.experience_external_ids (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  occurrence_id uuid REFERENCES public.experience_occurrences(id) ON DELETE CASCADE,
  provider text NOT NULL,
  external_id text NOT NULL,
  external_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT experience_external_ids_provider_check CHECK (
    provider IN ('google_places', 'ticketmaster', 'skiddle', 'wikidata', 'osm', 'editorial_catalogue', 'other')
  ),
  CONSTRAINT experience_external_ids_id_nonempty CHECK (char_length(trim(external_id)) > 0)
);

CREATE INDEX IF NOT EXISTS experience_external_ids_experience_idx
  ON public.experience_external_ids (experience_id);

CREATE INDEX IF NOT EXISTS experience_external_ids_occurrence_idx
  ON public.experience_external_ids (occurrence_id)
  WHERE occurrence_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS experience_external_ids_provider_entity_uidx
  ON public.experience_external_ids (provider, external_id)
  WHERE occurrence_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS experience_external_ids_provider_occurrence_uidx
  ON public.experience_external_ids (provider, external_id, occurrence_id)
  WHERE occurrence_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.experience_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  display_order integer NOT NULL DEFAULT 0,
  image_url text NOT NULL,
  storage_path text,
  alt_text text,
  photographer_name text,
  source_name text,
  source_url text,
  license_type text NOT NULL,
  license_url text,
  attribution_text text,
  altered_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT experience_media_license_check CHECK (
    license_type IN (
      'fibi_owned', 'public_domain', 'cc0', 'cc_by', 'cc_by_sa',
      'editorial_permission', 'official_press'
    )
  )
);

CREATE INDEX IF NOT EXISTS experience_media_experience_order_idx
  ON public.experience_media (experience_id, display_order ASC);

DROP TRIGGER IF EXISTS experience_media_set_updated_at ON public.experience_media;
CREATE TRIGGER experience_media_set_updated_at
  BEFORE UPDATE ON public.experience_media
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.experience_price_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  occurrence_id uuid REFERENCES public.experience_occurrences(id) ON DELETE CASCADE,
  source_type text NOT NULL,
  source_url text,
  adult_ticket_pence integer,
  child_ticket_pence integer,
  parking_pence integer,
  stay_per_night_pence integer,
  currency text NOT NULL DEFAULT 'GBP',
  verified_at timestamptz NOT NULL DEFAULT now(),
  verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT experience_price_sources_type_check CHECK (
    source_type IN ('editorial', 'official_site', 'community_verified', 'provider')
  ),
  CONSTRAINT experience_price_sources_adult_nonneg CHECK (adult_ticket_pence IS NULL OR adult_ticket_pence >= 0),
  CONSTRAINT experience_price_sources_child_nonneg CHECK (child_ticket_pence IS NULL OR child_ticket_pence >= 0),
  CONSTRAINT experience_price_sources_parking_nonneg CHECK (parking_pence IS NULL OR parking_pence >= 0),
  CONSTRAINT experience_price_sources_stay_nonneg CHECK (stay_per_night_pence IS NULL OR stay_per_night_pence >= 0),
  CONSTRAINT experience_price_sources_currency_len CHECK (char_length(currency) = 3)
);

CREATE INDEX IF NOT EXISTS experience_price_sources_experience_verified_idx
  ON public.experience_price_sources (experience_id, verified_at DESC);

CREATE INDEX IF NOT EXISTS experience_price_sources_occurrence_idx
  ON public.experience_price_sources (occurrence_id)
  WHERE occurrence_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_price_sources_verified_by_idx
  ON public.experience_price_sources (verified_by)
  WHERE verified_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.experience_affiliate_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  occurrence_id uuid REFERENCES public.experience_occurrences(id) ON DELETE CASCADE,
  partner_name text NOT NULL,
  destination_url text NOT NULL,
  tracking_param_template text,
  disclosure_text text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS experience_affiliate_links_experience_active_idx
  ON public.experience_affiliate_links (experience_id, is_active);

CREATE INDEX IF NOT EXISTS experience_affiliate_links_occurrence_idx
  ON public.experience_affiliate_links (occurrence_id)
  WHERE occurrence_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_affiliate_links_created_by_idx
  ON public.experience_affiliate_links (created_by)
  WHERE created_by IS NOT NULL;

DROP TRIGGER IF EXISTS experience_affiliate_links_set_updated_at ON public.experience_affiliate_links;
CREATE TRIGGER experience_affiliate_links_set_updated_at
  BEFORE UPDATE ON public.experience_affiliate_links
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Optional links from personal saves and editorial guide places to canonical experiences.
ALTER TABLE public.saved_items
  ADD COLUMN IF NOT EXISTS experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS experience_occurrence_id uuid REFERENCES public.experience_occurrences(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS experience_match_status text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_items_experience_match_status_check'
  ) THEN
    ALTER TABLE public.saved_items
      ADD CONSTRAINT saved_items_experience_match_status_check
      CHECK (
        experience_match_status IS NULL
        OR experience_match_status IN ('unmatched', 'linked', 'candidate_suggested', 'user_unlinked')
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS saved_items_experience_id_idx
  ON public.saved_items (experience_id)
  WHERE experience_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS saved_items_experience_occurrence_id_idx
  ON public.saved_items (experience_occurrence_id)
  WHERE experience_occurrence_id IS NOT NULL;

ALTER TABLE public.travel_guide_places
  ADD COLUMN IF NOT EXISTS experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS travel_guide_places_experience_id_idx
  ON public.travel_guide_places (experience_id)
  WHERE experience_id IS NOT NULL;

-- Row Level Security & Least-Privilege Grants
ALTER TABLE public.experiences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.experience_occurrences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.experience_external_ids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.experience_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.experience_price_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.experience_affiliate_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS experiences_public_read ON public.experiences;
CREATE POLICY experiences_public_read
  ON public.experiences
  FOR SELECT
  TO anon, authenticated
  USING (status = 'published');

DROP POLICY IF EXISTS experiences_admin_all ON public.experiences;
CREATE POLICY experiences_admin_all
  ON public.experiences
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

DROP POLICY IF EXISTS experience_occurrences_public_read ON public.experience_occurrences;
CREATE POLICY experience_occurrences_public_read
  ON public.experience_occurrences
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.experiences e
      WHERE e.id = experience_occurrences.experience_id
        AND e.status = 'published'
    )
  );

DROP POLICY IF EXISTS experience_occurrences_admin_all ON public.experience_occurrences;
CREATE POLICY experience_occurrences_admin_all
  ON public.experience_occurrences
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

DROP POLICY IF EXISTS experience_external_ids_public_read ON public.experience_external_ids;
CREATE POLICY experience_external_ids_public_read
  ON public.experience_external_ids
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.experiences e
      WHERE e.id = experience_external_ids.experience_id
        AND e.status = 'published'
    )
  );

DROP POLICY IF EXISTS experience_external_ids_admin_all ON public.experience_external_ids;
CREATE POLICY experience_external_ids_admin_all
  ON public.experience_external_ids
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

DROP POLICY IF EXISTS experience_media_public_read ON public.experience_media;
CREATE POLICY experience_media_public_read
  ON public.experience_media
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.experiences e
      WHERE e.id = experience_media.experience_id
        AND e.status = 'published'
    )
  );

DROP POLICY IF EXISTS experience_media_admin_all ON public.experience_media;
CREATE POLICY experience_media_admin_all
  ON public.experience_media
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

DROP POLICY IF EXISTS experience_price_sources_admin_all ON public.experience_price_sources;
CREATE POLICY experience_price_sources_admin_all
  ON public.experience_price_sources
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

DROP POLICY IF EXISTS experience_affiliate_links_admin_all ON public.experience_affiliate_links;
CREATE POLICY experience_affiliate_links_admin_all
  ON public.experience_affiliate_links
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

REVOKE ALL ON TABLE public.experiences FROM PUBLIC;
REVOKE ALL ON TABLE public.experience_occurrences FROM PUBLIC;
REVOKE ALL ON TABLE public.experience_external_ids FROM PUBLIC;
REVOKE ALL ON TABLE public.experience_media FROM PUBLIC;
REVOKE ALL ON TABLE public.experience_price_sources FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.experience_affiliate_links FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.experiences TO anon, authenticated;
GRANT SELECT ON TABLE public.experience_occurrences TO anon, authenticated;
GRANT SELECT ON TABLE public.experience_external_ids TO anon, authenticated;
GRANT SELECT ON TABLE public.experience_media TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON TABLE public.experiences TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.experience_occurrences TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.experience_external_ids TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.experience_media TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.experience_price_sources TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.experience_affiliate_links TO service_role;

COMMENT ON TABLE public.experiences IS
  'Canonical public directory of places, venues, stays and events. Contains no private user data.';
COMMENT ON TABLE public.experience_occurrences IS
  'Dated runs or performances for an experience, allowing multiple events at one venue without merging them.';
COMMENT ON TABLE public.experience_affiliate_links IS
  'Server-only affiliate partner link configuration. Never exposed directly to anon clients.';
