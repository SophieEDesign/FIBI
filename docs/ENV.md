# Environment variables

Required and optional environment variables by context. Never commit secrets; use Vercel (or your host) environment settings and local `.env.local` for development.

## All contexts (dev, preview, production)

| Variable | Required | Notes |
|----------|----------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL. Safe to expose (client). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon key. Safe to expose (client). |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only. Used for admin APIs, signup, confirm-email, cron, email automations. |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Canonical app URL (e.g. `https://fibi.world`). Used for redirects, links, OAuth. |
| `VERCEL_URL` | Set by Vercel | Used as fallback when `NEXT_PUBLIC_SITE_URL` is unset (preview and prod). |

## Development

- Same as above. Use `.env.local` with `NEXT_PUBLIC_SITE_URL=http://localhost:3000` (or leave unset).

## Preview (Vercel preview deployments)

- Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel if sign-out or auth redirects depend on them (see [VERCEL_PREVIEW_401.md](VERCEL_PREVIEW_401.md)).
- Optional: `NEXT_PUBLIC_SITE_URL` for the preview URL if you need correct links in emails.

## Production

| Variable | Required | Notes |
|----------|----------|--------|
| `RESEND_API_KEY` | Yes (if sending email) | Resend.com API key for transactional and automation emails. |
| `BOARD_CLAIMS_NOTIFY_EMAIL` | Optional | Inbox for public board claim requests. Falls back to `hello@fibi.world`. |
| `CONFIRM_EMAIL_SECRET` | Yes | Secret for email verification token signing (confirm-email flow). |
| `EMAIL_UNSUB_SECRET` | Optional | Secret for unsubscribe token signing (32+ chars). Falls back to `CONFIRM_EMAIL_SECRET` if unset. |
| `EMAIL_FOOTER_ADDRESS` | Optional | CAN-SPAM footer; can also be set in Admin → Site settings. |
| `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` | Optional | For AI enrichment (title/description). At least one enables the feature. |
| `GOOGLE_PLACES_API_KEY` | Optional | For Places autocomplete and details (server). |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Optional | For map display (client). |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Optional | Overrides the public Google OAuth client ID in `src/lib/google-sign-in.ts`. The Google client needs `https://www.fibi.world` as a JavaScript origin and `https://www.fibi.world/auth/callback` as a redirect URI. Other origins use the Supabase redirect flow. |
| `TURNSTILE_SECRET_KEY` | Optional | Cloudflare Turnstile (signup). |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Optional | Turnstile site key (client). |
| `FACEBOOK_ACCESS_TOKEN` / `INSTAGRAM_ACCESS_TOKEN` | Optional | For oEmbed/metadata on Meta URLs when approved. |

## Web Push (product announcements)

Optional. When set, signed-in users can turn on browser notifications; admins can send from **Admin → Push notifications**.

Generate keys once with `npx web-push generate-vapid-keys --json`, then set:

| Variable | Required | Notes |
|----------|----------|--------|
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Yes (for push) | Public VAPID key (safe to expose). |
| `VAPID_PRIVATE_KEY` | Yes (for push) | Private VAPID key — server only. Never commit. |
| `VAPID_SUBJECT` | Optional | Contact URI for push services, e.g. `mailto:hello@fibi.world`. |

On iPhone, Web Push only works after the user adds FIBI to the Home Screen (PWA).

## Resend webhooks (engagement + delivery)

Optional. When set, `POST /api/webhooks/resend` accepts Resend events and updates `email_logs` / `email_link_clicks` for the admin Email log and campaign analytics.

| Variable | Required | Notes |
|----------|----------|--------|
| `RESEND_WEBHOOK_SECRET` | Optional | Webhook signing secret (starts with `whsec_`). Create a webhook in Resend Dashboard → Webhooks, subscribe to **email.clicked**, **email.opened**, **email.bounced**, **email.complained**, and **email.delivered**, and set the endpoint to `https://your-domain.com/api/webhooks/resend`. Enable **Open** and **Click** tracking for your domain in Resend. Without a webhook, `src/lib/email-status-sync.ts` pulls each email’s latest status daily and when admin email pages load. `RESEND_API_KEY` needs full access for this. |

## Cron (email automations + campaigns)

Used by `GET /api/cron/email-status` (daily 07:00 UTC), `GET /api/cron/email-automations` (daily 08:00 UTC) and `GET /api/cron/email-campaigns` (daily 09:00 UTC). Schedules live in `vercel.json`.

| Variable | Required | Notes |
|----------|----------|--------|
| `CRON_KEY` or `CRON_SECRET` | Yes | Bearer token for cron auth; min 16 characters. Set the same value in Vercel Cron’s “CRON_SECRET” if using Vercel Cron. |

## Phase 1 costing and soft-launch routes

Driving cost defaults to an estimated road distance or a figure the user types. UK postcode centroids come from free Postcodes.io (no key).

| Variable | Required | Notes |
|----------|----------|--------|
| `GOOGLE_ROUTES_API_KEY` | No | Server-only. Used by `GoogleRoutesProvider` and `POST /api/routes/estimate`. |
| `ENABLE_GOOGLE_ROUTES` | No | Must be the exact string `true` before any live route call runs. When off or when the call fails, the app keeps estimated or typed miles. |

### Google Maps / Routes referrers (Cloud Console)

Add these HTTP referrers for `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (and restrict the Routes key to the Routes API on the server):

- `https://fibi.world/*`
- `https://*.vercel.app/*` (preview hosts)
- `http://localhost:3000/*`

Do not put home postcodes, child ages or cost totals into analytics.

- **Never** use `NEXT_PUBLIC_` for: `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `CONFIRM_EMAIL_SECRET`, `EMAIL_UNSUB_SECRET`, `CRON_KEY`, `CRON_SECRET`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_PLACES_API_KEY`, `TURNSTILE_SECRET_KEY`, `VAPID_PRIVATE_KEY`, or any Meta tokens. Those must be server-only.
- Client-safe (may be `NEXT_PUBLIC_`): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
