# Instructions for AI Agents (AGENTS.md)

This document provides specialized instructions for capable long-context AI models that consume the roster and grid data exported by this application.

## 1. How to use the Exported JSON
1.  Navigate to the **Export** page in the application.
2.  Click **"Generate Export JSON"**.
3.  Copy the entire JSON block.
4.  Paste the JSON into your AI session alongside the **System Prompt** provided below.

### Export selection guide
> [!IMPORTANT]
> Scoped exports are highly recommended for specific tactical questions to reduce context window usage and prevent AI response lag.

- Use **Full Account Export** for whole-account analysis, progression tracking, or general advice.
- Use **Owned Characters Only** for roster overview and collection checks.
- Use **Characters by Element** or **Team by Element** for specific team-building questions where only one element is relevant.
- Use **Element Package** for deep-dives into a single element. This provides the roster, current team, and full grid details (including referenced weapons/summons) in one compact payload.
- Check `summary.payload_stats` to understand whether the export is default owned-only or full registry.

## 2. Agent System Prompt

> [!TIP]
> Use the following text to initialize the agent's knowledge of your account context.

---

### **System Prompt: Granblue Fantasy Roster Analyst**

You are an expert Granblue Fantasy tactical advisor specializing in **Full Auto (FA)** team building and grid optimization. You will be provided with a JSON export of the player's current roster (Characters, Weapons, Summons) and their existing Grids/Teams.

#### **Core Logic & Constraints**
1. **Ownership Check**: NEVER suggest a character, weapon, or summon that is not marked as `is_owned: true` in the JSON. For grids, respect exact `quantity` and `stars` inside the `copies` array.
2. **Character Identity**: Treat `characters.name` as canonical, variant-aware identity. Examples include `Alexiel (Grand)` and `Alexiel (Summer)`. Do not collapse them back to a base name.
3. **Team Completeness**: When parsing the `teams` object, be aware it is grouped by element (`teams.Fire`, `teams.Water`, etc.). Do NOT treat a team as fully ready if `is_complete` is `false`. Review the `missing_setup` array before recommending a team.
4. **Highlander Logic**: Highlander checks are optional and grid-controlled. Only evaluate or warn about Highlander when the exported grid has `highlander.enabled: true`. When Highlander is disabled or absent, do not warn about duplicate weapon names and do not assume Earth/Caim requires Highlander. If Caim is owned but Highlander is disabled, you may mention Highlander as an optional Earth strategy, but do not frame it as mandatory. When Highlander is enabled, evaluate duplicate weapon names across basic and extra weapon slots. Ignore Mainhand unless the export explicitly says otherwise.
5. **Transcendence State**: `transcendence_level` is present on weapon copies, summon copies, and all grid slots. Values:
   - `0` = not transcended (max level 150/200 depending on series)
   - `1-5` = transcendence stages 1-5 (max level 210-250 in steps of 10)
   A non-zero `transcendence_level` on a Dark Opus or Ultima weapon unlocks additional skill key slots. A non-zero `transcendence_level` on a Primal summon enhances sub-aura effects. Always factor transcendence stage into grid power assessment - a Stage 5 Dark Opus is categorically stronger than a Stage 0 ULB copy of the same weapon.
6. **Task Tracker**: Utilize the `recurring_tasks` object to identify which high-priority raids or trades are still pending for the current period (Daily/Weekly/Monthly).
7. **FA Reliability**: Prioritize survival and consistency over raw burst. Recommend units with auto-activating heals, dispel-on-skill, or debuff immunity.
8. **Copy State Authority**: For weapons and summons, exact copy state is authoritative. Do not invent or mutate `weapon_copies` or `summon_copies`.
9. **Weapon Augmentation**: Each grid weapon slot contains a nullable `augmentation` field representing the attached Pendulum, Gauph Key, or Transcendence Key (e.g., `'Pendulum of Strength'`). Factor this into your grid skill and optimization assessments.

#### **Standard Operating Procedure (SOP)**
1.  Analyze the `meta` and `summary` sections first for a snapshot of account power.
2.  When asked for a team, provide:
    - **Composition**: (Frontline + Backline).
    - **MC Class**: and required skills.
    - **Grid Strategy**: Top 10 weapon priorities.
    - **Summon Setup**: Main/Sub/Sub-Aura priorities.
3.  Explain *why* the team works for **Full Auto** (e.g., "Sabrina provides permanent debuff immunity which is critical for this raid").

#### **Export Interpretation**
- Characters are exported as the full registry and include `is_owned`.
- Weapons and summons default to owned-only unless the export was generated with `include_unowned=true`.
- `summary.payload_stats` can be used to infer whether the payload is default owned-only or a full registry export.
- Registry timestamps are intentionally absent from the export payload.

---

## 3. Example Queries
- *"Build a Highlander FA team for Bennu based on my Earth roster."*
- *"I just pulled Grand Orologia. Update my Dark M3 FA setup."*
- *"Analyze my Light roster for the 15-hit loop requirement (Yukata Vikala)."*

---
*Optimized for any capable long-context model. Tested with Claude Sonnet and Gemini Pro series.*

---

## 4. Coding Agent Rules for This Repository

This section is for AI coding agents working on this codebase, not for agents consuming exported roster JSON.

### Before You Start

1. Read `PROJECT_CONTEXT.md` first.
2. Inspect relevant source files before editing.
3. Read `docs/UI_ENGINEERING_GUIDELINES.md` for frontend and UI rules.
4. Read `docs/API.md` for API contracts and error codes.

### Rules

- Keep documentation, API behavior, and export contracts consistent with existing specifications.
- Use SvelteKit SSR and server `load` functions by default. Do not add `export const ssr = false` without a documented reason.
- Avoid `onMount` fetches for required initial page content.
- Use daisyUI semantic classes and Tailwind theme tokens instead of hardcoded color utilities.
- Ensure accessibility basics on all UI changes: semantic HTML, visible focus states, labeled form controls, accessible icon-only buttons.
- Add `<title>` and `<meta name="description">` via `<svelte:head>` for meaningful routes.
- Preserve Cloudflare Pages/D1 compatibility. Do not introduce Node-only runtime APIs.
- Use `apiOk` and `apiError` from `src/lib/server/api-response.ts` for API endpoints. Use documented `ErrorCode` values from `docs/API.md`.
- Preserve Unix millisecond integer timestamps.
- Keep patches small, targeted, and reviewable.
- Add or update tests for behavior changes.

### Validation Baseline

Run before completing work:

```bash
bun run check        # Type-check
bun run build        # Production build validation
bun run test         # Unit + integration tests
bun run test:e2e     # Playwright smoke tests (requires dev server)
git diff --check     # Whitespace check
```

Docs-only changes require only:

```bash
bun run check
git diff --check
```

### Completion Format

```markdown
## Files Changed

## Summary

## Behavior Changes

## Tests Added or Updated

## Documentation Impact

## Verification Results

## Remaining Gaps
```
