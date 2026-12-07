-- Guest / visitor mailing list for product updates (no account required).
-- Service role only: no public RLS policies. Writes go through /api/mailing-list.

CREATE TABLE IF NOT EXISTS public.mailing_list_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  source text NOT NULL DEFAULT 'popup'
    CHECK (source IN ('popup', 'footer', 'admin', 'import')),
  status text NOT NULL DEFAULT 'subscribed'
    CHECK (status IN ('subscribed', 'unsubscribed')),
  unsubscribe_token uuid NOT NULL DEFAULT gen_random_uuid(),
  subscribed_at timestamptz NOT NULL DEFAULT now(),
  unsubscribed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mailing_list_subscribers_email_unique UNIQUE (email),
  CONSTRAINT mailing_list_subscribers_token_unique UNIQUE (unsubscribe_token)
);

COMMENT ON TABLE public.mailing_list_subscribers IS
  'Email-only subscribers for occasional FIBI product updates. Separate from account marketing_opt_in.';

COMMENT ON COLUMN public.mailing_list_subscribers.email IS
  'Normalised lowercase email address.';

COMMENT ON COLUMN public.mailing_list_subscribers.source IS
  'Where the signup came from (popup, footer link, admin import, etc.).';

CREATE INDEX IF NOT EXISTS idx_mailing_list_subscribers_status
  ON public.mailing_list_subscribers (status);

CREATE INDEX IF NOT EXISTS idx_mailing_list_subscribers_subscribed_at
  ON public.mailing_list_subscribers (subscribed_at DESC);

ALTER TABLE public.mailing_list_subscribers ENABLE ROW LEVEL SECURITY;

-- No policies: anon/authenticated cannot read or write via the Data API.
-- Server routes use the service-role admin client.
