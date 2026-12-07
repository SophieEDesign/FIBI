# FIBI implementation checklist

Positioning: **Less scrolling. More living.**
Journey: **Discover → Save → Price → Plan → Go.**

UK English. GBP. Mobile first. Accounts, saves, maps, trips, sharing, calendars and social imports are kept.

Branch: `feature/experience-costing`. Updated 7 December 2026.

## Status in one line

Built and tested locally. Pushed to the branch. **Not deployed to production.** Migrations 047, 055, 056, 058–068 applied to live Supabase project `yjvztlidisxkxkarjfce` on 7 Dec 2026 (after a local data dump).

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
| Plans: trip totals | Real. `src/lib/costing/trip-total.ts`, shown in `CalendarView` (trip view and trip cards). Journey, parking, tolls and food count once per day, or once per overnight trip. A stay counts once. Tickets, transfers and extras are added up. Missing prices keep the total incomplete. |
| Plans: shared itineraries and public boards | **No cost shown.** Off by default so a home postcode or private budget never leaks. An owner-controlled toggle is not built. |

## Decision log

| Date | Decision |
| --- | --- |
| 7 Dec 2026 | Base the work on `main` (`4e49f18`), not `add-share-url-fe182`. |
| 7 Dec 2026 | Home postcode, party and vehicle data live on `travel_profiles`, not `profiles`. |
| 7 Dec 2026 | Money is integer pence. Fuel uses imperial MPG and litres (`4.54609` litres per gallon). |
| 7 Dec 2026 | Price statuses: `calculated`, `estimated`, `live`, `manual`, `unknown`. Unknown is never zero. |
| 7 Dec 2026 | Estimates show a range (about ±15%, road estimate 0.85 to 1.25). |
| 7 Dec 2026 | Estimated rows are held in whole pounds (low down, high up), so the rows add up to the total shown. Calculation version 3. |
| 7 Dec 2026 | Verdicts: `fits`, `borderline`, `over`, `might_fit`, `no_budget`. An incomplete estimate is never "fits". A known part already over budget is `over`. |
| 7 Dec 2026 | **Changed:** estimated road distance is allowed as a labelled range. Straight line itself is still refused for fuel. |
| 7 Dec 2026 | Free (a typed 0) displays as "Free". A blank stays "Not priced yet". |
| 7 Dec 2026 | Guests save to the device (`fibi_guest_saves`). Signed-in saves fall back across migrations 064, 063 and the base schema. |
| 7 Dec 2026 | `saved_items.url` stays required. No fake URLs. |
| 7 Dec 2026 | Trip totals: travel, parking, tolls and food once per outing (a day, or the whole trip when overnight, using the highest figure). A stay once per trip. Tickets, transfers and extras added up. |
| 7 Dec 2026 | Do not delete `.next` while a dev server runs. It corrupts the build cache and every page returns a 500. The project sits on Google Drive, which makes this easier to hit. |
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
- [x] **Trip totals in Plans.** `trip-total.ts`, `trip-places.ts`, `use-cost-data.ts`, `TripCostSummary.tsx`. Tests: `trip-costs` (11), `trip-cost-summary` (4, rendered with real data).
- [x] **Costs easier to find when signed in.** Saved: a visible "What can I afford?" button, an "Add your starting point" prompt, and a card chip that links to Profile when there is no starting point.
- [x] **Provider scaffolding.** `src/lib/providers/`. Tests: `providers`.
- [x] **Database.** 047, 055, 056, 058–068 applied to live `yjvztlidisxkxkarjfce` on 7 Dec 2026. Local data dump first. Advisors run after.
- [x] **Checks.** `npm run build` passes. Lint has warnings only. 106 of 107 tests pass.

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
- [x] Migrations 047, 055, 056, 058–068 on live `yjvztlidisxkxkarjfce` (7 Dec 2026)

### Outstanding

- [x] **Production database catch-up.** Applied to `yjvztlidisxkxkarjfce` on 7 Dec 2026. Backup: `backups/yjvztlidisxkxkarjfce-20261207T184502Z`. 057 was already present. Advisors: intentional public board RPCs flagged as SECURITY DEFINER; several admin tables have RLS with no policies (service-role only).
- [ ] Review the Edinburgh Fringe entry. A single "ticket" price does not fit it. It is also on the homepage teaser and in seed migration 066.
- [ ] Review the 22 catalogue prices and official links.
- [ ] Plans: a signed-in browser pass of the trip total against a database that has migrations 063 and 064 (covered by unit and render tests, plus `docs/screenshots/plans-trip-cost-preview.png` from the real total helper).
- [ ] Plans: an owner-controlled option to show a trip total on a shared itinerary.
- [ ] Parking is counted once per day. Two venues with separate car parks will be slightly under-counted. Revisit if it matters.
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
