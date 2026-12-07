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
