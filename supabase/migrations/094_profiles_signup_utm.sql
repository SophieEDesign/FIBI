-- First-touch channel attribution for sign-ups (utm_source, utm_medium, utm_campaign).
-- Written once per profile by the server; signup_utm_at marks that it has been recorded.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS signup_utm_source TEXT,
  ADD COLUMN IF NOT EXISTS signup_utm_medium TEXT,
  ADD COLUMN IF NOT EXISTS signup_utm_campaign TEXT,
  ADD COLUMN IF NOT EXISTS signup_utm_at TIMESTAMPTZ;
