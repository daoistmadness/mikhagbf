# Post-TanStack UI Modernization

## Scope

This design pass modernizes the existing TanStack Start application after the
Table/Form integration. It is a behavior-preserving UI task: no database
schema, API contract, authentication model, Alchemy resource, or production
configuration changes are part of the scope.

## Runtime theme

Dark is the only active runtime theme. SSR emits `data-theme="dark"`, hydration
keeps the document in dark mode, and persisted non-dark values are normalized
back to dark. The inactive light/Skyfall CSS remains available for a future
redesign; no theme switcher is exposed during this cycle.

## Shared UI rules

- Use semantic tokens from `app/styles/app.css`; do not add hard-coded light or
  dark color utilities for application states.
- Preserve visible focus rings and explicit accessible names for controls.
- Keep important tablet controls at comfortable touch sizes while retaining
  dense desktop roster presentation.
- Use `app/lib/components/data-table.tsx` for typed TanStack Table surfaces and
  preserve responsive card/list alternatives where a table is too wide.
- Keep server loaders, existing API responses, and server-side validation as
  the source of truth. TanStack Form and UI state only improve client feedback.

## Priority surfaces

- Dashboard: retain the tactical summary hierarchy while improving secondary
  text contrast and action affordances through shared tokens.
- Readiness: give priority items more breathing room, readable diagnostics,
  and outlined Fix actions.
- Export: make prompt-detail selection state programmatically visible and keep
  generated output readable without changing its content.
- Grid builder: preserve slot roles, improve slot/control separation, and give
  clear actions entity-specific accessible names.
- Character roster: keep typed sorting/filtering and mobile cards, improve
  filter and sort target sizes, table separation, and row focus states.

## Intentional exclusions

Weapons, summons, grids, teams, recurring tasks, backup, login, and registration
are not mechanically migrated to new abstractions by this pass. Existing
behavior and simpler native controls remain valid until a surface has a clear
interaction or accessibility reason to change.

## Verification

The focused browser checks cover dark-only theme behavior, no theme toggle,
control accessible names, grid clear-action semantics when populated, export
selection state, mobile overflow, and tablet/desktop checkpoints across roster,
readiness, grid builder, and export. The normal Bun, typecheck, build, audit,
and Playwright gates remain required.
