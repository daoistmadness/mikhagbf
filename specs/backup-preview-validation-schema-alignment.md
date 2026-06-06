# Backup Preview Validation Schema Alignment

## Goal

Align the Backup page client-side preview validation with current server backup behavior before doing the broader backup schema `9` UX/docs polish.

## Context

While reviewing `specs/backup-ux-schema-9-polish.md`, a client/server mismatch was found:

- Server backup behavior is current:
  - `BACKUP_SCHEMA_VERSION = 9`
  - supported imports: `9`, `8`, `7`
  - backup type: `mikhagbf_user_backup`
- Backup page client preview validation is stale:
  - expects `backup_type: "mikhagbf_d1_full_backup"`
  - expects `schema_version === 6`

This means the page can reject current valid backup files before they reach authoritative server validation.

## Current Code Findings

`src/routes/backup/+page.svelte`:

- `validateBackupPreview()` checks `backup?.meta?.backup_type !== 'mikhagbf_d1_full_backup'`.
- `validateBackupPreview()` checks `backup?.meta?.schema_version !== 6`.
- Selected backup details already display the uploaded backup schema version and table counts.
- Restore still posts to `/api/backup/import`; server validation remains the real safety gate.

`src/lib/server/services/backup-service.ts`:

- `BACKUP_TYPE` is `mikhagbf_user_backup`.
- `BACKUP_SCHEMA_VERSION` is `9`.
- `SUPPORTED_BACKUP_SCHEMA_VERSIONS` is `[9, 8, 7]`.
- Server validation checks backup type, supported schema version, `meta.user_id`, table set, row columns, scalar JSON values, row user scope, confirmation phrase, and destructive restore opt-in.
- Schema `8` backups are normalized for v9 QoL fields with safe defaults.
- Schema `7` backups are normalized using deprecated progression-column aliases.

`tests/backup-restore.test.ts`:

- Covers server backup export/restore behavior.
- Confirms schema `8` compatibility and default QoL values.
- Confirms schema `7` compatibility for deprecated progression-column aliases.
- Does not directly test `src/routes/backup/+page.svelte` client-side `validateBackupPreview()`.

Existing E2E tests include `/backup` route smoke/navigation coverage, but no focused backup file-upload preview/import validation was found.

## Recommendation

Make a small Backup page client-preview alignment patch.

Implementation should:

1. Update `validateBackupPreview()` in `src/routes/backup/+page.svelte` to accept:
   - `backup_type: "mikhagbf_user_backup"`
   - `schema_version` in `[9, 8, 7]`
2. Keep the client preview lightweight:
   - Check backup type.
   - Check supported schema version.
   - Check `tables` exists and is an object.
   - Check selected text is not empty.
   - Do not duplicate all server table/column/user-scope validation in the browser.
3. Add concise copy near selected backup preview or restore controls:
   - Schema `9` is the current format.
   - Schemas `8` and `7` are accepted for compatibility.
   - Server validation remains authoritative before destructive restore.
4. Do not change `backup-service.ts`.
5. Do not change restore behavior, backup JSON format, schema, migrations, or production config.

Testing strategy:

- Run `bun run check` to validate the Svelte component.
- Run `bun run test tests/backup-restore.test.ts` to ensure server backup behavior remains intact.
- Run `git diff --check`.
- Do not add an E2E upload test unless explicitly requested; the change is small and existing file-upload E2E coverage would require additional fixture plumbing.

## Files Likely Affected

- `src/routes/backup/+page.svelte`

Optional only if implementation chooses to document this alignment immediately:

- `specs/backup-ux-schema-9-polish.md`

Do not modify `src/lib/server/services/backup-service.ts` unless a new mismatch is found and separately approved.

## Acceptance Criteria

- Client preview accepts current schema `9` backups with `backup_type: "mikhagbf_user_backup"`.
- Client preview accepts schema `8` backups.
- Client preview accepts schema `7` backups.
- Client preview rejects other backup types.
- Client preview rejects unsupported schema versions.
- Client preview still rejects missing/non-object `tables`.
- Restore button gating still requires:
  - selected backup
  - no preview error
  - exact confirmation phrase
  - destructive restore checkbox
  - not currently importing
- Page copy explains that schemas `8` and `7` are compatibility-supported and server validation remains authoritative.
- No server backup behavior changes are made.
- No schema changes are made.
- No migrations are created or edited.
- No production action is taken.

## Out Of Scope

- Changing `BACKUP_SCHEMA_VERSION`.
- Changing `SUPPORTED_BACKUP_SCHEMA_VERSIONS`.
- Changing `BACKUP_TYPE`.
- Changing backup export/import server behavior.
- Duplicating full server validation in the browser.
- Changing destructive restore semantics.
- Adding or changing migrations.
- Updating the broader backup schema `9` UX/docs polish, except as a follow-up after this alignment is complete.
- Running production commands.

## Risks

- Client preview may appear more permissive because it accepts `7` and `8`; mitigation is to explicitly say server validation remains authoritative.
- Accepting schema `7` in the preview can surface older files that still fail later server validation due table/column/user-scope problems; this is acceptable because the server is the source of truth.
- Duplicating server validation in the browser would create drift. Keep preview validation shallow.
- If copy is too reassuring, users may underestimate destructive restore risk. Keep destructive warnings unchanged.

## Rollback Notes

- Revert the `validateBackupPreview()` checks to restore the previous client behavior, though that would reintroduce rejection of current valid backups.
- Revert any copy added near selected backup preview.
- No data rollback is required because this change should not modify backup files, server validation, schema, migrations, or stored data.

## Suggested Verification Commands

```bash
bun run check
bun run test tests/backup-restore.test.ts
git diff --check
```

Optional broader verification:

```bash
bun run test
```
