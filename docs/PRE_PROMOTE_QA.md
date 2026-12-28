# Pre-promote QA checklist

Updated 15 December 2026 (go-live stabilize pass).

## Automated / guest smoke (done)

| Check | Result |
| --- | --- |
| `https://fibi.world` homepage loads | Pass — Discover → Save → Plan → Go copy |
| `/discover` lists experiences | Pass — 23 experiences; Fringe reframed (no single ticket) |
| `/manifest.json` public | Pass — PWA manifest + share_target |
| `/login` reachable | Pass (client shell) |
| Vercel SSO protection | `all_except_custom_domains` — production custom domain OK; previews protected |

## Signed-in pass (you)

Run on production once the stabilize deploy is READY:

1. [ ] Sign in / sign up; confirm email arrives
2. [ ] Profile → starting point
3. [ ] Discover → save an experience → Calculate cost
4. [ ] Saved filter by budget
5. [ ] `/app/calendar` trip total
6. [ ] Share link → open as guest → optional “Show trip costs on the link”
7. [ ] Invite collaborator join
8. [ ] Password reset email

## Device / PWA (you)

1. [ ] Android Chrome: install PWA; Share → FIBI
2. [ ] iOS Safari: Add to Home Screen; paste-save flow
3. [ ] Desktop install (optional)

## Content / destinations phase (manual)

1. [ ] Content Studio: import draft → bulk enrich → validate URL → verify price (unknown OK) → publish blocked until readiness
2. [ ] Places to stay appear under Discover filter / rail; stay costing on a multi-day trip does not double-count undated overnight
3. [ ] `/discover/in/[slug]` only for hubs with enough published content; thin slugs 404
4. [ ] For you: boards come first; signed-out shows boards only; signed-in with saves shows a Chosen for you row after the first six boards
5. [ ] Share link with costs off stays private; costs on strips journey/fuel
6. [ ] Marketing generate uses licensed media only

## Notes

- Trip-planning moodboard WIP lives on branch `feature/trip-plan-wip` — not in this promote.
- Google Routes stays off until billing + preview (`ENABLE_GOOGLE_ROUTES`).
- Leaked-password protection and Maps HTTP referrers are dashboard steps (see `docs/GO_LIVE_SOFT_LAUNCH.md`).
- Content destinations phase: see `docs/CONTENT_DESTINATIONS_PHASE.md`.
