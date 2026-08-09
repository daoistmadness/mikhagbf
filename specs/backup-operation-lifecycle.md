# Backup Operation Lifecycle Feedback

Status: Confirmed

## Goal

Improve `/backup` so export, restore, clear, and seed operations expose their lifecycle to the user with clear preview, progress, success, and error states while preserving the existing backup backend safety model.

## Scope

- Concentrate implementation in `src/routes/backup/+page.svelte`.
- Add a small pure UI helper only if useful for response parsing.
- Preserve backup JSON format, supported schema versions, `/api/backup/export`, `/api/backup/import`, `/api/backup/reset`, user isolation, transaction/deletion/insertion logic, registry preservation, and confirmation phrases.
- Do not change database schema, migrations, backup table lists, restore semantics, or production config.

## Requirements

- File selection parses JSON immediately in the browser and shows filename, size, backup type, schema version, generated date, total rows, and per-table counts.
- Malformed JSON and shallow preview validation failures show visible errors and keep restore disabled.
- Restore readiness requires a valid parsed object, correct backup type, supported schema version, destructive acknowledgement, exact confirmation phrase, and no active restore.
- The required confirmation phrase is visible near the input.
- Restore disables file input, confirmation controls, and restore/clear actions while in progress, uses a loading indicator, and prevents duplicate submissions.
- Successful restore shows a persistent success alert, includes restored row counts when available, clears selected file/confirmation state, and refreshes status data.
- Failed operations show visible errors without exposing stack traces, SQL, hashes, or internal details.
- Export, restore, clear, and seed each maintain their own operation result so unrelated actions do not overwrite each other's feedback.
- Status feedback uses `aria-live`, does not rely on color alone, and moves focus to completion alerts when appropriate.

## Acceptance Criteria

- Export shows `Preparing backup...`, then `Backup downloaded`, or a download/API error.
- Restore shows `Restoring backup...`, then a persistent restored-count success result, or a validation/API/network error.
- Clear and seed show `Updating account...`, then the relevant success result, or a reset/API error.
- Standard API errors and legacy restore errors both display user-facing messages, with codes when available.
- Non-JSON error responses fall back to a safe HTTP status message.
- Restore controls remain keyboard accessible and use visible labels.
- `btn-error` remains reserved for final destructive actions.

## Verification

```bash
bun run check
bun run test
git diff --check
```
