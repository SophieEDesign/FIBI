-- Experience schedule: when something happens.
-- Additive only. Nothing is dropped, renamed or backfilled. Existing rows stay valid with NULLs.
-- Share RPC column lists are unchanged, so nothing here appears on shared trips or boards.
--
-- schedule_type:
--   fixed     happens on set dates (a concert, a match, a festival weekend)
--   recurring happens regularly (a weekly market, an annual fair). recurrence_note says how.
--   permanent is there any day it is open (a beach, a museum)
-- NULL means nobody has said.

ALTER TABLE public.saved_items
  ADD COLUMN IF NOT EXISTS schedule_type text,
  ADD COLUMN IF NOT EXISTS event_start_date date,
  ADD COLUMN IF NOT EXISTS event_end_date date,
  ADD COLUMN IF NOT EXISTS recurrence_note text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_items_schedule_type_check'
  ) THEN
    ALTER TABLE public.saved_items
      ADD CONSTRAINT saved_items_schedule_type_check
      CHECK (schedule_type IS NULL OR schedule_type IN ('fixed', 'recurring', 'permanent'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_items_event_dates_check'
  ) THEN
    ALTER TABLE public.saved_items
      ADD CONSTRAINT saved_items_event_dates_check
      CHECK (
        event_end_date IS NULL
        OR event_start_date IS NULL
        OR event_end_date >= event_start_date
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'saved_items_recurrence_note_len'
  ) THEN
    ALTER TABLE public.saved_items
      ADD CONSTRAINT saved_items_recurrence_note_len
      CHECK (recurrence_note IS NULL OR char_length(recurrence_note) <= 200);
  END IF;
END $$;

COMMENT ON COLUMN public.saved_items.schedule_type IS
  'fixed, recurring or permanent. NULL when not set.';
COMMENT ON COLUMN public.saved_items.event_start_date IS
  'First day of a fixed-date experience.';
COMMENT ON COLUMN public.saved_items.recurrence_note IS
  'Plain words, such as "Every Saturday" or "Late August each year". Max 200 characters.';
