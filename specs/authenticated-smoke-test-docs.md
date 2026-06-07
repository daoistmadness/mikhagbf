# Authenticated Production Smoke Test Documentation

## Goal

Turn recent manual production smoke checks into a repeatable release checklist for future production releases without storing or exposing production tokens or PINs.

## Context

`docs/SMOKE_TESTS.md` already exists as the production smoke checklist, but it is stale in several release-critical areas:

- Roster export checks still reference schema `2.1.0`; current roster export schema is `2.2.0`.
- Backup checks still reference schema `8`; current backup schema is `9`.
- Backup import compatibility now accepts schema `9`, `8`, and `7`, with schema `8`/`7` compatibility paths documented in backup guidance.
- Phase 3B-2 added authenticated roster QoL editing fields that should be checked manually after releases.
- Sitemap/robots hardening added public access and exclusion expectations that should remain part of smoke coverage.
- The current doc includes account creation/login flow, but it does not explicitly warn against recording production tokens or PINs in docs, commits, tickets, screenshots, logs, or agent prompts.

Recent release smoke areas that should be represented:

- `/api/health`
- `/roster/weapons`
- `/roster/summons`
- `/roster/characters`
- `/export`
- `/backup`
- `/sitemap.xml`
- `/robots.txt`

## Recommendation

Update `docs/SMOKE_TESTS.md` as documentation-only work.

Recommended structure:

1. Add a short "Credential Safety" section:
   - Use a dedicated production smoke-test account if available.
   - Never commit, paste, screenshot, or log production recovery tokens or PINs.
   - Do not store credentials in this repository.
   - If a smoke token/PIN is exposed, rotate by creating a new account and retiring the exposed one.
2. Add a "Public Anonymous Checks" section:
   - `GET https://gbfroster.mikuy.my.id/api/health` returns healthy.
   - `/sitemap.xml` is public and includes intended public URLs.
   - `/robots.txt` is public.
   - Sitemap excludes private app routes, `/api` routes, and `/share/[slug]` or `/share/[slug]/json` URLs.
3. Keep the auth flow checks, but make them credential-safe:
   - Login with a test account without writing the token/PIN into the checklist.
   - Confirm authenticated pages load.
   - Confirm logout/private-route protection still works.
4. Add authenticated roster QoL checks:
   - Weapon copy: edit `skill_level`, `plus_marks`, `ax_skills`, and favorite state.
   - Summon copy: edit `plus_marks`, `sub_aura_relevance`, and favorite state.
   - Character ownership: edit `level`, awakening type/level, EMP notes, ring/earring notes, role tags, and favorite state.
   - Refresh after edits and confirm values persist.
5. Update export checks:
   - `/export` loads while authenticated.
   - Generated roster export reports schema `2.2.0`.
   - Export includes QoL fields for characters, weapon copies, and summon copies.
   - External AI interpretation guidance remains visible enough for users to understand user-authored notes, favorites, role tags, plus marks, AX skills, and sub-aura relevance.
6. Update backup checks:
   - `/backup` loads while authenticated.
   - Backup export reports `meta.schema_version === 9`.
   - Backup schema `9` includes Phase 3B-2 QoL table columns.
   - Backup preview accepts schema `9`, `8`, and `7` files at the client preview layer.
   - Destructive restore safety copy remains visible and explicit.
   - Do not perform destructive restore against production during routine smoke testing unless a release runbook explicitly requires it and a fresh production backup exists.
7. Preserve older progression smoke checks if still useful, but deprioritize them under a broader authenticated regression section.

## Acceptance Criteria

- `docs/SMOKE_TESTS.md` documents credential-safe authenticated production smoke testing.
- The checklist includes anonymous checks for `/api/health`, `/sitemap.xml`, and `/robots.txt`.
- The checklist includes authenticated route checks for `/roster/weapons`, `/roster/summons`, `/roster/characters`, `/export`, and `/backup`.
- The checklist covers Phase 3B-2 roster QoL edits for weapons, summons, and characters.
- The checklist updates roster export schema expectation to `2.2.0`.
- The checklist updates backup export schema expectation to `9`.
- The checklist documents backup preview compatibility for schema `9`, `8`, and `7`.
- The checklist includes destructive restore safety-copy checks but does not instruct routine destructive production restores.
- The checklist says not to store or expose production tokens or PINs.
- No app source files are changed.
- No schema, migration, production config, or runtime behavior changes are made.

## Files Likely Affected

- `docs/SMOKE_TESTS.md`

No application source, tests, schema files, migrations, Cloudflare config, or production state should change.

## Out Of Scope

- Implementing automated authenticated production smoke tests.
- Creating or storing production smoke-test credentials.
- Running production smoke tests as part of this documentation patch.
- Performing destructive backup restore in production.
- Changing auth behavior.
- Changing export or backup contracts.
- Changing schema or migrations.
- Changing sitemap/robots behavior.
- Modifying production config or Cloudflare deployment settings.

## Risks

- Over-documenting manual steps could make future releases slower. Keep checklist items specific and release-critical.
- Production credential handling is sensitive. The doc should explicitly prohibit storing tokens/PINs and avoid examples that look like real credentials.
- Backup preview compatibility checks require sample files. The doc should recommend safe local fixtures or known sanitized samples, not production backup files committed to the repo.
- Destructive restore wording could be misread as an instruction to restore production routinely. The doc should make routine destructive production restore explicitly out of scope.
- Sitemap checks can become stale if public URL policy changes. The doc should point to `docs/SEO.md` or route tests for the authoritative public/private crawl policy.

## Rollback Notes

- Revert `docs/SMOKE_TESTS.md` if the new checklist is too broad or inaccurate.
- No data rollback is required because this should be documentation-only.
- No production rollback is required because no production commands should be run.

## Suggested Verification Commands

```bash
git diff --check
```

Optional documentation sanity checks:

```bash
rg -n "2\\.1\\.0|schema_version.*8|mikhagbf_d1_full_backup" docs/SMOKE_TESTS.md
rg -n "2\\.2\\.0|schema 9|schema `9`|sitemap|robots|token|PIN" docs/SMOKE_TESTS.md
```
