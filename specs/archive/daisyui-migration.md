## Goal
Migrate all core UI components to standard daisyUI 5 semantic markup while cleaning up hardcoded color patterns and replacing absolute pixel scaling with accessible relative typography.

## Files to Create or Modify
- DESIGN.md
- src/routes/+layout.svelte

## Input / Output Shape (for API tasks)
Not applicable. Visual layout migration only.

## Acceptance Criteria
- Complete removal of raw color utilities like `bg-red-500` or `text-slate-700` from layout files.
- Replacement of hardcoded pixel sizes (e.g., `32px`, `24px`) with `rem` units in text styles to satisfy WCAG 2.2 AA accessibility rules.
- Table components must use the structural `.table` component wrap alongside semantic background indicators (`bg-base-200`).
- Form controls must fully align with `input-bordered`, `select-bordered`, and `textarea-bordered` primitives.
- Account for theme safety, ensuring the user dashboard, team configuration setup, and backup confirmation interfaces remain fully scannable in both light (`fantasy`) and dark (`night`) themes.
- Explicit domain parameters—such as keeping the Mainhand slot distinct from basic weapon slots and ensuring Highlander logic evaluation stays untouched—must be structurally preserved.

## Out of Scope
- Modifying underlying backend routes, Drizzle schema layers, or database interaction states.
- Adding a client-side AI chat canvas or updating raw JSON export payloads.
