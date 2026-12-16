-- Content readiness: official URL checks, date verification, admin override for unreachable URLs.

ALTER TABLE public.experiences
  ADD COLUMN IF NOT EXISTS official_url_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS official_url_check_status text,
  ADD COLUMN IF NOT EXISTS official_url_check_http_status integer,
  ADD COLUMN IF NOT EXISTS official_url_override boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS dates_verified_at timestamptz;

ALTER TABLE public.experiences
  DROP CONSTRAINT IF EXISTS experiences_official_url_check_status_check;

ALTER TABLE public.experiences
  ADD CONSTRAINT experiences_official_url_check_status_check CHECK (
    official_url_check_status IS NULL
    OR official_url_check_status IN ('ok', 'unreachable', 'blocked', 'invalid')
  );

COMMENT ON COLUMN public.experiences.official_url_override IS
  'Admin override: allow publish when official URL check failed or URL is absent after review.';
COMMENT ON COLUMN public.experiences.dates_verified_at IS
  'When an admin verified start/end or occurrence dates for dated/event experiences.';
