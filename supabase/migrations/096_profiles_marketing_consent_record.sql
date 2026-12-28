-- Record when and where each person gave marketing consent, from now on.
-- Existing accounts are left empty on purpose. marketing_opt_in is not changed.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS marketing_opt_in_at timestamptz,
  ADD COLUMN IF NOT EXISTS marketing_opt_in_source text;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_marketing_opt_in_source_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_marketing_opt_in_source_check
  CHECK (
    marketing_opt_in_source IS NULL
    OR marketing_opt_in_source IN ('signup', 'prompt', 'preferences', 'admin_recorded')
  );

COMMENT ON COLUMN public.profiles.marketing_opt_in_at IS
  'When marketing consent was recorded. Empty for accounts opted in before consent was recorded.';
COMMENT ON COLUMN public.profiles.marketing_opt_in_source IS
  'Where marketing consent was given: signup, prompt, preferences or admin_recorded.';

CREATE INDEX IF NOT EXISTS idx_profiles_consent_unrecorded
  ON public.profiles (id)
  WHERE marketing_opt_in = true AND marketing_opt_in_at IS NULL;

-- Only the server may write the consent record. SECURITY INVOKER so current_user is the caller.
CREATE OR REPLACE FUNCTION public.protect_profiles_consent_record()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.marketing_opt_in_at IS NOT NULL OR NEW.marketing_opt_in_source IS NOT NULL THEN
        RAISE EXCEPTION 'Consent record can only be set by the server' USING ERRCODE = 'insufficient_privilege';
      END IF;
    ELSIF OLD.marketing_opt_in_at IS DISTINCT FROM NEW.marketing_opt_in_at
      OR OLD.marketing_opt_in_source IS DISTINCT FROM NEW.marketing_opt_in_source THEN
      RAISE EXCEPTION 'Consent record can only be set by the server' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.protect_profiles_consent_record() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_profiles_consent_record ON public.profiles;
CREATE TRIGGER protect_profiles_consent_record
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profiles_consent_record();

-- Optional re-permission banner. Off by default.
INSERT INTO public.site_settings (key, value) VALUES ('marketing_repermission_banner', 'false')
ON CONFLICT (key) DO NOTHING;
