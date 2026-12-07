-- Restore EXECUTE on RLS helper functions revoked by 069/070.
-- Policies on itineraries/saved_items still call these as the invoking role.
GRANT EXECUTE ON FUNCTION public.user_can_access_itinerary(uuid, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.itinerary_has_active_share(uuid) TO anon, authenticated;
