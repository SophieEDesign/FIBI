# FIBI implementation checklist

Positioning: **Less scrolling. More living.**
Journey: **Discover → Save → Price → Plan → Go.**

UK English. GBP. Mobile first. Accounts, saves, maps, trips, sharing, calendars and social imports are kept.

Branch: `feature/experience-costing`. Updated 11 December 2026.

## Status in one line

Soft-launch ready on the branch: Discover / Save / Price / Plan with estimated prices, Fringe reframed, Google Routes adapter behind flags. **Production promote still needs your explicit yes.** Migrations 047, 055, 056, 058–068 applied to live Supabase project `yjvztlidisxkxkarjfce` on 7 Dec 2026.

## Soft launch (11 Dec 2026)

| Item | State |
| --- | --- |
| Estimated catalogue prices | Real. Human review of the 22 rows still recommended. |
| Edinburgh Fringe | Reframes as a shows budget (`extraSpendPence`), not a single ticket. Live DB row updated. |
| Google Routes | Implemented. `ENABLE_GOOGLE_ROUTES` + `GOOGLE_ROUTES_API_KEY`. Fallback to estimated / typed miles. Tests in `tests/lib/google-routes.test.ts`. |
| Partner tickets / stays / rail / flights | Not for this launch. See `docs/FIBI-PROVIDERS.md`. |
| Shared itinerary cost totals | Off (privacy). |
| Parking once-per-day | Documented; left as-is. |
| Checklist | `docs/GO_LIVE_SOFT_LAUNCH.md` |

## What is real, and what is not

| Area | State |
| --- | --- |
| Public homepage with discovery search | Real. Works without an account. |
| `/discover` and `/discover/[id]` | Real. 22 editorial experiences, no database or login needed. |
| Cost engine (v2) | Real. Integer pence, ranges for estimates, missing never counts as zero. |
| Catalogue prices | Rounded editorial estimates. |
| Road distance | Estimated from the straight line (×1.3), shown as a range. Typed miles replace it. Optional live Google Routes when flagged. |
| Live prices (tickets, hotels, trains, flights) | **Not built.** Scaffolding only. |
| Saved filter by budget, distance, time, stay | Real. Only a `fits` verdict counts as affordable. |
| Plans: trip totals | Real for the owner. Shared boards do not show costs. |

## Decision log

| Date | Decision |
| --- | --- |
| 7 Dec 2026 | Base the work on `main` (`4e49f18`), not `add-share-url-fe182`. |
| 7 Dec 2026 | Home postcode, party and vehicle data live on `travel_profiles`, not `profiles`. |
| 7 Dec 2026 | Money is integer pence. Fuel uses imperial MPG and litres (`4.54609` litres per gallon). |
| 7 Dec 2026 | Price statuses: `calculated`, `estimated`, `live`, `manual`, `unknown`. Unknown is never zero. |
| 7 Dec 2026 | Estimates show a range (about ±15%, road estimate 0.85 to 1.25). |
| 7 Dec 2026 | Estimated road distance is allowed as a labelled range. Straight line itself is still refused for fuel. |
| 7 Dec 2026 | Trip totals: travel, parking, tolls and food once per outing. Stay once. Tickets and extras summed. |
| 7 Dec 2026 | Do not delete `.next` while a dev server runs (Google Drive corruption). |
| 11 Dec 2026 | Soft launch without partner inventories. Google Routes is the only new live API, flag-gated. |
| 11 Dec 2026 | Vercel production tracks `main`. Feature work lands via merge from `feature/experience-costing`. |

## Checklist

### Implemented and tested

- [x] Costing engine v2, Discover catalogue, Saved costs, trip totals, provider scaffolding.
- [x] Google Routes adapter + `POST /api/routes/estimate` (rate-limited) + unit tests.
- [x] Fringe catalogue and seed migration aligned (no single ticket).
- [x] Admin/cron Vitest mock hygiene for launch CI (133 tests passing on 11 Dec 2026).
- [x] Database migrations 047, 055, 056, 058–068 on live Supabase.

### Env and deploy

- [x] Vercel production env audit (keys present for Supabase, site URL, maps, Resend, Turnstile, Meta, cron, VAPID). Routes keys intentionally absent until preview + billing.
- [x] Maps referrers documented in `docs/ENV.md` (you apply them in Google Cloud Console).
- [x] Preview QA of the commit that includes Routes (push + shareable preview).
- [ ] Production promote (**needs your approval**).
- [ ] Enable `ENABLE_GOOGLE_ROUTES` in production only after preview OK and you create the Routes key.

### Outstanding after soft launch

- [x] Owner toggle for trip totals on shared boards (`share_costs_visible`, place figures only).
- [ ] Live partner providers one at a time behind flags.
- [ ] Enable leaked-password protection in Supabase Auth (advisors WARN — dashboard).
- [ ] Package / checkout only after legal review.

## Environment names

Optional for soft launch: `GOOGLE_ROUTES_API_KEY`, `ENABLE_GOOGLE_ROUTES`. Partner flags remain unused: `ENABLE_LIVE_PROVIDERS`, `ENABLE_PROVIDER_<KIND>`. Details in `docs/ENV.md`.
