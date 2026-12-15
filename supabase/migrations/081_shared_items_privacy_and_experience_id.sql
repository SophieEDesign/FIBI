-- Shared itinerary items: stop exposing personal notes; include canonical experience_id
-- so copy-to-account can retain directory links without copying cost scenarios.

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
      si.latitude,
      si.longitude,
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
