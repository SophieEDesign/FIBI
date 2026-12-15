-- Content Studio: catalogue import fields, media candidates, marketing artifacts.

-- Experience enrichment / catalogue fields
ALTER TABLE public.experiences
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS suggested_duration text,
  ADD COLUMN IF NOT EXISTS seo_title text,
  ADD COLUMN IF NOT EXISTS seo_description text,
  ADD COLUMN IF NOT EXISTS image_search_url text,
  ADD COLUMN IF NOT EXISTS image_alt_candidate text;

CREATE INDEX IF NOT EXISTS experiences_tags_gin_idx
  ON public.experiences USING gin (tags);

-- Allow catalogue CSV imports as an origin
ALTER TABLE public.experiences
  DROP CONSTRAINT IF EXISTS experiences_origin_source_check;

ALTER TABLE public.experiences
  ADD CONSTRAINT experiences_origin_source_check CHECK (
    origin_source IN ('editorial', 'catalogue_seed', 'community', 'provider', 'catalogue_import')
  );

-- Candidate imagery (search links / notes) — not shown on Discover until promoted to experience_media
CREATE TABLE IF NOT EXISTS public.experience_media_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  image_search_url text,
  image_alt_text text,
  image_url text,
  photographer_name text,
  license_type text,
  license_url text,
  media_status text NOT NULL DEFAULT 'candidate',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT experience_media_candidates_status_check CHECK (
    media_status IN ('candidate', 'needs_licence', 'rejected', 'promoted')
  )
);

CREATE INDEX IF NOT EXISTS experience_media_candidates_experience_idx
  ON public.experience_media_candidates (experience_id);

DROP TRIGGER IF EXISTS experience_media_candidates_set_updated_at ON public.experience_media_candidates;
CREATE TRIGGER experience_media_candidates_set_updated_at
  BEFORE UPDATE ON public.experience_media_candidates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.experience_media_candidates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS experience_media_candidates_admin_all ON public.experience_media_candidates;
CREATE POLICY experience_media_candidates_admin_all
  ON public.experience_media_candidates
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

REVOKE ALL ON TABLE public.experience_media_candidates FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.experience_media_candidates TO authenticated;

-- Marketing / Content Studio artifacts (copy packs, not publish APIs)
CREATE TABLE IF NOT EXISTS public.content_studio_artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  experience_id uuid REFERENCES public.experiences(id) ON DELETE SET NULL,
  channel text NOT NULL,
  title text,
  body_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT content_studio_artifacts_channel_check CHECK (
    channel IN ('email', 'instagram', 'pinterest', 'seo_guide')
  ),
  CONSTRAINT content_studio_artifacts_status_check CHECK (
    status IN ('draft', 'ready')
  )
);

CREATE INDEX IF NOT EXISTS content_studio_artifacts_experience_idx
  ON public.content_studio_artifacts (experience_id)
  WHERE experience_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS content_studio_artifacts_channel_idx
  ON public.content_studio_artifacts (channel, created_at DESC);

DROP TRIGGER IF EXISTS content_studio_artifacts_set_updated_at ON public.content_studio_artifacts;
CREATE TRIGGER content_studio_artifacts_set_updated_at
  BEFORE UPDATE ON public.content_studio_artifacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.content_studio_artifacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS content_studio_artifacts_admin_all ON public.content_studio_artifacts;
CREATE POLICY content_studio_artifacts_admin_all
  ON public.content_studio_artifacts
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

REVOKE ALL ON TABLE public.content_studio_artifacts FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.content_studio_artifacts TO authenticated;
