-- Starter plan for new users: "A little time for yourself"
-- Mix of spa, festival, garden and carnival so the first plan shows variety.
-- Links to published experiences when those slugs exist.

CREATE OR REPLACE FUNCTION public.insert_example_plan_places(p_user_id uuid, p_itinerary_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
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
    is_example,
    experience_id,
    experience_match_status,
    status
  )
  SELECT
    p_user_id,
    v.url,
    'Web',
    v.title,
    v.description,
    v.thumbnail_url,
    v.notes,
    v.location_country,
    v.location_city,
    v.place_name,
    v.latitude,
    v.longitude,
    v.formatted_address,
    v.category,
    false,
    false,
    false,
    p_itinerary_id,
    v.trip_position,
    'resolved',
    true,
    e.id,
    CASE WHEN e.id IS NOT NULL THEN 'linked' ELSE NULL END,
    'saved'
  FROM (
    VALUES
      (
        1,
        'thermae-bath-spa',
        'https://www.thermaebathspa.com/',
        'Thermae Bath Spa',
        'Rooftop thermal pools looking out over Bath. Book ahead for a quieter slot.',
        'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=800&q=80',
        'An example spa save — delete anytime.',
        'United Kingdom',
        'Bath',
        'Thermae Bath Spa',
        51.3809::double precision,
        -2.3595::double precision,
        'The Hetling Spring, Hot Bath St, Bath BA1 1SJ, United Kingdom',
        'Activity'
      ),
      (
        2,
        'edinburgh-fringe',
        'https://www.edfringe.com/',
        'Edinburgh Festival Fringe',
        'Comedy, theatre and street shows across the city every August.',
        'https://images.unsplash.com/photo-1506377247377-2a5b3b417ebb?w=800&q=80',
        'An example festival save — delete anytime.',
        'United Kingdom',
        'Edinburgh',
        'Edinburgh Festival Fringe',
        55.9500::double precision,
        -3.1900::double precision,
        'Edinburgh, Scotland, United Kingdom',
        'Activity'
      ),
      (
        3,
        'eden-project',
        'https://www.edenproject.com/',
        'The Eden Project',
        'Rainforest and Mediterranean biomes in a quiet corner of Cornwall.',
        'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?w=800&q=80',
        'An example garden day — delete anytime.',
        'United Kingdom',
        'Bodelva',
        'The Eden Project',
        50.3624::double precision,
        -4.7447::double precision,
        'Bodelva, Cornwall PL24 2SG, United Kingdom',
        'Nature'
      ),
      (
        4,
        'notting-hill-carnival',
        'https://nhcarnival.org/',
        'Notting Hill Carnival',
        'Sound systems, floats and food on the streets of west London.',
        'https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3?w=800&q=80',
        'An example carnival save — delete anytime.',
        'United Kingdom',
        'London',
        'Notting Hill Carnival',
        51.5100::double precision,
        -0.2000::double precision,
        'Notting Hill, London, United Kingdom',
        'Activity'
      )
  ) AS v(
    trip_position,
    slug,
    url,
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
    category
  )
  LEFT JOIN public.experiences e
    ON e.slug = v.slug
   AND e.status = 'published';
END;
$$;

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
    'A little time for yourself',
    'A spa day, a festival, a garden walk — just to show how a plan looks. Delete anytime.',
    'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=1200&q=80',
    true
  )
  RETURNING id INTO v_itinerary_id;

  PERFORM public.insert_example_plan_places(p_user_id, v_itinerary_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.insert_example_plan_places(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.insert_example_plan_places(uuid, uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.seed_example_trip_for_user(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_example_trip_for_user(uuid) TO service_role;

-- Refresh the old Lisbon starter for accounts that still have it.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT i.id, i.user_id
    FROM public.itineraries i
    WHERE i.is_example = true
      AND i.name = 'Example trip · Lisbon'
  LOOP
    DELETE FROM public.saved_items
    WHERE itinerary_id = r.id
      AND is_example = true;

    UPDATE public.itineraries
    SET
      name = 'A little time for yourself',
      notes = 'A spa day, a festival, a garden walk — just to show how a plan looks. Delete anytime.',
      cover_image_url = 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=1200&q=80'
    WHERE id = r.id;

    PERFORM public.insert_example_plan_places(r.user_id, r.id);
  END LOOP;
END;
$$;

-- Empty accounts that somehow missed a starter plan.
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
