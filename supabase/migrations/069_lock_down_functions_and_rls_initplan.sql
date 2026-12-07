-- 069: Security + performance tidy-up from the Supabase advisor check.
--
-- 1. Admin-only and internal functions must not be callable from the public API.
--    The app calls the admin functions with the service-role client only, and
--    trigger functions do not need EXECUTE to fire.
-- 2. Pin search_path on admin_person_state (the only remaining mutable one).
-- 3. Wrap auth.uid() in (select ...) inside RLS policies so Postgres evaluates it
--    once per query instead of once per row.

-- 1. Revoke public access ----------------------------------------------------

REVOKE EXECUTE ON FUNCTION public.list_admin_people(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.count_admin_people(text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_admin_user_overview_by_id(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_admin_user_overview_founding_eligible() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_example_trip_for_user(uuid) FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_owner_only_publish() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_itinerary_owner_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_profiles_role_change() FROM PUBLIC, anon, authenticated;

-- Used only inside RLS policies; not meant as public RPCs.
REVOKE EXECUTE ON FUNCTION public.itinerary_has_active_share(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.user_can_access_itinerary(uuid, uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.list_admin_people(text, text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.count_admin_people(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_user_overview_by_id(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_user_overview_founding_eligible() TO service_role;
GRANT EXECUTE ON FUNCTION public.seed_example_trip_for_user(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.itinerary_has_active_share(uuid) TO postgres, service_role;
GRANT EXECUTE ON FUNCTION public.user_can_access_itinerary(uuid, uuid) TO postgres, service_role;

-- 2. Fixed search_path -------------------------------------------------------

ALTER FUNCTION public.admin_person_state(timestamptz, integer, timestamptz) SET search_path = '';

-- 3. RLS initplan: (select auth.uid()) ---------------------------------------

DO $$
DECLARE
  pol record;
  new_using text;
  new_check text;
  stmt text;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname, qual, with_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        (
          coalesce(qual, '') LIKE '%auth.uid()%'
          AND coalesce(qual, '') NOT LIKE '%(select auth.uid())%'
          AND coalesce(qual, '') NOT LIKE '%( SELECT auth.uid()%'
        )
        OR (
          coalesce(with_check, '') LIKE '%auth.uid()%'
          AND coalesce(with_check, '') NOT LIKE '%(select auth.uid())%'
          AND coalesce(with_check, '') NOT LIKE '%( SELECT auth.uid()%'
        )
      )
  LOOP
    new_using := replace(pol.qual, 'auth.uid()', '(select auth.uid())');
    new_check := replace(pol.with_check, 'auth.uid()', '(select auth.uid())');

    stmt := format('ALTER POLICY %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
    IF pol.qual IS NOT NULL THEN
      stmt := stmt || ' USING (' || new_using || ')';
    END IF;
    IF pol.with_check IS NOT NULL THEN
      stmt := stmt || ' WITH CHECK (' || new_check || ')';
    END IF;

    EXECUTE stmt;
  END LOOP;
END
$$;
