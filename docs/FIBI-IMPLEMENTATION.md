# FIBI implementation checklist

Positioning: **Less scrolling. More living.**
Journey: **Discover → Save → Price → Plan → Go.**

UK English. GBP. Mobile first. Accounts, saves, maps, trips, sharing, calendars and social imports are kept.

Branch: `feature/experience-costing`. Updated 7 December 2026.

## Status in one line

Built and tested locally. Pushed to the branch. **Not deployed to production.** Migrations 063 and 064 are applied to Supabase project `dpunimqnmwgisvewhgrp` only.

## What is real, and what is not

| Area | State |
| --- | --- |
| Public homepage with discovery search | Real. Works without an account. |
| `/discover` and `/discover/[id]` | Real. 22 editorial experiences, no database or login needed. |
| Cost engine (v2) | Real. Integer pence, ranges for estimates, missing never counts as zero. |
| Catalogue prices | **Rounded editorial estimates. They need a human review before launch.** |
| Road distance | Estimated from the straight line (×1.3), shown as a range and labelled. Typed miles replace it. |
| Live prices (tickets, hotels, trains, flights) | **Not built.** `src/lib/providers/` is scaffolding only. No network calls. No `live` price exists anywhere. |
| Saved filter by budget, distance, time, stay | Real. Only a `fits` verdict counts as affordable. |
| Add-a-place form (`QuickSaveForm`) | Unchanged on purpose. Kind and schedule are set on the detail page. |
| Plans (trip totals without double-counting shared travel) | **Not built.** |

## Decision log

| Date | Decision |
| --- | --- |
| 7 Dec 2026 | Base the work on `main` (`4e49f18`), not `add-share-url-fe182`. |
| 7 Dec 2026 | Home postcode, party and vehicle data live on `travel_profiles`, not `profiles`. |
| 7 Dec 2026 | Money is integer pence. Fuel uses imperial MPG and litres (`4.54609` litres per gallon). |
| 7 Dec 2026 | Price statuses: `calculated`, `estimated`, `live`, `manual`, `unknown`. Unknown is never zero. |
| 7 Dec 2026 | Estimates show a range (about ±15%, road estimate 0.85 to 1.25). |
| 7 Dec 2026 | Verdicts: `fits`, `borderline`, `over`, `might_fit`, `no_budget`. An incomplete estimate is never "fits". A known part already over budget is `over`. |
| 7 Dec 2026 | **Changed:** estimated road distance is allowed as a labelled range. Straight line itself is still refused for fuel. |
| 7 Dec 2026 | Free (a typed 0) displays as "Free". A blank stays "Not priced yet". |
| 7 Dec 2026 | Guests save to the device (`fibi_guest_saves`). Signed-in saves fall back across migrations 064, 063 and the base schema. |
| 7 Dec 2026 | `saved_items.url` stays required. No fake URLs. |
| 7 Dec 2026 | Default search values live in `src/lib/discover/search-defaults.ts`. Values exported from a client component do not reach server pages. |

## Checklist

### Implemented and tested

- [x] **Costing engine v2.** `src/lib/costing/`. Tests: `costing`, `costing-v2`, `saved-costs`.
- [x] **Public catalogue and affordability.** `src/lib/discover/`. Tests: `discover`.
- [x] **Homepage.** `src/components/LandingPage.tsx`, `CostBreakdownDemo.tsx` (runs the real engine for an example family), `DiscoverSearch.tsx`.
- [x] **Discover.** `/discover` (search, filters, "What can I afford?") and `/discover/[id]` (guest-friendly calculator, save).
- [x] **Navigation.** Discover, Saved, Map, Plans, Profile. Discover works for guests. `FirstRunCard` points to it.
- [x] **Cost on every saved place.** `SavedItemCostPanel` on `ItemDetail`, using the editable `CostCalculator`. Replaces the old `CostEstimateCard`.
- [x] **Saved filters.** Budget, category, day or overnight, distance and journey time in `HomeGrid` using `src/lib/costing/saved-filter.ts`.
- [x] **Schedule fields.** Migration `064_experience_schedule.sql`: fixed date, recurring or always available, with dates.
- [x] **Provider scaffolding.** `src/lib/providers/`. Tests: `providers`.
- [x] **Database.** 063 and 064 applied to `dpunimqnmwgisvewhgrp`. Advisors run for the new tables. Two-user RLS check run in a rolled-back transaction.
- [x] **Checks.** `npm run build` passes. Lint has warnings only. 70 of 71 tests pass.

### Walked through in the browser

- [x] 1. Anonymous visitor reaches the homepage with no redirect.
- [x] 2. Postcode, party, children's ages and budget go into the search.
- [x] 3. Results show meaningful estimated ranges.
- [x] 4. Guest save ("Saved on this device"), and signed-in save with the cost.
- [x] 5. Open a saved place, edit the cost, reload, and it persists.
- [x] 6. Saved filters by budget, distance, time and stay.
- [x] 7. Existing accounts, trips, maps and imports still load (route smoke test, all 200).
- [x] Every catalogue detail page (22) loads with and without a starting point.

Screenshots are in `docs/screenshots/`.

### Not deployed

- [ ] Preview deployment on Vercel (needs Vercel access approval)
- [ ] Production deployment (**needs your approval**)
- [ ] Migrations 063 and 064 on whichever Supabase project production actually uses (see below)

### Outstanding

- [ ] **Which Supabase project is real?** `.env.local` points to `yjvztlidisxkxkarjfce`. The Supabase tools can only reach `dpunimqnmwgisvewhgrp`. Migrations are applied only to the second.
- [ ] Review the 22 catalogue prices and official links.
- [ ] Plans: trip totals that do not double-count shared travel (`CalendarView`), then a regression pass on `share/itinerary`.
- [ ] Add `http://localhost:3000/*` and the preview URL to the Google Maps key referrers.
- [ ] Confirm the Vercel production branch and the GitHub default branch (`add-share-url-fe182`).
- [ ] Live providers, one at a time, behind flags, after access and terms are confirmed. See `docs/FIBI-PROVIDERS.md`.
- [ ] Existing, unrelated failures: 14 TypeScript errors in `tests/api/admin-*`, the `isCronAuthorized` test, and three admin and cron suites that fail to load a mock.

## Developer notes

- In dev, the service worker caches JavaScript. After edits, unregister it and clear caches before testing in a browser.
- Public pages use the night theme directly. App pages rely on `dark.css`.
- Run `npx vitest run tests/lib/costing.test.ts tests/lib/costing-v2.test.ts tests/lib/discover.test.ts tests/lib/saved-costs.test.ts tests/lib/providers.test.ts` for this work.

## Environment names

No new required secret. Optional, unused for live calls: `GOOGLE_ROUTES_API_KEY`, `ENABLE_GOOGLE_ROUTES`, `ENABLE_LIVE_PROVIDERS`, `ENABLE_PROVIDER_<KIND>`. Details in `docs/ENV.md`.
