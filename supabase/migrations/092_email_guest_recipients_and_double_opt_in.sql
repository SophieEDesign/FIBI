-- Guest mailing-list sends and double opt-in.
-- The app treats confirm_token as the sign that this whole migration has been applied.

-- 1. Guest sends have no account, so email_logs.user_id may be null.
ALTER TABLE public.email_logs
  ALTER COLUMN user_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_logs_template_sent
  ON public.email_logs (template_slug, sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_logs_recipient_email
  ON public.email_logs (recipient_email)
  WHERE user_id IS NULL;

-- 2. Mailing-list double opt-in.
ALTER TABLE public.mailing_list_subscribers
  DROP CONSTRAINT IF EXISTS mailing_list_subscribers_status_check;

ALTER TABLE public.mailing_list_subscribers
  ADD CONSTRAINT mailing_list_subscribers_status_check
  CHECK (status IN ('pending', 'subscribed', 'unsubscribed'));

ALTER TABLE public.mailing_list_subscribers
  ADD COLUMN IF NOT EXISTS confirm_token uuid,
  ADD COLUMN IF NOT EXISTS confirm_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS confirmed_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mailing_list_subscribers_confirm_token
  ON public.mailing_list_subscribers (confirm_token)
  WHERE confirm_token IS NOT NULL;

COMMENT ON COLUMN public.mailing_list_subscribers.confirm_token IS
  'Single-use token for the double opt-in confirmation link.';
COMMENT ON COLUMN public.mailing_list_subscribers.confirm_sent_at IS
  'When the latest confirmation email was sent.';
COMMENT ON COLUMN public.mailing_list_subscribers.confirmed_at IS
  'When the subscriber confirmed through the double opt-in link.';

-- 3. Campaign snapshot columns from 078, for databases where that migration was skipped.
ALTER TABLE public.email_campaigns
  ADD COLUMN IF NOT EXISTS html_content text,
  ADD COLUMN IF NOT EXISTS reply_to text;
