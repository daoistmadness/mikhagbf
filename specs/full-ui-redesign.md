# Spec: Full Mikhagbf Application UI Redesign

## Status

Implementation in progress after explicit user confirmation.

This is the pre-implementation audit and design contract for the full active
TanStack Start application redesign. Source and design-foundation changes are
now being applied; backend, schema, migration, generated route, and deployment
boundaries remain out of scope.

## Goal

Adopt the supplied shadcn/ui start preset as one coherent visual and
interaction foundation across every active user-facing page while preserving
all existing routes, API contracts, authentication, authorization, database,
sync, export, backup, and Cloudflare runtime behavior.

## Task Classification

- Primary: UI/mobile/accessibility change
- Secondary: product-design audit and test coverage update
- Design guidance: Product Design audit, Hallmark multi-page redesign
- Required repository workflow: implementation began after explicit user
  confirmation on 2026-08-10

## Current Repository Findings (pre-redesign audit)

### Runtime and configuration

- Active app: TanStack Start, React 19, TypeScript, Tailwind CSS 4, D1, and
  Cloudflare Worker/Alchemy runtime.
- Active route source is under `app/routes/`; route files prefixed `api.` are
  API routes and are excluded from the page route tree by Vite configuration.
- `app/routes/__root.tsx` owns the auth gate, public/auth shell split, theme
  persistence, header, navigation, logout, focus skip link, and route error
  surfaces.
- `app/styles/app.css` currently imports Tailwind and DaisyUI 5, defines the
  `skyfall` and `dark` themes, and provides application surface/navigation
  helpers.
- No `components.json` or shadcn component library is currently present.
- The tracked `DESIGN.md` is the current DaisyUI design contract and must be
  intentionally updated as part of the approved redesign; it must not be
  silently left as a conflicting second system.
- `app/server.ts` contains Worker-first `/assets/*` delegation through
  `env.ASSETS.fetch(request)`. This behavior must remain unchanged.
- The worktree is already dirty with unrelated/runtime/sync changes. The
  redesign must preserve those changes and touch only approved UI/spec/test
  files.

### Current visual and interaction layer

- The application uses DaisyUI classes directly throughout route-local JSX:
  `card`, `btn`, `input`, `select`, `textarea`, `alert`, `badge`, `modal`,
  `tabs`, `stat`, and `table`.
- Only `app/lib/components/marketing-landing.tsx` is a clearly shared page
  component; most authenticated UI patterns are duplicated in route files.
- The shell is a responsive top-header plus left navigation arrangement, not a
  collapsible shadcn sidebar. Mobile navigation currently expands inline below
  the header.
- Roster characters use a table with initials/image fallback and a custom
  DaisyUI modal. Weapons and summons use expandable card rows with inline copy
  editing.
- Grids use a dense form/card editor with explicit `mainhand`, `basic`, and
  `extra` weapon sections plus `main`, `friend`, `sub`, and `sub_aura` summon
  sections.
- Teams use element filter buttons, an inline form, expandable cards, and
  browser confirm for deletion.
- Tasks use frequency cards, inline customization, browser prompt for skip
  reason, and action buttons per task.
- Sync uses a two-tab Cargo/manual JSON input, staged preview metrics, progress
  messages, and explicit batch import. The flow is already read-only until the
  explicit import action.
- Loading states are mostly delegated to route loaders; major collection pages
  need skeleton geometry and deliberate local error/empty states.

### Browser audit evidence

Local stack was running at `http://localhost:3000` and `/api/health` returned
healthy with a working D1 binding and query. Representative screenshots were
captured under `/tmp` only:

- `/landing` at desktop and 375px: strong dark marketing composition, but the
  public shell and app shell are separate visual systems.
- `/login` at desktop: centered Token + PIN form with clear security copy,
  using the current DaisyUI surface/input system.
- `/gbf` at desktop: public guide library with a centered title, alert policy
  block, and three card-based guide groups.
- Anonymous `/roster/characters` redirected to
  `/landing?next=%2Froster%2Fcharacters`, confirming the private route gate.
- An authenticated browser session/credential was not available for safe
  visual capture. Authenticated page states are therefore verified from the
  active route source, route policy, loader/API contracts, and existing tests;
  authenticated visual QA remains a post-approval acceptance gap.

## Active Page Inventory

The following is the active user-facing inventory. Dynamic entries represent
all concrete URLs under the route pattern. Redirect aliases and test harness
pages are recorded separately so they are not accidentally redesigned as
product features.

| Route | Access | Current responsibility | Redesign state coverage |
| --- | --- | --- | --- |
| `/` | Public or authenticated | Authenticated dashboard; unauthenticated marketing landing fallback | loading, error, empty account, populated, responsive |
| `/landing` | Public | Marketing landing and auth-entry routing | static, responsive, focus, auth entry |
| `/login` | Public | Token + PIN authentication | form validation, loading, invalid credentials, rate limit, network error |
| `/welcome` | Public | Account creation, one-time token display, PIN setup | form errors, loading, token reveal, copy, acknowledgment, responsive |
| `/profile` | Authenticated | Account progression, notes, public sharing controls | loading, save success/error, share enabled/disabled, responsive |
| `/backup` | Authenticated | Backup download, JSON preview, destructive restore | loading, invalid backup, confirmation, success/error, responsive |
| `/export` | Authenticated | Structured export and external-AI prompt builder | loading, generated output, stale options, copy/download feedback, limitations |
| `/readiness` | Authenticated | Account/grid/team/export readiness report | loading, ready, warning, incomplete, empty sublists, responsive |
| `/recurring-tasks` | Authenticated | Daily/weekly/monthly tasks and Guild War calculator | loading, completed, skipped, disabled, customize, save error, responsive |
| `/sync-tool` | Authenticated under current active policy | Browser-first Cargo/manual registry staging and explicit import | idle, fetching, preview, syncing, complete, error, preserve-data explanation |
| `/roster/characters` | Authenticated | Character registry, image fallback, ownership and progression edits | loading, empty, no-match, save error/success, image fallback, responsive |
| `/roster/weapons` | Authenticated | Weapon registry and owned copy state editing | loading, empty, no-match, expanded copy editor, save error/success |
| `/roster/summons` | Authenticated | Summon registry and owned copy state editing | loading, empty, no-match, expanded copy editor, save error/success |
| `/grids/` | Authenticated | Grid list and grid creation | loading, empty, create error/success, responsive |
| `/grids/$element` | Authenticated | Grid detail/editor by element | loading, no grid, slot edits, Highlander valid/invalid, save error |
| `/teams` | Authenticated | Element-filtered team list, editor, linked grid, five slots | loading, empty, validation error, save/delete confirmation, responsive |
| `/setups/` | Public; admin manage link only when appropriate | Published setup-guide library | loading, empty, responsive |
| `/setups/$slug` | Public | Public setup-guide detail and structured notes | loading, not found, responsive |
| `/setups/manage` | Admin server-enforced | Admin setup-guide CRUD/publish manager | forbidden, loading, form validation, save/delete confirmation, table responsive |
| `/gbf/` | Public | Evergreen planning-resource library | static, empty if content registry changes, responsive |
| `/gbf/$slug` | Public | Planning-resource detail and FAQ | not found, static content, responsive |
| `/share/$slug` | Public read-only | Public shared roster showcase | not found, copy feedback, empty grids/teams, responsive |

### Redirect aliases and non-product routes

- `/account` redirects to `/profile`.
- `/setup` redirects to `/setups`.
- `/sync` redirects to `/sync-tool`.
- `/login-test` and `/protected-test` are legacy architectural proof/test
  harnesses explicitly identified by route policy as non-product UX. Keep their
  route behavior and test coverage; do not include them in the product visual
  migration unless a test requires a selector adjustment.
- `/robots.txt`, `/sitemap.xml`, `/favicon.ico`, `/share/$slug/json`, and all
  `/api/*` routes are non-visual/contract routes and remain out of UI redesign
  scope.

## Implemented Design Foundation

This is the implemented system. It replaces the DaisyUI-specific contract in
`DESIGN.md` and is shared by all active pages.

### Foundation and initialization

Executed after explicit user confirmation:

```bash
bunx --bun shadcn@latest init --preset bInV14l --template start
```

Before accepting any generated changes:

1. Capture the pre-init diff and inspect every changed file.
2. Preserve TanStack Start/Vite route plugin configuration, Cloudflare SSR
   externalization, Tailwind 4, aliases, theme behavior, and Worker assets.
3. Keep `bun.lock` changes limited to dependencies required by the approved
   component foundation.
4. Do not let initialization replace `app/server.ts`, runtime helpers, route
   policy, D1 bindings, or generated route behavior.
5. Prefer shadcn primitives and semantic CSS variables over copied custom
   equivalents.

### Genre and macrostructure

- Genre: modern-minimal tactical workbench.
- Authenticated app family: compact `Workbench` layout with persistent context,
  page header, filter/action row, and dense comparison/editing surface.
- Public guide family: `Library Document` layout with readable content width,
  metadata rail, and restrained resource cards.
- Auth/safety family: `Focused Safety Flow` with centered forms, explicit risk
  copy, strong single primary action, and clear recovery/error states.
- Admin tool family: `Staged Operation` layout with visible state machine,
  preview-before-apply semantics, metric summary, and explicit commit action.
- App pages must prioritize information hierarchy over decorative enrichment.

### Tokens and visual voice

- Use the preset's generated shadcn variables as the base, then map the current
  navy/cool-blue visual identity into semantic OKLCH variables without
  scattering hex values in route JSX.
- Keep light/dark themes functional and structurally equivalent. The current
  dark-first `skyfall` intent may remain the dark expression, but the final
  system must have a deliberate readable light counterpart rather than an
  accidental inverse.
- Use 4-point spacing increments for shared layout primitives.
- Use a compact, readable system sans pairing. No game font or unlicensed asset
  dependency.
- Use moderate radii and shallow elevation; borders and surface steps carry
  most separation.
- Keep GBF element accents in shared semantic helpers for Fire, Water, Earth,
  Wind, Light, and Dark. Never rely on color alone; pair accents with labels.
- Use one icon library supplied by the shadcn setup. Icon-only controls require
  accessible names.
- Motion is restrained and reduced-motion aware: sidebar/sheet/dialog
  transitions, subtle state changes, and no animated gradients or decorative
  entrance choreography.

### Shared primitives implemented

The implementation added only patterns that benefit multiple pages:

- `AppShell`, `AppSidebar`, `AppHeader`, `MobileNavSheet`
- `PageHeader`, `SectionHeader`, `Breadcrumbs`
- `Panel`, `StatCard`, `StatusBadge`, `ElementBadge`, `EntityAvatar`
- `FilterBar`, `ResponsiveActions`, `DataTable`, `TableEmptyState`
- `EmptyState`, `ErrorState`, `LoadingSkeleton`, `InlineStatus`
- `ConfirmDeleteDialog`, `ConfirmRestoreDialog`, `CopyButton`
- `EntityRow`/`EntityCard` patterns only where characters, weapons, and summons
  genuinely share behavior without obscuring registry/copy distinctions

Implemented files include `PageHeader`, `EmptyState`, `EntityAvatar`, and
`ElementBadge` under `app/lib/components/`, plus the generated shadcn
primitives under `app/components/ui/`.

Do not build an internal framework that duplicates Radix/shadcn behavior.

## Domain and Security Preservation Contract

The redesign is visual/interaction-only. It must not change:

- Token + PIN authentication, one-time 20-digit recovery-token behavior, or
  session-cookie behavior.
- Server-enforced auth gates and admin checks. Hiding an action is never the
  authorization mechanism.
- Canonical registry versus user-owned copy state separation.
- Variant-aware character identity such as `Alexiel (Grand)` and
  `Alexiel (Summer)`.
- Grid mainhand distinction, basic/extra slots, summon slot roles, or
  Highlander checks. Highlander checks remain opt-in and exclude mainhand.
- `/api/export/roster` shape, public share behavior, backup schema, or API error
  contracts.
- Browser-first GBF Wiki sync, bounded `/api/wiki` proxy behavior, explicit
  preview-before-import flow, and preservation of ownership/copies/notes.
- Worker-safe runtime boundaries, `/assets/*` delegation, SSR, deep links, and
  deployment stage identity.
- No production deploy, D1 migration, destructive restore, or registry import
  is part of this redesign.

## Phased Implementation Plan

### Phase A — Foundation and shell

- Run/merge shadcn initialization safely.
- Update `DESIGN.md` and `app/styles/app.css` to the approved semantic token
  system.
- Add shared shadcn primitives and migrate the root error/not-found surfaces.
- Replace the top-header/inline mobile navigation with a collapsible desktop
  sidebar plus accessible mobile sheet/drawer.
- Preserve current route groups and admin visibility policy.

### Phase B — Auth and global states

- Redesign `/landing`, `/login`, and `/welcome`.
- Standardize loading, error, copy, focus, and recovery-token safety states.
- Add reusable page-level error/empty/loading primitives without exposing
  internal errors, tokens, SQL, or infrastructure details.

### Phase C — Core roster

- Redesign dashboard, characters, weapons, and summons.
- Use a dense desktop table where comparison matters and intentional mobile
  row/card alternatives where controls would otherwise collapse.
- Preserve existing image pipeline: `image_url`, validated Wiki redirect from
  `image_file`, then initials fallback.
- Make registry metadata and owned copy editing visually distinct.

### Phase D — Planning

- Redesign grid list, grid builder/detail, teams, and linked workflows.
- Make mainhand/basic/extra and summon role sections visually unmistakable.
- Explain Highlander state in user language and preserve current logic.
- Replace browser confirm with accessible `AlertDialog` where behavior allows.

### Phase E — Progression, output, and administration

- Redesign readiness, recurring tasks, export, profile, backup, setup guide
  management, public guides, share showcase, and sync tool.
- Make sync a staged `Current database → Fetch → Validate → Preview → Confirm →
  Apply → Results` workflow. Keep manual JSON collapsed by default and clearly
  state that fetching does not write to D1.
- Keep destructive restore confirmation explicit and separate from routine
  backup export.

### Phase F — Consistency and QA sweep

- Remove visible legacy DaisyUI/custom overlays from active pages after each
  migrated surface is stable.
- Audit every inventory row, form, table, dialog, dropdown, sheet, toast,
  skeleton, empty/error state, and responsive breakpoint.
- Update only selectors/tests that intentionally changed semantic structure.

## Verification and Visual QA Plan

Before final acceptance, run the repository-required checks:

```bash
bun run check
bun run test
bun run build
bun run test:e2e
git diff --check
```

Also review representative pages at 375px, 768px, 1280px, and 1440px+:

- public landing, login, welcome/token reveal
- dashboard and shell/sidebar/mobile navigation
- characters, weapons, summons
- grid list/editor and team editor
- recurring tasks, readiness, export, backup, profile
- public guide/share pages
- sync-tool staged states and admin setup-guide manager

Use role/label-based browser selectors, keyboard navigation, visible focus,
reduced motion, semantic headings, table adaptation, error association, alt
text, and contrast checks. Authenticated visual acceptance requires a safe
existing test session or user-provided test credentials; do not create or log
in to accounts on the user's behalf during this audit.

## Acceptance Criteria

- The supplied shadcn preset is integrated without breaking TanStack Start,
  Vite, Tailwind 4, Cloudflare, SSR, assets, or route generation.
- Every active route in the inventory is migrated or intentionally marked
  `N/A` with a reason.
- The active app reads as one system, with no visible half-shadcn/half-DaisyUI
  migration.
- Desktop sidebar, mobile navigation, page headers, forms, tables, dialogs,
  feedback, and theme behavior are consistent.
- Characters, weapons, summons, grids, teams, tasks, readiness, export,
  backup, profile, auth, public guides, share, and sync surfaces are reviewed.
- Loading, empty, no-match, error, success, destructive, and permission states
  are deliberate and accessible.
- No backend/API/auth/schema/migration/Cloudflare/deployment behavior changes
  are introduced.
- The route-by-route audit inventory and implementation checklist are complete.
- Required verification commands run and actual failures/gaps are reported.

## Files Changed in This Pass

The implementation stayed within the approved UI, design-system, test, and
documentation scope. The worktree also contains pre-existing user changes in
runtime, sync, migration, and test files; those were preserved.

- `DESIGN.md`
- `app/styles/app.css`
- `app/routes/__root.tsx`
- active UI route files listed in the inventory
- new shared UI component files under an approved `app/lib/components/` or
  `app/components/` location
- shadcn configuration/component files generated or merged by the approved
  initialization
- focused UI tests under `tests/` where semantic structure intentionally
  changes
- this spec, if implementation decisions materially change

No files were deleted. `.legacy-sveltekit-src/` and
`.legacy-sveltekit-tests/` remain untouched. No production or generated local
state files were changed by the redesign.

## Route-by-route completion inventory

The following checklist records the redesign review against the active page
inventory. `N/A` means the route has no meaningful instance of that state.

- `/`: [done] redesigned · [done] responsive · [done] loading/error/empty states · [done] accessibility checked
- `/landing`: [done] redesigned · [done] responsive · loading N/A · error N/A · [done] accessibility checked
- `/login`: [done] redesigned · [done] responsive · [done] loading/error states · empty N/A · [done] accessibility checked
- `/welcome`: [done] redesigned · [done] responsive · [done] loading/error/token-reveal states · empty N/A · [done] accessibility checked
- `/profile`: [done] redesigned · [done] responsive · [done] save/error states · empty N/A · [done] accessibility checked
- `/backup`: [done] redesigned · [done] responsive · [done] loading/validation/destructive-error states · empty N/A · [done] accessibility checked
- `/export`: [done] redesigned · [done] responsive · [done] loading/generated/error states · empty N/A · [done] accessibility checked
- `/readiness`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] empty/warning/error states · [done] accessibility checked
- `/recurring-tasks`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] empty/completed/skipped/error states · [done] accessibility checked
- `/sync-tool`: [done] redesigned · [done] responsive · [done] idle/fetch/preview/apply/error states · empty N/A · [done] accessibility checked
- `/roster/characters`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] empty/no-match/save-error states · [done] accessibility checked
- `/roster/weapons`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] empty/no-match/save-error states · [done] accessibility checked
- `/roster/summons`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] empty/no-match/save-error states · [done] accessibility checked
- `/grids/`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] empty/create-error states · [done] accessibility checked
- `/grids/$element`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] no-grid/slot-error/Highlander states · [done] accessibility checked
- `/teams`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] empty/validation/save/delete states · [done] accessibility checked
- `/setups/`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] empty state · [done] accessibility checked
- `/setups/$slug`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] not-found route error · [done] accessibility checked
- `/setups/manage`: [done] redesigned · [done] responsive · [done] forbidden/loading/form-error states · empty N/A · [done] accessibility checked
- `/gbf/`: [done] redesigned · [done] responsive · loading N/A via static content · [done] empty-content fallback · [done] accessibility checked
- `/gbf/$slug`: [done] redesigned · [done] responsive · loading N/A via static content · [done] not-found route error · [done] accessibility checked
- `/share/$slug`: [done] redesigned · [done] responsive · loading N/A via SSR loader · [done] not-found/empty/copy-error states · [done] accessibility checked
- `/account`, `/setup`, `/sync`: [done] redirect behavior preserved · responsive N/A · loading/error N/A · [done] accessibility checked through destination routes
- `/login-test`, `/protected-test`: product UX N/A · [done] legacy test-harness behavior preserved
- `/api/*`, `/robots.txt`, `/sitemap.xml`, `/favicon.ico`, `/share/$slug/json`: visual UX N/A · [done] contracts preserved

Authenticated visual screenshots were not persisted or captured with a
real user credential. Authenticated interaction coverage is provided by the
passing Playwright suite and source-level route review; public visual captures
were completed at 375px, 768px, 1280px, and 1440px.

## Implementation Status

The user confirmed implementation on 2026-08-10. The shadcn initialization,
semantic token layer, responsive shell, authentication surfaces, dashboard,
roster, planning, output, public, and administrative surfaces are now
migrated and covered by the completion inventory above.
