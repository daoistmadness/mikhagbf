# Export UX Schema 2.2.0 Polish

## Goal

Improve the Export page and API documentation so users and external AI agents understand what roster export schema `2.2.0` includes after Phase 3B-2 QoL fields.

## Current State

`src/lib/server/services/export-service.ts` already exports `EXPORT_SCHEMA_VERSION = '2.2.0'`.

The Export page at `src/routes/export/+page.svelte`:

- Lets users select export scope and options.
- Generates and downloads/copies roster JSON.
- Shows payload stats after generation, including `meta.schema_version`.
- Builds external AI prompts with rules for ownership, copy state, variants, teams, Highlander, grids, summons, recurring tasks, and uncertainty.
- Does not clearly explain the new schema `2.2.0` QoL fields before or after export generation.
- Defaults the UI fallback schema display to `2.1.0` if the preview payload cannot provide `meta.schema_version`.

`docs/API.md`:

- Still documents **Schema Version:** `2.1.0`.
- Documents characters, weapons, summons, grids, teams, and recurring tasks.
- Does not yet document schema `2.2.0` QoL fields for character ownership, weapon copies, or summon copies.

The export serializer already includes the Phase 3B-2 fields:

- Characters:
  - `awakening_type`
  - `awakening_level`
  - `emp_notes`
  - `ring_earring_notes`
  - `role_tags`
  - `is_favorite`
- Weapon copies:
  - `plus_marks`
  - `ax_skills`
  - `skill_level`
  - `is_favorite`
- Summon copies:
  - `plus_marks`
  - `sub_aura_relevance`
  - `is_favorite`

Character `level` should also be verified in the serializer path during implementation. If it is already present through the spread character row shape, document it. If it is missing from any export scope, treat that as an export contract issue and stop for explicit approval before changing behavior.

## Recommendation

Make a small UI/docs polish pass without changing the export contract.

Recommended implementation:

1. Update `docs/API.md` export section from schema `2.1.0` to `2.2.0`.
2. Document the schema `2.2.0` QoL fields in the existing Key Object Structures section:
   - character ownership fields: `level`, `awakening_type`, `awakening_level`, `emp_notes`, `ring_earring_notes`, `role_tags`, `is_favorite`
   - weapon copy fields: `skill_level`, `plus_marks`, `ax_skills`, `is_favorite`
   - summon copy fields: `plus_marks`, `sub_aura_relevance`, `is_favorite`
3. Add a compact Export page information panel explaining that schema `2.2.0` includes player-authored QoL signals for AI analysis.
4. Update the Export page prompt guidance so external AI agents are told how to interpret QoL fields:
   - Treat `is_favorite` as a user preference signal, not proof of objective meta priority.
   - Treat notes fields as user-authored context that should be cited separately from game mechanics.
   - Treat role tags as user-defined labels that can guide team-building but may be incomplete.
   - Treat plus marks, skill level, AX skills, and sub-aura relevance as copy-specific readiness signals.
5. Update the Export page schema fallback from `2.1.0` to `2.2.0`.

Keep copy concise. This should clarify the current payload, not redesign the Export page or add new export behavior.

## Files Likely Affected

- `src/routes/export/+page.svelte`
- `docs/API.md`

Optional only if implementation discovers existing context drift:

- `PROJECT_CONTEXT.md`

No app source outside the Export page should change unless explicit approval expands scope.

## Acceptance Criteria

- Export page clearly states that roster export schema `2.2.0` includes QoL analysis fields.
- Export page explains, in compact user-facing language, how AI agents should interpret favorites, user notes, role tags, plus marks, AX skills, skill levels, and sub-aura relevance.
- Export page schema fallback is `2.2.0`.
- Existing export generation, download, preview, prompt builder, and public share behavior remain unchanged.
- `docs/API.md` documents schema version `2.2.0`.
- `docs/API.md` documents the Phase 3B-2 QoL fields in the export object structures.
- No schema changes are made.
- No migrations are created or edited.
- No export contract changes are made.
- No API route behavior changes are made.
- No production action is taken.

## Out Of Scope

- Changing `EXPORT_SCHEMA_VERSION`.
- Adding, removing, or renaming export JSON fields.
- Changing `/api/export/roster` behavior.
- Changing `/share/[slug]` or `/share/[slug]/json` behavior.
- Changing database schema, migrations, backup schema, or import/export compatibility.
- Redesigning the Export page layout broadly.
- Adding authenticated E2E coverage.
- Touching production, Wrangler, D1, Cloudflare Pages, or deploy config.

## Risks

- Docs may imply a field is present in all scopes when some scopes omit it. Mitigation: verify the selected fields against `export-service.ts` before editing docs.
- Character `level` may be included implicitly through row spreading or may be missing in some scope builders. Mitigation: inspect the select shapes before documenting; stop for approval if behavior changes are needed.
- User-authored QoL notes may be over-trusted by external AI agents. Mitigation: wording should state that notes and role tags are user-authored context, not verified game mechanics.
- Adding too much copy could clutter the Export page. Mitigation: use one compact panel or a short collapsible/reference block.
- Updating docs without changing tests is acceptable for a docs/UI-copy polish, but the implementation should still run type/check verification.

## Rollback Notes

- Revert the Export page copy changes if the UI becomes too noisy.
- Revert the `docs/API.md` export-section edits if the documented field list is found to be inaccurate.
- No data rollback is required because the recommended implementation does not change schema, runtime data, export serialization, or production state.

## Suggested Verification Commands

```bash
bun run check
bun run build
git diff --check
```

Optional focused inspection:

```bash
rg -n "2\\.2\\.0|is_favorite|emp_notes|ring_earring_notes|role_tags|skill_level|ax_skills|sub_aura_relevance|plus_marks" docs/API.md src/routes/export/+page.svelte src/lib/server/services/export-service.ts
```
