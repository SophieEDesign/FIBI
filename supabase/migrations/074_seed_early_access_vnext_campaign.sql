-- Seed early-access invite for the next FIBI (discover + costing).
-- Safe to re-run (ON CONFLICT / NOT EXISTS).
-- Merge tag: {first_name} (falls back to "there" when no name).

INSERT INTO public.email_templates (name, slug, subject, html_content, is_active)
VALUES (
  'Early Access — Next FIBI',
  'early-access-vnext',
  'Help me test the next FIBI?',
  $html$
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">Hi {first_name},</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  Thanks for being one of the first people to save places with FIBI.
</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  I've been working on the next version, and I'd love your help testing it before it goes live.
</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  Here's the idea. Most of us save hundreds of places and rarely go to any of them. So FIBI is changing — from somewhere to keep your saves, into somewhere that helps you actually go.
</p>

<p style="margin:24px 0 8px;font-size:16px;font-weight:600;color:#171717;">What's new</p>
<p style="margin:0 0 8px;font-size:16px;line-height:1.6;color:#374151;">
  <strong>Find something to do.</strong> Browse days out, weekends away and events — no sign-in needed.
</p>
<p style="margin:0 0 8px;font-size:16px;line-height:1.6;color:#374151;">
  <strong>See what it would really cost.</strong> Add your postcode and who's coming. FIBI works out fuel, parking, tickets and food from your front door.
</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  <strong>What can I afford?</strong> Set a budget and see which of your saves fit.
</p>

<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  Every price is an estimate. Anything we don't know is marked "not priced yet". It's never counted as free.
</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  Everything you've already saved stays exactly where it is.
</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  Want early access? Just reply <strong>yes</strong> and I'll send you the link. I'm especially keen to hear from families in Hampshire and Dorset — that's where we're starting.
</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#374151;">
  Less scrolling. More living.
</p>
<p style="margin:16px 0 0;font-size:16px;color:#171717;">
  Sophie<br />Founder, FIBI
</p>
$html$,
  true
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  subject = EXCLUDED.subject,
  html_content = EXCLUDED.html_content,
  is_active = EXCLUDED.is_active,
  updated_at = now();

-- Draft campaign: confirmed users who have saved at least one place
INSERT INTO public.email_campaigns (
  name,
  template_slug,
  filters,
  status,
  subject,
  preview_text,
  from_name,
  from_email
)
SELECT
  'Early access — next FIBI',
  'early-access-vnext',
  '{"confirmed": true, "places_count_gt": 0}'::jsonb,
  'draft',
  'Help me test the next FIBI?',
  'Days out, real costs, and what fits your budget.',
  'Sophie',
  'hello@fibi.world'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.email_campaigns
  WHERE template_slug = 'early-access-vnext'
    AND name = 'Early access — next FIBI'
);
