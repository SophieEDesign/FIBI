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
| 0 | Baseline doc + migration confirm | Done (084/088 live; 089 applied) |
| 1 | Content readiness + publish gates | Done |
| 2 | Accommodation | Done (editor fields, Discover rail, stay costing tests) |
| 3 | Destination pages | Done (`/discover/in/[slug]` + sitemap) |
| 4 | For You | Done (personalised rail + cold start) |
| 5 | Events architecture | Done (ingest DTO, import API, expiry cron) |
| 6 | Marketing / analytics | Done (licensed media packs + event wiring) |
| 7 | Integration tests | Done — 200 tests; see PRE_PROMOTE_QA content checklist |

### Accommodation import note

Bundled CSV: `data/FIBI-accommodation-catalogue.csv`. Admin Content Studio
“Import places to stay” dry-run then import as drafts (`places_to_stay`). Never auto-publishes.
Mapper covered by `tests/lib/catalogue-import.test.ts`.
