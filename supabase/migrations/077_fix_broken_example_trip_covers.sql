-- Replace dead Unsplash cover URLs on example / seeded trips, and refresh the seed function.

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
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&q=80',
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

-- Fix existing rows that still point at the dead Unsplash IDs.
UPDATE public.itineraries
SET cover_image_url = 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&q=80'
WHERE cover_image_url LIKE '%photo-1555881403-64995e2242e5%'
   OR cover_image_url LIKE '%photo-1555881403-64995e224d84%';

-- Truncated / incomplete storage URLs cannot load — clear so place images can show.
UPDATE public.itineraries
SET cover_image_url = NULL
WHERE cover_image_url LIKE '%/trip-'
   OR cover_image_url LIKE '%/trip-covers/%.'
   OR right(cover_image_url, 1) = '-';
