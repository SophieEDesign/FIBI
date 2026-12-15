-- HubSpot workspace: marketing_opt_in on people list + modules_json for email builder.

-- Campaign / template module JSON (compiled to html_content on save)
ALTER TABLE public.email_templates
  ADD COLUMN IF NOT EXISTS modules_json jsonb;

ALTER TABLE public.email_campaigns
  ADD COLUMN IF NOT EXISTS modules_json jsonb;

COMMENT ON COLUMN public.email_templates.modules_json IS
  'Structured email modules for the drag-drop builder. html_content remains the send source.';
COMMENT ON COLUMN public.email_campaigns.modules_json IS
  'Campaign-owned module snapshot. Compiled into html_content when saving.';

-- Replace people RPCs (new arg + marketing_opt_in in result set)
DROP FUNCTION IF EXISTS public.list_admin_people(text, text, integer, integer);
DROP FUNCTION IF EXISTS public.list_admin_people(text, text, integer, integer, boolean);
DROP FUNCTION IF EXISTS public.count_admin_people(text, text);
DROP FUNCTION IF EXISTS public.count_admin_people(text, text, boolean);

CREATE OR REPLACE FUNCTION public.list_admin_people(
  p_q text DEFAULT NULL,
  p_state text DEFAULT NULL,
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0,
  p_marketing_opt_in boolean DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  email text,
  email_confirmed_at timestamptz,
  created_at timestamptz,
  last_login_at timestamptz,
  first_place_added_at timestamptz,
  first_trip_created_at timestamptz,
  last_activity_at timestamptz,
  places_count int,
  trips_count int,
  welcome_email_sent boolean,
  onboarding_nudge_sent boolean,
  state text,
  marketing_opt_in boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH base AS (
    SELECT
      u.id,
      u.email::text AS email,
      COALESCE(p.email_verified_at, u.email_confirmed_at) AS email_confirmed_at,
      u.created_at,
      u.last_sign_in_at AS last_login_at,
      a.first_place_at AS first_place_added_at,
      a.first_trip_at AS first_trip_created_at,
      (
        SELECT MAX(v)
        FROM (VALUES
          (u.last_sign_in_at),
          (a.last_place_at),
          (a.last_trip_at)
        ) AS t(v)
      ) AS last_activity_at,
      COALESCE(a.places_count, 0)::int AS places_count,
      COALESCE(a.trips_count, 0)::int AS trips_count,
      COALESCE(p.welcome_email_sent, false) AS welcome_email_sent,
      COALESCE(p.onboarding_nudge_sent, false) AS onboarding_nudge_sent,
      COALESCE(p.marketing_opt_in, false) AS marketing_opt_in
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    LEFT JOIN public.admin_activation_stats a ON a.user_id = u.id
  ),
  with_state AS (
    SELECT
      b.*,
      public.admin_person_state(b.email_confirmed_at, b.places_count, b.last_login_at) AS state
    FROM base b
  )
  SELECT
    w.id,
    w.email,
    w.email_confirmed_at,
    w.created_at,
    w.last_login_at,
    w.first_place_added_at,
    w.first_trip_created_at,
    w.last_activity_at,
    w.places_count,
    w.trips_count,
    w.welcome_email_sent,
    w.onboarding_nudge_sent,
    w.state,
    w.marketing_opt_in
  FROM with_state w
  WHERE
    (p_q IS NULL OR p_q = '' OR w.email ILIKE '%' || p_q || '%')
    AND (p_state IS NULL OR p_state = '' OR w.state = p_state)
    AND (p_marketing_opt_in IS NULL OR w.marketing_opt_in = p_marketing_opt_in)
  ORDER BY w.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200))
  OFFSET GREATEST(0, COALESCE(p_offset, 0));
$$;

CREATE OR REPLACE FUNCTION public.count_admin_people(
  p_q text DEFAULT NULL,
  p_state text DEFAULT NULL,
  p_marketing_opt_in boolean DEFAULT NULL
)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH base AS (
    SELECT
      u.id,
      u.email::text AS email,
      COALESCE(p.email_verified_at, u.email_confirmed_at) AS email_confirmed_at,
      u.last_sign_in_at AS last_login_at,
      COALESCE(a.places_count, 0)::int AS places_count,
      COALESCE(p.marketing_opt_in, false) AS marketing_opt_in
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    LEFT JOIN public.admin_activation_stats a ON a.user_id = u.id
  ),
  with_state AS (
    SELECT
      b.*,
      public.admin_person_state(b.email_confirmed_at, b.places_count, b.last_login_at) AS state
    FROM base b
  )
  SELECT COUNT(*)::bigint
  FROM with_state w
  WHERE
    (p_q IS NULL OR p_q = '' OR w.email ILIKE '%' || p_q || '%')
    AND (p_state IS NULL OR p_state = '' OR w.state = p_state)
    AND (p_marketing_opt_in IS NULL OR w.marketing_opt_in = p_marketing_opt_in);
$$;

REVOKE EXECUTE ON FUNCTION public.list_admin_people(text, text, integer, integer, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.count_admin_people(text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_admin_people(text, text, integer, integer, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.count_admin_people(text, text, boolean) TO service_role;
