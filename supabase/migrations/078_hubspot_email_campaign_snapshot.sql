-- HubSpot-like refine: campaign-owned HTML snapshot + reply-to.
-- Also normalise common CTA colours in stored templates toward FIBI sky blue.

ALTER TABLE public.email_campaigns
  ADD COLUMN IF NOT EXISTS html_content text,
  ADD COLUMN IF NOT EXISTS reply_to text;

COMMENT ON COLUMN public.email_campaigns.html_content IS
  'Campaign-owned email body snapshot. Prefer over template html_content when sending.';
COMMENT ON COLUMN public.email_campaigns.reply_to IS
  'Optional Reply-To address for this campaign.';
COMMENT ON COLUMN public.email_campaigns.from_name IS
  'From display name; default Sophie at FIBI for marketing.';

-- Backfill campaign snapshots from their linked templates where missing
UPDATE public.email_campaigns c
SET html_content = t.html_content
FROM public.email_templates t
WHERE c.html_content IS NULL
  AND c.template_slug = t.slug
  AND t.html_content IS NOT NULL;

-- Soft CTA colour normalisation in stored templates (black / generic blue → FIBI sky)
UPDATE public.email_templates
SET html_content = replace(
  replace(
    replace(html_content, 'background:#171717', 'background:#2E9EE8'),
    'background: #171717',
    'background:#2E9EE8'
  ),
  'background-color:#171717',
  'background-color:#2E9EE8'
)
WHERE html_content IS NOT NULL
  AND (
    html_content LIKE '%background:#171717%'
    OR html_content LIKE '%background: #171717%'
    OR html_content LIKE '%background-color:#171717%'
  );

UPDATE public.email_templates
SET html_content = replace(
  replace(html_content, 'color: #2563eb', 'color: #1B80C7'),
  'color:#2563eb',
  'color:#1B80C7'
)
WHERE html_content IS NOT NULL
  AND (
    html_content LIKE '%color: #2563eb%'
    OR html_content LIKE '%color:#2563eb%'
  );

-- Default marketing from name for drafts still using FiBi / FIBI alone
UPDATE public.email_campaigns
SET from_name = 'Sophie at FIBI'
WHERE from_name IS NULL
   OR lower(trim(from_name)) = 'fibi';
