-- Accommodation catalogue: Places to stay category + stay metadata on experiences.
-- Rates stay on stay_per_night_pence (never admission ticket fields).

ALTER TABLE public.experiences
  DROP CONSTRAINT IF EXISTS experiences_category_check;

ALTER TABLE public.experiences
  ADD CONSTRAINT experiences_category_check CHECK (
    category IN (
      'day_out', 'attraction', 'restaurant', 'activity', 'event',
      'festival', 'concert', 'sport', 'weekend_break', 'holiday', 'experience',
      'places_to_stay'
    )
  );

ALTER TABLE public.experience_submissions
  DROP CONSTRAINT IF EXISTS experience_submissions_category_check;

ALTER TABLE public.experience_submissions
  ADD CONSTRAINT experience_submissions_category_check CHECK (
    category IN (
      'day_out', 'attraction', 'restaurant', 'activity', 'event',
      'festival', 'concert', 'sport', 'weekend_break', 'holiday', 'experience',
      'places_to_stay'
    )
  );

ALTER TABLE public.experiences
  ADD COLUMN IF NOT EXISTS accommodation_type text,
  ADD COLUMN IF NOT EXISTS facilities text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS family_friendly boolean,
  ADD COLUMN IF NOT EXISTS adults_only boolean,
  ADD COLUMN IF NOT EXISTS pets_allowed boolean,
  ADD COLUMN IF NOT EXISTS max_occupancy smallint,
  ADD COLUMN IF NOT EXISTS min_nights smallint,
  ADD COLUMN IF NOT EXISTS seasonal_availability text,
  ADD COLUMN IF NOT EXISTS breakfast_included boolean,
  ADD COLUMN IF NOT EXISTS breakfast_note text,
  ADD COLUMN IF NOT EXISTS additional_fees text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS accessibility_note text,
  ADD COLUMN IF NOT EXISTS rate_basis text,
  ADD COLUMN IF NOT EXISTS rate_source_url text,
  ADD COLUMN IF NOT EXISTS rate_checked_on date,
  ADD COLUMN IF NOT EXISTS source_verification text,
  ADD COLUMN IF NOT EXISTS image_permission_status text,
  ADD COLUMN IF NOT EXISTS booking_checks text;

ALTER TABLE public.experiences
  DROP CONSTRAINT IF EXISTS experiences_max_occupancy_check;

ALTER TABLE public.experiences
  ADD CONSTRAINT experiences_max_occupancy_check CHECK (
    max_occupancy IS NULL OR (max_occupancy >= 1 AND max_occupancy <= 100)
  );

ALTER TABLE public.experiences
  DROP CONSTRAINT IF EXISTS experiences_min_nights_check;

ALTER TABLE public.experiences
  ADD CONSTRAINT experiences_min_nights_check CHECK (
    min_nights IS NULL OR (min_nights >= 1 AND min_nights <= 60)
  );

CREATE INDEX IF NOT EXISTS experiences_places_to_stay_idx
  ON public.experiences (category, status)
  WHERE category = 'places_to_stay';

CREATE INDEX IF NOT EXISTS experiences_stay_type_idx
  ON public.experiences (experience_type, status)
  WHERE experience_type = 'stay';
