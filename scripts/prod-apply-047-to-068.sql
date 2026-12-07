-- Apply on PRODUCTION Supabase project yjvztlidisxkxkarjfce
-- Already applied via MCP on 7 Dec 2026 after local backup backups/yjvztlidisxkxkarjfce-20261207T184502Z
-- Kept as a record. Safe to re-run where files use IF NOT EXISTS.

-- BEGIN 047_travel_board_public_projection.sql
-- Shareable travel boards: public projection only (no private notes/user_id),
-- RPC-first public reads, tighten SELECT policies, owner-only shareable flag.

ALTER TABLE itineraries
  ADD COLUMN IF NOT EXISTS public_description TEXT;

-- Whitelist public board metadata (no private notes)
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
  place_count BIGINT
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
    (SELECT COUNT(*) FROM saved_items si WHERE si.itinerary_id = i.id) AS place_count
  FROM itineraries i
  LEFT JOIN profiles p ON p.id = i.user_id
  WHERE i.public_slug = slug_param
    AND i.published_at IS NOT NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_published_board(TEXT) TO anon, authenticated;

-- Whitelist public board items (no notes, no user_id, no liked/visited flags)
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
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  board_id UUID;
BEGIN
  SELECT i.id INTO board_id
  FROM itineraries i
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
    si.trip_position,
    si.created_at
  FROM saved_items si
  WHERE si.itinerary_id = board_id
  ORDER BY si.trip_position ASC NULLS LAST, si.created_at ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_published_board_items(TEXT) TO anon, authenticated;

-- Sitemap helper: only public slugs (no private fields)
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
  FROM itineraries i
  WHERE i.published_at IS NOT NULL
    AND i.public_slug IS NOT NULL
  ORDER BY i.published_at DESC
  LIMIT 500;
$$;

GRANT EXECUTE ON FUNCTION public.list_published_board_slugs() TO anon, authenticated;

-- Shared itinerary meta by token (so we can drop broad SELECT via share existence)
CREATE OR REPLACE FUNCTION public.get_shared_itinerary_meta(share_token_param TEXT)
RETURNS TABLE (
  id UUID,
  name TEXT,
  start_date DATE,
  end_date DATE,
  cover_image_url TEXT,
  created_at TIMESTAMPTZ,
  share_type TEXT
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
    i.start_date,
    i.end_date,
    i.cover_image_url,
    i.created_at,
    ish.share_type
  FROM itinerary_shares ish
  INNER JOIN itineraries i ON i.id = ish.itinerary_id
  WHERE ish.share_token = share_token_param
    AND ish.revoked_at IS NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_itinerary_meta(TEXT) TO anon, authenticated;

-- Drop direct public SELECT of published itinerary rows (use RPCs instead)
DROP POLICY IF EXISTS "Public can view published trip boards" ON itineraries;

-- Tighten SELECT: owner or collaborator only — not "any active share exists"
DROP POLICY IF EXISTS "itineraries_select_owner_or_shared" ON itineraries;
DROP POLICY IF EXISTS "Public can view itinerary when it has an active share" ON itineraries;
DROP POLICY IF EXISTS "itineraries_select_owner_or_collaborator" ON itineraries;
CREATE POLICY "itineraries_select_owner_or_collaborator"
  ON itineraries
  FOR SELECT
  USING (
    auth.uid() = user_id
    OR public.user_can_access_itinerary(id, auth.uid())
  );

-- Owner-only control of shareable/public fields
CREATE OR REPLACE FUNCTION public.enforce_owner_only_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (
    NEW.published_at IS DISTINCT FROM OLD.published_at
    OR NEW.public_slug IS DISTINCT FROM OLD.public_slug
    OR NEW.public_description IS DISTINCT FROM OLD.public_description
  ) AND NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Only the board owner can change shareable settings';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_owner_only_publish ON itineraries;
CREATE TRIGGER trg_enforce_owner_only_publish
  BEFORE UPDATE ON itineraries
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_owner_only_publish();
-- END 047_travel_board_public_projection.sql

-- BEGIN 055_travel_guide_analytics.sql
-- Guide view beacons + save conversions for admin performance.

CREATE TABLE IF NOT EXISTS public.travel_guide_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guide_id uuid NOT NULL REFERENCES public.travel_guides(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_travel_guide_views_guide_created
  ON public.travel_guide_views (guide_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.travel_guide_saves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guide_id uuid NOT NULL REFERENCES public.travel_guides(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_travel_guide_saves_guide_created
  ON public.travel_guide_saves (guide_id, created_at DESC);

ALTER TABLE public.travel_guide_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.travel_guide_saves ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.travel_guide_views FROM anon, authenticated;
REVOKE ALL ON public.travel_guide_saves FROM anon, authenticated;
GRANT SELECT, INSERT ON public.travel_guide_views TO service_role;
GRANT SELECT, INSERT ON public.travel_guide_saves TO service_role;
-- END 055_travel_guide_analytics.sql

-- BEGIN 056_admin_audit_logs.sql
-- Admin action audit trail.

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text,
  target_id text,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created
  ON public.admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action
  ON public.admin_audit_logs (action, created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_audit_logs FROM anon, authenticated;
GRANT SELECT, INSERT ON public.admin_audit_logs TO service_role;

COMMENT ON TABLE public.admin_audit_logs IS 'Who published/deleted guides, changed settings, ran automations, sent one-offs.';
-- END 056_admin_audit_logs.sql

-- BEGIN 058_profiles_signup_guide.sql
-- Track which public travel guide drove a signup (traffic attribution).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS signup_guide_id UUID REFERENCES public.travel_guides(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS signup_guide_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_profiles_signup_guide_id ON public.profiles(signup_guide_id);
CREATE INDEX IF NOT EXISTS idx_profiles_signup_guide_at ON public.profiles(signup_guide_at);
-- END 058_profiles_signup_guide.sql

-- BEGIN 059_email_opt_outs.sql
-- Durable marketing opt-outs by email (PECR/GDPR).
-- Survives missing profiles and is checked before every marketing send.

CREATE TABLE IF NOT EXISTS public.email_opt_outs (
  email text PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  opted_out_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL DEFAULT 'unsubscribe'
    CHECK (source IN ('unsubscribe', 'preferences', 'complaint', 'bounce', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.email_opt_outs IS
  'Marketing suppression list keyed by normalised email. Required for PECR/GDPR soft opt-out records.';

CREATE INDEX IF NOT EXISTS idx_email_opt_outs_user_id ON public.email_opt_outs(user_id);
CREATE INDEX IF NOT EXISTS idx_email_opt_outs_opted_out_at ON public.email_opt_outs(opted_out_at);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS marketing_opted_out_at timestamptz;

COMMENT ON COLUMN public.profiles.marketing_opted_out_at IS
  'When the user last opted out of marketing email. Cleared on explicit re-consent.';

ALTER TABLE public.email_opt_outs ENABLE ROW LEVEL SECURITY;

-- No public policies: only service role (admin client) reads/writes this table.

-- Backfill from existing profile opt-outs where we can resolve an email.
INSERT INTO public.email_opt_outs (email, user_id, opted_out_at, source)
SELECT lower(trim(u.email)), p.id, coalesce(p.updated_at, now()), 'unsubscribe'
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE p.marketing_opt_in = false
  AND u.email IS NOT NULL
  AND length(trim(u.email)) > 0
ON CONFLICT (email) DO NOTHING;
-- END 059_email_opt_outs.sql

-- BEGIN 060_seed_example_trip_for_new_users.sql
-- Give every new user an example trip + pin so the app isn't empty on first open.
-- Examples are flagged so admin activation metrics still reflect real saves.

ALTER TABLE public.itineraries
  ADD COLUMN IF NOT EXISTS is_example boolean NOT NULL DEFAULT false;

ALTER TABLE public.saved_items
  ADD COLUMN IF NOT EXISTS is_example boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.itineraries.is_example IS 'Starter example trip seeded on signup; excluded from activation metrics.';
COMMENT ON COLUMN public.saved_items.is_example IS 'Starter example place seeded on signup; excluded from activation metrics.';

CREATE OR REPLACE FUNCTION public.seed_example_trip_for_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_itinerary_id uuid;
BEGIN
  -- Idempotent: never add examples if the user already has any trip or place.
  IF EXISTS (
    SELECT 1 FROM public.itineraries WHERE user_id = p_user_id
  ) OR EXISTS (
    SELECT 1 FROM public.saved_items WHERE user_id = p_user_id
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.itineraries (user_id, name, notes, cover_image_url, is_example)
  VALUES (
    p_user_id,
    'Example trip · Lisbon',
    'Just to show how a trip looks. Delete anytime.',
    'https://images.unsplash.com/photo-1555881403-64995e2242e5?w=1200&q=80',
    true
  )
  RETURNING id INTO v_itinerary_id;

  INSERT INTO public.saved_items (
    user_id,
    url,
    platform,
    title,
    description,
    thumbnail_url,
    notes,
    location_country,
    location_city,
    place_name,
    latitude,
    longitude,
    formatted_address,
    category,
    liked,
    visited,
    planned,
    itinerary_id,
    trip_position,
    location_status,
    is_example
  ) VALUES (
    p_user_id,
    'https://www.google.com/maps/place/Time+Out+Market+Lisboa/@38.7068,-9.1456,17z',
    'Web',
    'Time Out Market',
    'A food hall by the river — go early before the counters get busy.',
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800&q=80',
    'An example pin so you can see how places look on the map. Delete anytime.',
    'Portugal',
    'Lisbon',
    'Time Out Market Lisboa',
    38.7068,
    -9.1456,
    'Av. 24 de Julho 49, 1200-479 Lisboa, Portugal',
    'Food',
    false,
    false,
    false,
    v_itinerary_id,
    1,
    'resolved',
    true
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    'user'
  )
  ON CONFLICT (id) DO NOTHING;

  PERFORM public.seed_example_trip_for_user(NEW.id);

  RETURN NEW;
END;
$$;

-- Backfill empty accounts only (users with no trips and no places yet).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.id
    FROM public.profiles p
    WHERE NOT EXISTS (SELECT 1 FROM public.itineraries i WHERE i.user_id = p.id)
      AND NOT EXISTS (SELECT 1 FROM public.saved_items s WHERE s.user_id = p.id)
  LOOP
    PERFORM public.seed_example_trip_for_user(r.id);
  END LOOP;
END;
$$;

-- Activation metrics ignore seeded examples.
CREATE OR REPLACE VIEW public.admin_activation_stats AS
SELECT
  p.id AS user_id,
  places.first_place_at,
  places.last_place_at,
  places.places_count,
  trips.first_trip_at,
  trips.last_trip_at,
  trips.trips_count
FROM public.profiles p
LEFT JOIN (
  SELECT
    user_id,
    MIN(created_at) AS first_place_at,
    MAX(updated_at) AS last_place_at,
    COUNT(*)::int AS places_count
  FROM public.saved_items
  WHERE is_example = false
  GROUP BY user_id
) places ON places.user_id = p.id
LEFT JOIN (
  SELECT
    user_id,
    MIN(created_at) AS first_trip_at,
    MAX(created_at) AS last_trip_at,
    COUNT(*)::int AS trips_count
  FROM public.itineraries
  WHERE is_example = false
  GROUP BY user_id
) trips ON trips.user_id = p.id;

COMMENT ON VIEW public.admin_activation_stats IS 'Per-user activation stats for admin dashboard. Excludes seeded example trips/places. Read with service_role only.';

REVOKE SELECT ON public.admin_activation_stats FROM anon;
REVOKE SELECT ON public.admin_activation_stats FROM authenticated;
GRANT SELECT ON public.admin_activation_stats TO service_role;
-- END 060_seed_example_trip_for_new_users.sql

-- BEGIN 061_push_subscriptions.sql
-- Web Push subscriptions for product announcements (PWA / browsers that support Push API).

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_subscriptions_endpoint_unique UNIQUE (endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions(user_id);

COMMENT ON TABLE public.push_subscriptions IS
  'Browser Web Push subscriptions; one row per endpoint. Used for product announcements.';

CREATE OR REPLACE FUNCTION public.update_push_subscriptions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS trigger_push_subscriptions_updated_at ON public.push_subscriptions;
CREATE TRIGGER trigger_push_subscriptions_updated_at
  BEFORE UPDATE ON public.push_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_push_subscriptions_updated_at();

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Users manage their own subscriptions; admin send uses service role.
DROP POLICY IF EXISTS push_subscriptions_select_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_select_own
  ON public.push_subscriptions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS push_subscriptions_insert_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_insert_own
  ON public.push_subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS push_subscriptions_update_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_update_own
  ON public.push_subscriptions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS push_subscriptions_delete_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_delete_own
  ON public.push_subscriptions
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
-- END 061_push_subscriptions.sql

-- BEGIN 062_refresh_system_update_oct_2026.sql
-- Refresh "FIBI's had an upgrade" template + draft campaign (Oct 2026).
-- Safe to re-run (ON CONFLICT / UPDATE).

INSERT INTO public.email_templates (name, slug, subject, html_content, is_active)
VALUES (
  'System Update — October 2026',
  'system-update-aug-2026',
  'FIBI''s had an upgrade',
  $html$
<h2 style="margin:0 0 16px;font-size:24px;font-weight:600;color:#171717;">FIBI's had an upgrade</h2>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  A few quiet improvements to help you save places, find them again, and share a trip when you're ready.
</p>

<p style="margin:24px 0 8px;font-size:16px;font-weight:600;color:#171717;">Places, clearer</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  Save from the toolbar or the map. Filter what you've kept. See everything in one calm place.
</p>

<p style="margin:24px 0 8px;font-size:16px;font-weight:600;color:#171717;">Share a Travel Board</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  Open a trip and tap <strong>Share board</strong>. Anyone can open the link — no account needed to look.
</p>

<p style="margin:24px 0 8px;font-size:16px;font-weight:600;color:#171717;">Travel Guides</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  Curated lists you can save straight into your own board. Start with
  <a href="https://fibi.world/travel-guides/north-wales-hidden-gems" style="color:#2563eb;text-decoration:underline;">8 hidden gems in North Wales</a>,
  or browse more on
  <a href="https://fibi.world/travel-guides" style="color:#2563eb;text-decoration:underline;">Travel Guides</a>.
</p>

<p style="margin:28px 0 0;text-align:center;">
  <a href="https://fibi.world/app" style="display:inline-block;padding:14px 28px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:16px;">Open FIBI</a>
</p>
<p style="margin:24px 0 0;font-size:14px;color:#6b7280;">
  As always, reply if something feels off — we read every message.
</p>
$html$,
  true
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  html_content = EXCLUDED.html_content,
  is_active = EXCLUDED.is_active,
  updated_at = now();

UPDATE public.email_campaigns
SET
  name = 'FIBI''s had an upgrade — October 2026',
  subject = 'FIBI''s had an upgrade',
  preview_text = 'Places are easier to save and find. Share a board when you''re ready.',
  from_name = 'FiBi',
  from_email = 'hello@fibi.world',
  filters = '{"confirmed": true}'::jsonb,
  updated_at = now()
WHERE template_slug = 'system-update-aug-2026'
  AND status = 'draft';
-- END 062_refresh_system_update_oct_2026.sql

-- BEGIN 063_travel_profiles_and_costing.sql
-- Additive travel profiles and saved cost scenarios.
-- Does not change existing saved_items constraints, share projections, or profiles.role.
-- Apply on a development database only until the owner approves a production migration.
-- Home postcode, vehicle and party details stay on this table so admin profile views do not receive them.

CREATE OR REPLACE FUNCTION public.child_ages_valid(ages smallint[])
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT coalesce(bool_and(age BETWEEN 0 AND 17), true)
  FROM unnest(ages) AS age;
$$;

CREATE TABLE IF NOT EXISTS public.travel_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Home',
  is_default boolean NOT NULL DEFAULT true,
  origin_postcode text,
  origin_town text,
  origin_country text NOT NULL DEFAULT 'GB',
  origin_latitude numeric(9, 6),
  origin_longitude numeric(9, 6),
  currency text NOT NULL DEFAULT 'GBP',
  adults integer NOT NULL DEFAULT 2,
  child_ages smallint[] NOT NULL DEFAULT '{}',
  transport_preference text NOT NULL DEFAULT 'car',
  preferred_airports text[] NOT NULL DEFAULT '{}',
  preferred_stations text[] NOT NULL DEFAULT '{}',
  preferred_ports text[] NOT NULL DEFAULT '{}',
  vehicle_fuel_type text NOT NULL DEFAULT 'petrol',
  vehicle_mpg numeric(6, 2),
  vehicle_kwh_per_100km numeric(6, 2),
  fuel_price_pence_per_litre integer,
  electricity_price_pence_per_kwh integer,
  vehicle_count integer NOT NULL DEFAULT 1,
  food_allowance_pence integer,
  accommodation_type text,
  accommodation_budget_pence integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT travel_profiles_adults_range CHECK (adults >= 0 AND adults <= 30),
  CONSTRAINT travel_profiles_child_ages_len CHECK (cardinality(child_ages) <= 12),
  CONSTRAINT travel_profiles_child_ages_valid CHECK (public.child_ages_valid(child_ages)),
  CONSTRAINT travel_profiles_vehicles_range CHECK (vehicle_count >= 1 AND vehicle_count <= 10),
  CONSTRAINT travel_profiles_currency_gbp CHECK (currency = 'GBP'),
  CONSTRAINT travel_profiles_fuel_type CHECK (vehicle_fuel_type IN ('petrol', 'diesel', 'hybrid', 'ev', 'other')),
  CONSTRAINT travel_profiles_transport CHECK (transport_preference IN ('car', 'train', 'mixed', 'other')),
  CONSTRAINT travel_profiles_mpg CHECK (vehicle_mpg IS NULL OR (vehicle_mpg > 0 AND vehicle_mpg <= 200)),
  CONSTRAINT travel_profiles_kwh CHECK (vehicle_kwh_per_100km IS NULL OR (vehicle_kwh_per_100km > 0 AND vehicle_kwh_per_100km <= 100)),
  CONSTRAINT travel_profiles_fuel_price CHECK (fuel_price_pence_per_litre IS NULL OR (fuel_price_pence_per_litre >= 0 AND fuel_price_pence_per_litre <= 2000)),
  CONSTRAINT travel_profiles_elec_price CHECK (electricity_price_pence_per_kwh IS NULL OR (electricity_price_pence_per_kwh >= 0 AND electricity_price_pence_per_kwh <= 500)),
  CONSTRAINT travel_profiles_food CHECK (food_allowance_pence IS NULL OR food_allowance_pence >= 0),
  CONSTRAINT travel_profiles_stay CHECK (accommodation_budget_pence IS NULL OR accommodation_budget_pence >= 0),
  CONSTRAINT travel_profiles_label_len CHECK (char_length(label) BETWEEN 1 AND 40)
);

CREATE UNIQUE INDEX IF NOT EXISTS travel_profiles_one_default_per_user
  ON public.travel_profiles (user_id)
  WHERE is_default;

CREATE INDEX IF NOT EXISTS travel_profiles_user_id_idx
  ON public.travel_profiles (user_id);

DROP TRIGGER IF EXISTS travel_profiles_set_updated_at ON public.travel_profiles;
CREATE TRIGGER travel_profiles_set_updated_at
  BEFORE UPDATE ON public.travel_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.travel_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.travel_profiles FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS travel_profiles_select ON public.travel_profiles;
CREATE POLICY travel_profiles_select
  ON public.travel_profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS travel_profiles_insert ON public.travel_profiles;
CREATE POLICY travel_profiles_insert
  ON public.travel_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS travel_profiles_update ON public.travel_profiles;
CREATE POLICY travel_profiles_update
  ON public.travel_profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS travel_profiles_delete ON public.travel_profiles;
CREATE POLICY travel_profiles_delete
  ON public.travel_profiles
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON TABLE public.travel_profiles FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.travel_profiles TO authenticated;

CREATE TABLE IF NOT EXISTS public.cost_scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  saved_item_id uuid REFERENCES public.saved_items(id) ON DELETE CASCADE,
  itinerary_id uuid REFERENCES public.itineraries(id) ON DELETE CASCADE,
  travel_profile_id uuid REFERENCES public.travel_profiles(id) ON DELETE SET NULL,
  currency text NOT NULL DEFAULT 'GBP',
  adults integer NOT NULL,
  child_ages smallint[] NOT NULL DEFAULT '{}',
  nights integer NOT NULL DEFAULT 0,
  transport_mode text NOT NULL DEFAULT 'car',
  return_journey boolean NOT NULL DEFAULT true,
  distance_miles numeric(8, 2),
  route_source text NOT NULL DEFAULT 'manual',
  inputs jsonb NOT NULL,
  result jsonb NOT NULL,
  total_low_pence integer,
  total_high_pence integer,
  complete boolean NOT NULL DEFAULT false,
  calculation_version integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cost_scenarios_has_target CHECK (saved_item_id IS NOT NULL OR itinerary_id IS NOT NULL),
  CONSTRAINT cost_scenarios_adults_range CHECK (adults >= 0 AND adults <= 30),
  CONSTRAINT cost_scenarios_child_ages_len CHECK (cardinality(child_ages) <= 12),
  CONSTRAINT cost_scenarios_child_ages_valid CHECK (public.child_ages_valid(child_ages)),
  CONSTRAINT cost_scenarios_nights_range CHECK (nights >= 0 AND nights <= 60),
  CONSTRAINT cost_scenarios_currency_gbp CHECK (currency = 'GBP'),
  CONSTRAINT cost_scenarios_route_source CHECK (route_source IN ('manual', 'google_routes', 'straight_line', 'estimated_road')),
  CONSTRAINT cost_scenarios_transport CHECK (transport_mode IN ('car', 'train', 'coach', 'flight', 'ferry', 'walk_or_local')),
  CONSTRAINT cost_scenarios_version CHECK (calculation_version >= 1)
);

CREATE INDEX IF NOT EXISTS cost_scenarios_user_item_idx
  ON public.cost_scenarios (user_id, saved_item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS cost_scenarios_user_id_idx
  ON public.cost_scenarios (user_id);

DROP TRIGGER IF EXISTS cost_scenarios_set_updated_at ON public.cost_scenarios;
CREATE TRIGGER cost_scenarios_set_updated_at
  BEFORE UPDATE ON public.cost_scenarios
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.cost_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_scenarios FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cost_scenarios_select ON public.cost_scenarios;
CREATE POLICY cost_scenarios_select
  ON public.cost_scenarios
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS cost_scenarios_insert ON public.cost_scenarios;
CREATE POLICY cost_scenarios_insert
  ON public.cost_scenarios
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (
      saved_item_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.saved_items s
        WHERE s.id = saved_item_id AND s.user_id = (SELECT auth.uid())
      )
    )
    AND (
      itinerary_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.itineraries i
        WHERE i.id = itinerary_id AND i.user_id = (SELECT auth.uid())
      )
    )
    AND (
      travel_profile_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.travel_profiles p
        WHERE p.id = travel_profile_id AND p.user_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS cost_scenarios_update ON public.cost_scenarios;
CREATE POLICY cost_scenarios_update
  ON public.cost_scenarios
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (
      saved_item_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.saved_items s
        WHERE s.id = saved_item_id AND s.user_id = (SELECT auth.uid())
      )
    )
    AND (
      itinerary_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.itineraries i
        WHERE i.id = itinerary_id AND i.user_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS cost_scenarios_delete ON public.cost_scenarios;
CREATE POLICY cost_scenarios_delete
  ON public.cost_scenarios
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON TABLE public.cost_scenarios FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cost_scenarios TO authenticated;

-- Optional experience fields. Existing rows stay valid. Share RPC column lists are unchanged.
ALTER TABLE public.saved_items
  ADD COLUMN IF NOT EXISTS experience_kind text,
  ADD COLUMN IF NOT EXISTS official_url text,
  ADD COLUMN IF NOT EXISTS venue_name text,
  ADD COLUMN IF NOT EXISTS location_confirmed boolean,
  ADD COLUMN IF NOT EXISTS pricing_notes text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_items_experience_kind_check'
  ) THEN
    ALTER TABLE public.saved_items
      ADD CONSTRAINT saved_items_experience_kind_check
      CHECK (
        experience_kind IS NULL
        OR experience_kind IN (
          'place', 'attraction', 'event', 'festival', 'concert',
          'restaurant', 'sport', 'accommodation', 'destination', 'other',
          'day_out', 'activity', 'weekend_break', 'holiday', 'experience'
        )
      );
  END IF;
END $$;

COMMENT ON TABLE public.travel_profiles IS
  'Owner-only home base for costing. Not exposed on shared trips.';
COMMENT ON TABLE public.cost_scenarios IS
  'Owner-only saved estimates. Totals are calculations, not live quotes.';
-- END 063_travel_profiles_and_costing.sql

-- BEGIN 064_experience_schedule.sql
-- Experience schedule: when something happens.
-- Additive only. Nothing is dropped, renamed or backfilled. Existing rows stay valid with NULLs.
-- Share RPC column lists are unchanged, so nothing here appears on shared trips or boards.
--
-- schedule_type:
--   fixed     happens on set dates (a concert, a match, a festival weekend)
--   recurring happens regularly (a weekly market, an annual fair). recurrence_note says how.
--   permanent is there any day it is open (a beach, a museum)
-- NULL means nobody has said.

ALTER TABLE public.saved_items
  ADD COLUMN IF NOT EXISTS schedule_type text,
  ADD COLUMN IF NOT EXISTS event_start_date date,
  ADD COLUMN IF NOT EXISTS event_end_date date,
  ADD COLUMN IF NOT EXISTS recurrence_note text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_items_schedule_type_check'
  ) THEN
    ALTER TABLE public.saved_items
      ADD CONSTRAINT saved_items_schedule_type_check
      CHECK (schedule_type IS NULL OR schedule_type IN ('fixed', 'recurring', 'permanent'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_items_event_dates_check'
  ) THEN
    ALTER TABLE public.saved_items
      ADD CONSTRAINT saved_items_event_dates_check
      CHECK (
        event_end_date IS NULL
        OR event_start_date IS NULL
        OR event_end_date >= event_start_date
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_items_recurrence_note_len'
  ) THEN
    ALTER TABLE public.saved_items
      ADD CONSTRAINT saved_items_recurrence_note_len
      CHECK (recurrence_note IS NULL OR char_length(recurrence_note) <= 200);
  END IF;
END $$;

COMMENT ON COLUMN public.saved_items.schedule_type IS
  'fixed, recurring or permanent. NULL when not set.';
COMMENT ON COLUMN public.saved_items.event_start_date IS
  'First day of a fixed-date experience.';
COMMENT ON COLUMN public.saved_items.recurrence_note IS
  'Plain words, such as "Every Saturday" or "Late August each year". Max 200 characters.';
-- END 064_experience_schedule.sql

-- BEGIN 065_shared_experience_directory.sql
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
-- END 065_shared_experience_directory.sql

-- BEGIN 066_seed_catalogue_experiences.sql
-- Idempotent seed of the 23 starter FIBI experiences into public.experiences.
-- Preserves exact slugs from src/lib/discover/catalogue.ts so /discover/[slug] URLs never break.
-- Safely links existing Discover web saves without altering any personal notes, screenshots, or cost scenarios.

INSERT INTO public.experiences (
  slug,
  name,
  summary,
  category,
  experience_type,
  featured,
  where_label,
  country,
  country_code,
  latitude,
  longitude,
  road_estimate_reliable,
  schedule_type,
  recurrence_note,
  recurring_months,
  default_nights,
  supported_transport,
  official_url,
  normalized_official_url,
  currency,
  adult_ticket_pence,
  child_ticket_pence,
  age_free_under,
  age_adult_from,
  parking_pence,
  food_per_person_day_pence,
  stay_per_night_pence,
  extra_spend_pence,
  extra_unknown,
  price_note,
  price_status,
  price_source,
  price_source_url,
  status,
  origin_source,
  source_attribution
)
VALUES
  (
    'durdle-door',
    'Durdle Door and Lulworth Cove',
    'The limestone arch and a beach below it. Bring a picnic and walking shoes.',
    'day_out',
    'place',
    true,
    'Dorset',
    'United Kingdom',
    'GB',
    50.621300,
    -2.277000,
    true,
    'permanent',
    NULL,
    '{}',
    0,
    '{car}',
    'https://www.lulworth.com/durdle-door/',
    'https://lulworth.com/durdle-door',
    'GBP',
    0,
    0,
    NULL,
    NULL,
    800,
    1200,
    NULL,
    NULL,
    '{}',
    'The beach is free. The car park is the main cost and rises in summer.',
    'estimated',
    'editorial',
    'https://www.lulworth.com/durdle-door/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'new-forest',
    'New Forest ponies and walks',
    'Open heath, ancient woods and ponies on the road. A gentle day outdoors.',
    'day_out',
    'place',
    true,
    'Hampshire',
    'United Kingdom',
    'GB',
    50.872700,
    -1.593300,
    true,
    'permanent',
    NULL,
    '{}',
    0,
    '{car}',
    'https://www.thenewforest.co.uk/',
    'https://thenewforest.co.uk',
    'GBP',
    0,
    0,
    NULL,
    NULL,
    400,
    1000,
    NULL,
    NULL,
    '{}',
    'Walking is free. Forest car parks charge a small fee.',
    'estimated',
    'editorial',
    'https://www.thenewforest.co.uk/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'brighton-seafront',
    'Brighton seafront and the Lanes',
    'Pier, pebbles, vintage shops and fish and chips.',
    'day_out',
    'destination',
    true,
    'East Sussex',
    'United Kingdom',
    'GB',
    50.815300,
    -0.137000,
    true,
    'permanent',
    NULL,
    '{}',
    0,
    '{train,car}',
    'https://www.visitbrighton.com/',
    'https://visitbrighton.com',
    'GBP',
    0,
    0,
    5,
    16,
    1500,
    1500,
    NULL,
    1000,
    '{}',
    'Seafront is free. Central parking is pricey, so the train often wins.',
    'estimated',
    'editorial',
    'https://www.visitbrighton.com/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'cotswolds-village',
    'A Cotswolds village day',
    'Honey-stone cottages, a river running through and a good tea room.',
    'day_out',
    'destination',
    false,
    'Gloucestershire',
    'United Kingdom',
    'GB',
    51.888000,
    -1.755000,
    true,
    'permanent',
    NULL,
    '{}',
    0,
    '{car}',
    'https://www.cotswolds.com/',
    'https://cotswolds.com',
    'GBP',
    0,
    0,
    NULL,
    NULL,
    700,
    1800,
    NULL,
    NULL,
    '{}',
    'Free to wander. Parking and tea are the costs.',
    'estimated',
    'editorial',
    'https://www.cotswolds.com/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'longleat',
    'Longleat Safari Park',
    'Drive through the safari, then boat rides and the maze.',
    'attraction',
    'place',
    true,
    'Wiltshire',
    'United Kingdom',
    'GB',
    51.186300,
    -2.275700,
    true,
    'permanent',
    NULL,
    '{}',
    0,
    '{car}',
    'https://www.longleat.co.uk/',
    'https://longleat.co.uk',
    'GBP',
    3500,
    2700,
    4,
    16,
    0,
    1400,
    NULL,
    NULL,
    '{}',
    'Ticket prices change with the date. Parking is included.',
    'estimated',
    'editorial',
    'https://www.longleat.co.uk/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'stonehenge',
    'Stonehenge',
    'The stones, the visitor centre and the reconstructed houses.',
    'attraction',
    'place',
    false,
    'Wiltshire',
    'United Kingdom',
    'GB',
    51.178900,
    -1.826200,
    true,
    'permanent',
    NULL,
    '{}',
    0,
    '{car}',
    'https://www.english-heritage.org.uk/visit/places/stonehenge/',
    'https://english-heritage.org.uk/visit/places/stonehenge',
    'GBP',
    2700,
    1600,
    5,
    16,
    0,
    1000,
    NULL,
    NULL,
    '{}',
    'Booking ahead is required. English Heritage members get in free.',
    'estimated',
    'editorial',
    'https://www.english-heritage.org.uk/visit/places/stonehenge/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'warner-studio-tour',
    'Warner Bros. Studio Tour London',
    'The sets, props and costumes from the Harry Potter films.',
    'attraction',
    'place',
    true,
    'Hertfordshire',
    'United Kingdom',
    'GB',
    51.690300,
    -0.417000,
    true,
    'permanent',
    NULL,
    '{}',
    0,
    '{car,train}',
    'https://www.wbstudiotour.co.uk/',
    'https://wbstudiotour.co.uk',
    'GBP',
    5800,
    4900,
    5,
    16,
    0,
    1200,
    NULL,
    3000,
    '{}',
    'Timed tickets sell out. Parking is free. Allow for the shop.',
    'estimated',
    'editorial',
    'https://www.wbstudiotour.co.uk/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'whitby-fish-and-chips',
    'Fish and chips on Whitby harbour',
    'The abbey steps, the harbour and lunch eaten outdoors.',
    'restaurant',
    'place',
    false,
    'North Yorkshire',
    'United Kingdom',
    'GB',
    54.485800,
    -0.620600,
    true,
    'permanent',
    NULL,
    '{}',
    0,
    '{car}',
    'https://www.discoveryorkshirecoast.com/whitby',
    'https://discoveryorkshirecoast.com/whitby',
    'GBP',
    0,
    0,
    NULL,
    NULL,
    900,
    1600,
    NULL,
    500,
    '{}',
    'A meal out is the main cost. Food is counted per person.',
    'estimated',
    'editorial',
    'https://www.discoveryorkshirecoast.com/whitby',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'borough-market',
    'Borough Market food crawl',
    'Cheese, oysters, pastries and street food by the river.',
    'restaurant',
    'place',
    false,
    'London',
    'United Kingdom',
    'GB',
    51.505500,
    -0.091000,
    true,
    'recurring',
    'Open most days. Hours vary, so check before you go.',
    '{}',
    0,
    '{train}',
    'https://boroughmarket.org.uk/',
    'https://boroughmarket.org.uk',
    'GBP',
    0,
    0,
    5,
    16,
    NULL,
    2500,
    NULL,
    800,
    '{}',
    'Entry is free. Plan for a proper lunch and a few treats. Go by train.',
    'estimated',
    'editorial',
    'https://boroughmarket.org.uk/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'newquay-surf-lesson',
    'Surf lesson at Fistral Beach',
    'A beginner lesson, a wetsuit and a lot of falling in. Great fun.',
    'activity',
    'activity',
    false,
    'Cornwall',
    'United Kingdom',
    'GB',
    50.416600,
    -5.100000,
    true,
    'recurring',
    'Lessons run all year. Summer is busiest.',
    '{}',
    1,
    '{car}',
    'https://www.visitcornwall.com/',
    'https://visitcornwall.com',
    'GBP',
    4500,
    3500,
    NULL,
    16,
    1000,
    2000,
    11000,
    NULL,
    '{}',
    'Lesson prices are per person. A night in a family room is included.',
    'estimated',
    'editorial',
    'https://www.visitcornwall.com/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'bath-weekend',
    'A weekend in Bath',
    'The Roman Baths, the Crescent and a long lunch.',
    'weekend_break',
    'destination',
    true,
    'Somerset',
    'United Kingdom',
    'GB',
    51.381100,
    -2.359000,
    true,
    'permanent',
    NULL,
    '{}',
    2,
    '{train,car}',
    'https://www.romanbaths.co.uk/',
    'https://romanbaths.co.uk',
    'GBP',
    2600,
    1700,
    6,
    16,
    2000,
    3500,
    13000,
    NULL,
    '{}',
    'Ticket is for the Roman Baths. Two nights in a double or family room.',
    'estimated',
    'editorial',
    'https://www.romanbaths.co.uk/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'edinburgh-weekend',
    'A weekend in Edinburgh',
    'The castle, the Royal Mile and Arthur’s Seat at sunset.',
    'weekend_break',
    'destination',
    false,
    'Scotland',
    'United Kingdom',
    'GB',
    55.953300,
    -3.188300,
    true,
    'permanent',
    NULL,
    '{}',
    2,
    '{train,car}',
    'https://www.edinburghcastle.scot/',
    'https://edinburghcastle.scot',
    'GBP',
    2100,
    1300,
    5,
    16,
    2500,
    3800,
    15000,
    NULL,
    '{}',
    'Ticket is for the castle. August festival weekends cost much more.',
    'estimated',
    'editorial',
    'https://www.edinburghcastle.scot/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'lake-district-weekend',
    'Windermere and the lakes',
    'A lake cruise, a fell walk and a pub fire.',
    'weekend_break',
    'destination',
    false,
    'Cumbria',
    'United Kingdom',
    'GB',
    54.380000,
    -2.907000,
    true,
    'permanent',
    NULL,
    '{}',
    2,
    '{car}',
    'https://www.lakedistrict.gov.uk/visiting',
    'https://lakedistrict.gov.uk/visiting',
    'GBP',
    1800,
    900,
    5,
    16,
    1200,
    3200,
    12500,
    NULL,
    '{}',
    'Ticket is a lake cruise. Two nights in a family room.',
    'estimated',
    'editorial',
    'https://www.lakedistrict.gov.uk/visiting',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'pembrokeshire-camping',
    'Camping on the Pembrokeshire coast',
    'Coast path walking by day, a pitch near the sea at night.',
    'weekend_break',
    'stay',
    false,
    'Wales',
    'United Kingdom',
    'GB',
    51.882000,
    -5.265000,
    true,
    'recurring',
    'Most sites open spring to autumn.',
    '{4,5,6,7,8,9,10}',
    2,
    '{car}',
    'https://www.visitpembrokeshire.com/',
    'https://visitpembrokeshire.com',
    'GBP',
    0,
    0,
    NULL,
    NULL,
    0,
    1800,
    3500,
    NULL,
    '{}',
    'One pitch per night. Bring your own tent. Kit is not counted.',
    'estimated',
    'editorial',
    'https://www.visitpembrokeshire.com/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'snowdonia-walk',
    'Snowdonia: walk and café',
    'A day on the mountain paths, or the lakeside trails if the cloud is low.',
    'experience',
    'activity',
    false,
    'Wales',
    'United Kingdom',
    'GB',
    53.119000,
    -4.127000,
    true,
    'permanent',
    NULL,
    '{}',
    1,
    '{car}',
    'https://snowdonia.gov.wales/',
    'https://snowdonia.gov.wales',
    'GBP',
    0,
    0,
    NULL,
    NULL,
    1200,
    2000,
    9500,
    NULL,
    '{}',
    'Walking is free. Parking is the main cost. One night nearby.',
    'estimated',
    'editorial',
    'https://snowdonia.gov.wales/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'eden-project',
    'The Eden Project',
    'The rainforest biome, the gardens and the zip wire if you dare.',
    'attraction',
    'place',
    false,
    'Cornwall',
    'United Kingdom',
    'GB',
    50.362400,
    -4.744700,
    true,
    'permanent',
    NULL,
    '{}',
    2,
    '{car}',
    'https://www.edenproject.com/',
    'https://edenproject.com',
    'GBP',
    3700,
    1800,
    5,
    16,
    0,
    2800,
    11500,
    NULL,
    '{}',
    'Tickets are cheaper if booked ahead. Two nights nearby.',
    'estimated',
    'editorial',
    'https://www.edenproject.com/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'cornwall-week',
    'A week in a Cornish cottage',
    'Beaches in the morning, a cottage garden in the evening.',
    'holiday',
    'stay',
    false,
    'Cornwall',
    'United Kingdom',
    'GB',
    50.542000,
    -4.937000,
    true,
    'recurring',
    'Best from late spring to early autumn.',
    '{5,6,7,8,9,10}',
    7,
    '{car}',
    'https://www.visitcornwall.com/',
    'https://visitcornwall.com',
    'GBP',
    1500,
    800,
    5,
    16,
    3000,
    2200,
    14000,
    NULL,
    '{}',
    'A self-catering cottage sleeping the whole group. Ticket is one paid day out.',
    'estimated',
    'editorial',
    'https://www.visitcornwall.com/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'winter-wonderland',
    'Hyde Park Winter Wonderland',
    'A Christmas fair with ice skating, markets and rides.',
    'event',
    'series',
    false,
    'London',
    'United Kingdom',
    'GB',
    51.507300,
    -0.165700,
    true,
    'recurring',
    'Runs every year from late November to early January.',
    '{11,12,1}',
    0,
    '{train}',
    'https://hydeparkwinterwonderland.com/',
    'https://hydeparkwinterwonderland.com',
    'GBP',
    0,
    0,
    5,
    16,
    NULL,
    2500,
    NULL,
    6000,
    '{}',
    'Entry is free. Rides, skating and food are paid for as you go.',
    'estimated',
    'editorial',
    'https://hydeparkwinterwonderland.com/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'edinburgh-fringe',
    'Edinburgh Festival Fringe',
    'Comedy, theatre and street shows across the city.',
    'festival',
    'series',
    false,
    'Scotland',
    'United Kingdom',
    'GB',
    55.950000,
    -3.190000,
    true,
    'recurring',
    'Runs every August.',
    '{8}',
    3,
    '{train,car}',
    'https://www.edfringe.com/',
    'https://edfringe.com',
    'GBP',
    4500,
    3000,
    NULL,
    16,
    3000,
    3800,
    22000,
    NULL,
    '{}',
    'Ticket is a few shows over the stay. August accommodation is much dearer.',
    'estimated',
    'editorial',
    'https://www.edfringe.com/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'notting-hill-carnival',
    'Notting Hill Carnival',
    'Sound systems, floats and food on the streets of west London.',
    'festival',
    'series',
    false,
    'London',
    'United Kingdom',
    'GB',
    51.510000,
    -0.200000,
    true,
    'recurring',
    'Held every year over the August bank holiday weekend.',
    '{8}',
    0,
    '{train}',
    'https://nhcarnival.org/',
    'https://nhcarnival.org',
    'GBP',
    0,
    0,
    5,
    16,
    NULL,
    2000,
    NULL,
    2000,
    '{}',
    'Free to attend. Go by train, as roads close.',
    'estimated',
    'editorial',
    'https://nhcarnival.org/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'fratton-park-match',
    'A match day at Fratton Park',
    'A lower-league football match with a proper atmosphere.',
    'sport',
    'venue',
    false,
    'Hampshire',
    'United Kingdom',
    'GB',
    50.796300,
    -1.063800,
    true,
    'recurring',
    'Home matches run from August to May. Fixtures vary.',
    '{8,9,10,11,12,1,2,3,4,5}',
    0,
    '{car,train}',
    'https://www.portsmouthfc.co.uk/',
    'https://portsmouthfc.co.uk',
    'GBP',
    3200,
    1200,
    NULL,
    17,
    800,
    1400,
    NULL,
    NULL,
    '{}',
    'Ticket prices vary by match. This is a typical figure only.',
    'estimated',
    'editorial',
    'https://www.portsmouthfc.co.uk/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'o2-concert',
    'A concert at the O2',
    'Big arena shows. Dates depend on the tour.',
    'concert',
    'venue',
    false,
    'London',
    'United Kingdom',
    'GB',
    51.503000,
    0.003200,
    true,
    'recurring',
    'Dates depend on the act. Check the venue.',
    '{}',
    0,
    '{train}',
    'https://www.theo2.co.uk/',
    'https://theo2.co.uk',
    'GBP',
    NULL,
    NULL,
    5,
    16,
    NULL,
    2500,
    NULL,
    NULL,
    '{}',
    'The ticket price depends on the act. Add it yourself to see a full cost.',
    'unknown',
    'editorial',
    'https://www.theo2.co.uk/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  ),
  (
    'disneyland-paris',
    'Disneyland Paris',
    'Three nights near the park. Crossing the Channel is the big unknown.',
    'holiday',
    'place',
    false,
    'France',
    'France',
    'FR',
    48.872200,
    2.775800,
    false,
    'permanent',
    NULL,
    '{}',
    3,
    '{car}',
    'https://www.disneylandparis.com/en-gb/',
    'https://disneylandparis.com/en-gb',
    'GBP',
    7500,
    6800,
    3,
    12,
    3000,
    4500,
    18000,
    NULL,
    '{"Channel crossing"}',
    'The Channel crossing and the French road distance are not priced yet. Add them to see a full cost.',
    'estimated',
    'editorial',
    'https://www.disneylandparis.com/en-gb/',
    'published',
    'catalogue_seed',
    'FIBI editorial starter guide'
  )
ON CONFLICT (slug) DO NOTHING;

-- Record editorial_catalogue external IDs so deduplication and lookups stay deterministic.
INSERT INTO public.experience_external_ids (experience_id, provider, external_id, external_url)
SELECT e.id, 'editorial_catalogue', e.slug, e.official_url
FROM public.experiences e
WHERE e.origin_source = 'catalogue_seed'
ON CONFLICT (provider, external_id) WHERE occurrence_id IS NULL DO NOTHING;

-- Safely link existing Discover saves (exact Web URL + exact title match) without altering personal fields.
UPDATE public.saved_items si
SET
  experience_id = e.id,
  experience_match_status = 'linked'
FROM public.experiences e
WHERE si.experience_id IS NULL
  AND si.platform = 'Web'
  AND si.url = e.official_url
  AND si.title = e.name
  AND e.origin_source = 'catalogue_seed'
  AND e.schedule_type <> 'fixed';
-- END 066_seed_catalogue_experiences.sql

-- BEGIN 067_experience_matching_queue.sql
-- Experience matching & duplicate review queue.
-- Uncertain canonical matches are queued here for manual admin review and never auto-merged.
-- Private user saved_items are NOT stored in this shared queue.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'experiences_name_trgm_idx'
  ) THEN
    CREATE INDEX experiences_name_trgm_idx
      ON public.experiences USING gin (name gin_trgm_ops);
  END IF;
EXCEPTION
  WHEN undefined_object THEN
    -- pg_trgm installed in extensions schema on hosted Supabase
    CREATE INDEX IF NOT EXISTS experiences_name_trgm_idx
      ON public.experiences USING gin (name extensions.gin_trgm_ops);
END $$;

CREATE TABLE IF NOT EXISTS public.experience_match_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type text NOT NULL,
  source_experience_id uuid REFERENCES public.experiences(id) ON DELETE CASCADE,
  submission_id uuid,
  candidate_experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  candidate_occurrence_id uuid REFERENCES public.experience_occurrences(id) ON DELETE SET NULL,
  confidence_score numeric(4, 3) NOT NULL,
  suggested_relation text NOT NULL DEFAULT 'duplicate',
  match_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  resolution_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT experience_match_candidates_source_type_check CHECK (
    source_type IN ('experience', 'submission', 'admin_import')
  ),
  CONSTRAINT experience_match_candidates_score_range CHECK (
    confidence_score >= 0 AND confidence_score <= 1
  ),
  CONSTRAINT experience_match_candidates_relation_check CHECK (
    suggested_relation IN ('duplicate', 'event_at_venue', 'occurrence_of_experience', 'uncertain')
  ),
  CONSTRAINT experience_match_candidates_status_check CHECK (
    status IN ('pending', 'confirmed_same', 'linked_event_at_venue', 'distinct_keep_both', 'dismissed')
  ),
  CONSTRAINT experience_match_candidates_not_self CHECK (
    source_experience_id IS NULL OR source_experience_id <> candidate_experience_id
  )
);

CREATE INDEX IF NOT EXISTS experience_match_candidates_status_idx
  ON public.experience_match_candidates (status, confidence_score DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS experience_match_candidates_source_exp_idx
  ON public.experience_match_candidates (source_experience_id)
  WHERE source_experience_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_match_candidates_submission_idx
  ON public.experience_match_candidates (submission_id)
  WHERE submission_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_match_candidates_candidate_exp_idx
  ON public.experience_match_candidates (candidate_experience_id);

CREATE INDEX IF NOT EXISTS experience_match_candidates_candidate_occ_idx
  ON public.experience_match_candidates (candidate_occurrence_id)
  WHERE candidate_occurrence_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_match_candidates_reviewed_by_idx
  ON public.experience_match_candidates (reviewed_by)
  WHERE reviewed_by IS NOT NULL;

DROP TRIGGER IF EXISTS experience_match_candidates_set_updated_at ON public.experience_match_candidates;
CREATE TRIGGER experience_match_candidates_set_updated_at
  BEFORE UPDATE ON public.experience_match_candidates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.experience_match_candidates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS experience_match_candidates_admin_all ON public.experience_match_candidates;
CREATE POLICY experience_match_candidates_admin_all
  ON public.experience_match_candidates
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

REVOKE ALL ON TABLE public.experience_match_candidates FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.experience_match_candidates TO service_role;
-- END 067_experience_matching_queue.sql

-- BEGIN 068_community_submissions_and_collections.sql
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
-- END 068_community_submissions_and_collections.sql

