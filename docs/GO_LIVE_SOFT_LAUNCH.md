# Soft launch checklist

Updated 11 December 2026. Soft launch = Discover / Save / Price / Plan with **estimated** prices, plus optional **Google Routes** behind flags. No partner ticket/hotel feeds.

## Before preview

- [x] Edinburgh Fringe reframed (no single ticket price).
- [x] Google Routes adapter + `POST /api/routes/estimate` + tests.
- [x] Admin/cron Vitest mocks fixed for launch CI honesty.
- [x] Catalogue spot-check (15 Dec 2026): 23 items; Fringe uses `extraSpendPence` (no single ticket). Re-check seasonally.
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

Still intentional / optional:

- `GOOGLE_ROUTES_API_KEY` may be present; `ENABLE_GOOGLE_ROUTES` set to `false` on 15 Dec 2026 (was accidentally `true`) — turn on only after billing + preview OK
- `INSTAGRAM_ACCESS_TOKEN` — Meta tokenless / FB token path may still work
- `RESEND_WEBHOOK_SECRET` — **not set** — Resend free/plan webhook limit is already used by `portal.uppcyx.co.uk` inbound. Upgrade Resend or replace that endpoint, then create `https://www.fibi.world/api/webhooks/resend` and put the `whsec_…` value in Vercel. Until then, campaign opens/clicks stay at zero (route returns 501).
- `CRON_KEY` — optional; cron uses `CRON_SECRET` (Vercel Cron injects it; manual curl needs the real secret)

Production Git: tracks `main`. Soft-launch work is merged. Stabilize fixes ship via `fix/go-live-stabilize`. Trip moodboard WIP is on `feature/trip-plan-wip` (not this promote).

Vercel Deployment Protection: SSO on `all_except_custom_domains` (custom domain `fibi.world` public; previews protected).

## Preview

1. [x] Vercel team access re-authorised (11 Dec 2026).
2. [x] Guest QA on preview: home, Discover (23 experiences), Fringe detail (shows-budget note, no single ticket), guest Save started, login/signup reachable. Shareable preview used for SSO-protected hosts.
3. [x] Soft-launch commit `cbea4da` pushed to `feature/experience-costing` (Google Routes + docs). New preview builds from that SHA.
4. [ ] You: signed-in pass (see `docs/PRE_PROMOTE_QA.md`). Guest smoke done 15 Dec 2026.

## Production promote

1. [x] Soft-launch merges are on `main`.
2. [ ] Fix/stabilize branch merge (build break on `7a66cdb` from eslint disable — fixed in go-live stabilize).
3. After READY deploy: advisors, one cron hit, Resend check, enable leaked-password protection (see `docs/SUPABASE_SECURITY_LINTS.md`).

## After go-live (not this stage)

Partner providers one at a time behind `ENABLE_LIVE_PROVIDERS` + `ENABLE_PROVIDER_<KIND>`. Checkout/package only after legal review. Shared-board trip cost toggle shipped in stabilize (owner opt-in).
