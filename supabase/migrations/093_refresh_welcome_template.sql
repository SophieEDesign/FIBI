-- Refresh the opted-in welcome email. The slug stays the same so send history still matches.
-- Automations are left unchanged.

UPDATE public.email_templates
SET
  name = 'Welcome',
  subject = 'Welcome to FIBI',
  html_content = '<h1 style="margin:0 0 16px;font-size:26px;font-weight:600;color:#171717;line-height:1.25;">Welcome to FIBI</h1>
<p>Hi {first_name},</p>
<p>Thank you for joining. I''m glad you''re here.</p>
<p>FIBI keeps the places you find in one calm place, so they''re ready when you start planning.</p>
<p>A few easy ways to begin:</p>
<ol>
  <li>Save one place you''ve had your eye on</li>
  <li>Look through a ready-made board for ideas</li>
  <li>Gather a few places into a trip</li>
</ol>
<p>
  <a href="https://www.fibi.world/app?utm_source=email&amp;utm_medium=email&amp;utm_campaign=welcome" style="display:inline-block;padding:14px 26px;background:#2E9EE8;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:600;">Open FIBI</a>
</p>
<p>
  <a href="https://www.fibi.world/collections?utm_source=email&amp;utm_medium=email&amp;utm_campaign=welcome" style="color:#1B80C7;text-decoration:underline;">Browse ready-made boards</a>
</p>
<p>If anything feels confusing, just reply to this email.</p>
<p>Sophie</p>',
  modules_json = NULL,
  updated_at = now()
WHERE slug = 'welcome-early-access';
