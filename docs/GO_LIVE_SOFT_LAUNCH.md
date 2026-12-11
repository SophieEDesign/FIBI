# Soft launch checklist

Updated 11 December 2026. Soft launch = Discover / Save / Price / Plan with **estimated** prices, plus optional **Google Routes** behind flags. No partner ticket/hotel feeds.

## Before preview

- [x] Edinburgh Fringe reframed (no single ticket price).
- [x] Google Routes adapter + `POST /api/routes/estimate` + tests.
- [x] Admin/cron Vitest mocks fixed for launch CI honesty.
- [ ] You review remaining catalogue prices in `src/lib/discover/catalogue.ts`.
- [ ] Create/enable a Google Routes API key (billing). Do not turn on `ENABLE_GOOGLE_ROUTES` in production until preview is checked.
- [ ] Add Maps HTTP referrers: `https://fibi.world/*`, `https://*.vercel.app/*`, `http://localhost:3000/*` (see `docs/ENV.md`).

## Vercel env (production + preview)

Audited 11 Dec 2026 on project `fibi` (`prj_dZBkfZuM7L7O5t08DXBk01juipLY`), team Sophie’s projects. Keys present (values not printed):

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_SITE_URL`
- `RESEND_API_KEY`, `CONFIRM_EMAIL_SECRET`, `CRON_SECRET`
- `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
- `FACEBOOK_ACCESS_TOKEN`
- `GOOGLE_PLACES_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- `OPENAI_API_KEY`

Not set yet (expected for soft launch until preview + billing):

- `GOOGLE_ROUTES_API_KEY`, `ENABLE_GOOGLE_ROUTES`
- `INSTAGRAM_ACCESS_TOKEN` (Meta tokenless path may still work)
- `RESEND_WEBHOOK_SECRET`, `CRON_KEY` (cron uses `CRON_SECRET`)

Production Git: latest production deployment is from `main`. Feature previews deploy from `feature/experience-costing`.

## Preview

1. [x] Vercel team access re-authorised (11 Dec 2026).
2. [x] Guest QA on preview: home, Discover (23 experiences), Fringe detail (shows-budget note, no single ticket), guest Save started, login/signup reachable. Shareable preview used for SSO-protected hosts.
3. [x] Soft-launch commit `cbea4da` pushed to `feature/experience-costing` (Google Routes + docs). New preview builds from that SHA.
4. [ ] You: signed-in pass on the new preview (profile → Discover save → Calculate cost → Saved filter → trip total on `/app/calendar`).

## Production promote (needs your explicit yes)

1. [x] Vercel production tracks `main` (latest production deploy from `main`). Soft-launch work is on `feature/experience-costing`; merge to `main` then promote.
2. Do **not** promote until you explicitly approve. No force-push to main/master.
3. After you approve: merge PR or promote the READY soft-launch deployment, then advisors, one cron hit, Resend, enable leaked-password protection (see `docs/SUPABASE_SECURITY_LINTS.md`).

## After go-live (not this stage)

Partner providers one at a time behind `ENABLE_LIVE_PROVIDERS` + `ENABLE_PROVIDER_<KIND>`. Shared-board trip cost toggle. Checkout/package only after legal review.
