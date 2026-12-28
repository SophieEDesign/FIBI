-- Taste picks for the For you page. The default means no choices yet.
-- Covered by the existing profiles policies (users read and update their own row).

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS taste_preferences jsonb NOT NULL DEFAULT '{"chips":[]}'::jsonb,
  ADD COLUMN IF NOT EXISTS taste_preferences_updated_at timestamptz;
