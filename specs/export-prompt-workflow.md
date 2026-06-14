# `/export` AI Prompt Workflow Improvements

Status: Awaiting confirmation

Scope:
- `src/routes/export/+page.svelte`
- `src/lib/prompt-builder.ts`
- `tests/prompt-builder.test.ts`
- `tests/smoke.playwright.ts`
- `docs/CHANGELOG.md`

## Problem Statement

The `/export` page already produces AI-ready roster JSON, but prompt usage is still too coupled to the export flow. Large prompts are hard to manage, copy/paste is fragile at scale, and the current guidance does not clearly separate small prompt workflows from large prompt workflows.

The page also needs better guardrails for prompt quality:
- large prompts should be easy to download instead of copy/pasted
- one-element and one-grid reviews should prefer smaller scoped prompts
- burst/manual review requests should not receive Full Auto-only instructions
- prompt readiness should be called out when weapon/summon copy state is missing or sparse

This spec is limited to the prompt workflow. It does not change the export JSON contract.

## Current Baseline

The export page currently:
- generates roster JSON from the existing export endpoint
- shows JSON preview and copy controls
- assembles prompt text from the generated export state
- already carries large amounts of instructional text in the prompt builder

The current prompt builder includes:
- intent-specific prompt wrappers
- Full Auto guidance
- grid review guidance
- compact export resolution guidance
- ownership and copy-state rules

The current UI and repo standards already require:
- SSR preservation
- daisyUI semantic classes
- mobile-friendly stacked actions
- no hardcoded color utilities
- no px typography
- no schema, auth, backup, or export contract changes unless explicitly approved

## Goals

- Separate prompt generation, copying, and downloading on `/export`.
- Make generated prompt size visible after generation.
- Warn when a generated prompt is large enough that download is safer than copy/paste.
- Add a stale-state warning when prompt inputs or options change after generation.
- Add prompt readiness warnings when weapon/summon copy state is missing or when owned weapon data is sparse.
- Add or prepare a compact prompt mode for one-element and one-grid review workflows.
- Suppress Full Auto-specific rules when the user is clearly asking for burst or manual review.
- Preserve the existing export JSON contract and all backend export behavior.
- Keep the mobile layout usable with full-width stacked actions on small screens.

## Non-Goals

- No export JSON shape changes.
- No API contract changes.
- No schema changes.
- No auth changes.
- No backup or restore changes.
- No export service behavior changes.
- No broad UI redesign.
- No unrelated route refactors.

## Audit Plan

Before implementation, review:
- `src/routes/export/+page.svelte`
- `src/lib/prompt-builder.ts`
- `tests/prompt-builder.test.ts`
- `tests/smoke.playwright.ts`
- `docs/CHANGELOG.md`

Audit questions:
- Where is the prompt currently assembled?
- Which state must be stored to support generate/copy/download without extra API requests?
- Which prompt rules should be gated by intent or user question?
- Where should stale-state detection live?
- What readiness data is already available from the generated export payload?
- How should one-element and one-grid prompts stay compact without changing the export JSON?
- Which UI elements need to remain full-width and tappable on mobile?

## Proposed Implementation Plan

### Phase 1: Prompt Workflow Split

- Add `Generate prompt` as the primary action.
- Add `Copy prompt` as a separate action.
- Add `Download prompt` as a separate action.
- Store the generated prompt in client state.
- Make download use the cached generated prompt instead of issuing a second API request.
- Keep prompt generation separate from copy and download side effects.

### Phase 2: Prompt Size and Staleness UX

- Show the generated prompt size after generation.
- Add a warning when the generated prompt is over 40 KB.
- Prefer download over copy/paste for large prompts.
- Show a stale-state warning when prompt inputs or options change after generation.
- Keep the warning copy short and specific.

### Phase 3: Prompt Quality Rules

- Add readiness warnings when weapon/summon copy state is missing or incomplete.
- Add a warning when `total_owned_weapons` is `0`.
- Suppress Full Auto-only rules when the intent or user question indicates burst/manual review.
- Keep Full Auto rules for actual Full Auto prompts only.
- Prepare a compact one-element / one-grid prompt mode for smaller scoped reviews when possible.

### Phase 4: Mobile and Accessibility

- Keep the prompt actions stacked full-width on small screens.
- Use daisyUI semantic classes only.
- Preserve visible focus states and accessible names.
- Keep the prompt workflow readable in both `fantasy` and `night` themes.

### Phase 5: Tests and Verification

- Update unit tests for prompt builder rule gating.
- Update smoke tests for generate/copy/download workflow.
- Verify the export page still works for JSON generation and download.
- Verify the prompt workflow does not change the export JSON contract.

## Acceptance Criteria

- User can generate a prompt without copying or downloading.
- User can copy the generated prompt.
- User can download the generated prompt.
- Download is disabled until a prompt has been generated.
- Downloaded prompt matches the generated prompt.
- Large prompts show a warning recommending download instead of copy/paste.
- Generated prompt size is visible after generation.
- Changing prompt inputs or options after generation shows a stale-state warning.
- Readiness warnings appear when weapon/summon copy state is missing or sparse.
- Compact one-element / one-grid prompts are prepared or implemented without expanding the export JSON payload.
- Full Auto rules do not appear for burst/manual review prompts.
- Export JSON output remains unchanged.
- Mobile action layout remains usable.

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
- Generate a prompt from `/export` and confirm no copy/download happens automatically.
- Download the generated prompt and confirm it matches the cached prompt.
- Change prompt options after generation and confirm the stale warning appears.
- Test a burst/manual-style prompt and confirm Full Auto-only rules are omitted.
- Test a one-element or one-grid review and confirm the prompt stays compact.
- Verify mobile layout at narrow widths stays stacked and tappable.

## Documentation Plan

Update related docs if behavior changes are confirmed:
- `docs/CHANGELOG.md`
- `PROJECT_CONTEXT.md` if this becomes a stable workflow rule
- `docs/UI_ENGINEERING_GUIDELINES.md` if mobile/action patterns change

If no doc change is needed after implementation, the final report must explicitly say:

`Documentation impact: no doc changes required`

