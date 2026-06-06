# Export Character QoL Scope Consistency

## Goal

Make character QoL fields from export schema `2.2.0` consistent across full, owned-characters, characters-by-element, and element export scopes before documenting them in Export UX polish work.

## Context

During implementation review for `specs/export-ux-schema-220-polish.md`, character QoL field coverage was found to be inconsistent:

- Full export selects character ownership QoL fields.
- `owned-characters` export does not select `level`, `awakening_type`, `awakening_level`, `emp_notes`, `ring_earring_notes`, `role_tags`, or `is_favorite`.
- `characters` by element has the same omission.
- `element` package has the same omission.
- `serializeCharacter()` emits defaults for some missing QoL fields, but does not emit `level` unless the field is selected.
- No implementation changes were made during that review.

This should be fixed before the Export UX polish documents schema `2.2.0` QoL fields.

## Current Code Findings

`src/lib/server/services/export-service.ts`:

- `serializeCharacter()` emits:
  - `is_owned`
  - `awakening_type`
  - `awakening_level`
  - `emp_notes`
  - `ring_earring_notes`
  - `role_tags`
  - `is_favorite`
- `serializeCharacter()` preserves `level` only if the selected row already includes `level`.
- `buildRosterExport()` selects all character QoL fields:
  - `level`
  - `awakeningType`
  - `awakeningLevel`
  - `empNotes`
  - `ringEarringNotes`
  - `roleTags`
  - `isFavorite`
- `buildOwnedCharactersExport()` currently selects only ownership boolean and notes.
- `buildElementCharactersExport()` currently selects only ownership boolean and notes.
- `buildElementPackageExport()` currently selects only ownership boolean and notes.

`tests/export-service.test.ts`:

- Imports `buildElementPackageExport` and `buildRosterExport`.
- Does not currently import or test `buildOwnedCharactersExport` or `buildElementCharactersExport`.
- Tests schema `2.2.0` for full export and element package.
- Does not currently assert character QoL fields across all character-bearing scopes.

`tests/helpers/test-db.ts`:

- Seeds `character_ownership` rows, but mostly relies on default QoL values.
- Existing fixture data can support presence checks, but non-default preservation checks should either update seeded rows or set explicit values inside focused tests.

## Recommendation

Make a small export-service consistency fix and add focused export-service tests.

Implementation should:

1. Extract a small helper select shape for character export fields if practical, or otherwise repeat the same fields in each relevant select.
2. Add the missing character ownership QoL fields to:
   - `buildOwnedCharactersExport()`
   - `buildElementCharactersExport()`
   - `buildElementPackageExport()`
3. Keep serialized JSON key names aligned with full export:
   - `level`
   - `awakening_type`
   - `awakening_level`
   - `emp_notes`
   - `ring_earring_notes`
   - `role_tags`
   - `is_favorite`
4. Do not change `EXPORT_SCHEMA_VERSION`, because it is already `2.2.0`.
5. Do not change route handlers or query parameter behavior.
6. Add focused tests proving the fields are present and preserve non-default values in:
   - full export
   - `owned-characters` export
   - `characters` by element export
   - `element` package export

Test implementation should prefer explicit non-default values for one owned character, for example:

- `level: 100`
- `awakening_type: 'Attack'`
- `awakening_level: 9`
- `emp_notes: 'EMP priority notes'`
- `ring_earring_notes: 'ring and earring notes'`
- `role_tags: 'buffer, dispel'`
- `is_favorite: true`

The test can update a seeded ownership row after `seedCoreRoster()` or adjust the helper seed if broader fixture coverage is acceptable. Keep the test focused and deterministic.

## Files Likely Affected

- `src/lib/server/services/export-service.ts`
- `tests/export-service.test.ts`

Optional only if the implementation chooses fixture-level coverage:

- `tests/helpers/test-db.ts`

Do not modify `docs/API.md` or `src/routes/export/+page.svelte` in this consistency patch. Those belong to `specs/export-ux-schema-220-polish.md` after this contract consistency work is complete.

## Acceptance Criteria

- Full export includes character QoL fields with correct non-default values.
- `owned-characters` export includes character QoL fields with correct non-default values.
- `characters` by element export includes character QoL fields with correct non-default values.
- `element` package export includes character QoL fields with correct non-default values.
- Serialized key names match the full export contract.
- Missing ownership rows still serialize safe defaults for unowned/reference characters:
  - `is_owned: false`
  - `level: 0`
  - `awakening_type: ''`
  - `awakening_level: 0`
  - `emp_notes: ''`
  - `ring_earring_notes: ''`
  - `role_tags: ''`
  - `is_favorite: false`
- `EXPORT_SCHEMA_VERSION` remains `2.2.0`.
- No schema changes are made.
- No migrations are created or edited.
- No backup behavior changes are made.
- No route/API endpoint query behavior changes are made.
- No production action is taken.

## Out Of Scope

- Export UX copy polish.
- `docs/API.md` export documentation updates.
- `src/routes/export/+page.svelte` changes.
- Changing export schema version.
- Adding new export fields beyond the existing schema `2.2.0` character QoL fields.
- Changing weapon or summon export behavior.
- Changing backup schema, backup import/export, or database migrations.
- Running production commands.

## Risks

- Adding repeated select fields in multiple builders can create future drift. Mitigation: use a shared helper select shape if it stays simple and type-safe.
- A shared helper may be awkward because Drizzle SQL aliases and joins differ between inner and left joins. Mitigation: prefer explicit repeated select fields if it keeps the patch smaller and clearer.
- Tests that only check field presence may miss value-preservation bugs. Mitigation: assert non-default values for one owned character and defaults for one unowned/reference character.
- This is technically an export contract consistency fix, even though it does not add new schema fields. Mitigation: keep the patch limited to selecting fields already introduced by schema `2.2.0`.

## Rollback Notes

- Revert the export-service select additions to restore previous scoped export behavior.
- Revert the export-service tests added for character QoL scope consistency.
- No data rollback is required because this patch should not alter schema, migrations, writes, backups, or production state.

## Suggested Verification Commands

```bash
bun run test tests/export-service.test.ts
bun run check
git diff --check
```

Optional broader verification:

```bash
bun run test
```
