# FIBI repository audit

Date: 7 December 2026. Branch created after the audit: `feature/experience-costing`, from local `main` at `4e49f18`.

The master brief’s note that the default branch was `add-share-url-fe182` is out of date. That branch is an ancestor. `557fc81` merged it into `main`. Local `main` tracks `origin/main`. `origin/HEAD` still points at `add-share-url-fe182`; treat that pointer as stale. The Vercel project linked on this machine is named `fibi` (`prj_dZBkfZuM7L7O5t08DXBk01juipLY`). Production branch was not changed and nothing was deployed.

Working tree was clean before this work. No uncommitted user changes were discarded.

## What already exists

Accounts, saved places, maps, trips, sharing, travel guides, email and push are in the app. Do not rebuild them.

| Area | Where it lives |
| --- | --- |
| Saved places | `src/types/database.ts` (`SavedItem`), `src/components/HomeGrid.tsx`, `src/components/ItemDetail.tsx`, `src/components/QuickSaveForm.tsx` |
| Categories | Built-in list in `src/types/database.ts`. Custom values in `user_custom_options` (`supabase/migrations/008_create_user_custom_options.sql`). Stored on `saved_items.category`, sometimes as JSON. |
| Maps | `src/components/MapView.tsx`, `src/app/(protected)/app/map/page.tsx`. Client key `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`. |
| Place search | `src/app/api/places/route.ts`, `src/components/GooglePlacesInput.tsx`. Server key `GOOGLE_PLACES_API_KEY`. Returns an empty place when the key is missing. |
| Trips | `src/app/(protected)/app/calendar/page.tsx`, `src/components/CalendarView.tsx`. Tables from `011_create_itineraries_table.sql` and `028_trips_container_model.sql`. |
| Sharing | `src/app/share/itinerary/[token]/page.tsx`, `src/app/api/itinerary/share/route.ts`. Public columns are an explicit list in `supabase/migrations/020_fix_get_shared_itinerary_items.sql`, so new private columns are not shared unless that function is changed. |
| Profiles | `supabase/migrations/013_create_profiles.sql` plus later columns for email, marketing and signup. This is identity and admin, not a home address. `039_prevent_profiles_role_escalation.sql` blocks clients from changing `role`. |
| Auth | `src/lib/auth.ts` (`requireUser`), `src/lib/supabase/server.ts`. Session user id only. No caller-supplied `user_id`. |
| Metadata import | `src/app/api/metadata/route.ts`, `src/app/api/oembed/route.ts`, `src/lib/ssrf.ts` |
| PWA | `public/manifest.json`, `src/app/api/manifest/route.ts`, `src/components/ServiceWorkerRegistration.tsx` |
| Tests | Vitest, `vitest.config.ts`, `tests/**/*.test.ts` |

Navigation before this work: Places, Map, Trips, Profile in `src/components/BottomNavigation.tsx` and `src/components/DesktopNavigation.tsx`. Routes stay `/app`, `/app/map`, `/app/calendar`, `/profile`.

`saved_items.url` is still `NOT NULL` (`supabase/migrations/001_initial_schema.sql`). A save with no link needs a later additive change. Do not insert fake URLs.

## Schema map

Migrations `001` through `062` are present and sequential. There is no travel-cost table in those files.

`profiles` columns after `059`: `id`, `full_name`, `role`, `last_login_at`, `created_at`, `updated_at`, onboarding flags, `email_verified_at`, `marketing_opt_in`, `marketing_opted_out_at`, `signup_guide_id`, `signup_guide_at`.

`saved_items` columns used by the app: url, platform, title, description, thumbnail, screenshot, country, city, place name and id, latitude, longitude, formatted address, category, status, liked, visited, planned, notes, planned date, itinerary id, trip position, location status, is_example, timestamps.

Home postcode does not belong on `profiles`. Admin people queries read that table. Costing uses a separate owner-only `travel_profiles` table in `supabase/migrations/063_travel_profiles_and_costing.sql`. That migration is in the repo and has not been applied.

## Checks on 7 December 2026

Node v22.17.1. Lockfile install was already present.

| Check | Result |
| --- | --- |
| `npm run lint` | Exit 0. Existing warnings only: `no-img-element` and `react-hooks/exhaustive-deps` in current screens, including `src/components/_unused/AddItemForm.tsx`. `next lint` is deprecated and slow on this Google Drive folder. |
| `npx tsc --noEmit` | Exit 2. Failures are existing test files, not app screens: `tests/api/admin-automation-single-run.test.ts`, `tests/api/admin-automation-status.test.ts`, `tests/api/admin-run-automations.test.ts`, `tests/api/admin-users.test.ts`. They pass `Request` where `NextRequest` is required. App source has no type errors. |
| `npm test` | Exit 1. `tests/lib/costing.test.ts` passed (9). Three admin/cron suites fail because `vi.mock` reads `mockRunResult` before initialisation. `tests/lib/run-email-automations.test.ts` fails the `CRON_SECRET` bearer case. These failures are outside the costing work. |
| `npm run build` | Exit 0. Routes include `/api/travel-profile`, `/api/costs/estimate` and `/api/costs/saved`. Existing warnings remain. `/sitemap.xml` logs a dynamic-server notice during static generation because it reads cookies. That notice was already in the sitemap route. |

No production migration was run. No deploy.

## Security and outdated code

- Secrets: `.env.local` is gitignored. The only tracked env file is `.env.example`, which has empty values. Service role usage stays in `src/lib/admin.ts`.
- SSRF: `src/lib/ssrf.ts` blocks private hostnames and, from this branch, non-http(s) URLs. It does not resolve DNS before connect. `src/app/api/metadata/route.ts` and `src/app/api/oembed/route.ts` use `redirect: 'follow'`, then check the final URL. A redirect to a private address can be fetched before that check. Do not extend those fetchers until redirects are checked hop by hop.
- Pinch zoom was disabled with `maximumScale: 1` in `src/app/layout.tsx`. That limit is removed on this branch.
- Leaked-password protection is still a dashboard setting. See `docs/SUPABASE_SECURITY_LINTS.md`.
- Quarantined UI: `src/components/_unused/AddItemForm.tsx`. The live save form is `src/components/QuickSaveForm.tsx`.
- iOS: the installed PWA does not receive the Android share target. Copy in `src/components/HomeGrid.tsx` already says iPhone users copy the link. Do not promise iOS share-sheet support.

## Positioning already updated on this branch

Landing and metadata now use “Less scrolling. More living.” Nav labels say Saved, Map, Plans, Profile. Routes are unchanged. The save button still says “Save a place” so the existing share instructions stay true.
