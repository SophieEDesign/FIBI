-- Reject trips whose end date is before their start date.
-- NOT VALID leaves existing rows alone; new and updated rows are checked.
ALTER TABLE public.itineraries
  DROP CONSTRAINT IF EXISTS itineraries_date_order_check;

ALTER TABLE public.itineraries
  ADD CONSTRAINT itineraries_date_order_check
  CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
  NOT VALID;

-- Remember that someone dismissed "How FIBI works" across devices.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS welcome_howto_dismissed_at timestamptz;
