-- Surface event dates on public board cards.
-- Keep the existing published-experience join so unpublished catalogue rows
-- still stay off the public experience_slug field.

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
  experience_slug TEXT,
  event_start_date DATE,
  event_end_date DATE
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
    e.slug AS experience_slug,
    COALESCE(si.event_start_date, linked.start_date) AS event_start_date,
    COALESCE(si.event_end_date, linked.end_date) AS event_end_date
  FROM public.saved_items si
  LEFT JOIN public.experiences e
    ON e.id = si.experience_id
    AND e.status = 'published'
  LEFT JOIN public.experiences linked
    ON linked.id = si.experience_id
  WHERE si.itinerary_id = board_id
  ORDER BY si.trip_position ASC NULLS LAST, si.created_at ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_published_board_items(TEXT) TO anon, authenticated;
