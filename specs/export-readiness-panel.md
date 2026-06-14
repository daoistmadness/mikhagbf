# Export Readiness Panel

Status: Awaiting confirmation

Scope:
- `src/routes/export/+page.svelte`
- `tests/smoke.playwright.ts`
- `docs/CHANGELOG.md`

## Problem Statement

The `/export` page can generate full, compact, fast names-only, and characters-only prompts, but prompt quality still depends on the roster data behind the export. If weapon copies, summon copies, grids, teams, or character readiness fields are missing, AI answers may be incomplete or misleading even when the generated prompt is structurally valid.

This spec adds an export/prompt readiness panel on `/export` before prompt generation so users can see likely prompt-quality issues and follow direct fix links before sending the payload to an external AI model.

## Goals

- Show prompt readiness before prompt generation.
- Surface missing or sparse data that can reduce AI answer quality.
- Keep prompt generation non-blocking by default.
- Give clear fix links for each warning.
- Preserve the existing export and prompt workflows.
- Use existing export/readiness data only.
- Keep the layout readable and stacked on mobile.

## Non-Goals

- No schema changes.
- No auth changes.
- No backup or restore changes.
- No export API contract changes.
- No changes to generated JSON shape.
- No changes to Generate export, Download JSON, Generate prompt, Copy prompt, or Download prompt behavior.
- No broad redesign of `/export`.

## Readiness Panel Content

The panel should show:
- Character ownership status.
- Weapon copy state status.
- Summon copy state status.
- Grid configured status.
- Selected grid weapon status.
- Team linked/completeness status.
- Character level data warning when all character levels are zero.
- Prompt quality estimate:
  - `Good`
  - `Limited`
  - `Not ready`

Each warning should include a clear fix link:
- Character ownership: `/roster/characters`
- Weapon copy state: `/roster/weapons`
- Summon copy state: `/roster/summons`
- Grid configured or selected grid weapons: `/grids`
- Team linked/completeness: `/teams`
- Sync/readiness data gaps: `/sync`

## Behavior

- The readiness panel must not block prompt generation by default.
- Strong warnings should appear when the selected prompt type needs missing data.
- Grid review prompts should warn if weapon copy state or selected grid weapons are missing.
- Summon/grid review prompts should warn if summon copy state is missing.
- Characters-only prompt mode should allow generation with fewer warnings because it intentionally excludes grid, summon, copy, and readiness details.
- Existing readiness warnings included inside generated prompts should remain intact.
- The panel should use daisyUI semantic classes only.
- The panel should stack cleanly on mobile and avoid horizontal overflow.

## Proposed Implementation Plan

### Phase 1: Readiness Model

- Build a small client-side readiness model from existing `/export` page data and generated export stats.
- Reuse existing `data.exportReadiness` and `payloadStats` where possible.
- Derive prompt-specific warnings from `promptIntent`, `promptDetail`, `exportScope`, and selected element state.
- Avoid new API calls unless existing page state cannot answer the check.

### Phase 2: Panel UI

- Add a compact readiness panel near the prompt builder controls.
- Show the prompt quality estimate as a daisyUI badge or alert.
- Render readiness checks as stacked rows/cards on mobile.
- Include one clear fix link per warning.
- Keep labels concise and operational.

### Phase 3: Prompt-Specific Rules

- For `review-grid`, `build-fa-team`, and `improve-team`, emphasize missing grid, weapon copy, summon copy, and team-link issues.
- For `characters-only`, suppress grid/summon/copy warnings unless they affect the current linked team names.
- For `fast-names-only`, warn that investment/readiness cannot be judged from the selected detail level.
- For full detail and compact modes, preserve stronger readiness warnings.

### Phase 4: Tests and Documentation

- Update Playwright smoke coverage to verify the readiness panel renders and fix links are present.
- Update `docs/CHANGELOG.md` for the user-facing `/export` improvement.
- Avoid changes to API or export-service tests because this is UI-only and contract-preserving.

## Acceptance Criteria

- User can see why an AI prompt may be low quality before generating it.
- Missing weapon copy state is clearly surfaced.
- Missing summon copy state is clearly surfaced.
- Missing grid or selected grid weapon data is clearly surfaced.
- Missing or incomplete linked team data is clearly surfaced.
- Character level data gaps are clearly surfaced when all character levels are zero.
- Each warning has a direct fix link to the relevant page.
- Prompt generation still works.
- No schema, API, auth, backup, or export contract changes are introduced.
- Mobile layout remains usable and stacked.

## Verification Plan

Run:

```bash
bun run check
bun run build
bun run test
bun run test:e2e
git diff --check
```

Manual checks:
- Visit `/export` with sparse data and confirm the panel shows `Limited` or `Not ready`.
- Confirm weapon and summon copy warnings link to the roster copy pages.
- Confirm grid and team warnings link to `/grids` and `/teams`.
- Generate a prompt after warnings appear and confirm generation is not blocked.
- Switch to `Characters only` and confirm irrelevant grid/summon warnings are reduced.
- Check mobile width to confirm the panel stacks cleanly.

## Documentation Plan

Update:
- `docs/CHANGELOG.md`

If implementation changes reusable UI or accessibility conventions, also update:
- `docs/UI_ENGINEERING_GUIDELINES.md`

If no broader doc changes are needed after implementation, the final report must explicitly say:

`Documentation impact: no additional doc changes required`
