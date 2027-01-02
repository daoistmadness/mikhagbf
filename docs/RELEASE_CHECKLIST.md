# Release Checklist

Use this runbook for releases to `main` and production. It consolidates local verification, Alchemy plan/deploy checks, production D1 migration gates, health checks, and smoke testing.

Production URL:

```text
https://gbfroster.mikuy.my.id
```

## Core Rules

- [ ] Classify the release path before running commands.
- [ ] Do not stage unrelated files, generated state, local backups, `.tmp/`, `.agents/`, or credentials.
- [ ] Do not change production until local verification passes.
- [ ] For schema/D1 migration releases, do not deploy code until production D1 is backed up, migrated, and verified.
- [ ] Stop immediately when a required local check, production backup, migration, verification, deploy, health check, or release-critical smoke check fails.
- [ ] For local/e2e persisted D1 ledgers converted to directory migrations, dry-run and apply `scripts/d1-migration-ledger-compat.ts` only on stopped, disposable/local databases; never run it on production or remote D1.
- [ ] Do not store production tokens, PINs, D1 backups, or secrets in the repo.

## 1. Classify The Release

| Release path | Examples | Required production D1 gate |
|---|---|---|
| Docs-only | `docs/`, `specs/`, changelog, smoke checklist | No |
| UI/runtime code | TanStack Start routes, React components, route loaders, client behavior | No, unless schema is also touched |
| Export/API contract | `/api/export/roster`, endpoint shapes, documented API behavior | No, unless schema is also touched |
| Backup/export | backup service, backup schema/version, restore validation, backup preview | Maybe; yes if DB schema or backup schema depends on DB columns |
| Schema/D1 migration | `schema.ts`, `migrations/`, D1 table/column/index changes | Yes |

When multiple paths apply, follow the strictest path.

## 2. Preflight

Run before committing, merging, deploying, or touching production.

```bash
git status --short --branch
git log --oneline -3
git diff --stat
```

Checklist:

- [ ] Confirm the current branch and intended release commit.
- [ ] Confirm the diff contains only intended files.
- [ ] Confirm no local artifacts, generated state, backups, or credentials are staged.
- [ ] Confirm required docs/specs are updated for behavior, API, schema, export, backup, deployment, or smoke-test changes.
- [ ] Confirm the release path and verification commands below.

## 3. Local Verification By Release Path

### Docs-Only

```bash
git diff --check
```

Run `bun run check` too if documentation edits include syntax-sensitive examples, TypeScript snippets, or changed references that should be framework-validated.

### UI/Runtime Code

```bash
bun run check
bun run build
bun run test
git diff --check
```

Run targeted or full E2E when the release touches routing, authenticated flows, public pages, or browser behavior:

```bash
bun run test:e2e
```

For Worker/binding/D1/Alchemy lifecycle changes, also run the explicit real-cloud gate:

```bash
bun run test:cloud
```

This creates billable disposable Cloudflare resources. Confirm its unique stage,
successful destroy, and post-destroy absence. It does not authorize or deploy a
production release.

### Export/API Contract

```bash
bun run check
bun run test
git diff --check
```

Also run targeted tests when relevant:

```bash
bun run test tests/export-service.test.ts
bun run test tests/api-contracts.test.ts
```

Checklist:

- [ ] Update `docs/API.md` for request/response/contract changes.
- [ ] Update `PROJECT_CONTEXT.md` when external-agent interpretation or key contracts change.
- [ ] Update tests proving the contract shape.
- [ ] Manually inspect generated JSON if the export shape changes.

### Backup/Export

```bash
bun run check
bun run test tests/backup-restore.test.ts
bun run test
git diff --check
```

Checklist:

- [ ] Update `docs/API.md` for backup/export behavior or schema version changes.
- [ ] Update `PROJECT_CONTEXT.md` when backup/export contract summaries change.
- [ ] Update `docs/SMOKE_TESTS.md` when production smoke expectations change.
- [ ] Do not run destructive restore in production during routine smoke testing unless an explicit release runbook requires it and a fresh production backup exists.

### Schema/D1 Migration

```bash
bun run db:generate
bun run db:migrate:local
bun run check
bun run build
bun run test
git diff --check
```

Run E2E when practical or release-critical:

```bash
bun run test:e2e
```

Checklist:

- [ ] Inspect generated migration SQL.
- [ ] Replace unsafe D1 table rebuild SQL with explicit additive `ALTER TABLE ... ADD COLUMN ...` statements when required.
- [ ] Confirm each new timestamped directory under `migrations/` contains its generated `migration.sql` and `snapshot.json`. Verify ordering and ledger compatibility with the migration preflight.
- [ ] Update backup schema/version and backup validation when DB columns affect backup/restore.
- [ ] Update tests and docs in the same patch.

## 4. Production D1 Migration Gate

Use this section only for releases that include production D1 schema changes or production D1 repair work.

### Stop Before Production If

- [ ] Any local verification command failed.
- [ ] Wrangler/Cloudflare auth is unavailable.
- [ ] Network access to Cloudflare is unavailable.
- [ ] The intended migration is unclear.
- [ ] The migration includes destructive or broad table rebuild SQL that has not been explicitly approved.

### Production Backup

Back up production D1 before applying any production migration.

Recommended backup filename format:

```text
pre-release-backup-YYYYMMDD-HHMM.sql
```

Checklist:

- [ ] Confirm Cloudflare/Wrangler access works.
- [ ] Back up production D1.
- [ ] Store the backup privately or locally only; do not commit it.
- [ ] Record the backup filename/path in release notes or the final report.

### Apply Migration

Run the repository's production preflight first. It is read-only and requires
the D1 ID from the reviewed configuration:

```bash
bun run db:migrate:prod -- --target-id <configured-production-d1-id>
```

Do not proceed if the preflight reports an unknown target, inconsistent ledger,
pending historical migration, unsafe or unknown migration 0009 state, or more
than one pending migration. After a separately approved release and verified
backup, a single future migration can be applied with an interactive
confirmation:

```bash
bun run db:migrate:prod -- --target-id <configured-production-d1-id> --apply
```

Do not run raw `wrangler d1 migrations apply` for this repository because it
bypasses the repository preflight. Checklist:

- [ ] Apply only the intended migration file(s).
- [ ] Do not apply unrelated pending migrations.
- [ ] Stop immediately if migration application fails.
- [ ] Record the migration file(s) applied.

### Verify Migration

Verify the production database before deploying code.

Checklist:

- [ ] Verify expected tables, columns, indexes, or constraints exist.
- [ ] Verify affected existing row counts did not unexpectedly change.
- [ ] Verify `d1_migrations` or migration journal state if needed.
- [ ] Before a target with pending migration 0009 is changed, run the local
  migration 0009 data-protection preflight where a local snapshot is available;
  for Cloudflare D1, use a separately approved read-only remote preflight. Stop
  if copy references are present or migration state is unknown.
- [ ] Stop immediately if column/table/index verification or row-count verification fails.

Only after backup, migration, and verification all succeed may the release continue to code merge/deploy.

## 5. Merge, Push, And Deploy

For normal Git releases:

```bash
git checkout main
git pull origin main
git merge <release-branch>
git push origin main
```

For direct commits already on `main`:

```bash
git push origin main
```

### Automated CI/CD Pipeline & GitHub Environment Gate

Pushing to `main` runs validation and the preview policy gate. Production planning and deployment require a manual workflow dispatch.

First dispatch a plan-only run:

```bash
gh workflow run ci.yml --ref main -f deploy_production=false -f plan_production_only=true
```

Review the workflow summary. Confirm its source SHA is the current reviewed `main` SHA. Record its normalized plan and SHA-256.

Plan verification rules:

- `ProductionDatabase` must report `NOOP` / unchanged (0 creates, 0 replaces, 0 deletes) unless an approved migration/infrastructure change explicitly dictates otherwise.
- `TanStackStart` should report `UPDATED` (or unchanged if only verifying state).
- Any unexpected create, replace, or delete of resources is a blocking failure.

After approval, dispatch deployment with the digest from the plan-only summary:

```bash
gh workflow run ci.yml --ref main -f deploy_production=true -f plan_production_only=false -f expected_plan_sha256=<reviewed-plan-sha256> -f expected_plan_source_sha=<reviewed-source-sha>
```

The workflow rejects a changed main SHA or a plan digest that differs from the reviewed plan before deployment. It then recomputes and verifies the plan again in the deploy job. Do not use a local Alchemy deploy or a Wrangler Pages deploy for this release. Never change DNS in this runbook or apply a plan with unexplained creates, replacements, or deletes.
See [`docs/CI_CD.md`](CI_CD.md) for full CI/CD lifecycle details.

Checklist:

- [ ] Confirm `main` contains the exact reviewed release commit.
- [ ] Push only after required local checks and, for schema releases, the production D1 gate succeeds.
- [ ] Run a plan-only workflow dispatch and inspect the normalized production plan and SHA-256.
- [ ] Confirm `main` still has the plan's source SHA, then dispatch deployment with the expected plan SHA-256 and source SHA.
- [ ] Confirm `bun alchemy deploy` output (`ProductionDatabase: NOOP`, `TanStackStart: UPDATED`).
- [ ] Record the deployment identifier, Worker URL, and commit.
- [ ] Stop if deployment fails.

## 6. Production Health & Domain Routing Checks

Run after deployment succeeds against both the custom domain and Worker URLs:

- `https://gbfroster.mikuy.my.id/api/health`
- `https://gbf-account-manager-production.mikhailryu.workers.dev/api/health`

Checklist:

- [ ] Confirm HTTP `200` on both endpoints.
- [ ] Confirm response JSON: `status: "healthy"`, `runtime_config_valid: true`, `d1_binding_exists: true`, `db_query_succeeds: true`.
- [ ] Confirm exposed versions: export schema `2.2.0`, backup schema `9`.
- [ ] Verify root redirects: anonymous `GET /` returns `307` -> `/landing` (200 OK) on both custom domain and `workers.dev`.
- [ ] Stop if health is unhealthy, binding is missing, or redirects fail.

## 7. Anonymous Public Checks

Run relevant checks after public, routing, SEO, auth boundary, or deployment changes.

```text
https://gbfroster.mikuy.my.id/sitemap.xml
https://gbfroster.mikuy.my.id/robots.txt
```

Checklist:

- [ ] `/sitemap.xml` returns `200` and XML.
- [ ] `/robots.txt` returns `200` and plaintext rules.
- [ ] Neither route redirects to `/login`.
- [ ] Sitemap includes intended public URLs.
- [ ] Sitemap excludes private app routes.
- [ ] Sitemap excludes `/api` routes.
- [ ] Sitemap excludes user-specific `/share/[slug]` and `/share/[slug]/json` URLs.
- [ ] Private routes still redirect or remain protected when unauthenticated.

Use `docs/SMOKE_TESTS.md` for the detailed production smoke checklist.

## 8. Authenticated Production Smoke Checks

Run targeted authenticated checks for the surfaces touched by the release. Use `docs/SMOKE_TESTS.md` as the source checklist.

Credential safety:

- [ ] Use a dedicated smoke-test account when possible.
- [ ] Do not record production token or PIN values.
- [ ] Do not paste credentials into commits, docs, tickets, logs, screenshots, or agent prompts.

Common authenticated routes:

```text
https://gbfroster.mikuy.my.id/roster/weapons
https://gbfroster.mikuy.my.id/roster/summons
https://gbfroster.mikuy.my.id/roster/characters
https://gbfroster.mikuy.my.id/export
https://gbfroster.mikuy.my.id/backup
```

Checklist:

- [ ] Login succeeds with a smoke-test account.
- [ ] Touched authenticated pages load.
- [ ] Touched edit flows save and persist after refresh.
- [ ] Export schema/version and key fields match the release contract when export changed.
- [ ] Backup schema/version, preview validation, and destructive safety copy match the release contract when backup changed.
- [ ] Logout/private-route protection still works when auth or routing changed.
- [ ] Stop and report if any release-critical authenticated smoke check fails.

## 9. Stop Conditions

Stop immediately and do not continue the release when any of these occur:

- [ ] Local verification fails.
- [ ] Unexpected unrelated files appear in the diff or staging area.
- [ ] Cloudflare/Wrangler auth is unavailable for required production steps.
- [ ] Production D1 backup fails.
- [ ] Production migration fails.
- [ ] Production column/table/index verification fails.
- [ ] Production row-count verification shows unexpected changes.
- [ ] Alchemy/Cloudflare Worker deployment fails.
- [ ] `/api/health` is unhealthy or unavailable.
- [ ] Anonymous public checks fail on release-critical routes.
- [ ] Authenticated smoke checks fail on release-critical flows.
- [ ] A production credential, backup, or secret is exposed.

If a failure happens before merge/deploy, do not push `main`. If a failure happens after deploy, stop further changes and prepare rollback or fix-forward options.

## 10. Rollback Notes

Docs-only rollback:

- Revert the docs commit or push a corrective docs patch.

Code rollback:

- Prefer a normal `git revert <commit>` and redeploy.
- Do not use destructive git commands on a dirty worktree.

Cloudflare Worker rollback:

- Review a plan for the last known-good commit and redeploy only with explicit authorization.
- Verify `/api/health` and relevant smoke checks after rollback.

D1/schema rollback:

- Do not assume schema rollback is safe.
- Use the pre-migration production backup only with explicit approval and a tested restore plan.
- For additive migrations, prefer forward fixes when safe.
- Record any manual repair and verify `sqlite_master`, affected row counts, and migration journal state before redeploying.

Credential exposure:

- Stop using the exposed account or credential.
- Rotate by creating a new smoke-test account or updating the relevant secret outside the repo.
- Do not commit credentials or backup files.

## 11. Final Release Report Template

Use this in handoff summaries, release notes, or final agent reports.

```text
Release path:
Branch:
Commit:
Local verification:
Production D1 backup filename/path:
Migration files applied:
Migration verification:
Row-count verification:
Deploy method:
Deployment result/id/url:
/api/health:
Anonymous public checks:
Authenticated smoke checks:
Rollback notes:
Skipped steps and reason:
Failures:
```

For schema/D1 releases, the production backup, migration result, column/table verification, and row-count verification fields are required. For docs-only or non-schema releases, mark them `not applicable`.
