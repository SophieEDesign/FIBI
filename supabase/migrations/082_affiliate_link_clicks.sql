-- Track outbound affiliate clicks without storing personal travel profiles.
CREATE TABLE IF NOT EXISTS public.affiliate_link_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_link_id uuid NOT NULL REFERENCES public.experience_affiliate_links(id) ON DELETE CASCADE,
  experience_id uuid NOT NULL REFERENCES public.experiences(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS affiliate_link_clicks_link_created_idx
  ON public.affiliate_link_clicks (affiliate_link_id, created_at DESC);

CREATE INDEX IF NOT EXISTS affiliate_link_clicks_experience_created_idx
  ON public.affiliate_link_clicks (experience_id, created_at DESC);

ALTER TABLE public.affiliate_link_clicks ENABLE ROW LEVEL SECURITY;

-- Service role inserts from /api/go; no public read of raw click rows.
DROP POLICY IF EXISTS affiliate_link_clicks_service_insert ON public.affiliate_link_clicks;
CREATE POLICY affiliate_link_clicks_service_insert
  ON public.affiliate_link_clicks
  FOR INSERT
  TO service_role
  WITH CHECK (true);
