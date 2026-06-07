# Spec: Export & AI Prompt Optimization
**File:** `specs/export-ai-optimization.md`
**Status:** Awaiting confirmation
**Scope:** `export-service.ts`, `+page.svelte` (Export page), `src/routes/share/[slug]/json/+server.ts`, grid readiness checklist, AI system prompt copy, `docs/API.md`

---

## Background

This spec consolidates findings from two review passes:

1. A live inspection of `gbf_roster_5.json` (schema `2.2.0`, full scope) that found four
   serializer bugs, one missing grid check, and two AI prompt rule gaps.
2. A source-level review of `export-service.ts`, `+page.svelte`, and `docs/API.md` that
   found two additional bugs (empty grid over-counting, share route docs mismatch) and
   identified three prompt UX improvements and one non-breaking compact export mode.

No schema migration is required. No `BACKUP_SCHEMA_VERSION` bump. No new endpoints.
All changes are serializer fixes, additive export options, prompt copy updates, or bug fixes.

---

## Issues & Findings

### Issue 1 — `createdAt` / `updatedAt` leaking into grid weapon and summon nested objects

Every grid slot's nested `weapon` and `summon` object exposes raw DB timestamps:

```json
"weapon": {
  "id": 714,
  "name": "Colossus Bomber Ira",
  "element": "Fire",
  "series": "Other",
  "isHighlanderEligible": true,
  "createdAt": 1780337514957,
  "updatedAt": 1780337514957
}
```

The previous optimization pass removed these from top-level character queries but missed
the nested weapon/summon serializer inside the grid builders.

---

### Issue 2 — `isHighlanderEligible` is camelCase in top-level weapons and grid-nested weapon objects

The payload uses snake_case throughout but `isHighlanderEligible` leaks Drizzle's raw
camelCase output in two places:

- `weapons[n].isHighlanderEligible` (top-level owned weapons array)
- `grids[element][n].weapons.basic[n].weapon.isHighlanderEligible` (nested in grid slots)

---

### Issue 3 — `slotIndex` is camelCase in grid weapon and summon slot objects

Grid weapon and summon slots both emit `slotIndex` instead of `slot_index`. Every other
key in the slot object is snake_case.

---

### Issue 4 — Unowned character ownership fields emit empty strings, not `null`

The spec from the previous pass said map string ownership fields to `null` for unowned
characters. The live export still shows `"notes": ""`, `"awakening_type": ""`, etc.

---

### Issue 5 — Off-element weapons in a grid are not flagged by the readiness checklist

The live Fire grid has a Light-element weapon (Altruism-Soul Staff) in basic slot 3.
The existing checklist catches summon aura mismatches but not weapon element mismatches.

---

### Issue 6 — AI prompt does not reference `all_characters_level_zero` flag

`summary.payload_stats.all_characters_level_zero` exists in the export. No AI system
prompt variant references it. AI advisors silently treat `level: 0` as a real readiness
signal rather than a data gap.

---

### Issue 7 — AI prompt does not warn on null key skills for Opus / Ultima / Draconic weapons

The live Fire grid has a Dark Opus and an Ultima Sword both with `key_skill_2: null`,
`key_skill_3: null`. Current prompts say "note keys if present" but have no rule for
when they are null. These are priority-fix gaps, not minor notes.

---

### Issue 8 — `empty_grids_count` over-warns in readiness summary

`export-service.ts:428` counts a grid as empty when `weapons.mainhand.length === 0`,
ignoring basic weapons, extra weapons, and summons. A grid with 9 basic weapons and no
mainhand assigned is counted as empty, incorrectly flagging it in AI readiness output.
The profile-derived populated-grid check uses better logic — reuse it here.

---

### Issue 9 — `/share/[slug]/json` docs claim scope/element params that the route does not implement

`docs/API.md:184` documents that `scope`, `element`, `include_unowned`, and
`include_character_details` all apply to `GET /share/[slug]/json`. But
`src/routes/share/[slug]/json/+server.ts:32` only handles `include_unowned` and
`include_character_details`, always calling `buildRosterExport` regardless of scope or
element. This is a docs/code mismatch — the docs must be narrowed to match reality.
Do not implement the missing params; just fix the docs.

---

### Issue 10 — Prompt model labels are brittle version strings

`+page.svelte:32` hardcodes labels like `GPT-5.5`, `Gemini 3.1 Pro`, `Grok 4.3`. These
drift with every model release and create a maintenance burden. Better: use provider/
family labels — `OpenAI`, `Gemini`, `Claude`, `Grok`, `Universal` — with format-focused
descriptions rather than version claims.

---

### Issue 11 — Prompt builder logic is duplicated across intent variants and untested

The prompt assembly for `build-fa-team`, `review-grid`, `account-audit`, and
`next-upgrades` is written inline in the page component with no unit coverage. Any change
to prompt structure requires manually testing all four intent variants. Extract to a
dedicated `src/lib/prompt-builder.ts` module and add unit tests.

---

### Issue 12 — Element selector UX gap for element-specific intents

`build-fa-team`, `review-grid`, and `next-upgrades` are element-specific, but the element
selector only appears when the export scope already requires an element. Users can hit a
"Select an element" warning with no visible element control. Fix: for those three intents,
either auto-switch the export scope to `element` or always render the element selector
regardless of current scope selection.

---

## Proposed Changes

### [MODIFY] `src/lib/server/services/export-service.ts`

#### Fix 1 — Strip `createdAt` / `updatedAt` from nested weapon and summon objects in grid serializers

In the grid weapon slot serializer and grid summon slot serializer, remove `createdAt`
and `updatedAt` from the nested `weapon` and `summon` output objects respectively.

**Hard rule:** Do not remove these from the Drizzle `select()` call if it is shared with
logic that uses them internally. Strip at the serialization output step only.

Also confirm the top-level `weapons` and `summons` inventory arrays already omit these
fields — fix if not.

#### Fix 2 — Rename `isHighlanderEligible` → `is_highlander_eligible` in all serializers

Rename only the JSON output key in:
- Top-level weapon serializer (`weapons` array)
- Nested weapon object serializer inside grid slot output

Do not rename the Drizzle schema column or TypeScript property.

Pattern: `is_highlander_eligible: row.isHighlanderEligible ?? null`

#### Fix 3 — Rename `slotIndex` → `slot_index` in grid weapon and summon slot serializers

Rename only the JSON output key. Check all slot types: mainhand, basic, extra for weapons;
main, friend, sub, sub_aura for summons.

#### Fix 4 — Map unowned character string ownership fields to `null` in `serializeCharacter`

When `is_owned` is false, output:

```typescript
notes:              is_owned ? (row.notes           ?? null) : null,
awakening_type:     is_owned ? (row.awakeningType   ?? null) : null,
emp_notes:          is_owned ? (row.empNotes         ?? null) : null,
ring_earring_notes: is_owned ? (row.ringEarringNotes ?? null) : null,
role_tags:          is_owned ? (row.roleTags         ?? null) : null,
```

Keep `awakening_level`, `is_favorite`, `level` as typed primitive defaults for unowned
rows — do not null numeric/boolean primitives.

#### Fix 8 — Fix `empty_grids_count` over-counting in readiness summary

Replace the `weapons.mainhand.length === 0` empty-grid check with the same populated-grid
logic used in the profile-derived count. A grid is empty only when it has no equipped
weapons in any slot (mainhand, basic, or extra) AND no equipped summons. Partially
configured grids with weapons but no mainhand must not be counted as empty.

#### Add — `prompt_optimized=true` export query param (non-breaking)

Add an optional `?prompt_optimized=true` query param to `/api/export/roster` and the
Export page scope builder. When active:

- Omit `null` optional notes fields (`notes`, `emp_notes`, `ring_earring_notes`, `role_tags`)
  from all serialized objects — only when the value is null or empty string
- Omit `is_favorite: false` from character rows (default false is noise for AI)
- Omit `awakening_level: 0` from unowned character rows
- Keep all owned character fields fully populated regardless of value
- Keep all grid, team, weapon, and summon data fully populated regardless of value
- Keep the schema contract shape identical — only null/empty/default-false fields are omitted

This is strictly an output-layer omission. No DB query changes. The normal export (default)
remains unchanged and explicit for API stability and backup compatibility.

Add `prompt_optimized` to `payload_stats` in `summary` so consumers know which mode
was used:

```json
"payload_stats": {
  "prompt_optimized": true,
  ...
}
```

---

### [MODIFY] Grid readiness checklist logic

#### Fix 5 — Add off-element weapon check

Location: wherever the existing `checklist` array is built (likely `export-service.ts`
or `grid-diagnostics.ts` — agent must locate before editing).

Add after the existing "Weapon slots filled" check:

```text
check:   "off_element_weapons"
status:  "warning" if any basic or extra slot weapon.element !== grid.element
         "ok" otherwise
message: warning → "Slot(s) [N, N] contain off-element weapons ([name], [name]).
                    Off-element weapons do not receive grid aura boosts."
         ok      → "All equipped weapons match the grid element."
```

Scope: basic and extra slots only. Mainhand excluded. Empty slots (null weapon) excluded.

---

### [MODIFY] `src/routes/share/[slug]/json/+server.ts`

#### Fix 9 — No code change. Docs fix only.

Do not implement `scope` or `element` params on this route. Narrow `docs/API.md` to
document only the two params this route actually supports: `include_unowned` and
`include_character_details`. Remove the scope/element rows from the share JSON param table.

---

### [MODIFY] `src/routes/export/+page.svelte`

#### Fix 10 — Replace versioned model labels with provider/family labels

Replace the hardcoded version strings in the model selector with stable provider labels:

| Current (brittle) | Replace with |
|---|---|
| `GPT-5.5` | `OpenAI` |
| `Gemini 3.1 Pro` | `Gemini` |
| `Claude [version]` | `Claude` |
| `Grok 4.3` | `Grok` |
| `Universal` | `Universal` |

Update descriptions to focus on prompt format guidance (e.g. "Optimized for structured
JSON reasoning") rather than version capabilities.

#### Fix 12 — Fix element selector visibility for element-specific intents

For intents `build-fa-team`, `review-grid`, and `next-upgrades`:

- If the current export scope does not already provide an element selector, render one
  unconditionally when any of these three intents is selected.
- Alternatively: when one of these intents is selected and scope is not already `element`
  or `element_package`, auto-switch scope to `element_package` and show the element
  selector. Show a small info note explaining the auto-switch.

Do not hide the element selector for these intents under any scope combination.

---

### [CREATE] `src/lib/prompt-builder.ts`

#### Fix 11 — Extract prompt builder from page component

Extract all prompt assembly logic from `+page.svelte` into a pure TypeScript module:

```typescript
// src/lib/prompt-builder.ts
export type PromptIntent = 'build-fa-team' | 'review-grid' | 'account-audit' | 'next-upgrades';
export type PromptModel  = 'openai' | 'gemini' | 'claude' | 'grok' | 'universal';

export interface PromptBuildOptions {
  intent:         PromptIntent;
  model:          PromptModel;
  element?:       string;
  userQuestion?:  string;
  promptOptimized?: boolean;
}

export function buildSystemPrompt(opts: PromptBuildOptions): string { ... }
export function buildUserBlock(rosterJson: string, opts: PromptBuildOptions): string { ... }
export function buildFullPrompt(rosterJson: string, opts: PromptBuildOptions): string { ... }
```

Rules for the agent:
- No Svelte imports in this module — pure TS only, importable in tests
- The existing prompt text content must be preserved exactly — this is a structural
  extraction, not a rewrite
- `+page.svelte` calls `buildFullPrompt` and `buildSystemPrompt` after extraction
- Add `tests/prompt-builder.test.ts` with at minimum:
  - One test per intent asserting the system prompt contains the required ownership rule
  - One test asserting `all_characters_level_zero` rule text is present
  - One test asserting null key skill rule text is present for grid-relevant intents

---

### [MODIFY] AI system prompt copy (via `src/lib/prompt-builder.ts` after Fix 11)

#### Fix 6 — Add `all_characters_level_zero` rule

In the schema-grounding / copy-state rule block of every intent variant, add:

> If `summary.payload_stats.all_characters_level_zero` is `true`, treat all character
> `level`, `awakening_type`, and `awakening_level` fields as unpopulated. Do not use
> them as readiness or investment signals. State this data gap explicitly rather than
> inferring character investment from zero values.

#### Fix 7 — Add null key skill warning rule for Opus / Ultima / Draconic

In the grid mechanics rule block of `review-grid` and `build-fa-team` intents, add:

> For any Dark Opus, Ultima, or Draconic weapon in the grid, inspect `key_skill_2` and
> `key_skill_3`. If either is `null`, flag this as a **priority fix** — not a minor note.
> A Dark Opus without pendulum/teluma keys and an Ultima without type and proficiency keys
> operate at significantly reduced effectiveness. Name the specific weapon and state which
> key category is absent (pendulum vs teluma for Opus/Draconic; weapon-type key +
> proficiency key for Ultima).

---

## What Is Not In This Spec

- No schema migration or `BACKUP_SCHEMA_VERSION` bump
- No new API endpoints
- No `format=compact` normalized entity-reference schema (weapons_by_id / summon_id
  pointer model) — deferred; it is a new schema contract requiring its own spec
- No `include=` field selector or `recurring_tasks=summary|pending|full|none` param —
  deferred to the same compact-schema spec
- No `characters=owned|all` full-export param — deferred
- No `include_unowned_characters=false` compact scope — deferred (highest-impact item,
  needs its own UX spec for the Export page scope selector)
- `scope` and `element` params are NOT being added to `/share/[slug]/json` — docs fix only

---

## Implementation Checklist

### `export-service.ts`

- [ ] Strip `createdAt` / `updatedAt` from nested `weapon` in grid weapon slot serializer
- [ ] Strip `createdAt` / `updatedAt` from nested `summon` in grid summon slot serializer
- [ ] Confirm top-level `weapons` and `summons` arrays omit these — fix if not
- [ ] Rename `isHighlanderEligible` → `is_highlander_eligible` in top-level weapon serializer
- [ ] Rename `isHighlanderEligible` → `is_highlander_eligible` in nested grid weapon serializer
- [ ] Rename `slotIndex` → `slot_index` in grid weapon slot serializer (all slot types)
- [ ] Rename `slotIndex` → `slot_index` in grid summon slot serializer (all slot types)
- [ ] Map `notes`, `awakening_type`, `emp_notes`, `ring_earring_notes`, `role_tags` → `null` for unowned characters
- [ ] Fix `empty_grids_count` to use populated-grid logic (any slot filled = not empty)
- [ ] Add `prompt_optimized=true` export param — omit null/empty/default-false fields from output only
- [ ] Add `prompt_optimized` boolean to `payload_stats` in summary output
- [ ] Update `PROJECT_CONTEXT.md` — exported weapon shape, slot shape key renames
- [ ] Update `docs/API.md` — weapon object shape, grid slot shape, new `prompt_optimized` param

### Grid readiness checklist

- [ ] Add `off_element_weapons` check — basic and extra slots only, not mainhand
- [ ] Status `warning` (not `error`), message lists slot indices and weapon names
- [ ] Empty slots (null weapon) do not trigger the check

### `src/routes/share/[slug]/json/+server.ts`

- [ ] No code change
- [ ] Update `docs/API.md` — remove `scope` and `element` from share JSON param table

### `src/routes/export/+page.svelte`

- [ ] Replace versioned model labels with provider/family labels and format-focused descriptions
- [ ] Fix element selector visibility: always show for `build-fa-team`, `review-grid`, `next-upgrades`
- [ ] After prompt-builder extraction: call `buildFullPrompt` / `buildSystemPrompt` from module

### `src/lib/prompt-builder.ts` (new file)

- [ ] Extract all prompt assembly logic from `+page.svelte` — no behavior change
- [ ] Export `buildSystemPrompt`, `buildUserBlock`, `buildFullPrompt`
- [ ] No Svelte imports — pure TS module
- [ ] `+page.svelte` updated to call the extracted module

### AI prompt copy (inside `prompt-builder.ts`)

- [ ] Add `all_characters_level_zero` rule to all intent variants
- [ ] Add null key skill warning rule to `review-grid` and `build-fa-team` intents
- [ ] Update `AGENTS.md` — note the two new AI interpretation rules

### Tests

- [ ] `tests/export-service.test.ts`:
  - Assert `is_highlander_eligible` present (not `isHighlanderEligible`) on exported weapons
  - Assert `slot_index` present (not `slotIndex`) on grid weapon and summon slots
  - Assert `createdAt` / `updatedAt` absent from nested weapon/summon in grid slots
  - Assert unowned character `notes` is `null` (not `""`)
  - Assert owned character `notes` preserves non-null string value
  - Assert partially-configured grid (weapons present, no mainhand) is not counted as empty
  - Assert `prompt_optimized=true` omits null notes fields from unowned characters
  - Assert `prompt_optimized=true` does not omit fields from owned characters
- [ ] Update or add grid checklist test — off-element weapon produces `warning`
- [ ] `tests/prompt-builder.test.ts` (new):
  - One test per intent: system prompt contains ownership rule text
  - Assert `all_characters_level_zero` rule text present in all intents
  - Assert null key skill rule text present in `review-grid` and `build-fa-team`

---

## Verification

```bash
bun run check
bun run test
git diff --check
```

Manual spot checks after implementation:
- Hit `/api/export/roster` — confirm `isHighlanderEligible` absent, `is_highlander_eligible` present
- Hit `/api/export/roster` — confirm `slotIndex` absent, `slot_index` present
- Hit `/api/export/roster` — confirm `createdAt`/`updatedAt` absent from nested grid objects
- Hit `/api/export/roster` — confirm unowned character `notes` is `null`
- Hit `/api/export/roster?prompt_optimized=true` — confirm `payload_stats.prompt_optimized: true`
  and null notes fields absent from unowned rows
- Export page: select `build-fa-team` intent with a non-element scope — confirm element
  selector appears
- Export page: confirm model labels show `OpenAI`, `Gemini`, `Claude`, `Grok`, `Universal`
- Add an off-element weapon to a test grid — confirm checklist emits `warning` with slot index

---

## Deferred Items (next spec)

The following were identified in this review but deliberately excluded to keep this patch
focused and reviewable:

| Item | Reason deferred |
|---|---|
| `include_unowned_characters=false` compact scope | Highest-impact payload cut (~74%) but needs UX spec for Export page scope selector |
| `format=compact` normalized entity references | New schema contract; breaking change for existing consumers if not versioned |
| `include=profile,characters,team,...` field selector | Additive but needs careful API design to avoid partial-export footguns |
| `recurring_tasks=summary\|pending\|full\|none` | Low priority until payload size is otherwise addressed |
| `characters=owned\|all` full export param | Clean idea; spec separately after compact scope lands |
