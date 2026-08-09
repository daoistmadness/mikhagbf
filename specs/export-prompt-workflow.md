# `/export` All-Element Full Auto Prompt Workflow

Status: Confirmed

Scope:
- `src/routes/export/+page.svelte`
- `src/lib/export-prompt-requirements.ts` (new pure helper, if confirmed)
- `src/lib/prompt-builder.ts`
- `tests/prompt-builder.test.ts`
- `tests/export-prompt-requirements.test.ts` (new, if helper is extracted)
- `tests/smoke.playwright.ts`
- `ARCHITECTURE.md`
- `PROJECT_CONTEXT.md`
- `MEMORY.md`
- `CHANGELOG.md`

## Problem Statement

The `/export` page can build a Full Auto team prompt, but the current workflow effectively makes Full Auto analysis element-by-element. Users who want Fire, Water, Earth, Wind, Light, and Dark recommendations must repeat export generation, prompt generation, copy, and download manually.

The requested improvement is a prompt-builder option for one combined Full Auto analysis across all six elements. This must remain a client-side prompt workflow layered on top of `/api/export/roster`, not a new export scope and not six sequential export requests.

## Current Baseline

The export page currently:
- generates roster JSON from the existing export endpoint
- shows JSON preview and copy controls
- assembles prompt text from the generated export state
- uses one `exportElement` value for both element-scoped exports and element-specific prompt intents
- considers `build-fa-team`, `improve-team`, `review-grid`, and `next-upgrades` element-specific
- passes `selectedElementLabel` into `buildFullPrompt()`
- builds prompts from the currently loaded `exportJson`

The current prompt builder includes:
- intent-specific prompt wrappers
- Full Auto guidance
- grid review guidance
- compact export resolution guidance
- ownership and copy-state rules
- prompt detail reductions for full, compact, fast names only, and characters only

The current UI and repo standards already require:
- SSR preservation
- daisyUI semantic classes
- mobile-friendly stacked actions
- no hardcoded color utilities
- no px typography
- no schema, auth, backup, or export contract changes unless explicitly approved

## Current Behavior Reviewed

Why Full Auto currently depends on an element:
- In `src/routes/export/+page.svelte`, `isElementSpecificIntent` includes `promptIntent === 'build-fa-team'`.
- `shouldShowElementSelector` becomes true when the selected export scope needs an element or the prompt intent is element-specific.
- `selectedElementLabel` is set from `exportElement` whenever `shouldShowElementSelector` is true.
- `getPromptWarnings()` warns `Select an element above first` for element-specific intents without an element.
- `buildGeneratedPromptText()` passes that same `selectedElementLabel` into `buildFullPrompt()`.

Where the requirement comes from:
- Export-scope validation in `/api/export/roster` requires `element` only for `scope=characters`, `scope=team`, and `scope=element`.
- Prompt-builder validation is currently permissive; it accepts missing `element` and falls back to `[element]` placeholder copy.
- The user-facing requirement is primarily UI state and prompt warnings, with export-scope validation applying only when the selected export scope itself is element-scoped.

Existing full-account export settings suitable for all-element FA analysis:
- `scope=full`
- `characters=owned` or `include_unowned_characters=false` for owned roster focus
- `include_character_details=true`
- `prompt_optimized=true`
- `format=compact`
- `recurring_tasks=summary` or `none`
- default `include_unowned=false` so unowned weapons and summons are excluded by default
- top-level `characters`, `weapons`, `summons`, `grids`, `teams`, `readiness_summary`, `profile`, and `summary` are available from the full export

Whether the current `generatePrompt()` can safely regenerate a correct payload:
- Not currently. `generatePrompt()` synchronously calls `buildGeneratedPromptText()` against whatever `exportJson` is already loaded.
- If the loaded export is `scope=element`, `scope=team`, or `scope=characters`, an all-element prompt would be constructed from too narrow a payload unless a replacement full-account fetch is added.

## Goals

- Add Full Auto coverage state: `single` or `all`.
- Preserve current single-element Full Auto behavior.
- Let all-element Full Auto mode generate one displayed prompt, one clipboard value, and one Markdown file.
- Keep export scope and prompt coverage conceptually separate.
- Automatically fetch one suitable full-account payload when the loaded export is too narrow for all-element coverage.
- Add explicit all-element prompt instructions for account-level findings, six element sections, per-element readiness labels, and cross-element priorities.
- Preserve detail modes and their limitation warnings.
- Mark generated prompts stale when coverage, prompt element, prompt detail, model, question, export settings, or payload-affecting options change.
- Preserve `/api/export/roster` as the canonical export contract.

## Non-Goals

- No export JSON shape changes.
- No API contract changes.
- No schema changes.
- No auth changes.
- No backup or restore changes.
- No export service behavior changes.
- No broad UI redesign.
- No unrelated route refactors.
- No six API requests, ZIP files, six Markdown files, server-side prompt persistence, or in-app chat.

## Audit Plan

Before implementation, review:
- `src/routes/export/+page.svelte`
- `src/routes/export/+page.server.ts`
- `src/lib/prompt-builder.ts`
- `src/routes/api/export/roster/+server.ts`
- export-service helpers
- `tests/prompt-builder.test.ts`
- `tests/smoke.playwright.ts`
- project docs listed in the user request

Audit questions:
- Which state currently conflates export element and prompt element?
- Which payload metadata proves a loaded export is full-account rather than element-scoped?
- Which full-account query parameters supply owned characters, character details, owned copy state, grids, and teams?
- Which prompt logic belongs in pure helpers so it can be unit-tested without Svelte internals?

## Proposed Implementation Plan

### Phase 1: Extract Prompt Payload Requirements

- Add a pure helper for prompt-side export requirements.
- For normal prompts, preserve current export-param behavior.
- For `build-fa-team` plus `faTeamCoverage='all'`, require a full-account payload with owned characters, character details, owned weapons/summons, grids, teams, compact format, prompt optimization, and reduced recurring tasks.
- Add a pure sufficiency check that treats element/team/characters exports as insufficient for all-element coverage.
- Keep this helper browser-safe and free of Svelte component state.

### Phase 2: Add Coverage UI State

- Add `type FaTeamCoverage = 'single' | 'all'`.
- Show a labeled Full Auto coverage radio group only when `promptIntent === 'build-fa-team'`.
- In `single`, preserve the prompt-level element selector and current behavior.
- In `all`, hide or disable the prompt-specific element requirement while leaving export-scope element selection available when the export scope needs it.
- Include helper text: “Review your owned roster, grids, teams, weapons, and summons and create one Full Auto recommendation section for every element.”

### Phase 3: Regenerate Suitable Payload Once

- Make `generatePrompt()` async.
- If all-element coverage is selected and current `exportJson` is insufficient, fetch one full-account payload using the prompt requirements helper.
- Persist the replacement payload through the same export state path so preview, stats, copy, and download remain aligned.
- Show clear user feedback when the payload was refreshed for all-element coverage.
- Do not perform six element-specific requests.

### Phase 4: Extend Prompt Builder

- Export canonical `GBF_ELEMENTS = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const`.
- Add `faTeamCoverage?: 'single' | 'all'` and type-safe element handling.
- Validate `build-fa-team` plus single coverage requires a valid element.
- Allow `build-fa-team` plus all coverage without an element.
- Add reusable helpers for all-element account instructions and per-element output sections.
- Add all-element grounding rules: owned-first recommendations, no registry-only ownership, no invented numeric mechanics, conditional FA mechanics when details are absent, unique-resource conflict callouts, and partial lineup behavior.
- Ensure reduced detail modes do not imply omitted data is available.

### Phase 5: Stale, Copy, and Download Behavior

- Include FA coverage and prompt-level element in the prompt signature.
- Ensure switching coverage or element marks generated prompts stale.
- Keep displayed prompt as the source of truth for copy/download.
- Use `gbf-full-auto-all-elements.md` for all-element downloads.
- Preserve current single-element filename unless implementation reveals a need to standardize.

### Phase 6: Tests and Documentation

- Expand `tests/prompt-builder.test.ts` for single/all validation, all six sections, combined-response language, ownership/no-invention rules, readiness labels, wrappers, custom questions, and detail reductions.
- Add helper tests for all-element payload requirements and sufficiency.
- Add Playwright smoke coverage only if it can be done without brittle account setup.
- Update concise project docs and changelog entries.

## Acceptance Criteria

- Build Full Auto Team shows a Full Auto coverage control.
- Single element mode preserves current behavior and requires a valid element.
- All six elements mode does not require a prompt-level element.
- All six elements mode creates one combined prompt containing Fire, Water, Earth, Wind, Light, and Dark sections.
- The prompt requests account-level findings, per-element readiness labels, and cross-element priorities.
- The prompt forbids ungrounded ownership, registry-only recommendations, invented copy state, invented mechanics, and unsupported readiness claims.
- A too-narrow loaded export is replaced by one suitable full-account request.
- The implementation never makes six sequential export requests.
- Copy and downloaded Markdown exactly match the displayed generated prompt.
- `/api/export/roster`, database schema, public exports, and backup behavior remain unchanged.

## Verification Plan

Run:

```bash
bun run check
bun run build
bun run test
bun run test:e2e
git diff --check
```

Run focused tests during implementation:

```bash
bun run test tests/prompt-builder.test.ts
bun run test tests/export-prompt-requirements.test.ts
```

Run `bun run test:e2e` only when a relevant UI smoke test is added or the environment is available.

## Documentation Plan

Likely updates:
- `ARCHITECTURE.md`: all-element Full Auto prompt mode is client-side and does not alter `/api/export/roster`.
- `PROJECT_CONTEXT.md`: Export Page AI Prompt UX section.
- `MEMORY.md`: stable distinction between export scope and prompt coverage.
- `CHANGELOG.md`: user-visible workflow improvement.
