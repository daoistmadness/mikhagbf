# Backup UX Schema 9 Polish

## Goal

Improve Backup page and docs clarity after backup schema `9`, especially compatibility with schema `8` and the Phase 3B-2 roster QoL fields.

## Current State

`src/lib/server/services/backup-service.ts` is authoritative for backup behavior:

- `BACKUP_SCHEMA_VERSION` is `9`.
- `BACKUP_TYPE` is `mikhagbf_user_backup`.
- `SUPPORTED_BACKUP_SCHEMA_VERSIONS` is `[9, 8, 7]`.
- Schema `9` backup tables include Phase 3B-2 QoL columns:
  - `weapon_copies`: `plus_marks`, `ax_skills`, `skill_level`, `is_favorite`
  - `summon_copies`: `plus_marks`, `sub_aura_relevance`, `is_favorite`
  - `character_ownership`: `level`, `awakening_type`, `awakening_level`, `emp_notes`, `ring_earring_notes`, `role_tags`, `is_favorite`
- Schema `8` backups are accepted by restore validation:
  - `weapon_copies` and `summon_copies` missing QoL columns receive safe defaults.
  - `character_ownership` is absent in schema `8` and is treated as empty.
- Schema `7` backups are also still accepted for deprecated progression-column alias mapping.
- Restore validates backup type, schema version, table set, row columns, JSON scalar values, user scope metadata, exact confirmation phrase, and destructive restore opt-in.

`tests/backup-restore.test.ts` confirms:

- Current backup exports include schema metadata and QoL columns.
- Current schema backups round-trip QoL columns.
- Schema `8` backups restore with default QoL values.
- Unsupported older versions are rejected.

`docs/API.md` is stale:

- It still says backup schema version is `8`.
- It says imports also accept version `7`, but does not mention current version `9` or schema `8` compatibility/default behavior.

`src/routes/backup/+page.svelte` has useful structure but stale preview validation:

- It shows the live server-reported backup schema in the status card.
- It warns that restore is destructive and separate from AI roster export.
- It shows selected backup schema and table counts.
- Client-side preview validation still expects `backup_type: "mikhagbf_d1_full_backup"` and `schema_version === 6`, which no longer matches server behavior.

## Recommendation

Make this a small UI/docs clarity pass, with one explicit behavior decision before implementation.

Recommended documentation/UI copy updates:

1. Update `docs/API.md` backup section:
   - Current backup schema version is `9`.
   - Imports accept schema `8` and `7`.
   - Schema `8` imports receive safe defaults for Phase 3B-2 QoL copy fields and have no `character_ownership` rows.
   - Schema `9` backups include Phase 3B-2 roster QoL fields.
   - Restore validates backup type, schema version, table set, row columns, JSON scalar values, user scope, confirmation phrase, and destructive opt-in.
2. Add compact Backup page copy explaining:
   - Current backup schema version is shown in the status card.
   - Schema `9` is the current backup format.
   - Schema `8` backups can still be imported with QoL defaults.
   - Backups preserve raw user-owned database rows, including Phase 3B-2 QoL fields.
   - Restore is destructive and is not an AI roster export import.
3. Add a small restore-side note near file selection or selected-backup preview:
   - The server validates schema, table names, row columns, and user scope before destructive restore.
   - Schema `8` is compatibility-supported; schema `9` is preferred for new backups.

Behavior mismatch decision:

- The Backup page preview validator is stale and will reject current server backups before they reach server validation.
- Fixing this would change client-side behavior, but it would align the UI with existing server behavior rather than changing the backup contract.
- Because the user explicitly said no backup behavior changes unless a mismatch is found and separately approved, implementation should either:
  - stop and ask for approval to update preview validation, or
  - implement docs/UI copy only and leave preview validation unchanged, clearly reporting the unresolved mismatch.

Preferred follow-up approval:

- Approve a small preview-validation alignment in the same implementation pass:
  - Accept `backup_type: "mikhagbf_user_backup"`.
  - Accept schema versions `9`, `8`, and `7` in the client preview check.
  - Keep server validation authoritative.
  - Do not alter import/restore server behavior.

## Files Likely Affected

If copy-only implementation is approved:

- `src/routes/backup/+page.svelte`
- `docs/API.md`
- `PROJECT_CONTEXT.md` only if a compact consistency note is needed

If preview-validation alignment is separately approved:

- `src/routes/backup/+page.svelte`

No server service, schema, migration, backup format, production config, or route contract should change without explicit approval.

## Acceptance Criteria

Copy/docs acceptance:

- Backup page clearly states current backup schema is `9`.
- Backup page explains schema `8` import compatibility at a high level.
- Backup page explains that schema `9` backups include Phase 3B-2 roster QoL fields.
- Backup page keeps destructive restore warnings visible and explicit.
- Backup page explains server-side validation of schema, tables, columns, and user scope before restore.
- `docs/API.md` documents backup schema version `9`.
- `docs/API.md` documents schema `8` compatibility and safe default behavior for missing QoL fields.
- `docs/API.md` documents that restore validation checks backup type, schema version, table set, row columns, scalar values, user metadata, confirmation phrase, and destructive opt-in.
- No backup server behavior changes are made.
- No schema changes are made.
- No migrations are created or edited.
- No production action is taken.

Preview-validation acceptance, only if separately approved:

- Client-side backup preview no longer rejects current schema `9` backups solely because of stale backup type/schema checks.
- Client-side backup preview accepts schemas `9`, `8`, and `7` consistently with server-supported versions.
- Server validation remains authoritative.
- Restore behavior and server contract remain unchanged.

## Out Of Scope

- Changing `BACKUP_SCHEMA_VERSION`.
- Changing `SUPPORTED_BACKUP_SCHEMA_VERSIONS`.
- Changing backup table lists or backup JSON structure.
- Changing restore SQL generation or destructive restore behavior.
- Changing schema, migrations, export schema, or import/export backup compatibility.
- Adding production D1 actions.
- Redesigning the Backup page broadly.
- Adding E2E tests unless the implementation explicitly changes preview validation.

## Risks

- Updating docs/UI copy without fixing stale preview validation may make the page say schema `9` backups are supported while the client preview still rejects them.
- Fixing preview validation without explicit approval could violate the no-behavior-change scope, even though it would align with server behavior.
- Overly detailed copy may make an already-dangerous page harder to scan. Keep wording compact and safety-first.
- Describing schema `8` compatibility too broadly may imply complete data preservation; make clear that missing QoL fields receive defaults and schema `8` lacks `character_ownership` rows.
- Schema `7` is still server-supported, but this polish should emphasize current schema `9` and schema `8` Phase 3B-2 compatibility unless deeper legacy docs are requested.

## Rollback Notes

- Revert Backup page copy changes if the UI becomes too noisy.
- Revert `docs/API.md` backup-section edits if they are found inaccurate.
- If preview validation is changed and later needs rollback, restore the previous `validateBackupPreview()` checks, though this would reintroduce the known mismatch with server-supported backup schemas.
- No data rollback is required because the recommended copy/docs implementation does not change stored data, schema, migrations, server backup behavior, or production state.

## Suggested Verification Commands

For copy/docs-only implementation:

```bash
git diff --check
bun run check
```

If preview validation is separately approved:

```bash
bun run check
bun run test tests/backup-restore.test.ts
git diff --check
```

Optional focused inspection:

```bash
rg -n "schema version|schema_version|BACKUP_SCHEMA_VERSION|mikhagbf_user_backup|mikhagbf_d1_full_backup|Phase 3B-2|plus_marks|ax_skills|sub_aura_relevance|character_ownership" src/routes/backup/+page.svelte src/lib/server/services/backup-service.ts docs/API.md tests/backup-restore.test.ts
```
