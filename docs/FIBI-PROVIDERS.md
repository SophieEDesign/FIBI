# FIBI providers

Checked 11 December 2026 from the repo. Live quotas, prices and partner approval were not verified. Do not register a paid account from the codebase.

## Already in the app

| Provider | Used for | Env name | Code |
| --- | --- | --- | --- |
| Supabase | Auth, database, storage | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | `src/lib/supabase/server.ts`, `src/lib/admin.ts` |
| Google Places | Search and maps | `GOOGLE_PLACES_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | `src/app/api/places/route.ts`, `src/components/MapView.tsx` |
| OpenAI or Anthropic | Optional title enrichment | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | `src/app/api/ai-enrich/route.ts` |
| Resend | Email | `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` | `src/lib/resend.ts` |
| Meta oEmbed | Instagram and Facebook previews | `FACEBOOK_ACCESS_TOKEN`, `INSTAGRAM_ACCESS_TOKEN` | `src/app/api/oembed/route.ts` |
| Cloudflare Turnstile | Signup | `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | `src/lib/signupProtection.ts` |
| Web Push | Optional announcements | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `src/lib/web-push.ts` |

Places search already returns an empty result when `GOOGLE_PLACES_API_KEY` is unset. Keep that behaviour.

## Phase 1 / soft launch, in use now

| Provider | Status | Notes |
| --- | --- | --- |
| Manual distance | In use | `src/lib/costing/providers/route.ts`. The user types return miles. |
| Postcodes.io | Optional lookup | `src/lib/postcodes.ts`. Free ONS postcode centroids. No key. Called only when a home postcode is saved. A failed lookup still saves the profile. |
| Google Routes | Implemented, flag-gated | `GoogleRoutesProvider` calls `computeRoutes` when `ENABLE_GOOGLE_ROUTES=true` and `GOOGLE_ROUTES_API_KEY` is set. Used from Discover detail and `POST /api/routes/estimate` (40/hour rate limit). On miss or failure, estimated road or typed miles stay. Tolls stay unknown unless a clear figure is returned. Do not enable in production until preview is checked and you approve billing. |

Straight-line distance is not a fuel input. `calculateCost` refuses `routeSource: 'straight_line'`. The discovery pages use `estimated_road` instead: straight line × 1.3, shown as a labelled range. A typed distance replaces it. A successful live route becomes `calculated` fuel.

## Provider scaffolding

`src/lib/providers/` holds typed interfaces for flights, rail, ferries, stays, tickets, events, seasonal prices and affiliate links. It is scaffolding only.

- No network calls. `LIVE_ADAPTERS` is empty.
- No price is ever returned as `live`.
- Two flags are needed before an adapter can run: `ENABLE_LIVE_PROVIDERS=true` and `ENABLE_PROVIDER_<KIND>=true` (for example `ENABLE_PROVIDER_STAYS`).
- With the flags off, or no adapter, the app uses manual and estimated prices.

## Not approved

These names come from the master brief. None are integrated. None should be called, scraped or billed until access, caching rules and affiliate terms are confirmed.

| Later phase | Candidate | Blocker |
| --- | --- | --- |
| 2 | Ticketmaster Discovery, Skiddle | Territory, price completeness, caching, affiliate terms |
| 3 | Booking.com Demand or Expedia Rapid | Partner access and occupancy rules |
| 3 | Duffel or Amadeus | Air offer access and storage rules |
| 3 | National Rail or an authorised retailer | Timetables are not fares |
| 3 | Direct Ferries | Partner programme |
| 3 | Viator or GetYourGuide | Activity inventory terms |
| 4 | School-term dates, climate normals | Need a licensed source. User blackout dates come first |
| 5 | Affiliate partners | Server-side ids, visible disclosure, no rank-by-commission |

There is no checkout. Do not sell a combined package. UK package-travel rules need a separate legal review before any bundled offer.

## Event import architecture (provider-independent)

Editorial bulk import uses `src/lib/events/ingest.ts` and
`POST /api/admin/experiences/[id]/occurrences/import`. Occurrences require
verified dates, source attribution, and a stable `occurrenceKey` for dedup.
Expiry: `GET /api/cron/expire-occurrences` (Bearer `CRON_KEY`) marks past dates.

Do **not** wire Ticketmaster/Skiddle adapters until terms and costs are reviewed.
`LIVE_ADAPTERS` stays empty; `ENABLE_LIVE_PROVIDERS` stays off.

## Phase 2 readiness (post soft-launch)

Do **not** turn on live partners until soft launch is stable and terms are signed.

1. Keep `ENABLE_LIVE_PROVIDERS` unset/`false` in production.
2. Add one adapter under `src/lib/providers/` and register it in `LIVE_ADAPTERS`.
3. Enable only that kind: `ENABLE_PROVIDER_TICKETS=true` (example).
4. Cache rules, territory, and affiliate disclosure must be written before the flag goes on.
5. Prefer events/tickets first; stays; then rail/air/ferry with authorised APIs only.

`LIVE_ADAPTERS` is empty on purpose. Estimated and manual prices remain the soft-launch path.
