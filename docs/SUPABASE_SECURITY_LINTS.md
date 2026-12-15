# Supabase security lints – what we fixed and what’s manual

This doc tracks Supabase Performance/Security Advisor findings and how they’re addressed.

## Fixed in code (migrations)

### Function Search Path Mutable (0011)

- **What it is:** Functions without an explicit `search_path` can be affected by the caller’s search path (security risk).
- **What we did:** Migration `034_fix_function_search_path.sql` redefines these functions with `SET search_path = ''` and schema-qualified names where needed:
  - `public.handle_new_user`
  - `public.update_email_templates_updated_at`
  - `public.update_updated_at_column`
- **Ref:** [Database Linter – function search path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable)

---

## Manual (Supabase Dashboard)

### Leaked Password Protection Disabled

- **Status (15 Dec 2026):** Still WARN in Security Advisor — must be enabled in the dashboard (no API toggle from this repo).
- **What it is:** Supabase Auth can check passwords against HaveIBeenPwned.org to block known-compromised passwords. The Security Advisor warns when this is off.
- **What to do:** Enable it in the dashboard (cannot be fixed in repo):
  1. [Supabase Dashboard](https://supabase.com/dashboard) → project `FIBI` (`yjvztlidisxkxkarjfce`).
  2. **Authentication** → **Providers** → **Email** (or **Auth** → **Settings** depending on UI).
  3. Turn on **“Leaked password protection”** / **“Check passwords against HaveIBeenPwned”**.
- **Ref:** [Password strength and leaked password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)

### Maps HTTP referrers (Google Cloud — not Supabase)

Add referrers for `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in Google Cloud Console (see `docs/ENV.md`):

- `https://fibi.world/*`
- `https://*.vercel.app/*`
- `http://localhost:3000/*`

---

## Ongoing

### RLS and new objects

When adding new tables or functions, run the Supabase Performance/Security Advisor and fix any findings. Ensure:
- New tables have RLS enabled and policies that match intended access.
- New `SECURITY DEFINER` or trigger functions set an explicit `search_path` (e.g. `SET search_path = public` or `''`) to satisfy lint 0011.
