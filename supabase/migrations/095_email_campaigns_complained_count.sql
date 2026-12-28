-- Count spam complaints separately from bounces on each campaign.
-- Earlier, both were added to bounced_count.

ALTER TABLE public.email_campaigns
  ADD COLUMN IF NOT EXISTS complained_count integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.email_campaigns.complained_count IS
  'Sends in this campaign that were marked as spam.';

WITH totals AS (
  SELECT
    c.id,
    COUNT(l.id) FILTER (WHERE l.bounced_at IS NOT NULL)::integer AS bounces,
    COUNT(l.id) FILTER (WHERE l.complained_at IS NOT NULL)::integer AS complaints
  FROM public.email_campaigns c
  LEFT JOIN public.email_logs l ON l.campaign_id = c.id AND l.status = 'sent'
  GROUP BY c.id
)
UPDATE public.email_campaigns c
SET bounced_count = t.bounces, complained_count = t.complaints
FROM totals t
WHERE c.id = t.id
  AND (c.bounced_count IS DISTINCT FROM t.bounces OR c.complained_count IS DISTINCT FROM t.complaints);
