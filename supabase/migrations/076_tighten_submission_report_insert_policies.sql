-- Prevent users from poisoning admin-only columns on insert via PostgREST.
-- API routes already sanitise payloads; this closes the direct-client path.

DROP POLICY IF EXISTS experience_submissions_insert_own ON public.experience_submissions;
CREATE POLICY experience_submissions_insert_own
  ON public.experience_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    submitted_by = (SELECT auth.uid())
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND published_experience_id IS NULL
    AND moderator_notes IS NULL
    AND duplicate_of_experience_id IS NULL
  );

DROP POLICY IF EXISTS experience_reports_insert_own ON public.experience_reports;
CREATE POLICY experience_reports_insert_own
  ON public.experience_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (
    reporter_id = (SELECT auth.uid())
    AND status = 'open'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND moderator_notes IS NULL
  );
