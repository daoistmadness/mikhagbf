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

## 2. Authentication Checks

- [ ] **Login**: Navigate to `https://gbfroster.mikuy.my.id/login`.
  - Enter the smoke-test account token and PIN without recording the values.
  - Confirm login succeeds and redirects to the authenticated app.
- [ ] **Private route protection**: In a logged-out or incognito session, open `https://gbfroster.mikuy.my.id/roster/weapons`.
  - Confirm the private route redirects to login or otherwise remains protected.
- [ ] **Logout**: Log out from the authenticated session.
  - Confirm the app returns to the public login or landing flow.
  - Log back in before continuing the authenticated smoke checks.

### Route security matrix

| Route family | Anonymous | Authenticated non-admin | Admin |
| --- | --- | --- | --- |
| `/landing`, `/login`, `/welcome` | Allow | Auth entry redirects to workspace; landing remains public | Same as authenticated |
| `/`, roster/build/task/profile/backup/export | Redirect to `/landing` with safe `next` | Allow | Allow |
| `/api/health`, public GBF/setup pages, public shares | Allow (share remains rate-limited) | Allow | Allow |
| Private API routes | `401` with `apiError` shape | Allow when user-scoped | Allow |
| Admin UI/API (`/sync-tool`, `/api/wiki`, sync import, guide mutations) | Public auth flow or `401` | `403` | Allow |

For a route change, verify the document redirect occurs before private loader
requests, not merely after a private component has rendered. After logout, a
browser Back navigation may restore historical pixels from bfcache; make one
private API request and confirm it still returns `401`.

## 3. Authenticated Roster QoL Checks

Use a smoke-test account and reversible test records. After each edit, wait for the save state to complete, refresh the page, and confirm the value persists.

- [ ] **Weapon copies**: Open `https://gbfroster.mikuy.my.id/roster/weapons`.
  - Edit weapon skill level.
  - Edit plus marks.
  - Edit AX skills.
  - Toggle favorite.
  - Refresh and confirm the edited values persist.
- [ ] **Summon copies**: Open `https://gbfroster.mikuy.my.id/roster/summons`.
  - Edit plus marks.
  - Toggle sub-aura relevance.
  - Toggle favorite.
  - Refresh and confirm the edited values persist.
- [ ] **Character ownership**: Open `https://gbfroster.mikuy.my.id/roster/characters`.
  - Edit level.
  - Edit awakening type and awakening level.
  - Edit EMP notes.
  - Edit ring/earring notes.
  - Edit role tags.
  - Toggle favorite.
  - Refresh and confirm the edited values persist.

## 4. Export Checks

- [ ] **Export page loads**: Open `https://gbfroster.mikuy.my.id/export`.
  - Confirm the page loads while authenticated.
  - Confirm schema `2.2.0` guidance is visible.
  - Confirm the page explains QoL fields as user-authored context for external AI analysis.
- [ ] **Roster export schema**: Generate a full roster export from the Export page, or request the export endpoint in the authenticated browser session.
  - Confirm the response is valid JSON.
  - Confirm `meta.schema_version` is `2.2.0`.
  - Confirm character exports include QoL fields: `level`, `awakening_type`, `awakening_level`, `emp_notes`, `ring_earring_notes`, `role_tags`, and `is_favorite`.
  - Confirm weapon copy exports include QoL fields: `plus_marks`, `ax_skills`, `skill_level`, and `is_favorite`.
  - Confirm summon copy exports include QoL fields: `plus_marks`, `sub_aura_relevance`, and `is_favorite`.

## 5. Backup Checks

- [ ] **Backup page loads**: Open `https://gbfroster.mikuy.my.id/backup`.
  - Confirm the page loads while authenticated.
  - Confirm the current backup schema card reports schema `9`.
  - Confirm copy explains schema `8` and `7` imports are compatibility-supported.
  - Confirm copy explains schema `9` backups include Phase 3B-2 QoL fields.
- [ ] **Backup export schema**: Export a backup from `/backup`.
  - Confirm the downloaded JSON has `meta.backup_type` equal to `mikhagbf_user_backup`.
  - Confirm `meta.schema_version` is `9`.
  - Confirm schema `9` backup tables include Phase 3B-2 QoL columns:
    - `weapon_copies`: `plus_marks`, `ax_skills`, `skill_level`, `is_favorite`
    - `summon_copies`: `plus_marks`, `sub_aura_relevance`, `is_favorite`
    - `character_ownership`: `level`, `awakening_type`, `awakening_level`, `emp_notes`, `ring_earring_notes`, `role_tags`, `is_favorite`
- [ ] **Backup preview compatibility**: Use sanitized local fixture files or known safe test backups, not committed production backups.
  - Upload a schema `9` backup and confirm the client preview accepts it.
  - Upload a schema `8` backup and confirm the client preview accepts it.
  - Upload a schema `7` backup and confirm the client preview accepts it.
  - Confirm unsupported schema versions or unrelated backup types are rejected by preview validation.
- [ ] **Destructive restore safety copy**: Review the restore panel.
  - Confirm destructive overwrite language is visible.
  - Confirm the page says server validation checks backup type, schema version, table set, row columns, scalar JSON values, user scope, exact confirmation phrase, and destructive opt-in.
  - Confirm restore remains disabled until a selected backup passes preview, the exact confirmation phrase is entered, and the destructive checkbox is checked.
  - Do not run a destructive production restore during routine smoke testing unless a release runbook explicitly requires it and a fresh production backup exists.

## 6. Optional Authenticated Regression Checks

Run these when the release touches progression, sharing, or broader dashboard behavior.

- [ ] **Profile/progression page**: Open `/profile`.
  - Confirm Eternals, Evokers, Sandbox Zones, and Proud Quests render.
  - Toggle a reversible smoke-test value and confirm it persists after refresh.
- [ ] **Public sharing**: Enable public sharing for the smoke-test account only if needed.
  - Confirm the copied URL uses `https://gbfroster.mikuy.my.id/share/<slug>`.
  - Open it in an incognito window and confirm it renders without credentials.
  - Do not add the user-specific share URL to the sitemap.

## 7. Reporting Template

Use this format in release notes or handoff summaries. Do not include credentials.

```text
Production smoke date:
Deployment/commit:
/api/health:
sitemap.xml:
robots.txt:
authenticated login:
private route protection:
weapon QoL edits:
summon QoL edits:
character QoL edits:
export schema 2.2.0:
backup schema 9:
backup preview 9/8/7:
destructive restore safety copy:
notes/failures:
```
