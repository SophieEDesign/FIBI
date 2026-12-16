# FIBI post-soft-launch audit

Updated 15 December 2026. Baseline branch: `feature/post-soft-launch-phase1` from `main` (`dbb0b5f`).

> **Status tables below are partly stale.** Prefer [`FULL_APP_AUDIT.md`](./FULL_APP_AUDIT.md) (16 Dec 2026) for current product/security status. Phase 1–5 deliverables in the footer of this file match the codebase better than the “Missing → Phase N” rows above.

## Status legend

- **Implemented** — code path exists and is wired in UI
- **Partial** — works with known gaps
- **Missing** — not built
- **Needs credentials / ops** — code present; env or vendor setup required
- **Tested** — covered by automated tests or documented manual check in this pass

---

## Costing and trips

| Feature | Status | Notes |
|---|---|---|
| Individual experience costing | Implemented | `SavedItemCostPanel`, `priceSavedItem`, cost scenarios |
| Trip rollup | Partial | `trip-total.ts`: sums tickets/transfers/extras; highest shared travel/parking/food/tolls per outing; highest accommodation once. Overnight treats whole trip as one outing — underestimates multi-destination / multi-hotel holidays |
| Trip cost summary UI | Implemented | `TripCostSummary.tsx` |
| Cost labels on trip cards | Implemented | `CalendarView` / `HomeGrid` |
| Incomplete pricing indicators | Implemented | Never treats unknown as £0 |
| Journey strip on shared costs | Implemented | `share/.../costs` strips distance/MPG/fuel so owner home/vehicle never leak |
| Trip-wide vs daily vs per-experience model | Missing → Phase 3 | First-class trip budget not yet separate from place estimates |
| Expense splitting | Missing | Deferred |
| Automated tests | Tested | `tests/lib/costing-v2.test.ts`, `tests/lib/trip-cost-summary.test.tsx` |

## Sharing

| Method | Status | Notes |
|---|---|---|
| Private share link | Implemented | `/share/itinerary/[token]` |
| `share_costs_visible` toggle | Implemented | Owner UI + `PATCH .../share-costs`; default off |
| Shared cost summary | Implemented | Fetches when toggle on; place totals only |
| Collaborative join | Implemented | Share type collaborate + join flow — budget co-edit needs live QA |
| Copy to account | Partial | Copies places (including notes historically); **does not** copy `cost_scenarios` or `experience_id` — personal costs must be recalculated; canonical links were dropped (fixed in Phase 1) |
| Public published board | Partial | Places + map + save; **no** creator cost display; no “Calculate for me” (Phase 4) |
| Community collections | Partial | Directory boards on Discover; no personalised costing |

## AI enrichment

| Capability | Status |
|---|---|
| Clean titles, place, city/country, category, confidence | Implemented (`/api/ai-enrich`) |
| OpenAI (GPT-4o mini) / Anthropic | Needs credentials — `OPENAI_API_KEY` set on soft-launch project; live path should be smoke-tested |
| Multi-place extraction | Missing → Phase 2 |
| Directory categories / event dates / priced-with-source | Missing → Phase 2 |
| Admin URL → draft | Missing → Phase 2 |
| Key-prefix / content logging | Partial → remove in Phase 2 |

## Discovery

| Issue | Status |
|---|---|
| Hard-coded Trending / rails | Fixed in Phase 1 (FIBI Picks + dynamic selectors) |
| Homepage static teasers | Fixed in Phase 1 |
| HeroCostForm naming | Fixed in Phase 1 (`HeroDiscoverSearch`) |
| International without transport | Browse OK; UK-only origin; copy clarified in Phase 1 |
| Personalised `/discover?from=` SEO | Canonical + noindex in Phase 1 |

## Ops / credentials

| Item | Status |
|---|---|
| Production tracks `main` | Confirmed in soft-launch docs |
| Migrations through `080_*` | Present in repo; confirm applied in Supabase dashboard |
| `ENABLE_GOOGLE_ROUTES` | Must stay `false` until billing + preview QA |
| `RESEND_WEBHOOK_SECRET` | Unset — opens/clicks stay at zero until Resend plan webhook freed |
| Google Maps / Places keys | Present |

## End-to-end journey (acceptance spine)

| Step | Status |
|---|---|
| Social import | Implemented (single place) |
| AI enrichment | Implemented (limited schema) |
| Canonical matching | Partial (moderation queue; not in enrich response) |
| Save → trip → consolidated costs | Implemented |
| Share with authorised costs | Implemented (token shares) |
| Personalised copy / Calculate for me | Phase 4 |

## Stability results (15 Dec 2026)

Branch: `feature/post-soft-launch-phase1` (from `main` @ `dbb0b5f`).

| Check | Result |
|---|---|
| `npm test` | Pass — 148 tests |
| `npx tsc --noEmit` | Pass |
| `npm run lint` | Pass (existing img / hooks warnings only) |
| `npm run build` | Pass |
| Production deploy | **Not promoted** — preview/local only until you sign off |
| Migrations to apply | `081_shared_items_privacy_and_experience_id.sql`, `082_affiliate_link_clicks.sql` |

### Phase deliverables shipped on this branch

1. Cost/share audit doc + copy-trip privacy (`experience_id` retained, notes/scenarios not copied)
2. Dynamic Discover rails (FIBI Picks, Recently added); homepage teasers from published catalogue; `HeroDiscoverSearch`; Discover SEO canonical/noindex
3. Expanded `/api/ai-enrich` (multi-place, directory categories, price-with-source scrub); admin URL → draft
4. Trip total multi-day / multi-stay improvements; `trip-days` + deterministic `suggest-days`
5. **Calculate this trip for me** on private shares + public boards
6. Affiliate click table + logging; analytics helper; Resend webhook ops note
