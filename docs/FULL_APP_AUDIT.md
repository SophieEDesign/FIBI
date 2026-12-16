# FIBI full app audit

**Date:** 16 December 2026  
**Baseline:** `main` @ `97790cc` (tracks `origin/main`)  
**Scope:** Product completeness, security, code health, ops readiness  
**Method:** Static code review + local stability gates. Live Supabase advisor / applied-migration list and dashboard toggles were **not** re-queried this pass — treat those as verify-live.

This report consolidates and updates findings from older audits. Prefer this file for prioritisation.

| Older doc | Role after this audit |
|---|---|
| [`POST_SOFT_LAUNCH_AUDIT.md`](./POST_SOFT_LAUNCH_AUDIT.md) | Feature history (15 Dec). Upper tables are stale; footer “Phase deliverables” still useful. |
| [`FIBI-REPO-AUDIT.md`](./FIBI-REPO-AUDIT.md) | Historical (7 Dec). Superseded for status. |
| [`GO_LIVE_SOFT_LAUNCH.md`](./GO_LIVE_SOFT_LAUNCH.md) | Still the ops checklist to tick. |
| [`PRE_PROMOTE_QA.md`](./PRE_PROMOTE_QA.md) | Still the signed-in / PWA manual pass. |
| [`API_AUTH.md`](./API_AUTH.md) | Stale — rewrite after P0/P1 fixes. |
| [`SUPABASE_SECURITY_LINTS.md`](./SUPABASE_SECURITY_LINTS.md) | Still valid for leaked-password + Maps referrers. |
| Root `SYSTEM_AUDIT.md`, `ADMIN_AUDIT.md`, `LOGIN_AUDIT.md`, `PROFILE_AUDIT.md` | Historical. Do not treat as current. |

---

## Executive summary

FIBI is a soft-launch-ready Discover → Save → Price → Plan PWA on Next.js 15 + Supabase + Vercel. Core journeys are implemented and automated gates are green. Soft-launch product phases 1–5 are largely in code; remaining product gaps are intentional (expense split, first-class trip budget) or UX wiring (multi-place save, suggest-days UI).

**Stabilize branch:** `fix/stabilize-security-p0-p1` addresses S1–S4 (+ basic security headers). **Apply migration `087` in Supabase before promote.** Re-verify live after deploy.

| Dimension | Verdict |
|---|---|
| Product | Soft-launch spine works; doc tables outdated; a few shipped APIs lack UI |
| Security | Strong admin/RLS patterns overall; **one P0 share-token enumeration**; several P1/P2 |
| Code health | Gates green (175 tests); large UI files; thin E2E/API coverage of critical paths |
| Ops | Env mostly set; migrations 080–086 + dashboard toggles need confirm; signed-in QA open |

**Overall health:** Good with blockers  
**Promote readiness:** Not yet — fix P0, confirm migrations, run signed-in QA

---

## Stability gates (16 Dec 2026)

| Check | Result |
|---|---|
| `npm test` | **Pass** — 32 files, **175** tests |
| `npx tsc --noEmit` | **Pass** |
| `npm run lint` | **Pass** — warnings only (`no-img-element`, `react-hooks/exhaustive-deps`) |
| `npm run build` | **Pass** — Next.js 15.5.9 |
| Working tree | Unrelated local edits under `public/guides/` + HowTo components (not part of this audit) |

---

## 1. Product

### Status legend

- **Implemented** — code + UI wired  
- **Partial** — works with known gaps  
- **Missing** — not built  
- **Needs ops** — code present; env / vendor / migration required  

### Soft-launch acceptance spine

| Step | Status | Notes |
|---|---|---|
| Social import | Implemented | `QuickSaveForm`, `/api/metadata`, `/api/oembed` |
| AI enrichment | Partial | API multi-place; save UI uses first place only |
| Canonical matching | Partial | Moderation queue; not fully in enrich response |
| Save → trip → costs | Implemented | Place + trip rollup; overnight multi-stay still imperfect |
| Share with authorised costs | Implemented | Token shares + `share_costs_visible` + journey strip |
| Calculate for me | Implemented | Shares + public boards (`CalculateTripForMe`, `/api/trips/personalise-cost`) |

### Area matrix

| Area | Status | Evidence |
|---|---|---|
| Save / import | Implemented | `QuickSaveForm.tsx`, guest `/add` + `/saved` |
| Enrich | Partial | `/api/ai-enrich`; multi-place extracted, not multi-saved |
| Discover | Implemented | Rails (`FIBI Picks`), catalogue, `HeroDiscoverSearch` |
| Costing | Partial | Place + trip rollup + `trip_expense_lines`; no budget envelope / split |
| Trips / Plans | Partial | Calendar, day assign, costs; `suggest-days` API with **no UI** |
| Map | Implemented | `MapView.tsx` (needs Maps key + referrers) |
| Sharing | Implemented | View / copy / collaborate; cost toggle default off |
| Boards / collections | Implemented | Publish board, `/board/[slug]`, Calculate for me |
| Guides | Implemented | Public + app + admin CRUD |
| Admin | Implemented | Experiences, moderation, content, emails, push, people |
| Email / push | Needs ops | Platform present; Resend webhook secret unset → opens/clicks 0 |
| PWA | Implemented | Manifest, SW, Android share target; iOS paste-only (documented) |

### Doc drift vs `POST_SOFT_LAUNCH_AUDIT.md`

Upper tables still mark multi-place enrich, admin URL→draft, directory categories, and Calculate for me as Missing/Phase 2–4. **Code and the “Phase deliverables shipped” footer are the source of truth.** Refresh that doc after this audit.

### Still Missing (intentional / later)

| Feature | Notes |
|---|---|
| Expense splitting | No settle / who-owes flows |
| First-class trip budget | Rollup of estimates only, not a trip budget object |
| Partner live providers / checkout | Behind flags; post soft-launch |
| OAuth social login | Email/password only |
| Trip moodboard WIP | Branch `feature/trip-plan-wip` — not in promote |

### Highest product risks for soft-launch users

1. Migrations **080–086** not confirmed applied → share privacy, expenses, admin email modules may silently degrade  
2. Multi-place enrich unused in save UX → multi-mention posts lose places  
3. Overnight trip rollup underestimates multi-hotel holidays  
4. `ENABLE_GOOGLE_ROUTES=false` → coarse travel estimates until billing + preview  
5. Collaborator “fair share” expectations vs no expense split  

---

## 2. Security

Static review only. Confirm live RLS with Supabase Advisor after migration apply.

### Prioritised findings

| ID | Sev | Area | Finding | Where |
|---|---|---|---|---|
| S1 | **P0** | Share tokens | ~~Public SELECT listed active tokens~~ → **Fixed** in `087_lock_itinerary_shares_select.sql` (owner SELECT only + `join_itinerary_via_share_token`). Apply migration live. | `087_*` |
| S2 | **P1** | XSS | ~~`innerHTML` entity decode~~ → **Fixed** (`decodeHtmlEntitiesInUrl`). | `src/lib/image-proxy.ts` |
| S3 | **P1** | Image proxy | ~~Open redirect + untyped body~~ → **Hardened** (allowlist hops, image-only, nosniff, 5MB cap, rate limit). | `src/app/api/image-proxy/route.ts` |
| S4 | **P1** | Auth | ~~Unauthenticated sync-email-confirmed~~ → **Removed**. | (deleted route) |
| S5 | **P2** | Rate limits | In-memory maps per instance — weak on serverless. | `src/lib/rate-limit.ts`, `src/lib/ai-enrich/rate-limit.ts` |
| S6 | **P2** | Paid APIs | Guest enrich (`allowEnrichAccess`) + unauthenticated `/api/routes/estimate` → Google/LLM spend abuse. | `src/lib/auth.ts`, `src/app/api/routes/estimate/route.ts` |
| S7 | **P2** | Profiles | Users can UPDATE own profile columns including `email_verified_at` (role blocked elsewhere). | `013_create_profiles.sql` + later |
| S8 | **P2** | Headers | No CSP / X-Frame-Options / nosniff / Referrer-Policy in `next.config`. | `next.config.ts` |
| S9 | **P2** | Fetch bounds | Metadata/oembed body size/time not capped after headers. | `metadata` / `oembed` routes |
| S10 | **P2** | SSRF residual | Hop-by-hop checks exist (`safeFetchWithRedirects`); DNS rebinding window remains. | `src/lib/ssrf.ts` |
| S11 | **P2** | Data hygiene | `backups/` + `.env.local` in Google Drive-synced folder (gitignored but cloud-synced). | Workspace layout |
| S12 | **P3** | Cron | Bearer compare not timing-safe; both `CRON_KEY` and `CRON_SECRET` accepted. | `src/lib/run-email-automations.ts` |
| S13 | **P3** | CSRF / GET | `GET /api/auth/signout` has side effects. | `src/app/api/auth/signout` |
| S14 | **P3** | Analytics flood | Unauth service-role writes on guide view + affiliate go (no rate limit). | `travel-guides/.../view`, `go/[id]` |
| S15 | **P3** | Docs | `API_AUTH.md` wrong on `/add`, places/ai-enrich auth, founding-followup, incomplete route list. | `docs/API_AUTH.md` |

### What’s working well

- Admin APIs use `requireAdmin`; role escalation blocked by trigger `039`  
- Browser client uses anon key only; service role stays server-side  
- Share cost endpoint strips journey/fuel/home when costs visible  
- SSRF hop checking on metadata/oembed/persist-thumbnail (improved since Dec 7 audit)  
- Signup: Turnstile + DB-backed rate limit  
- Resend webhook fails closed without secret  

### Recommended fix order (security)

1. **Today:** S1 (drop public SELECT on `itinerary_shares`; resolve shares only via SECURITY DEFINER RPC / service role by token). S2 (regex decode, not `innerHTML`). Delete or lock S4.  
2. **This week:** S3 image-proxy hardening; security headers; tighten guest spend (S6); confirm migrations **081** applied (notes privacy).  
3. **Next:** Restrict profile column updates (S7); durable rate limits (S5); refresh `API_AUTH.md` (S15).

---

## 3. Code health

### Architecture snapshot

| Layer | Choice |
|---|---|
| App | Next.js 15 App Router, React 19, TypeScript, Tailwind |
| Data / auth | Supabase (Postgres + Auth + RLS + Storage) |
| Host | Vercel (`fibi.world`), project `fibi` |
| Surface | ~103 API `route.ts` files; migrations through `086_*` |

### Hotspots (maintainability)

| File | Approx size | Note |
|---|---|---|
| `CalendarView.tsx` | ~3500 lines | Primary trip UI — split candidate |
| `HomeGrid.tsx` | ~1700 | Saved places home |
| `ItemDetail.tsx` | ~1600 | Place detail |
| `MapView.tsx` | ~1200 | Maps |
| `_unused/AddItemForm.tsx` | ~2100 | Quarantined — do not import |

### Test coverage

**Strong:** costing, trip totals, discover rails, catalogue import, experience matching, AI enrich parse, admin/cron auth gates, Google Routes (flagged).

**Thin / missing route tests:** signup/confirm, share join + add-to-account, QuickSave / guest save, discover save, itinerary publish/expenses/share APIs.

### Brand / UX spot-check

Landing and nav copy align with brand voice (calm, clear). Empty states (“No saved places yet…”) are on-brand. Mild generic “Create your first trip” in calendar — low priority polish.

### Lint themes

Widespread `no-img-element` (intentional for external CDNs in many places). Several `exhaustive-deps` warnings in large clients (`HomeGrid`, `MapView`, `ItemDetail`, `SharedItineraryView`). Non-blocking.

---

## 4. Ops readiness

### Open go-live checklist (from docs + this pass)

| Item | Status |
|---|---|
| Soft-launch features on `main` | Yes |
| Guest smoke on production | Done (15 Dec) |
| Signed-in QA (`PRE_PROMOTE_QA.md`) | **Open** |
| Device / PWA QA | **Open** |
| Migrations `080`–`086` applied in Supabase | **Verify live** |
| `ENABLE_GOOGLE_ROUTES` | Keep `false` until billing + preview |
| Maps HTTP referrers | **Dashboard** — confirm |
| Leaked-password protection | **Dashboard** — still WARN as of 15 Dec |
| `RESEND_WEBHOOK_SECRET` | Unset — opens/clicks stay 0 (plan limit) |
| Production promote after stabilize | Blocked by P0 + signed-in QA |

### Migrations 080+ (repo present; apply order)

| Migration | Need |
|---|---|
| `080_hubspot_contacts_and_email_modules.sql` | Yes — admin people / email modules |
| `081_shared_items_privacy_and_experience_id.sql` | **Yes first** — nulls shared notes; `experience_id` |
| `082_affiliate_link_clicks.sql` | Optional for reporting (`/api/go` soft-fails) |
| `083_trip_expense_lines.sql` | Yes — expenses API / trip totals |
| `084_content_studio_catalogue.sql` | Yes for admin content studio |
| `085_fix_experience_official_urls.sql` | Cosmetic / idempotent |
| `086_example_plan_a_little_time.sql` | Yes for new starter plan; review backfill |

Note: two files share prefix `074_*` (mailing list + seed campaign). Confirm both recorded in `schema_migrations`.

### Env flags to leave off until ready

- `ENABLE_GOOGLE_ROUTES`  
- `ENABLE_LIVE_PROVIDERS` / `ENABLE_PROVIDER_*`  

---

## 5. Prioritised backlog

### P0 — before promote

| ID | Action |
|---|---|
| S1 | Fix `itinerary_shares` public SELECT enumeration; serve shares only by token via RPC/admin |
| OPS | Confirm `081` (+ `080`, `083`, `084`, `086` as needed) applied |
| OPS | Do not promote until S1 is live |

### P1 — same stabilize week

| ID | Action |
|---|---|
| S2 | Replace `innerHTML` entity decode in `getProxiedImageUrl` |
| S3 | Harden image-proxy (type check, nosniff, size, hop allowlist, rate limit) |
| S4 | Delete or fully lock `sync-email-confirmed` |
| OPS | Signed-in + PWA QA on production |
| DOC | Refresh `POST_SOFT_LAUNCH_AUDIT.md` status tables; rewrite `API_AUTH.md` |

### P2 — next iteration

| ID | Action |
|---|---|
| S5–S10 | Durable rate limits; guest spend caps; profile column lock; security headers; fetch bounds |
| PROD | Wire multi-place enrich into save UX |
| PROD | Wire `suggest-days` into Plans UI (or hide API until then) |
| TEST | Route tests for signup, share join, save, expenses |
| OPS | Maps referrers; leaked-password protection; Resend webhook when plan allows |
| DEBT | Split `CalendarView` / reduce hotspot size |

### P3 — backlog

| ID | Action |
|---|---|
| S12–S14 | Timing-safe cron; POST-only signout; rate-limit view/go counters |
| PROD | Expense splitting; first-class trip budget; multi-stay rollup accuracy |
| PROD | Partner providers behind flags after legal review |
| BRAND | Soften “Create your first trip” copy |
| TOOL | Migrate off deprecated `next lint` when convenient |

---

## 6. Suggested next engineering pass

A single stabilize PR (or short series) should:

1. Migration: replace public `itinerary_shares` SELECT with owner-only + token RPCs (and fix any join/add-to-account paths that relied on client SELECT).  
2. Delete `src/app/api/auth/sync-email-confirmed`.  
3. Safe entity decode + image-proxy hardening.  
4. Apply pending migrations in Supabase; re-run Security Advisor.  
5. Update `docs/API_AUTH.md` and soft-launch status tables.  
6. You: complete signed-in + PWA checklists, then promote.

---

## Appendix A — Nav / route map (current)

**Bottom nav:** Discover → Collections (“For you”) → Saved (`/app`) → Map → Plans (`/app/calendar`) → Profile  

**Middleware protects:** `/app`, `/item`, `/profile` only (`/add` and `/saved` are intentionally public for guests).

## Appendix B — Related internal paths

- Auth helpers: `src/lib/auth.ts`, `src/lib/admin.ts`  
- Costing: `src/lib/costing/`  
- Discover: `src/lib/discover/`  
- SSRF: `src/lib/ssrf.ts`  
- Design skill: `.cursor/skills/fibi-design/`  
- Brand voice: `docs/BRAND_VOICE.md`
