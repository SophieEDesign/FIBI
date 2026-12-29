-- Guest community suggestions.
-- Visitors may suggest a place without an account. Guest rows are inserted by
-- the service role (submitted_by IS NULL). Anon still has no table grants, and
-- RLS is unchanged: authenticated inserts remain submitted_by = auth.uid().
--
-- Privacy:
-- - submitter_email is admin-only. Never returned on public pages or APIs.
-- - source_url is the pasted Instagram / TikTok / Maps / website link, admin-only.
--   It is never copied into public experiences fields on approval.
-- - Suggestions still hold public facts only (see migration 068).

ALTER TABLE public.experience_submissions
  ADD COLUMN IF NOT EXISTS submitter_email text;

ALTER TABLE public.experience_submissions
  ADD COLUMN IF NOT EXISTS source_url text;

ALTER TABLE public.experience_submissions
  ADD COLUMN IF NOT EXISTS submitted_as_guest boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'experience_submissions_submitter_email_check'
  ) THEN
    ALTER TABLE public.experience_submissions
      ADD CONSTRAINT experience_submissions_submitter_email_check CHECK (
        submitter_email IS NULL
        OR (
          char_length(submitter_email) BETWEEN 3 AND 254
          AND submitter_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
        )
      );
  END IF;
END $$;

COMMENT ON COLUMN public.experience_submissions.submitter_email IS
  'Admin-only. Optional guest email so we can say when a suggestion is live. Never shown publicly.';

COMMENT ON COLUMN public.experience_submissions.source_url IS
  'Admin-only. The link the person pasted (may be Instagram, TikTok, Google Maps or a website). Never copied onto public experiences.';

COMMENT ON COLUMN public.experience_submissions.submitted_as_guest IS
  'True when the suggestion was sent without a signed-in account.';

-- Keep anon locked out of the table entirely.
REVOKE ALL ON TABLE public.experience_submissions FROM anon;
REVOKE SELECT (submitter_email, source_url, submitted_as_guest)
  ON public.experience_submissions FROM anon;

-- Public credit still returns only the opt-in display name.
CREATE OR REPLACE FUNCTION public.get_experience_suggested_by(experience_id_param uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.credit_display_name
  FROM public.experience_submissions s
  WHERE s.published_experience_id = experience_id_param
    AND s.status = 'approved'
    AND s.show_credit = true
    AND s.submitted_by IS NOT NULL
    AND s.credit_display_name IS NOT NULL
  ORDER BY s.reviewed_at DESC NULLS LAST
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_experience_suggested_by(uuid) TO anon, authenticated;
