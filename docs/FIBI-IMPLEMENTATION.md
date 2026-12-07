# FIBI implementation checklist

Positioning: **Less scrolling. More living.**

UK English. GBP. Mobile first. Keep accounts, saves, maps, trips, sharing and the current visual system.

Branch: `feature/experience-costing`.

Nothing here is deployed. Migration `063` is not applied to any database.

## Decision log

| Date | Decision |
| --- | --- |
| 7 Dec 2026 | Base the work on `main` (`4e49f18`), not `add-share-url-fe182`. |
| 7 Dec 2026 | Keep home postcode, party and vehicle data on `travel_profiles`, not `profiles`. Admin tools read `profiles`. |
| 7 Dec 2026 | Money is integer pence. Fuel uses imperial MPG and litres (`4.54609` litres per gallon). |
| 7 Dec 2026 | A blank tolls field is left out of the total. Blank parking or tickets stay unknown and the total stays incomplete. |
| 7 Dec 2026 | Food is either a group total or a daily allowance, never both. |
| 7 Dec 2026 | Live Google Routes is not called. Distance is typed. Postcodes.io is used only to store a centroid after save, and only if the lookup succeeds. |
| 7 Dec 2026 | `saved_items.url` stays required until a later migration. No fake URLs. |
| 7 Dec 2026 | Shared trip SQL keeps its column list, so home profile and cost rows are not on public boards. |

## Phase 0

- [x] Read migrations `supabase/migrations/001_initial_schema.sql` through `062_refresh_system_update_oct_2026.sql`
- [x] Record routes, env names and existing product areas in `docs/FIBI-REPO-AUDIT.md`
- [x] Run lint, TypeScript and Vitest. Record existing failures separately.
- [x] Create `feature/experience-costing`
- [ ] Confirm the Vercel production branch in the dashboard before any deploy
- [ ] Apply migration 063 on a development database only, after review

## Phase 1

- [x] **1A profile.** `supabase/migrations/063_travel_profiles_and_costing.sql`, `src/lib/travel-profile.ts`, `src/app/api/travel-profile/route.ts`, `src/components/TravelProfileForm.tsx` on `src/app/(protected)/profile/page.tsx`
- [x] **1B kind, partial.** Optional `experience_kind` and related columns in migration 063. Selector: `src/components/ExperienceKindField.tsx` inside `src/components/ItemDetail.tsx`. URL is still required. Old categories are unchanged.
- [x] **1C engine.** `src/lib/costing/` and `tests/lib/costing.test.ts`. Worked example: 240 return miles, 40 MPG, £1.40/litre → £38.19 fuel; plus £10 parking, £40 tickets and £30 food → £118.19. Missing tickets do not become a complete £78.19.
- [x] **1D manual route.** `src/lib/costing/providers/route.ts`. Google adapter returns nothing and does not send a request.
- [x] **1E detail card, partial.** `src/components/CostEstimateCard.tsx` and `POST /api/costs/estimate`. Saving uses `cost_scenarios` when the migration exists. Saved-grid budget filter is not built yet.
- [ ] **1E filter.** Budget, journey time and “complete estimates only” on `src/components/HomeGrid.tsx`
- [ ] **1F plans.** Trip totals that do not double-count shared travel, in `src/components/CalendarView.tsx`. Regression pass on share (`src/app/share/itinerary/[token]/page.tsx`) after migration 063.
- [ ] Two-user RLS check on `travel_profiles` and `cost_scenarios` once a development database has the migration
- [ ] Browser pass of profile save and estimate while signed in

## Later phases

Do not start these until the day-trip estimate is reviewed.

- [ ] Phase 2 events. No Ticketmaster or Skiddle calls until access and terms are confirmed. See `docs/FIBI-PROVIDERS.md`.
- [ ] Phase 3 stay, flight, rail and ferry adapters, one provider at a time, behind flags
- [ ] Phase 4 date and budget comparison, using labelled samples only
- [ ] Phase 5 affiliate disclosure and premium flags. No checkout and no package sales

## How to continue in a new session

1. Stay on `feature/experience-costing`.
2. Apply `supabase/migrations/063_travel_profiles_and_costing.sql` to the development database only.
3. Run `npm test -- tests/lib/costing.test.ts`.
4. Sign in, save a home profile, open a saved place, and run “What would it cost?”.
5. Next code task: budget filter on the saved grid, using stored scenarios only. Do not call a paid API from the grid.

## Environment names

No new required secret. Optional names, unused for live calls: `GOOGLE_ROUTES_API_KEY`, `ENABLE_GOOGLE_ROUTES`. Details in `docs/ENV.md`.
