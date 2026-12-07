-- Experience matching & duplicate review queue.
-- Uncertain canonical matches are queued here for manual admin review and never auto-merged.
-- Private user saved_items are NOT stored in this shared queue.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'experiences_name_trgm_idx'
  ) THEN
    CREATE INDEX experiences_name_trgm_idx
      ON public.experiences USING gin (name gin_trgm_ops);
  END IF;
EXCEPTION
  WHEN undefined_object THEN
    -- pg_trgm installed in extensions schema on hosted Supabase
    CREATE INDEX IF NOT EXISTS experiences_name_trgm_idx
      ON public.experiences USING gin (name extensions.gin_trgm_ops);
END $$;

CREATE TABLE IF NOT EXISTS public.experience_match_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type text NOT NULL,
  source_experience_id uuid REFERENCES public.experiences(id) ON DELETE CASCADE,
  submission_id uuid,
  candidate_experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  candidate_occurrence_id uuid REFERENCES public.experience_occurrences(id) ON DELETE SET NULL,
  confidence_score numeric(4, 3) NOT NULL,
  suggested_relation text NOT NULL DEFAULT 'duplicate',
  match_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  resolution_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT experience_match_candidates_source_type_check CHECK (
    source_type IN ('experience', 'submission', 'admin_import')
  ),
  CONSTRAINT experience_match_candidates_score_range CHECK (
    confidence_score >= 0 AND confidence_score <= 1
  ),
  CONSTRAINT experience_match_candidates_relation_check CHECK (
    suggested_relation IN ('duplicate', 'event_at_venue', 'occurrence_of_experience', 'uncertain')
  ),
  CONSTRAINT experience_match_candidates_status_check CHECK (
    status IN ('pending', 'confirmed_same', 'linked_event_at_venue', 'distinct_keep_both', 'dismissed')
  ),
  CONSTRAINT experience_match_candidates_not_self CHECK (
    source_experience_id IS NULL OR source_experience_id <> candidate_experience_id
  )
);

CREATE INDEX IF NOT EXISTS experience_match_candidates_status_idx
  ON public.experience_match_candidates (status, confidence_score DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS experience_match_candidates_source_exp_idx
  ON public.experience_match_candidates (source_experience_id)
  WHERE source_experience_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_match_candidates_submission_idx
  ON public.experience_match_candidates (submission_id)
  WHERE submission_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_match_candidates_candidate_exp_idx
  ON public.experience_match_candidates (candidate_experience_id);

CREATE INDEX IF NOT EXISTS experience_match_candidates_candidate_occ_idx
  ON public.experience_match_candidates (candidate_occurrence_id)
  WHERE candidate_occurrence_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS experience_match_candidates_reviewed_by_idx
  ON public.experience_match_candidates (reviewed_by)
  WHERE reviewed_by IS NOT NULL;

DROP TRIGGER IF EXISTS experience_match_candidates_set_updated_at ON public.experience_match_candidates;
CREATE TRIGGER experience_match_candidates_set_updated_at
  BEFORE UPDATE ON public.experience_match_candidates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.experience_match_candidates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS experience_match_candidates_admin_all ON public.experience_match_candidates;
CREATE POLICY experience_match_candidates_admin_all
  ON public.experience_match_candidates
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin')
  );

REVOKE ALL ON TABLE public.experience_match_candidates FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.experience_match_candidates TO service_role;
