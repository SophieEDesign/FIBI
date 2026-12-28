-- Admin People quick views and tag filtering (service_role only).
-- list_admin_people and count_admin_people from 080 are left unchanged.

-- One shared base so the list and the counts always agree.
CREATE OR REPLACE FUNCTION public.admin_people_base(
  p_q text DEFAULT NULL,
  p_state text DEFAULT NULL,
  p_marketing_opt_in boolean DEFAULT NULL,
  p_tag text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  email text,
  full_name text,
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
  marketing_opt_in boolean,
  marketing_opt_in_at timestamptz,
  marketing_opt_in_source text,
  email_suppressed boolean,
  signup_utm_source text,
  tags text[],
  views text[]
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
      lower(trim(u.email::text)) AS email_key,
      COALESCE(NULLIF(TRIM(p.full_name), ''), NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
               NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''))::text AS full_name,
      COALESCE(p.email_verified_at, u.email_confirmed_at) AS email_confirmed_at,
      u.created_at,
      u.last_sign_in_at AS last_login_at,
      a.first_place_at AS first_place_added_at,
      a.first_trip_at AS first_trip_created_at,
      GREATEST(u.last_sign_in_at, a.last_place_at, a.last_trip_at) AS last_activity_at,
      COALESCE(a.places_count, 0)::int AS places_count,
      COALESCE(a.trips_count, 0)::int AS trips_count,
      COALESCE(p.welcome_email_sent, false) AS welcome_email_sent,
      COALESCE(p.onboarding_nudge_sent, false) AS onboarding_nudge_sent,
      COALESCE(p.marketing_opt_in, false) AS marketing_opt_in,
      p.marketing_opt_in_at,
      p.marketing_opt_in_source,
      p.signup_utm_source
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    LEFT JOIN public.admin_activation_stats a ON a.user_id = u.id
    WHERE
      (p_q IS NULL OR p_q = '' OR u.email::text ILIKE '%' || p_q || '%')
      AND (p_marketing_opt_in IS NULL OR COALESCE(p.marketing_opt_in, false) = p_marketing_opt_in)
  ),
  enriched AS (
    SELECT
      b.*,
      public.admin_person_state(b.email_confirmed_at, b.places_count, b.last_login_at) AS state,
      EXISTS (SELECT 1 FROM public.email_opt_outs o WHERE o.email = b.email_key) AS email_suppressed,
      COALESCE((
        SELECT array_agg(DISTINCT t.tag ORDER BY t.tag)
        FROM public.admin_person_tags t
        WHERE t.user_id = b.id OR (t.user_id IS NULL AND t.email = b.email_key)
      ), ARRAY[]::text[]) AS tags,
      EXISTS (
        SELECT 1 FROM public.board_claim_requests c
        WHERE c.status = 'approved' AND lower(trim(c.claimant_email)) = b.email_key
      ) AS has_claim
    FROM base b
  )
  SELECT
    e.id,
    e.email,
    e.full_name,
    e.email_confirmed_at,
    e.created_at,
    e.last_login_at,
    e.first_place_added_at,
    e.first_trip_created_at,
    e.last_activity_at,
    e.places_count,
    e.trips_count,
    e.welcome_email_sent,
    e.onboarding_nudge_sent,
    e.state,
    e.marketing_opt_in,
    e.marketing_opt_in_at,
    e.marketing_opt_in_source,
    e.email_suppressed,
    e.signup_utm_source,
    e.tags,
    array_remove(ARRAY[
      'all',
      CASE WHEN e.state = 'awaiting_confirmation' THEN 'unconfirmed' END,
      CASE WHEN e.state = 'confirmed_no_save' THEN 'confirmed_no_save' END,
      CASE WHEN e.last_activity_at >= now() - interval '7 days' THEN 'active_7d' END,
      CASE WHEN e.places_count >= 10 OR e.trips_count >= 3 THEN 'power_users' END,
      CASE WHEN e.state = 'dormant' THEN 'dormant' END,
      CASE WHEN 'creator' = ANY (e.tags) OR e.has_claim THEN 'creators' END,
      CASE WHEN e.marketing_opt_in THEN 'opted_in' ELSE 'not_opted_in' END,
      CASE WHEN e.marketing_opt_in AND e.marketing_opt_in_at IS NULL THEN 'consent_unrecorded' END
    ], NULL) AS views
  FROM enriched e
  WHERE
    (p_state IS NULL OR p_state = '' OR e.state = p_state)
    AND (p_tag IS NULL OR p_tag = '' OR p_tag = ANY (e.tags));
$$;

CREATE OR REPLACE FUNCTION public.list_admin_people_view(
  p_q text DEFAULT NULL,
  p_state text DEFAULT NULL,
  p_limit int DEFAULT 50,
  p_offset int DEFAULT 0,
  p_marketing_opt_in boolean DEFAULT NULL,
  p_view text DEFAULT NULL,
  p_tag text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  email text,
  full_name text,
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
  marketing_opt_in boolean,
  marketing_opt_in_at timestamptz,
  marketing_opt_in_source text,
  email_suppressed boolean,
  signup_utm_source text,
  tags text[],
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    b.id, b.email, b.full_name, b.email_confirmed_at, b.created_at, b.last_login_at,
    b.first_place_added_at, b.first_trip_created_at, b.last_activity_at,
    b.places_count, b.trips_count, b.welcome_email_sent, b.onboarding_nudge_sent,
    b.state, b.marketing_opt_in, b.marketing_opt_in_at, b.marketing_opt_in_source,
    b.email_suppressed, b.signup_utm_source, b.tags,
    COUNT(*) OVER () AS total_count
  FROM public.admin_people_base(p_q, p_state, p_marketing_opt_in, p_tag) b
  WHERE p_view IS NULL OR p_view = '' OR p_view = ANY (b.views)
  ORDER BY b.created_at DESC, b.id
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 1000))
  OFFSET GREATEST(0, COALESCE(p_offset, 0));
$$;

CREATE OR REPLACE FUNCTION public.count_admin_people_views(
  p_q text DEFAULT NULL,
  p_state text DEFAULT NULL,
  p_marketing_opt_in boolean DEFAULT NULL,
  p_tag text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'counts', COALESCE((
      SELECT jsonb_object_agg(v.view, v.total)
      FROM (
        SELECT view, COUNT(*) AS total
        FROM public.admin_people_base(p_q, p_state, p_marketing_opt_in, p_tag) b,
          unnest(b.views) AS view
        GROUP BY view
      ) v
    ), '{}'::jsonb),
    'tags', COALESCE((
      SELECT jsonb_agg(t.tag ORDER BY t.tag)
      FROM (SELECT DISTINCT tag FROM public.admin_person_tags) t
    ), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.admin_people_base(text, text, boolean, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_admin_people_view(text, text, integer, integer, boolean, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.count_admin_people_views(text, text, boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_people_base(text, text, boolean, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.list_admin_people_view(text, text, integer, integer, boolean, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.count_admin_people_views(text, text, boolean, text) TO service_role;
