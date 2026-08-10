# Mikhagbf UI Design Contract

This document is the source of truth for the active Mikhagbf interface. The application is a private, tactical GBF roster workbench: dense enough for daily planning, calm enough for long sessions, and explicit about ownership, progression, safety, and synchronization.

## Foundation

- Visual foundation: shadcn/ui with the `bInV14l` Base UI preset, Tailwind CSS 4, CSS variables, and Lucide icons.
- Visual genre: modern-minimal tactical workbench; not a marketing SaaS dashboard and not a game-themed skin.
- Macrostructures: Workbench for authenticated pages, Library Document for guides and public sharing, Focused Safety for auth/backup, and Staged Operation for sync.
- Typography: system sans for reading and controls; Geist Mono for small labels, counts, status keys, and technical metadata.
- Spacing: compact 4px rhythm, with `gap-4`/`p-4` as the default panel density and larger spacing reserved for page groups.
- Shape: restrained rounded panels, visible focus rings, quiet borders, and one elevation level. Avoid nested card stacks.
- Motion: short state transitions only; all non-essential motion respects `prefers-reduced-motion`.

## Color and semantics

Use shadcn semantic tokens (`background`, `foreground`, `card`, `muted`, `border`, `input`, `primary`, `destructive`) for all surfaces and controls. Do not introduce page-local hex colors or independent theme systems.

Game semantics use shared, subdued accents:

- Fire: `--gbf-fire`
- Water: `--gbf-water`
- Earth: `--gbf-earth`
- Wind: `--gbf-wind`
- Light: `--gbf-light`
- Dark: `--gbf-dark`

Element, rarity, ownership, priority, and destructive states may use these semantic accents. Color is never the only carrier of meaning: pair it with text, icons, or status labels.

## Composition rules

- Authenticated pages use the shared shell: compact header, collapsible navigation, page content, and a low-noise footer.
- Page headers use a compact title, supporting description, and a predictable action area. Breadcrumbs appear only when they clarify a public or nested context.
- Dense collections use tables on desktop and an intentional mobile representation or safe horizontal scroll. Avoid decorative card grids for tabular data.
- Forms use clear labels, descriptions, validation, and grouped actions. Destructive actions require deliberate confirmation when they cannot be undone.
- Major collections have loading, empty, recoverable error, and success feedback states. Skeletons preserve page geometry where practical.
- Dialogs, sheets, menus, tooltips, and alerts use shadcn/Radix/Base UI primitives rather than custom overlays.
- Icon-only actions require accessible names. Primary actions retain readable labels.
- Mobile breakpoint is 768px: stack primary actions, keep touch targets comfortable, and prevent page-level horizontal overflow.

## Product invariants

The UI must preserve these domain contracts:

- Registry rows are canonical metadata; owned copies and progression are user state.
- Character identity is variant-aware, including names such as `Alexiel (Grand)` and `Alexiel (Summer)`.
- Mainhand is separate from regular weapon slots.
- Highlander duplicate checks include basic and extra weapon slots, excluding mainhand.
- Sync fetch and validation do not mutate the database until the explicit import/apply step.
- Token + PIN authentication, session cookies, account ownership, and server-enforced authorization remain unchanged.
- `/sync-tool` keeps its current authenticated access policy; guide management remains server-authorized.
- Worker-first asset handling, SSR loaders, API response shapes, D1 behavior, exports, backups, public sharing, and Wiki proxy boundaries remain unchanged.

## Surface inventory

Every active route must use this contract and be reviewed for responsive, loading, empty, error, and accessibility states. The implementation inventory is maintained in `specs/full-ui-redesign.md`.

## Hallmark stamp

Page-level style files created for this redesign should carry:

```css
/* Hallmark · genre: modern-minimal tactical workbench · macrostructure: Workbench · design-system: DESIGN.md · designed-as-app */
```
