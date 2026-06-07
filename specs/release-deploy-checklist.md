# Release/Deploy Checklist Consolidation

## Goal

Create one clear release runbook that future agents can follow for normal releases, schema migrations, Cloudflare Pages deploys, production health checks, anonymous public checks, and authenticated smoke tests.

## Current State

Release guidance is currently spread across several files:

- `AGENTS.md` lists common commands, boundaries, and notes that production deploys use manual Wrangler Pages deploys.
- `SKILL.md` has change-type verification matrices and schema/export/backup checklists.
- `PROJECT_CONTEXT.md` summarizes production-like validation and includes `bun run db:migrate:prod`, but not a full release sequence.
- `COMMANDS.md` lists verified commands and notes manual Wrangler Pages deploys.
- `docs/CONTRIBUTING.md` says production migrations can run before or immediately after deploy, which is too loose for this repo's current production D1 gate.
- `docs/SMOKE_TESTS.md` now contains a strong production smoke checklist, including authenticated checks and credential safety.
- `docs/CHANGELOG.md` contains release notes and production facts, but not an operational runbook.
- There is no dedicated `docs/RELEASE_CHECKLIST.md`.

The missing piece is a single release document that explains which path to use for each change type and the required stop conditions.

## Recommendation

Create a new `docs/RELEASE_CHECKLIST.md` and optionally add short cross-references from existing docs.

Recommended implementation:

1. Create `docs/RELEASE_CHECKLIST.md` as the authoritative release runbook.
2. Update only small references if needed:
   - `PROJECT_CONTEXT.md`: add one line in command/release guidance pointing to `docs/RELEASE_CHECKLIST.md`.
   - `AGENTS.md`: add one line under Common Commands or Boundaries saying production release ordering lives in `docs/RELEASE_CHECKLIST.md`.
   - `docs/CONTRIBUTING.md`: replace the loose "run production migration before or immediately after Pages deploy" note with "follow `docs/RELEASE_CHECKLIST.md`; for schema releases, production D1 backup/migration/verification must happen before code deploy/merge when required by the runbook."
3. Do not alter app source, schemas, migrations, tests, runtime code, or production config.

## Proposed Release Paths

`docs/RELEASE_CHECKLIST.md` should define these release paths:

### Docs-only changes

- Examples: docs, specs, changelog, smoke checklist.
- Local verification:
  - `git diff --check`
  - `bun run check` only if docs contain syntax-sensitive snippets or Svelte/TS references that were touched.
- No D1 backup.
- No migration.
- Normal commit/push.
- Optional Cloudflare Pages deployment verification if production docs/site output is affected.

### UI/runtime code changes

- Examples: Svelte pages/components, client behavior, route load behavior.
- Local verification:
  - `bun run check`
  - `bun run build`
  - relevant `bun run test` or targeted test file
  - `git diff --check`
- Deploy after checks pass.
- Verify Cloudflare Pages deployment success.
- Run `/api/health`, anonymous public checks as relevant, and targeted authenticated smoke checks for touched surfaces.

### Export/API contract changes

- Examples: `/api/export/roster`, API response shapes, documented endpoint behavior.
- Local verification:
  - `bun run check`
  - `bun run test`
  - targeted contract/export tests, for example `bun run test tests/export-service.test.ts`
  - `git diff --check`
- Update `docs/API.md`, `PROJECT_CONTEXT.md`, and any prompt guidance in the same patch.
- Confirm schema/version expectations if export version changes.
- Post-deploy smoke must include `/export` or relevant endpoint checks.

### Backup/export changes

- Examples: backup schema/version, backup preview validation, restore safety copy, backup service behavior.
- Local verification:
  - `bun run check`
  - `bun run test tests/backup-restore.test.ts`
  - `bun run test` when behavior changes
  - `git diff --check`
- Update `docs/API.md`, `PROJECT_CONTEXT.md`, and smoke checklist if behavior or version changes.
- Do not run destructive production restore during routine release smoke unless the release runbook explicitly requires it and a fresh production backup exists.
- Post-deploy smoke must include `/backup` schema/copy/safety checks.

### Schema/D1 migration changes

- Examples: `schema.ts`, `migrations/`, backup schema bump tied to DB columns.
- Local verification before production:
  - Review generated SQL and replace unsafe D1 table rebuilds with explicit additive SQL when required.
  - `bun run db:migrate:local`
  - `bun run check`
  - `bun run build`
  - `bun run test`
  - `bun run test:e2e` when practical or release-critical
  - `git diff --check`
- Production D1 gate:
  - Confirm Wrangler/Cloudflare access works.
  - Back up production D1 before applying any production migration.
  - Record backup filename in release notes/handoff.
  - Apply only the intended migration(s).
  - Verify migration success.
  - Verify expected columns/tables/indexes exist.
  - Verify existing row counts for affected tables did not unexpectedly change.
  - Stop immediately if backup, migration, column/table verification, or row-count verification fails.
- Only after production D1 is backed up, migrated, and verified:
  - Merge/push/deploy code according to the release plan.
  - Wait for Cloudflare Pages deployment success.
  - Run `/api/health`.
  - Run anonymous public checks and authenticated production smoke checks from `docs/SMOKE_TESTS.md`.

## Required Runbook Sections

`docs/RELEASE_CHECKLIST.md` should include:

- Release classification matrix.
- Preflight:
  - confirm branch and latest commit
  - `git status --short --branch`
  - inspect diff and intended files
  - confirm no unrelated/generated/local artifacts are staged
- Local verification commands by change type.
- Production D1 migration gate:
  - backup first
  - apply intended migration(s) only
  - verify columns/tables/indexes
  - verify row counts
  - record backup filename
- Cloudflare Pages deploy verification:
  - identify deployment method currently used by the repo
  - wait for deployment success
  - record deployment identifier if available
- Production health:
  - `/api/health`
  - response status and schema/export/backup version checks when exposed
- Anonymous public checks:
  - `/sitemap.xml`
  - `/robots.txt`
  - public pages that were touched
  - private route protection if routing changed
- Authenticated production smoke checks:
  - refer to `docs/SMOKE_TESTS.md`
  - credential safety reminder
  - run targeted checks for touched features
- Stop conditions:
  - any local verification failure
  - Wrangler/Cloudflare auth unavailable for production steps
  - production backup failure
  - production migration failure
  - production row/column verification mismatch
  - Cloudflare Pages deployment failure
  - production health failure
  - authenticated smoke failure on release-critical paths
- Rollback notes:
  - docs-only rollback
  - code rollback/revert
  - Pages redeploy previous commit if needed
  - D1 migration rollback is not assumed safe; restore from backup only with explicit approval and a tested plan
- Final report template:
  - branch/commit
  - verification commands and results
  - production backup filename if applicable
  - migration result if applicable
  - deploy result
  - health result
  - smoke result
  - skipped steps and why

## Acceptance Criteria

- A spec exists before implementation.
- Implementation creates `docs/RELEASE_CHECKLIST.md`.
- The release checklist covers docs-only, UI/runtime, export/API contract, backup/export, and schema/D1 migration release paths.
- The release checklist requires production D1 backup before production migrations.
- The release checklist requires migration application and row/column verification before code deploy when a schema gate applies.
- The release checklist documents Cloudflare Pages deployment verification.
- The release checklist references `/api/health`, anonymous public checks, and `docs/SMOKE_TESTS.md` authenticated checks.
- The release checklist includes explicit stop conditions.
- The release checklist includes rollback notes and a final report template.
- Existing docs are updated only with short cross-references if needed.
- No app behavior changes are made.
- No schema changes are made.
- No migrations are created or edited.
- No production commands are run.

## Files Likely Affected

- `docs/RELEASE_CHECKLIST.md`

Optional cross-reference updates:

- `PROJECT_CONTEXT.md`
- `AGENTS.md`
- `docs/CONTRIBUTING.md`
- `COMMANDS.md`

No source files under `src/`, schema files, migrations, Cloudflare config, generated state, tests, or production data should change.

## Out Of Scope

- Automating deployments.
- Running Cloudflare Pages deploys.
- Running production D1 backups or migrations.
- Changing `package.json` scripts.
- Changing app source behavior.
- Changing API/export/backup contracts.
- Changing schema or migrations.
- Rewriting changelog history.
- Replacing `docs/SMOKE_TESTS.md`.

## Risks

- A too-long checklist can be ignored. Mitigation: structure it as a decision tree plus concise command blocks.
- Duplicating command guidance across docs can drift. Mitigation: make `docs/RELEASE_CHECKLIST.md` the release source of truth and keep other references short.
- Production migration rollback can be falsely implied as easy. Mitigation: explicitly say D1 restore/reversal requires approval, backup, and a tested plan.
- Authenticated smoke testing can expose credentials if documented poorly. Mitigation: reference `docs/SMOKE_TESTS.md` credential safety rules and never include sample production tokens/PINs.
- The current Wrangler/Cloudflare environment can be unreliable. Mitigation: stop when Cloudflare auth/API access is unavailable; do not continue production steps from a blocked environment.

## Rollback Notes

- Revert `docs/RELEASE_CHECKLIST.md` if the new runbook is inaccurate or too broad.
- Revert any cross-reference edits if they create confusion.
- No data rollback is required because this should be documentation-only.
- No production rollback is required because implementation should not run production commands.

## Suggested Verification Commands

For implementation:

```bash
git diff --check
```

Optional documentation sanity checks:

```bash
rg -n "RELEASE_CHECKLIST|db:migrate:prod|SMOKE_TESTS|production D1|Cloudflare Pages|rollback|stop condition" docs PROJECT_CONTEXT.md AGENTS.md COMMANDS.md
```

No `bun run check` is required unless implementation edits syntax-sensitive files or examples that need framework validation.
