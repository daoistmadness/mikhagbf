# Mobile UI/UX and Performance Optimization Spec

## Status

Awaiting confirmation.

## Goal

Make every major authenticated workflow usable on phones while reducing mobile main-thread work, without changing API, export, auth, schema, or Cloudflare runtime contracts.

## Files To Create Or Modify

Spec only for this step:

- `specs/mobile-optimization.md`

Likely implementation targets after confirmation:

- `src/routes/+layout.svelte`
- `src/lib/components/*.svelte`
- `src/routes/+page.svelte`
- `src/routes/roster/characters/+page.svelte`
- `src/routes/roster/weapons/+page.svelte`
- `src/routes/roster/summons/+page.svelte`
- `src/routes/grids/+page.svelte`
- `src/routes/grids/[element]/+page.svelte`
- `src/routes/teams/+page.svelte`
- `src/routes/recurring-tasks/+page.svelte`
- `src/routes/sync-tool/+page.svelte`
- `src/routes/export/+page.svelte`
- `src/routes/backup/+page.svelte`
- `src/routes/share/[slug]/+page.svelte`, if public share mobile issues are confirmed
- `tests/e2e/*.playwright.ts`, only where UI behavior or viewport checks change
- `DESIGN.md`, `PROJECT_CONTEXT.md`, `docs/UI_ENGINEERING_GUIDELINES.md`, `docs/CHANGELOG.md`, as needed

## Problem Statement

Mobile usability and performance are equally important. Current phone use is painful because dense roster-management layouts can break, overflow horizontally, compress controls into tiny targets, and make common actions uncomfortable to tap.

The app should keep its dense tactical roster command deck feel, but mobile density must remain readable and operable. Performance work should focus on runtime responsiveness, especially JavaScript execution and hydration cost, rather than layout shift.

## Current Baseline

Known Lighthouse/mobile audit baseline:

- Audited route: `/export`
- Form factor: mobile
- FCP: about 1.7s
- LCP: about 2.1s
- Speed Index: about 5.1s
- TBT: about 2,600ms
- Max Potential FID: about 590ms
- CLS: 0

Interpretation:

- CLS is already good and must not regress.
- FCP and LCP are acceptable enough that optimization should not sacrifice SSR or initial usefulness.
- TBT and Max Potential FID are the main performance concerns, indicating excessive main-thread work and JavaScript execution.
- The `/export` route contains heavy client state, JSON parsing/formatting, prompt assembly, preview work, and copy/download flows; it should be an early performance audit target.

Initial source-sampling notes:

- `src/routes/+layout.svelte` already has a mobile drawer and bottom navigation, but app-shell overflow, safe-area spacing, focus handling, and tap target consistency still need viewport testing.
- `src/routes/roster/characters/+page.svelte`, `src/routes/roster/weapons/+page.svelte`, and `src/routes/roster/summons/+page.svelte` use paginated lists, filters, infinite-scroll sentinels, and repeated client-side state updates.
- `src/routes/grids/[element]/+page.svelte` is a dense interaction surface with grid slots, selector controls, reactive diagnostics, and multiple API-loaded pools.
- `src/routes/teams/+page.svelte` performs repeated filtering, sorting, and option generation in reactive statements.
- `src/routes/recurring-tasks/+page.svelte`, `src/routes/sync-tool/+page.svelte`, `src/routes/export/+page.svelte`, and `src/routes/backup/+page.svelte` contain dense controls and safety-critical actions that need mobile tap-target and readability review.

## Goals

- Make every major page usable on mobile.
- Remove mobile layout breakage and horizontal overflow except intentionally scrollable data tables.
- Improve tap target comfort and action clarity.
- Preserve dense data-entry and scanning workflows.
- Reduce mobile main-thread blocking and improve perceived responsiveness.
- Preserve API, export, auth, schema, and Cloudflare compatibility.

## Non-goals

- No schema redesign.
- No API/export contract changes unless separately approved.
- No dependency upgrades unless separately approved.
- No full visual redesign or marketing-style restyle.
- No in-app AI chatbot.
- No broad unrelated refactors.
- No generated-file edits.
- No test skip-baseline changes.

## Audit Plan

Manual and code audit steps:

- Inspect route components and shared UI components.
- Identify overflow sources at mobile widths below `768px`.
- Identify tiny tap targets across buttons, icon buttons, grid slots, copy controls, filters, tabs, and menu actions.
- Identify table/list patterns that need mobile alternatives or safe horizontal wrappers.
- Identify expensive client-side JavaScript and hydration costs.
- Identify `onMount` data fetches used for required initial content.
- Identify repeated filtering, sorting, parsing, and derived computations.
- Identify route chunks or components suitable for lazy loading.
- Check both `fantasy` and `night` themes.
- Review app shell/navigation, dashboard/home, Characters, Weapons, Summons, Grids, Teams, Recurring tasks, Sync/import, Export, Backup/restore, public share route, and Login/auth screens.
- Use browser performance tooling when available to compare before/after `/export` mobile TBT and main-thread work.

Specific code review targets:

- Tables or table-like desktop layouts without mobile fallback.
- `overflow-x-hidden` used as a bandage for page-level overflow.
- `text-[...]` typography that may be too small on mobile or uses px-equivalent arbitrary values unnecessarily.
- Dense `flex` rows that do not wrap or stack below `md`.
- Repeated `.filter().sort().map()` reactive statements over large arrays.
- JSON `parse`/`stringify` work running eagerly in reactive blocks.
- Large conditional panels that can be dynamically imported or rendered only after user intent.
- Required initial data fetched only in `onMount`.

## Proposed Implementation Plan

### Phase 1: App Shell And Navigation Mobile Fixes

- Verify drawer, mobile header, bottom nav, account menu, focus return, and safe-area spacing.
- Fix any page-level horizontal overflow and ensure bottom navigation does not cover primary actions.
- Keep SSR and current route protection unchanged.

### Phase 2: Shared Responsive Layout Primitives/Components

- Add or refine small shared patterns only if repeated issues justify it.
- Candidate patterns: responsive action rows, mobile-safe panel headers, table wrappers, compact form sections, and full-width mobile button groups.
- Prefer existing daisyUI and Tailwind responsive utilities before adding abstractions.

### Phase 3: Forms, Filters, Actions, And Tap Target Fixes

- Make mobile forms single-column.
- Stack dense filter controls and action groups below `md`.
- Ensure common controls have comfortable minimum heights and widths.
- Verify icon-only controls have accessible names.

### Phase 4: Tables/Lists/Card Alternatives For Dense Roster Surfaces

- Audit Characters, Weapons, Summons, Recurring tasks, Readiness, and related list surfaces.
- Keep safe horizontal wrappers where comparison is essential.
- Use mobile card/list alternatives where row comparison is not essential.
- Keep DOM size reasonable through existing pagination or progressive disclosure.

### Phase 5: Grid/Team Mobile Interaction Improvements

- Make grid slots and summon slots comfortable to tap without relying on tiny click targets.
- Preserve Mainhand distinction and current grid/team semantics.
- Ensure selectors, slot editors, diagnostics, and linked-team controls stack cleanly on phones.
- Avoid changing simulator, readiness, grid, team, or export logic.

### Phase 6: Export/Backup/Sync Mobile Safety And Readability

- Improve mobile readability and safety for export options, copy/download controls, backup restore confirmation, reset/seed controls, and sync/import progress.
- Preserve safety language around destructive actions.
- Avoid moving required data loading into client-only fetches.

### Phase 7: Performance Optimization Focused On TBT/Main-thread Work

- Prioritize `/export` because it is the audited route and has the known TBT issue.
- Defer expensive JSON parsing, formatting, prompt preview generation, and large text rendering until the user requests preview/copy/download where possible.
- Reduce repeated reactive work on large arrays.
- Consider dynamic imports only for non-critical or conditional code paths such as heavy preview/prompt helpers, if measurement supports it.
- Keep SSR useful and avoid client/server waterfalls.
- Avoid adding third-party browser scripts.

### Phase 8: Accessibility And Metadata Pass

- Verify accessible names, labels, focus states, keyboard behavior, and semantic controls.
- Confirm page titles and metadata remain useful.
- Check both `fantasy` and `night` themes for contrast/readability.

### Phase 9: Documentation And Verification

- Update relevant docs for any new mobile patterns, verified baseline changes, or frontend conventions.
- Run local checks and viewport testing.
- Capture known remaining gaps if any surface needs a follow-up spec.

## Acceptance Criteria

- No unintended horizontal page overflow at common mobile widths: `360px`, `375px`, `390px`, `412px`, `430px`.
- Primary actions are reachable and tappable on mobile.
- Forms are single-column on mobile.
- Tables either scroll safely or have mobile card alternatives.
- Icon-only buttons have accessible names.
- Focus states remain visible.
- Both `fantasy` and `night` themes remain readable.
- No hardcoded color utilities added for core UI.
- No px font-size typography added.
- SSR remains enabled.
- Required initial data is not moved to `onMount`.
- API/export/schema/auth contracts remain unchanged unless explicitly approved.
- Cloudflare Pages/D1 compatibility is preserved.
- No Node-only runtime APIs are introduced.
- Existing test skip baselines remain unchanged.
- Lighthouse rerun shows no regression in FCP/LCP/CLS and meaningful improvement or clear explanation for TBT.

## Verification Plan

Commands:

```bash
bun run check
bun run build
bun run test
bun run test:e2e
git diff --check
```

Notes:

- Run `bun run test:e2e` if a dev server is available or can be started reliably.
- If Playwright or Lighthouse requires a running server, use the repo's deterministic dev launcher when practical: `./start-dev.sh up`.
- If browser performance tooling is unavailable, document that limitation and verify code-level TBT reductions by build output, route chunk review, and targeted manual testing.

Manual viewport testing:

- `360px`
- `375px`
- `390px`
- `412px`
- `430px`
- `768px`
- `1024px`
- Desktop widths

Manual surface checklist:

- App shell/navigation
- Dashboard/home
- Characters
- Weapons
- Summons
- Grids
- Teams
- Recurring tasks
- Sync/import
- Export
- Backup/restore
- Public share route, if relevant
- Login/auth screens, if relevant

Theme checklist:

- `fantasy`
- `night`

Performance checks:

- Re-run Lighthouse mobile for `/export` after implementation if tooling is available.
- Compare FCP, LCP, Speed Index, TBT, Max Potential FID, and CLS against the current baseline.
- Treat no TBT improvement as acceptable only with a documented explanation of the bottleneck and a follow-up recommendation.

## Documentation Plan

Update these docs as needed:

- `DESIGN.md` if mobile design patterns or rules change.
- `PROJECT_CONTEXT.md` if project-wide rules, verified baselines, or important mobile context changes.
- `docs/UI_ENGINEERING_GUIDELINES.md` if frontend/UI/accessibility/daisyUI conventions change.
- `docs/CHANGELOG.md` for notable user-facing fixes.

If no documentation changes are needed after implementation, the final response must explicitly say:

```text
Documentation impact: no doc changes required
```

## Out Of Scope

- Database schema changes or migrations.
- API/export/auth contract changes.
- Dependency upgrades.
- New third-party browser scripts.
- Full visual redesign.
- Marketing layout conversion.
- In-app AI chatbot behavior.
- Generated files or local Wrangler state.
- Production deploys unless separately requested.

## Risks And Tradeoffs

- Some dense tables are valuable for desktop comparison. Mobile fixes should avoid removing comparison affordances where users need them; use horizontal wrappers or card alternatives deliberately.
- Reducing TBT on `/export` may require deferring work that currently updates immediately. The UI should make deferred preview/copy states explicit.
- Over-abstracting responsive components could create churn across many pages. Prefer small repeated patterns only after audit confirms duplication.
- E2E and Lighthouse verification may depend on local dev server stability. If unavailable, document the gap and run the strongest feasible local checks.

## Confirmation Gate

Do not implement until this spec is approved.
