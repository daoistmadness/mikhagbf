# Compact Grid Prompt Payload

Status: Awaiting confirmation

Scope:
- `src/routes/export/+page.svelte`
- `src/lib/prompt-builder.ts`
- `tests/prompt-builder.test.ts`
- `tests/smoke.playwright.ts`
- `docs/CHANGELOG.md`
- `PROJECT_CONTEXT.md`

## Problem Statement

The `/export` prompt workflow can already generate, copy, and download prompts, but focused review prompts still risk carrying too much irrelevant data. For one-element or one-grid reviews, including the full character registry or unrelated grids makes the prompt larger than necessary and can dilute the model’s answer quality.

This spec introduces a compact prompt payload mode for focused review prompts. The goal is to keep the export contract intact while making the prompt itself smaller, more relevant, and safer for AI consumption.

## Current Baseline

The current export workflow already supports:
- separate prompt generation, copy, and download actions
- prompt size display
- stale-state warnings
- readiness warnings for missing weapon/summon copy state
- intent-aware prompt rule selection
- burst/manual gating for Full Auto-only rules

The current export JSON contract remains the source of truth for the full account export. This spec does not change schema, auth, backup, or core export behavior.

## Goals

- Reduce prompt size for one-element and one-grid review prompts.
- Improve answer quality by removing unrelated registry and progression data from focused prompts.
- Preserve the full account export and full prompt mode unchanged.
- Keep the change additive and contract-safe.
- Maintain mobile usability and current `/export` workflow behavior.
- Keep prompts honest about missing copy-state or empty grid data.

## Non-Goals

- No schema changes.
- No auth changes.
- No backup or restore changes.
- No destructive data changes.
- No change to the existing full account export JSON payload.
- No removal of current full prompt behavior.
- No broad redesign of the `/export` page.
- No unrelated route refactors.

## Compact Payload Target

The compact payload should include:
- `meta`
- `profile`
- `readiness_summary`
- selected `element`
- selected grid only
- linked team for that grid or element, if available
- owned characters for the selected element
- owned off-element characters only if already assigned to the linked team
- referenced weapons in the selected grid
- referenced summons in the selected grid
- relevant `summary.payload_stats`
- relevant recurring tasks only when the prompt asks for an upgrade or farm checklist

The compact payload should exclude by default:
- unowned full character registry
- unrelated element characters
- unrelated grids
- unrelated teams
- unrelated weapons and summons
- full progression arrays unless directly relevant
- unrelated recurring tasks

## Prompt Behavior

- If the user selects burst, manual, or OTK review, the prompt should include burst/manual rules rather than Full Auto rules.
- If the user selects Full Auto review, the prompt should include Full Auto reliability rules.
- If weapon or summon copy state is missing, the prompt should begin with a prominent readiness warning before the JSON payload.
- If the selected grid is null or has no referenced weapons, the prompt should warn the AI to halt grid review and instruct the user to configure a grid first.
- If feasible, show an estimated compact payload size before and after generation.
- Downloaded prompt output must exactly match the generated compact prompt.

## Prompt Detail Levels

The prompt workflow should support four detail levels:

### 1. Full detail

- Existing full account / high-detail behavior.
- Includes copy state, levels, awakenings, plus marks, key skills, notes, readiness, and recurring tasks when relevant.
- Best for serious grid optimization.

### 2. Compact

- Focused one-grid / one-element review.
- Includes selected grid, linked team, owned same-element characters, referenced weapons and summons, relevant readiness, and payload stats.
- Excludes unrelated registry and progression data.

### 3. Fast / names only

- For quick AI response.
- Includes only base identity fields:
  - character name, element, version, `is_owned`
  - weapon name, element, type, series if available
  - summon name, element, series if available
  - selected grid and team names and slot names if available
- Excludes level, awakening, EMP/ring notes, weapon copies, stars, skill level, plus marks, AX skills, summon copies, transcendence, recurring tasks, and progression arrays.
- Must include a prominent warning in the generated prompt:
  `This is a fast names-only payload. Do not judge investment, readiness, uncap state, copy availability, or exact grid strength from this payload.`

### 4. Characters only

- For quick roster and team composition brainstorming.
- Includes owned characters for the selected element only.
- Optionally includes current linked team character names.
- Excludes weapons, summons, copies, levels, notes, progression, and unrelated elements.
- Must include a warning:
  `This payload is for character brainstorming only. Do not perform grid, summon, or damage-readiness review.`

## Proposed Implementation Plan

### Phase 1: Prompt Mode Selection

- Add or refine a compact prompt mode for focused grid and element review prompts.
- Add a prompt detail selector near prompt generation controls with labels:
  - Full detail
  - Compact
  - Fast names only
  - Characters only
- Keep full account mode unchanged.
- Make the mode selection additive and explicit.

### Phase 2: Prompt Payload Scoping

- Scope prompt payload content client-side or through an additive prompt mode.
- Include only the data needed for the selected review context.
- Keep the export JSON contract unchanged unless a later spec explicitly approves a backend contract change.

### Phase 3: Prompt Rules and Readiness

- Keep Full Auto rules gated to Full Auto prompts only.
- Keep burst/manual prompts free of FA-only guidance.
- Surface readiness warnings prominently before compact payload content.
- Preserve the existing missing copy-state warnings.

### Phase 4: UX and Mobile Fit

- Keep the `/export` prompt workflow usable on mobile.
- Preserve full-width stacked actions on small screens.
- Keep copy/download behavior aligned with the generated prompt state.

### Phase 5: Tests and Verification

- Add or update prompt-builder tests for compact mode and rule gating.
- Add or update smoke coverage if needed for compact prompt workflow.
- Verify the compact prompt remains smaller than the full prompt in the relevant focused cases.

## Acceptance Criteria

- A one-grid review prompt is significantly smaller than a full account prompt.
- Focused prompts include enough data to answer grid and team questions.
- Focused prompts do not include unrelated full registry data by default.
- Full account prompt mode still works.
- User can choose prompt detail level before generating.
- Fast names-only prompt is much smaller than compact or full detail.
- Characters-only prompt excludes weapons and summons.
- Fast and characters-only prompts include explicit limitation warnings.
- Full detail and compact modes remain available.
- Existing Generate prompt, Copy prompt, and Download prompt workflow still works.
- Downloaded prompt matches the generated compact prompt exactly.
- No schema or destructive behavior changes are introduced.
- Mobile layout remains usable.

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
- Generate a full account prompt and compare it against a compact one-grid or one-element prompt.
- Generate a fast names-only prompt and confirm it is much smaller than compact or full detail.
- Generate a characters-only prompt and confirm weapons and summons are omitted.
- Confirm compact prompts omit unrelated registry and progression data by default.
- Confirm fast and characters-only prompts include the required limitation warnings.
- Confirm burst/manual review prompts omit Full Auto-only guidance.
- Confirm Full Auto prompts still include Full Auto reliability guidance.
- Confirm stale-state and readiness warnings still appear when applicable.
- Confirm mobile action layout remains readable and tappable.

## Documentation Plan

Update related docs if behavior changes are confirmed:
- `docs/CHANGELOG.md`
- `PROJECT_CONTEXT.md` if compact prompt mode becomes a stable workflow rule
- `docs/UI_ENGINEERING_GUIDELINES.md` only if mobile action patterns change

If no doc change is needed after implementation, the final report must explicitly say:

`Documentation impact: no doc changes required`
