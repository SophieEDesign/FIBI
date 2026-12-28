# FIBI full app audit

**Date:** 28 December 2026  
**Baseline:** `main` @ `a01a947` (live production deployment)  
**Scope:** Product, security and privacy, email and admin, code health, ops readiness  
**Method:** Code review, isolated test/type/build gates, read-only live Supabase checks and advisors, Vercel env names, deployments and 7-day runtime errors, and signed-out smoke checks on www.fibi.world. No app code or data was changed.

This replaces the 16 December audit. S1–S15 keep their earlier numbers; new findings start at S16.

Uncommitted email, admin and CRM work was in the working tree during this pass, including migrations `095`–`098`. It is **not** part of this baseline and was not reviewed. Re-check the email and admin findings once it lands.

| Older doc | Role after this audit |
|---|---|
| [`POST_SOFT_LAUNCH_AUDIT.md`](./POST_SOFT_LAUNCH_AUDIT.md) | Feature history (15 Dec). Mostly stale. |
| [`FIBI-REPO-AUDIT.md`](./FIBI-REPO-AUDIT.md) | Historical (7 Dec). |
| [`GO_LIVE_SOFT_LAUNCH.md`](./GO_LIVE_SOFT_LAUNCH.md), [`PRE_PROMOTE_QA.md`](./PRE_PROMOTE_QA.md) | Out of date with current features. |
| [`API_AUTH.md`](./API_AUTH.md), [`ENV.md`](./ENV.md) | Drifted. Refresh. |
| [`SUPABASE_SECURITY_LINTS.md`](./SUPABASE_SECURITY_LINTS.md) | Leaked-password protection still open. |
| Root `SYSTEM_AUDIT.md`, `ADMIN_AUDIT.md`, `LOGIN_AUDIT.md`, `PROFILE_AUDIT.md`, `PROGRESS_AUDIT.md` | Historical. |

---

## Executive summary

FIBI has grown since the last audit into a broader product: accommodation catalogue, destination hubs, public and creator boards with claims, For you, Google sign-in, consent-aware email, board digest and a redesigned Plans area. The earlier P0 is fixed in production and all migrations through `094` are applied.

Most of the new risk sits in those new areas. Board publishing and privacy, login redirects, automatic email confirmation, marketing consent and saving stays need attention before wider promotion.

| Dimension | Verdict |
|---|---|
| Product | Core journeys work. Saving catalogue stays is broken, and sharing, costs and naming have visible gaps. |
| Security | No P0 found. Five P1 issues across boards, saved places and authentication. |
| Email and admin | Consent foundations are better. Verification and delivery safeguards are still weak. |
| Code health | 389 tests pass and the build succeeds. Type checking fails in four test files, and CI lets that through. |
| Ops | Migrations are current. The Resend webhook secret is still missing. Signed-in QA was not repeated. |

**Overall health:** Good spine, with several P1 issues to close  
**Readiness for wider launch:** Hold promotion until the P1 items are fixed or accepted

### Fixes since this audit

A first pass of fixes has been made. Apply `supabase/migrations/099_board_and_saved_item_guards.sql` in Supabase for the database fixes to take effect.

| ID | Status |
|---|---|
| S16, S17, S28 | Fixed by migration `099`. Boards approved earlier can still be edited without a fresh review. |
| S18, S24 | Fixed once the app is deployed and `099` is applied. |
| S19, S23 | Fixed in code. |
| P1, P2, P3, P5, P19 | Fixed in code. |
| P7 | Withdrawn. The Paste button is on the first-run card. |
| P18 | Fixed for login and the callback. |
| Type check | Repaired, and CI now fails on type errors. |
| S20, E1 | Waiting on a decision about how unverified accounts should be treated. |
| E2 | The in-progress email work has quarantined the backfill script and records consent. |

---

## Stability gates (28 Dec 2026)

| Check | Result |
|---|---|
| `npm test` | **Pass** — 66 files, **389** tests |
| `npx tsc --noEmit` | **Fail** — 5 errors, all in test fixtures (`directory-privacy`, `experience-matching`, `experiences-costing`, `share-privacy`) |
| Lint (during build) | **Pass** — 45 warnings |
| `npm run build` | **Pass** — Next.js 15.5.9. Logs a handled sitemap dynamic-usage message. |
| CI (`.github/workflows/ci.yml`) | Runs tests. Type check has `continue-on-error: true`. No lint or build step. |
| Production | `a01a947` deployed. Public pages, sitemap, robots and `/api/version` respond. `/oembed-test` is 404. |

### Live snapshot

| Measure | Count |
|---|---|
| Accounts | 64 (none anonymous) |
| Saved places | 480 |
| Trips / boards | 80 |
| Experiences | 24 published, 156 draft |
| Public board links in sitemap | 13 (8 approved, 5 unlisted) |
| Accounts with `marketing_opt_in = true` | 64 of 64 |
| Accounts without `email_verified_at` | 61 |
| Email opt-outs / mailing-list subscribers | 0 / 0 |
| Latest email log | 11 Dec |

---

## 1. Product

### Area matrix

| Area | Status | Notes |
|---|---|---|
| Save / import | Implemented | `QuickSaveForm`, metadata and oEmbed previews, guest `/add`. `/app/add` redirects to `/add`. |
| Enrich | Partial | Multi-place results are still saved as one place. |
| Discover | Partial | Catalogue, rails, search and destination hubs work. Stays cannot be saved (P1). |
| For you / collections | Implemented | Personalised from taste preferences. |
| Plans | Partial | Redesigned Plans area. `suggest-days` still has no UI. Mobile has a back control from places; desktop does not. |
| Costing | Partial | Trip totals, expenses and viewer pricing work. Stay and travel maths have gaps. |
| Map | Implemented | Google Maps with Places input. |
| Sharing and boards | Partial | Publishing, claims, creator boards and signup return are live. See sharing fixes below. |
| Guides | Implemented | Public, admin and `/guides` redirects. |
| Auth | Partial | Email/password, magic link and Google sign-in. Verification semantics are muddled. |
| Admin and email | Partial | Content studio, readiness checks, campaigns, automations, digest and status sync. |
| PWA | Partial | Update prompt added. Service worker registers only on `/app`, and the installed app opens the landing page. |

### Product findings

| ID | Sev | Finding | Where |
|---|---|---|---|
| P1 | **P1** | Discover saves `experience_kind: 'places_to_stay'`, which the live database constraint rejects. Saving a stay fails. If a guest saved one, the whole guest merge fails, and any pending board is recreated on retry. | `src/lib/discover/save.ts`, `src/lib/guest-saves.ts` |
| P2 | **P1** | Choosing collaborate changes an existing copy link to collaborate in place. Everyone holding that link can then join the trip. | `src/app/api/itinerary/share/route.ts` |
| P3 | **P2** | The manual “Stay” option stores `accommodation`, which costing does not treat as a stay. | `src/components/ExperienceKindField.tsx`, `src/lib/costing/saved-item.ts` |
| P4 | **P2** | On a dated overnight plan, the return journey is counted on every day, and priced legs between places are added on top. The viewer estimate stops at 40 places. | `src/lib/costing/trip-total.ts`, `src/lib/costing/viewer-trip.ts` |
| P5 | **P2** | Claim copy says “Claiming lets you edit this board.” Approval only adds credit. | `src/components/ClaimBoardPanel.tsx`, `src/app/api/admin/moderation/claims/[id]/route.ts` |
| P6 | **P2** | “Copy link” in the trip share popover reopens the share flow instead of copying. | `src/components/CalendarView.tsx` (`onCopyLink`) |
| P8 | **P2** | Guest saves can finish merging after Saved has loaded, so they may not appear until refresh. | `src/app/(protected)/layout.tsx` |
| P9 | **P2** | Saving a board drops catalogue links and dates. Signing in from a board header automatically copies that board into the person's plans through `?save=1`. | `src/app/api/board/[slug]/save/route.ts`, `src/lib/auth-redirect.ts` |
| P10 | **P2** | Geography is hard-coded. Catalogue items without coordinates are placed in London, Discover saves default to the United Kingdom unless the place is France, and structured data always says GB. | `src/lib/experiences/mappers.ts`, `src/lib/discover/save.ts`, `src/app/discover/[id]/page.tsx` |
| P11 | **P2** | Destination hubs count one experience more than once when city and region share a slug, so a listed hub can return 404. | `src/lib/discover/destinations.ts` |
| P12 | **P2** | Boards print stored categories as-is, which can show JSON such as `["Food"]`. | `src/components/TripBoardView.tsx` |
| P13 | **P2** | Occurrence import uses `ON CONFLICT` on a partial unique index, which Postgres cannot use this way, so the import is expected to fail. | `src/app/api/admin/experiences/[id]/occurrences/import/route.ts` |
| P14 | **P2** | The installed app starts at `/?source=pwa` and shows the landing page. The service worker is only registered from `/app`. | `public/manifest.json`, `src/app/page.tsx`, `src/app/(protected)/app/page.tsx` |
| P15 | **P3** | Discover shows “Join free” and “Sign in” to signed-in members. | `src/app/discover/page.tsx` |
| P16 | **P3** | The empty-trip heading uses a fixed dark colour, so it is hard to read in darker themes. | `src/components/CalendarView.tsx` |
| P17 | **P3** | Profile stats count every saved place the person can see, including shared ones. | `src/app/(protected)/profile/page.tsx` |
| P18 | **P3** | A redirect cookie set on the login page lingers after a password sign-in and can be reused by a later Google or email link. A malformed cookie value can break the callback. | `src/lib/auth-redirect.ts`, `src/app/auth/callback/route.ts` |
| P19 | **P3** | Page titles repeat the brand, for example “Shared trip \| FIBI \| FIBI”. | `src/app/share/itinerary/[token]/page.tsx` |
| P20 | **P3** | Smaller polish: the save form's Cancel button is only on mobile; the home-screen checklist falls back to `/app/how-to`; several links still use `/app/add`. | `QuickSaveForm.tsx`, `FirstRunCard.tsx`, `CalendarView.tsx`, `MapView.tsx` |

### Naming

One idea has several names across the app:

| Idea | Names in use |
|---|---|
| Plans | Plans, Trips, Calendar, itinerary, boards |
| Collections | For you, Collections, boards |
| Saved places | Saved, experiences, places |
| Discover | Discover, Explore |

### Still later

Expense splitting, a trip budget, live partner providers and multi-place saving.

---

## 2. Security and privacy

### Prioritised findings

| ID | Sev | Area | Finding | Where |
|---|---|---|---|---|
| S16 | **P1** | Board moderation | The trigger that protects publish, directory, credit and claim fields only runs on UPDATE. A user can insert a trip that is already approved or credited. Approved boards can also be edited later without review. | `090_board_credit_and_claims.sql` |
| S17 | **P1** | Saved places | The UPDATE policy lets an owner move their saved place onto a trip they cannot access. INSERT is correctly restricted. | `saved_items` RLS |
| S18 | **P1** | Board privacy | Boards marked “Unlisted link only” are listed by a public function and included in the sitemap. Five unlisted boards are in the live sitemap. Unlisted boards can also show user screenshots. | `list_published_board_slugs`, `src/app/sitemap.ts` |
| S19 | **P1** | Auth | `safeRedirectPath` accepts paths that browsers resolve to another site, so a crafted login link can send people off FIBI after sign-in. | `src/lib/auth-redirect.ts` |
| S20 | **P1** | Auth | Signup auto-confirms the email address, so someone can register an address they do not own. Review how this interacts with Google account linking. | `src/app/api/auth/signup/route.ts` |
| S21 | **P2** | Consent | Opting in at signup, before verification, deletes any existing suppression for that address, including bounces and complaints. | `src/lib/marketing-unsubscribe.ts` |
| S22 | **P2** | Analytics | Google Analytics receives full page URLs, including share and email tokens, board slugs and search details. | `src/components/GoogleAnalytics.tsx` |
| S23 | **P2** | XSS | Several JSON-LD blocks are not escaped. Only the guides index escapes `<`. | `discover/[id]`, `discover/in/[slug]`, `travel-guides/[slug]`, `travel-guides/in/[destination]` |
| S24 | **P2** | Indexing | Share links and unlisted boards have no `noindex`. | `src/app/share/itinerary/[token]/page.tsx`, `src/app/board/[slug]/page.tsx` |
| S25 | **P2** | Middleware | `middleware.ts` is at the repo root, so Next.js does not run it. `/app` and `/profile` return 200 to signed-out visitors. | `middleware.ts` |
| S26 | **P2** | Board claims | Claims need no account and are limited only per IP and board in memory. | `src/app/api/board/[slug]/claim/route.ts` |
| S27 | **P2** | Database functions | 11 SECURITY DEFINER functions can be run by `anon`. Review `join_itinerary_via_share_token`, `itinerary_has_active_share` and `user_can_access_itinerary`. | Supabase advisor |
| S28 | **P3** | Share privacy | Only the owner can toggle shared costs through the API, but the trip UPDATE policy also lets collaborators change that column directly. | `itineraries` RLS |
| S29 | **P3** | Third-party script | The board map loads Leaflet from unpkg without integrity checks. | `src/components/BoardOsmRouteMap.tsx` |
| S30 | **P3** | Attribution | An existing account with no recorded guide can still set its signup attribution later. | `src/app/api/auth/attribute-guide/route.ts` |

### Carryover

| ID | Sev | Status | Finding |
|---|---|---|---|
| S1–S4 | — | Fixed | Share-token listing, HTML decoding, image proxy and the old sync route. `087` is live. |
| S5 | P2 | Open | Rate limits are held in memory per instance. |
| S6 | P2 | Open | Guest enrichment and public route and cost estimates can drive paid API spend. |
| S7 | P2 | Open | Users can update profile fields such as `email_verified_at`. |
| S8 | P2 | Partial | nosniff, frame and referrer headers are in place. No content security policy yet. |
| S9 | P2 | Open | Metadata and oEmbed stop timing out once headers arrive. |
| S10 | P2 | Open | Residual DNS rebinding risk in outbound fetches. |
| S11 | P2 | Open | `backups/` and `.env.local` live in a cloud-synced folder. |
| S12 | P3 | Open | Cron secret comparison is not constant-time. |
| S13 | P3 | Open | `GET /api/auth/signout` signs people out. |
| S14 | P3 | Open | Guide view and affiliate counters have no rate limit. |
| S15 | P3 | Partial | `API_AUTH.md` is still incomplete. |

### Working well

- Admin APIs use `requireAdmin`, and cron routes fail closed.
- Turnstile on signup fails closed.
- Taste preferences are protected by RLS.
- Analytics loads only after cookie consent.
- The service worker caches static files only.
- Viewer cost estimates do not expose the owner's private figures.
- The mailing list uses double opt-in, and campaigns claim sends atomically.

---

## 3. Email, push and admin

Manual welcome and nudge sends now check consent and are logged.

| ID | Sev | Finding | Where |
|---|---|---|---|
| E1 | **P1** | Automations treat every auto-confirmed account as verified. Marketing eligibility does not require `email_verified_at`. | `src/lib/email-automations.ts` |
| E2 | **P1** | All 64 accounts are opted in. `scripts/prod-backfill-marketing-opt-in.sql` is still in `main` and turns marketing on without recorded consent. Confirm where current consent came from. | `scripts/prod-backfill-marketing-opt-in.sql` |
| E3 | **P2** | Automation dedupe and limit lookups fail open and are not paginated, so they stop being reliable past 1,000 rows. | `src/lib/run-email-automations.ts` |
| E4 | **P2** | If a campaign's segment cannot be loaded, the runner falls back to a wider audience. Other audience queries are also unpaginated. | `src/lib/run-email-campaigns.ts` |
| E5 | **P2** | The reply-to address is passed as `reply_to`, which the Resend SDK ignores. | `src/lib/resend.ts` |
| E6 | **P2** | The lifetime automation cap also counts campaign emails. The automation cron has 60 seconds. Recent daily runs sent nothing. | `src/lib/run-email-automations.ts`, `src/app/api/cron/email-automations/route.ts` |
| E7 | **P2** | Publishing from moderation skips readiness checks. Readiness is enforced mainly at first publish, and admin collections can include drafts. | `src/app/api/admin/moderation/submissions/[id]/route.ts`, `src/app/api/admin/collections/route.ts` |
| E8 | **P2** | Admin “resend confirmation” refuses auto-confirmed users. | `src/app/api/admin/users/[id]/resend-confirmation/route.ts` |
| E9 | **P3** | Failed campaigns, which may be partly sent, can be edited. Test sends accept any address. A missing footer address only blocks campaigns. | Campaign and test-send routes |
| E10 | **P3** | Claims can be reviewed again. Seeding creator boards can reset directory status. | Claims route, `scripts/seed-creator-starter-boards.ts` |
| E11 | **P2** | Push quietly resubscribes when browser permission exists. Subscription waits forever without a service worker, subscriptions outlive sign-out, and the default link uses the apex domain. | `PushPermissionPrompt.tsx`, `src/lib/push-client.ts`, `AdminPushClient.tsx` |

Four automations are active, including Feature Update Feb. Daily automation runs succeed but send nothing.

---

## 4. Code health

### Architecture snapshot

| Layer | Choice |
|---|---|
| App | Next.js 15.5.9 App Router, React 19, TypeScript, Tailwind |
| Data / auth | Supabase Postgres, Auth, RLS, Storage |
| Host | Vercel at `www.fibi.world` |
| Surface | 115 API routes, about 47,000 lines of TSX, migrations through `094` |

### Hotspots

| File | Lines |
|---|---|
| `src/components/CalendarView.tsx` | 3,227 |
| `src/components/_unused/AddItemForm.tsx` | 2,084 (unused) |
| `src/components/HomeGrid.tsx` | 1,668 |
| `src/app/(protected)/app/admin/experiences/[id]/page.tsx` | 1,633 |
| `src/components/ItemDetail.tsx` | 1,567 |
| `src/components/EmailCampaignDetailClient.tsx` | 1,203 |
| `src/components/MapView.tsx` | 1,180 |

Unused code includes `_unused/AddItemForm`, `run-automations`, `automation-status` and the `suggest-days` API.

### Test coverage

**Strong:** costing, Discover, For you, boards, email campaigns, automations and consent.

**Thin:** signup, guest merge, Discover save, share and publish APIs, and database policies. Several of the P1 findings are in areas without route or RLS tests.

---

## 5. Ops readiness

| Item | Status |
|---|---|
| Migrations through `094` | Applied |
| Production deploy | Healthy on `a01a947` |
| `RESEND_WEBHOOK_SECRET` | **Missing.** Webhook calls were rejected 5 times on 28 Dec. |
| `ENABLE_GOOGLE_ROUTES` | Present in all environments. Value not inspected. |
| Shared secrets across environments | Service role, Resend and OpenAI keys are shared by development, preview and production. |
| Cron | Three email jobs run daily. `expire-occurrences` exists but is not scheduled; one past occurrence is still scheduled. |
| Leaked-password protection | Still off |
| Maps key referrers | Not checked in Google Cloud |
| `/api/metadata` errors | 72 over 7 days from one client (failed fetches, timeouts, redirects, blocked URLs). Check whether this is automated testing. |
| Google sign-in | One nonce rejection on 28 Dec. |
| Signed-in and device QA | Not repeated in this audit |

---

## 6. Prioritised backlog

### P1 — fix next

| ID | Action |
|---|---|
| S16 | Apply the publish and credit guard on INSERT as well as UPDATE. |
| S17 | Require trip access on `saved_items` UPDATE, matching INSERT. |
| S18 | List only approved boards publicly and in the sitemap. |
| S19 | Resolve redirect paths against the site origin and require the same origin. |
| P1 | Align the stay categories used by Discover, saved places and costing. |
| P2 | Do not turn an existing copy link into a collaborate link. |
| S20, E1 | Decide how unverified accounts are treated, and gate marketing on real verification. |
| E2 | Confirm consent history and remove the backfill script from use. |

### P2 — following iteration

| ID | Action |
|---|---|
| S21–S27 | Protect suppressions, scrub analytics URLs, escape JSON-LD, add `noindex`, enable middleware, limit claims, tighten database functions. |
| P3–P14 | Fix stay and travel costing, sharing copy, guest merge, geography, destination hubs, board categories, occurrence import and PWA start. |
| E3–E8, E11 | Fail closed on email lookups, fix reply-to, cover every publish path with readiness checks, repair consent resends and push. |
| S5–S10 | Durable rate limits, spend caps, protected profile columns, CSP and fetch limits. |
| OPS | Set the Resend webhook secret and schedule occurrence expiry. |
| TEST | Fix type errors and make CI block on type checking. Add tests for signup, saving, sharing and RLS. |

### P3 — backlog

| ID | Action |
|---|---|
| P15–P20 | Product polish and clearer naming. |
| S12–S15, S28–S30 | Remaining hardening and `API_AUTH.md`. |
| E9–E10 | Admin email and moderation guardrails. |
| DEBT | Remove unused code and keep splitting large components. |
| DOC | Refresh `ENV.md`, `GO_LIVE_SOFT_LAUNCH.md`, `PRE_PROMOTE_QA.md` and `CONTENT_DESTINATIONS_PHASE.md`. |

---

## 7. Suggested next pass

1. One database migration for S16, S17, S18 and the stay category, numbered after the in-progress `095`–`098`.
2. Small app fixes for the login redirect, share invites and stay saving.
3. Land the in-progress email work, then re-check E1–E9.
4. Repair the type check and make CI enforce it.
5. Run a signed-in pass on production: save a stay, merge guest saves, share a trip, publish a board and sign in with Google.

---

## Appendix A — Navigation

**Signed in:** Discover `/discover` · For you `/collections` · Saved `/app` · Map `/app/map` · Plans `/app/calendar` · Profile `/profile`  
**Desktop extras:** Suggest, Save an experience `/add`, Sign out  
**Guests:** Explore `/discover` · Guides `/travel-guides` · Collections `/collections` · Suggest `/suggest`

## Appendix B — Related paths

- Auth: `src/lib/auth.ts`, `src/lib/auth-redirect.ts`, `src/app/auth/callback/route.ts`
- Costing: `src/lib/costing/`
- Discover: `src/lib/discover/`
- Email: `src/lib/email-automations.ts`, `src/lib/run-email-campaigns.ts`, `src/lib/marketing-unsubscribe.ts`
- SSRF: `src/lib/ssrf.ts`
- Design and voice: `.cursor/skills/fibi-design/`, `docs/BRAND_VOICE.md`
