---
name: project-root
description: >
  Read before any task in this repo. Covers stack, file layout,
  agent workflow, and which sub-skills to load. Detailed execution
  patterns for schema, API, export, backup, and test changes follow
  below.
---

## Stack / Context
- TanStack Start + React 19 on Cloudflare Workers (Alchemy v2)
- Cloudflare D1 + Drizzle ORM 1.0.0-rc
  - migrations/<timestamp>_<slug>/migration.sql ← production migration history (authoritative)
  - migrations/<timestamp>_<slug>/snapshot.json ← Drizzle metadata snapshot
  - app/routes/ ← TanStack Start routes and API handlers
  - app/lib/services/ ← domain services and D1 access
- Token + PIN auth via bcryptjs, auth_session, pending_auth_user
- User ID: always the authenticated session user id — never from request body

## Skill Loading Order
Load only the sub-skill relevant to the current task:
- Schema / query / migration  → skills/drizzle-d1.md
- Route handler / API         → skills/api-conventions.md
- Auth / session / user       → skills/auth-session.md
- Backup / export / public    → skills/backup-export.md
- Local dev tooling / browser automation → skills/local-tooling.md
- Dependency / lockfile / package update  → skills/dependency-maintenance.md
- Cloudflare Platform / D1    → installed Cloudflare skill/plugin if available
- Cloudflare Agents SDK      → installed Agents SDK skill/plugin if available
- Cloudflare Wrangler        → installed Wrangler skill/plugin if available

Portless, agent-browser, local certificates, and similar workstation tools are optional
concerns, not required project runtime dependencies.

Cloudflare-specific skills may exist locally under `.agents/skills/` or be
provided by an installed plugin. These are local agent-tooling artifacts, not
required repo state.


## Agent Workflow (New Policy — not enforced in codebase)
spec → confirm → implement → verify
Write a spec under specs/ and wait for confirmation before
implementing any new feature.

## Constraints
- [ ] Authenticated session user id for all user-scoped queries — never request body
- [ ] Perform documentation impact check after every feature; update only the docs
      affected by the change (see Documentation Maintenance Rule in PROJECT_CONTEXT.md)
- [ ] Never change test skip baseline without explicit instruction
- [ ] migrations/ is authoritative; inspect drizzle/ output before applying
- [ ] Use rem units for font sizes — no hardcoded px typography values

---
<!-- Token budget: under 500 tokens for this header block -->
<!-- Last updated: 2026-06-04 -->
<!-- Applies to: mikhagbf -->

# SKILL.md — Execution Patterns for AI Coding Agents

This document captures reusable execution patterns for common change types in this codebase.
Read the relevant skill before writing any code. Each skill includes a checklist, known pitfalls,
and the minimum verification command set for that change type.

---

## Engineering Toolchain

- Install with `aube install --frozen-lockfile`; Aube owns `bun.lock`.
- `bun run check` is the canonical TypeScript 7.1.2 check; keep `tsc --noEmit` authoritative.
- `bun run lint:baseline` runs Bun 1.5.0 native lint and rejects new diagnostics against the checked-in baseline.
- `bun run lint:type-aware` is an optional diagnostic pass; do not treat it as the CI gate until its existing findings are reviewed.
- `bun run format:check:scope` verifies the explicitly qualified formatting scope. Do not run full-repository formatting as part of an unrelated change.

## Skill: Schema Change

Use when adding, modifying, or removing columns or tables.

### Checklist

- [ ] Add column to the correct table in `schema.ts` with type, nullability, default, and check constraint if applicable
- [ ] Run `bun run db:generate` to generate the migration
- [ ] **Review the generated migration SQL before applying** — Drizzle may generate a full table rebuild instead of an additive `ALTER TABLE`. If it does, replace the entire migration file with the explicit statement(s):
  ```sql
  ALTER TABLE table_name ADD COLUMN column_name TYPE [constraints];
  ```
- [ ] Run `bun run db:migrate:local` to apply
- [ ] Bump `BACKUP_SCHEMA_VERSION` in `app/lib/services/backup.ts` (e.g. `4 → 5`)
- [ ] Add new column(s) to the expected column list for the affected table(s) in backup validation logic
- [ ] Update `tests/helpers/test-db.ts` — add the new column to at least one seed row with a non-default value for test coverage
- [ ] Update `PROJECT_CONTEXT.md` Data Model Summary — affected table entry
- [ ] Update `CHANGELOG.md` — new versioned entry (`[X.Y.Z] - YYYY-MM-DD`)

### Known pitfalls

- **Drizzle migration rebuild**: On D1-targeted schemas, `db:generate` frequently produces a `CREATE TABLE ... INSERT INTO ... DROP TABLE` rebuild instead of `ADD COLUMN`. This is safe locally but dangerous in production and breaks the "additive only" rule. Always inspect the SQL. Replace with explicit `ALTER TABLE ADD COLUMN` if needed.
- **Check constraint naming**: Use the pattern `tablename_columnname_range` for constraint names (e.g. `grid_weapons_transcendence_level_range`). Unnamed constraints cannot be dropped later.
- **Nullable vs default**: A nullable column (`text('col')` with no `.notNull()`) and a column with a default (`integer('col').notNull().default(0)`) behave differently in existing rows. Nullable = existing rows get `NULL`. Default with `notNull` = existing rows get the default value. Choose deliberately.
- **Backup version rejection**: Bumping `BACKUP_SCHEMA_VERSION` means all backups at the previous version will be rejected on restore. This is intentional — a backup missing new columns cannot safely restore.

### Verification

```bash
bun run check
bun run build
bun run test
git diff --check
```

---

## Skill: Export Serialization

Use when adding fields to `/api/export/roster` output or changing the export shape.

### Checklist

- [ ] Identify all export builders that touch the affected entity — check `buildRosterExport`, `buildTeamExport`, `buildElementPackageExport`, `buildElementTeamExport`, `buildElementCharactersExport` in `app/lib/services/export.ts`
- [ ] Add new field to the Drizzle `select()` call in every relevant builder (camelCase Drizzle property name)
- [ ] Add new field to the serializer function output (snake_case JSON key)
- [ ] Use `?? null` for nullable fields — never leave them as `undefined` (undefined is silently dropped from JSON)
- [ ] Update `PROJECT_CONTEXT.md` — exported team/grid/character shape in Key API Contracts → Export section
- [ ] Update `docs/API.md` — relevant object shape documentation
- [ ] Update `AGENTS.md` if the field affects AI interpretation (e.g. new tactical signal)
- [ ] Add export assertion to `tests/export-service.test.ts` — assert field is present for both null and non-null values

### Naming convention

| Layer | Convention | Example |
|---|---|---|
| Drizzle schema | camelCase | `transcendenceLevel` |
| Drizzle select | camelCase | `gridWeapons.transcendenceLevel` |
| Serialized JSON | snake_case | `transcendence_level` |

### Known pitfalls

- **Missing `?? null`**: A nullable DB column returns `null` from Drizzle but TypeScript may type it as `string | null | undefined`. Without `?? null`, undefined values are dropped from `JSON.stringify` output silently. Always use `field: row.field ?? null`.
- **Multiple export builders**: Fields added to `buildRosterExport` are not automatically in `buildElementPackageExport`. Each builder has its own `select()` call. Check all five builders.
- **Type definition drift**: If the export service has a local type like `GridWeaponRow`, update it alongside the select and serializer. A missing type update causes a `bun run check` failure.

### Verification

```bash
bun run check
bun run test
```

Manually verify export JSON shape after changes — run the dev server, hit `/api/export/roster`, and confirm the new field appears at the correct nesting level with the correct key name.

---

## Skill: API Endpoint

Use when creating new endpoints or modifying existing ones.

### Checklist

- [ ] Import `apiError` and `apiOk` from `app/lib/api-response`
- [ ] Use only documented `ErrorCode` values — check `docs/API.md` for the registry
- [ ] To add a new `ErrorCode`: update the `ErrorCode` type union in `app/lib/api-response.ts` AND add it to the table in `docs/API.md` in the same patch
- [ ] Validate request bodies with Zod schemas under `app/lib/validation/`; keep server-side validation authoritative
- [ ] Never define a local `badRequest` helper — use `apiError(400, 'VALIDATION_ERROR', message)`
- [ ] DB binding check goes first in every handler:
  ```typescript
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  ```
- [ ] Update `docs/API.md` with new endpoint path, method, request shape, and response shape
- [ ] Add contract test to `tests/api-contracts.test.ts` — at minimum assert success shape and one 4xx error shape

### Error code reference

| Code | Status | When |
|---|---|---|
| `NOT_FOUND` | 404 | Resource does not exist |
| `VALIDATION_ERROR` | 400 | Request body or params failed validation |
| `CONFLICT` | 409 | Generic resource conflict |
| `GRID_LINKED` | 409 | Grid deletion blocked by linked team |
| `INTERNAL_ERROR` | 500 | Unhandled server error or missing DB binding |

### Intentional exceptions (do not retrofit)

These endpoints have non-standard response shapes by design — do not change them:

- `POST /api/sync/import/*` — returns `{ success, imported, errors[] }` batch shape
- `GET /api/sync/status`, `POST /api/sync/*`, `GET|PUT /api/routine` — 410 tombstones

### Known pitfalls

- **`parseJsonBody` failure shape**: `parseJsonBody` calls `jsonBadRequest` internally which routes through `apiError`. The failure response is already standard shape — do not wrap it in another error handler.
- **Orphaned local helpers**: `characters`, `summons`, `weapons`, and copy endpoints previously had local `badRequest` helpers that have been removed. If you see a local `badRequest` in a file you are modifying, remove it and use `apiError` instead.

### Verification

```bash
bun run check
bun run test
git diff --check
```

---

## Skill: Backup/Restore Change

Use when modifying `backup-service.ts` or the backup schema version.

### Checklist

- [ ] Bump `BACKUP_SCHEMA_VERSION` constant (integer, e.g. `4 → 5`)
- [ ] Add new columns to the expected column list for affected tables in `BACKUP_TABLES`
- [ ] Verify that the restore validation logic rejects backups at the previous version — this is intentional
- [ ] Update `tests/backup-restore.test.ts`:
  - Assert new column(s) appear in the backup export for affected tables
  - Assert round-trip restore preserves new column values
  - Assert version N-1 backup is rejected (or update the version number in the existing rejection test)

### Known pitfalls

- **Version rejection scope**: Bumping to version 5 rejects ALL backups at version 4 and below. If a user has a version 4 backup they need to restore, they cannot do so after this bump. This is a deliberate tradeoff — document it in `CHANGELOG.md`.
- **Column list exhaustiveness**: The `BACKUP_TABLES` column list must exactly match the schema. A missing column causes silent data loss on restore. A column present in the list but absent from the schema causes a restore failure.

### Verification

```bash
bun run test tests/backup-restore.test.ts
bun run test
git diff --check
```

---

## Skill: Test Update

Use when adding assertions or updating existing tests after behavior changes.

### File map — which test file covers what

| Change type | Test file |
|---|---|
| Export shape changes | `tests/export-service.test.ts` |
| API endpoint contracts | `tests/api-contracts.test.ts` |
| Sync/import preservation | `tests/sync-import.test.ts` |
| Backup/restore safety | `tests/backup-restore.test.ts` |
| Highlander logic | `tests/grid-highlander.test.ts` |
| Recurring period logic | `tests/recurring-periods.test.ts` |
| Error helper shape | `tests/api-contracts.test.ts` |

### Seed reference

Core test data lives in `tests/helpers/test-db.ts` → `seedCoreRoster`. When a schema change adds a new column, add a non-default value to at least one seed row so tests can assert the non-default path.

Current seeded entities:
- Characters: Percival (Fire, owned), Zeta (Fire, owned), Anila (Fire, unowned), Alexiel Grand (Earth, owned), Alexiel Summer (Earth, unowned)
- Weapons: Colossus Cane Omega, Wilnas Finger, Al-Abad, Yggdrasil Sword Omega
- Grid: QA Fire Grid (Highlander disabled)
- Team: QA Fire FA (Relic Buster, linked to QA Fire Grid)

### Known pitfalls

- **Skipped tests**: If you see `test.skip`, read the comment before unskipping. Some skips are intentional gaps (retrofits deferred to future patches). The grid-linked 409 test was unskipped in `31d5756` — check git log if you see unexplained skips.
- **In-memory DB isolation**: Unit tests use an isolated in-memory SQLite DB created per test (with optional D1-style batch helper). They do not share state. Do not assume data seeded in one test is visible in another.
- **E2E requires dev server**: `bun run test:e2e` requires a running dev server. Unit tests (`bun run test`) do not.

### Verification

```bash
bun run check
bun run test
git diff --check
```

---

## Skill: UI / Mobile Change

Use when editing TanStack Start/React routes or components, applying Tailwind/Base UI classes, implementing
responsive/mobile layouts, or making accessibility improvements.

### Checklist

- [ ] SSR preserved — no `onMount` fetch for required initial content
- [ ] Use daisyUI semantic classes (`btn`, `badge`, `alert`, `card`, `input`, etc.)
- [ ] No hardcoded Tailwind color utilities (`bg-red-500`, `text-slate-700`, etc.)
- [ ] No hardcoded `px` font-size values — use `rem` or Tailwind `text-*` scale
- [ ] Mobile (`< 768px`): single-column layouts, stacked full-width action groups
- [ ] Tables wrapped in overflow-safe containers on mobile
- [ ] Tap targets comfortable (`min-h-11` for high-frequency controls)
- [ ] Icon-only buttons have accessible names (`aria-label` or `title`)
- [ ] Retain the active dark-only theme while keeping retained light/Skyfall CSS inactive
- [ ] Headings use correct hierarchy on the page
- [ ] Update `docs/UI_ENGINEERING_GUIDELINES.md` if a new pattern is established

### Verification

```bash
bun run check
bun run build
git diff --check
```

Run `bun run test:e2e` when UI behavior or interaction flows change.

---

## Skill: Export Prompt Workflow

Use when editing the prompt builder, prompt detail levels, readiness warnings,
generate/copy/download prompt actions, or Export page client UX.

### Checklist

- [ ] `/api/export/roster` contract is **not** changed (prompt is a client-side transform)
- [ ] Generated prompt content equals downloaded prompt content — no divergence
- [ ] Stale-prompt state is marked whenever export options, scope, or detail level change
- [ ] Compact / Fast names only / Characters only modes include limitation warnings
- [ ] Large prompt size triggers a visible size warning
- [ ] Generated prompts are not stored, persisted, or logged server-side
- [ ] `app/lib/prompt-builder.ts` remains a pure TypeScript module (no framework imports)
- [ ] Update `tests/prompt-builder.test.ts` for behavior changes

### Test file map

| Change | Test file |
|---|---|
| Prompt builder logic | `tests/prompt-builder.test.ts` |
| Export page UI smoke | `tests/smoke.playwright.ts` |
| Export API contract | `tests/export-service.test.ts` |

### Verification

```bash
bun run check
bun run test
git diff --check
```

---

## Quick Reference — Verification by Change Type

| Change type | Commands |
|---|---|
| Docs only | `bun run check` · `git diff --check` |
| Schema change | `bun run check` · `bun run build` · `bun run test` · `bun run test:e2e` |
| Export change | `bun run check` · `bun run test` + manual JSON verify |
| New endpoint | `bun run check` · `bun run test` |
| Backup version bump | `bun run test tests/backup-restore.test.ts` · `bun run test` |
| Full behavior change | `bun run check` · `bun run build` · `bun run test` · `bun run test:e2e` |
| UI / mobile change   | `bun run check` · `bun run build` · `bun run test:e2e` (if flow changes)  |
| Prompt workflow      | `bun run check` · `bun run test` (prompt-builder.test.ts)                 |
