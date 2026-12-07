-- 070: Finish locking functions that should not be public RPCs.
-- Applied after 069 on the live project; kept as its own file so remote
-- migration history matches the repo.

REVOKE EXECUTE ON FUNCTION public.seed_example_trip_for_user(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_example_trip_for_user(uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.itinerary_has_active_share(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.user_can_access_itinerary(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.itinerary_has_active_share(uuid) TO postgres, service_role;
GRANT EXECUTE ON FUNCTION public.user_can_access_itinerary(uuid, uuid) TO postgres, service_role;
