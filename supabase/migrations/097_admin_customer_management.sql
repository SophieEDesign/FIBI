-- Admin-only customer management: tags, private notes, outreach log and creator tracker.
-- No policies. Only the service role reads and writes these, through admin API routes.

CREATE TABLE IF NOT EXISTS public.admin_person_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email text CHECK (email IS NULL OR (email = lower(trim(email)) AND email <> '')),
  tag text NOT NULL CHECK (tag = lower(trim(tag)) AND char_length(tag) BETWEEN 1 AND 40),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_person_tags_person_check CHECK (user_id IS NOT NULL OR email IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_person_tags_unique
  ON public.admin_person_tags ((COALESCE(user_id::text, email)), tag);
CREATE INDEX IF NOT EXISTS idx_admin_person_tags_user ON public.admin_person_tags (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_person_tags_email ON public.admin_person_tags (email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_person_tags_tag ON public.admin_person_tags (tag);
CREATE INDEX IF NOT EXISTS idx_admin_person_tags_created_by ON public.admin_person_tags (created_by) WHERE created_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.admin_person_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email text CHECK (email IS NULL OR (email = lower(trim(email)) AND email <> '')),
  note text NOT NULL CHECK (char_length(trim(note)) >= 1 AND char_length(note) <= 4000),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_person_notes_person_check CHECK (user_id IS NOT NULL OR email IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_admin_person_notes_user ON public.admin_person_notes (user_id, created_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_person_notes_email ON public.admin_person_notes (email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_person_notes_created_by ON public.admin_person_notes (created_by) WHERE created_by IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.admin_creator_tracker (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email text CHECK (email IS NULL OR (email = lower(trim(email)) AND email <> '')),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  handle text CHECK (handle IS NULL OR char_length(handle) <= 100),
  platform text NOT NULL DEFAULT 'instagram'
    CHECK (platform IN ('instagram', 'tiktok', 'youtube', 'blog', 'other')),
  kind text NOT NULL DEFAULT 'creator' CHECK (kind IN ('creator', 'beta')),
  status text NOT NULL DEFAULT 'prospect'
    CHECK (status IN ('prospect', 'contacted', 'replied', 'board_live', 'posted', 'declined')),
  next_follow_up_on date,
  feedback_notes text CHECK (feedback_notes IS NULL OR char_length(feedback_notes) <= 4000),
  board_itinerary_id uuid REFERENCES public.itineraries(id) ON DELETE SET NULL,
  claim_request_id uuid REFERENCES public.board_claim_requests(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_creator_tracker_status ON public.admin_creator_tracker (status);
CREATE INDEX IF NOT EXISTS idx_admin_creator_tracker_follow_up ON public.admin_creator_tracker (next_follow_up_on)
  WHERE next_follow_up_on IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_creator_tracker_user ON public.admin_creator_tracker (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_creator_tracker_email ON public.admin_creator_tracker (email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_creator_tracker_board ON public.admin_creator_tracker (board_itinerary_id)
  WHERE board_itinerary_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_creator_tracker_claim ON public.admin_creator_tracker (claim_request_id)
  WHERE claim_request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_creator_tracker_created_by ON public.admin_creator_tracker (created_by)
  WHERE created_by IS NOT NULL;

-- creator_id lets outreach be logged for a creator known only by a handle.
CREATE TABLE IF NOT EXISTS public.admin_outreach_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email text CHECK (email IS NULL OR (email = lower(trim(email)) AND email <> '')),
  creator_id uuid REFERENCES public.admin_creator_tracker(id) ON DELETE CASCADE,
  channel text NOT NULL
    CHECK (channel IN ('dm_instagram', 'dm_tiktok', 'email', 'call', 'in_person', 'other')),
  direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  summary text NOT NULL CHECK (char_length(trim(summary)) >= 1 AND char_length(summary) <= 2000),
  happened_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_outreach_log_person_check
    CHECK (user_id IS NOT NULL OR email IS NOT NULL OR creator_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_admin_outreach_log_user ON public.admin_outreach_log (user_id, happened_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_outreach_log_email ON public.admin_outreach_log (email, happened_at DESC) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_outreach_log_creator ON public.admin_outreach_log (creator_id, happened_at DESC) WHERE creator_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_admin_outreach_log_created_by ON public.admin_outreach_log (created_by) WHERE created_by IS NOT NULL;

ALTER TABLE public.admin_person_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_person_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_outreach_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_creator_tracker ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_person_tags FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_person_notes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_outreach_log FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_creator_tracker FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_person_tags TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_person_notes TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_outreach_log TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_creator_tracker TO service_role;

COMMENT ON TABLE public.admin_person_tags IS 'Admin-only tags on people. Service role only.';
COMMENT ON TABLE public.admin_person_notes IS 'Admin-only private notes on people. Service role only.';
COMMENT ON TABLE public.admin_outreach_log IS 'Admin-only log of manual outreach. Service role only.';
COMMENT ON TABLE public.admin_creator_tracker IS 'Admin-only creator and beta tracker. Service role only.';
