# Production Smoke Test Checklist

Use this repeatable checklist to verify production health, public route access, authenticated roster editing, export compatibility, and backup safety after releases.

Production URL:

```text
https://gbfroster.mikuy.my.id
```

`bun run test:cloud` is not a production smoke test. It creates only uniquely named
ephemeral Worker/D1 resources and must never target this URL or `gbf-account-db`.
Production checks in this document remain read-only unless a separately approved,
credential-safe acceptance step explicitly permits a reversible user action.

## Credential Safety

- [ ] Use a dedicated production smoke-test account when possible.
- [ ] Never commit, paste, screenshot, or log production recovery tokens or PINs.
- [ ] Do not store production tokens or PINs in this repository, specs, tickets, terminal transcripts, screenshots, or agent prompts.
- [ ] If a smoke-test token or PIN is exposed, stop using that account and create a new smoke-test account.
- [ ] Prefer recording outcomes only, for example "login succeeded", "export schema was 2.2.0", or "backup schema was 9".

## 1. Anonymous Public Checks

- [ ] **Health endpoint**: Open `https://gbfroster.mikuy.my.id/api/health`.
  - Confirm HTTP `200`.
  - Confirm the JSON status is `healthy`.
- [ ] **Sitemap is public**: Open `https://gbfroster.mikuy.my.id/sitemap.xml`.
  - Confirm HTTP `200`.
  - Confirm it returns XML and is not redirected to `/login`.
  - Confirm it includes intended public URLs such as `/landing`, `/welcome`, `/login`, `/gbf`, and `/gbf/*` planning pages.
  - Confirm it does not include private app routes such as `/roster/weapons`, `/roster/summons`, `/roster/characters`, `/export`, or `/backup`.
  - Confirm it does not include `/api` routes.
  - Confirm it does not include user-specific `/share/[slug]` or `/share/[slug]/json` URLs.
- [ ] **Robots is public**: Open `https://gbfroster.mikuy.my.id/robots.txt`.
  - Confirm HTTP `200`.
  - Confirm it is not redirected to `/login`.
  - Confirm it references the production sitemap.
  - Confirm `/share/` remains allowed or discoverable according to `docs/SEO.md`, while user-specific share URLs remain absent from the sitemap.

## 2. Public Setup Guides Checks

- [ ] **Setup library index**: Open `https://gbfroster.mikuy.my.id/setups`.
  - Confirm HTTP `200` and rendered guide catalog.
- [ ] **Published setup guide detail**: Open a published slug (e.g. `/setups/water-nm200-full-auto-2026`).
  - Confirm HTTP `200` and rendered setup sections without requiring an authenticated session.
- [ ] **Non-existent / draft slug**: Request an invalid slug (e.g. `/setups/non-existent-guide-slug`).
  - Confirm HTTP `404` not-found page renders cleanly.

## 3. Authentication & Session Verification

- [ ] **Invalid PIN rejection**:
  - Attempt login with token and deliberate bad PIN.
  - Confirm HTTP `401 UNAUTHORIZED` is returned with clear error message.
- [ ] **Valid PIN retry**:
  - Re-enter valid PIN and submit.
  - Confirm HTTP `200 OK` is returned and `auth_session` cookie is issued (`HttpOnly`, `Secure`, `SameSite=Strict`).
- [ ] **Session persistence**:
  - Request `GET /api/auth/session` with the session cookie; confirm `200 OK` with authenticated user context.
- [ ] **Private route protection**: In a logged-out or incognito session, open `https://gbfroster.mikuy.my.id/roster/weapons`.
  - Confirm the private route redirects to `/landing` with safe `next` parameter.
- [ ] **Logout**: Log out from the authenticated session.
  - Confirm the app clears the session cookie and returns to the public landing flow.

## 4. Authenticated SSR Hard-Refresh Matrix

For each route below, verify via direct hard refresh (with active session cookie):
1. HTTP status is `200 OK`.
2. Page title and metadata are fully rendered in the initial HTML.
3. No client redirect loop or SSR exception occurs.

- [ ] `/grids` — Weapon Grid workbench.
- [ ] `/roster/weapons` — Weapons roster table.
- [ ] `/roster/summons` — Summons roster table.
- [ ] `/teams` — Team compositions.
- [ ] `/readiness` — Element readiness breakdown.
- [ ] `/recurring-tasks` — Daily/weekly task tracker.
- [ ] `/sync-tool` — Sync tool workspace (`403` for non-admin, `200` for admin).
- [ ] `/setups/manage` — Setup guides manager (`403` for non-admin, `200` for admin).

## 5. Modernized Surface Acceptance

- [ ] **Weapon Grids**:
  - Verify 10-weapon grid builder renders sparse slots correctly (preserving explicit slot positions).
  - Verify Mainhand is distinct from regular/extra weapon slots.
  - Verify Highlander duplicate checks evaluate basic + extra slots, strictly excluding mainhand.
- [ ] **Teams**:
  - Create/edit a team linking character frontline/backline slots, assigned weapon grid, and summons.
  - Confirm grid assignment displays linked grid name.
- [ ] **Recurring Tasks**:
  - Toggle task completion; confirm instant UI update and server state persistence.
- [ ] **Weapons & Summons Roster**:
  - Update uncapped stars, awakening levels, and plus marks; confirm persistence after hard refresh.
- [ ] **Export & Readiness**:
  - Generate AI-ready compact export; confirm schema `2.2.0` and large-account batching operates without error.
- [ ] **Backup & Restore**:
  - Export backup JSON; confirm `mikhagbf_user_backup` schema `9`.
  - Review restore safety panel; confirm destructive phrase requirement.
- [ ] **Wiki Sync Boundary**:
  - Confirm non-admin user is rejected with `403 FORBIDDEN` on `/api/sync/import/weapons`.

## 6. Worker Log & Migration Postflight

- [ ] **Live log tail**: Tail production logs (`wrangler tail`) during smoke run; verify 0 uncaught exceptions and 0 unhandled promise rejections.
- [ ] **Migration ledger verification**: Run `bun run db:migrate:prod -- --target-id <configured-production-d1-id>` to confirm the guarded read-only preflight finds all 13 historical identities applied and no pending migration. Do not use `wrangler d1 migrations list` for preflight; the installed Wrangler initializes a missing migration ledger before listing it.

## 7. Reporting Template

Use this format in release notes or handoff summaries. Do not include credentials.

```text
Production smoke date:
Deployment/commit:
/api/health:
sitemap.xml / robots.txt:
Public setups / detail / 404:
Authenticated login + bad PIN retry:
Authenticated SSR hard-refresh matrix (8 routes):
Weapon grid (sparse slots, Highlander):
Teams & recurring tasks:
Export schema 2.2.0 / Backup schema 9:
Worker logs & errors (wrangler tail):
Migration postflight:
Notes / status:
```
