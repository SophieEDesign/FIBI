# FIBI — Content, destinations and product integration

**Started:** 16 December 2026  
**Baseline:** `main` (parallel to stabilize/security track)  
**Production promote:** Blocked until stabilize (migration `087` + signed-in QA) **and** this phase’s tests pass.

Homepage positioning stays as-is. No redesign. Tagline remains *Less scrolling. More living.*

## Migration confirm (live Supabase project `yjvztlidisxkxkarjfce`)

| Migration | Live | Notes |
|---|---|---|
| `084_content_studio_catalogue` | **Applied** (`20261215193652`) | Content Studio fields, media candidates, artifacts |
| `088_accommodation_catalogue` | **Applied** (`20261216175155`) | `places_to_stay` + stay metadata columns |
| `087_lock_itinerary_shares_select` | **Applied** (`20261216175403`) | Stabilize P0 |

## Audit snapshot at phase start

| Area | Status | Gap addressed in this phase |
|---|---|---|
| Content Studio | Partial | Readiness score, URL/date verify, media promote, publish gates |
| Accommodation | Schema + CSV present | Editor fields, Discover wiring, multi-stay costing |
| Destination pages | Guides only | `/discover/in/[slug]` experience hubs |
| For You | Curated collections | Personalised rail + cold-start boards |
| Events | Manual occurrences | Provider-independent ingest + expiry (no paid APIs) |
| Analytics | Helper mostly unused | Wire product events |
| Tests | Unit costing strong | Journey + readiness + privacy + enrich limits |

## Promote gate

- [ ] `npm test` / `tsc` / `lint` / `build` green
- [ ] Content destinations QA checklist signed off (see end of this doc + `PRE_PROMOTE_QA.md`)
- [ ] Stabilize blockers cleared

## Workstream status

Tracked in implementation; update when each ships.

| WS | Focus | Status |
|---|---|---|
| 0 | Baseline doc + migration confirm | Done |
| 1 | Content readiness + publish gates | In progress |
| 2 | Accommodation | Pending |
| 3 | Destination pages | Pending |
| 4 | For You | Pending |
| 5 | Events architecture | Pending |
| 6 | Marketing / analytics | Pending |
| 7 | Integration tests | Pending |
