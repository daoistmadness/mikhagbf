---
version: alpha
name: Mikhagbf-roster-manager-design-system
description: A compact GBF account-management interface for rosters, weapons, summons, grids, teams, recurring tasks, backups, and AI-ready exports. The visual language should feel like a tactical command deck: dense but readable, game-aware but not decorative, optimized for fast data entry, comparison, and review. The system uses Tailwind CSS 4 and daisyUI 5 semantic theme tokens, preserving readability in both `fantasy` and `night` themes.
colors:
  canvas: "{daisyui.base-100}"
  surface: "{daisyui.base-200}"
  surface-elevated: "{daisyui.base-300}"
  content: "{daisyui.base-content}"
  muted: "{daisyui.base-content/70}"
  hairline: "{daisyui.base-300}"
  primary: "{daisyui.primary}"
  primary-content: "{daisyui.primary-content}"
  secondary: "{daisyui.secondary}"
  secondary-content: "{daisyui.secondary-content}"
  accent: "{daisyui.accent}"
  accent-content: "{daisyui.accent-content}"
  neutral: "{daisyui.neutral}"
  neutral-content: "{daisyui.neutral-content}"
  info: "{daisyui.info}"
  success: "{daisyui.success}"
  warning: "{daisyui.warning}"
  error: "{daisyui.error}"
  fire: "semantic badge only; prefer daisyUI theme-safe class composition"
  water: "semantic badge only; prefer daisyUI theme-safe class composition"
  earth: "semantic badge only; prefer daisyUI theme-safe class composition"
  wind: "semantic badge only; prefer daisyUI theme-safe class composition"
  light: "semantic badge only; prefer daisyUI theme-safe class composition"
  dark: "semantic badge only; prefer daisyUI theme-safe class composition"
typography:
  display-lg:
    fontFamily: "system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  display-md:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.005em"
  title-lg:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0"
  title-md:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0"
  title-sm:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0"
  body-md:
    fontFamily: "system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0"
  body-sm:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0"
  caption:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.01em"
  label:
    fontFamily: "system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.04em"
rounded:
  sm: "0.25rem"
  md: "0.5rem"
  lg: "1rem"
  full: "9999px"
spacing:
  xs: "0.25rem"
  sm: "0.5rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2rem"
  section: "3rem"
components:
  app-shell:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.content}"
  page-header:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.content}"
    typography: "{typography.display-md}"
  panel-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.content}"
    rounded: "{rounded.lg}"
    borderColor: "{colors.hairline}"
    padding: "{spacing.lg}"
  dense-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.content}"
    rounded: "{rounded.md}"
    borderColor: "{colors.hairline}"
    padding: "{spacing.md}"
  data-table:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.content}"
    rounded: "{rounded.lg}"
  primary-action:
    class: "btn btn-primary"
  secondary-action:
    class: "btn btn-secondary"
  quiet-action:
    class: "btn btn-ghost"
  destructive-action:
    class: "btn btn-error"
  status-badge:
    class: "badge"
  alert-info:
    class: "alert alert-info"
  alert-success:
    class: "alert alert-success"
  alert-warning:
    class: "alert alert-warning"
  alert-error:
    class: "alert alert-error"
  form-input:
    class: "input input-bordered"
  form-select:
    class: "select select-bordered"
  form-textarea:
    class: "textarea textarea-bordered"
---

# DESIGN.md — Mikhagbf Roster Manager Design System

## Overview

Mikhagbf Roster Manager is a dense, utility-first SvelteKit application for managing Granblue Fantasy account state: characters, weapons, summons, grids, teams, recurring tasks, backups, and AI-ready roster exports.

The interface should feel like a **tactical roster command deck** rather than a marketing site. It should prioritize quick scanning, safe editing, explicit state, and reliable export/backup workflows. Visual personality comes from clean information hierarchy, game-domain labels, compact cards, and carefully placed status badges — not from decorative gradients, hardcoded colors, or oversized effects.

The design system is built on **Tailwind CSS 4 + daisyUI 5**. Use daisyUI semantic theme classes so the app remains readable in both `fantasy` and `night` themes.

## Key Characteristics

- Data-first layout with compact but readable tables, cards, badges, and forms.
- Theme-safe styling through daisyUI semantic classes.
- Clear distinction between registry data, owned copy state, equipped grid state, and exported AI payload state.
- Strong safety language around destructive backup/restore and delete actions.
- Element, rarity, completion, ownership, and validation states shown through badges and small supporting text.
- Minimal animation; transitions should clarify interaction, not add spectacle.
- No hardcoded color palettes in app code unless explicitly routed through theme tokens.

## Colors

### Theme Contract

The application must rely on daisyUI semantic colors:

- `bg-base-100` for page background.
- `bg-base-200` for standard cards/panels.
- `bg-base-300` for nested panels, table headers, and subtle separators.
- `text-base-content` for primary text.
- `border-base-300` for borders and dividers.
- `btn-primary`, `btn-secondary`, `btn-accent`, `btn-error` for actions.
- `alert-info`, `alert-success`, `alert-warning`, `alert-error` for notices.
- `badge`, `badge-primary`, `badge-secondary`, `badge-accent`, `badge-outline` for compact metadata.

### Forbidden Color Pattern

Do not use raw Tailwind color utilities for normal UI:

- Avoid `bg-red-500`, `text-slate-700`, `border-blue-400`, `dark:*`, and similar hardcoded color choices.
- Avoid one-off hex colors in Svelte components.
- Avoid CSS variables that duplicate daisyUI theme tokens without need.

### Element Color Treatment

GBF element labels may use consistent semantic badge treatments, but they must remain readable in both supported themes.

Preferred pattern:

```svelte
<span class="badge badge-outline">Fire</span>
<span class="badge badge-outline">Water</span>
<span class="badge badge-outline">Earth</span>
<span class="badge badge-outline">Wind</span>
<span class="badge badge-outline">Light</span>
<span class="badge badge-outline">Dark</span>
```

If stronger element distinction is needed, implement it through a shared helper/component and test readability in `fantasy` and `night`. Do not scatter raw colors across pages.

## Typography

### Font Family

Use the system sans-serif stack. Do not import branded or licensed game fonts.

### Hierarchy

| Token | Size | Weight | Use |
|---|---:|---:|---|
| `{typography.display-lg}` | 2rem | 700 | Dashboard/page hero titles |
| `{typography.display-md}` | 1.5rem | 700 | Page titles |
| `{typography.title-lg}` | 1.25rem | 700 | Section titles |
| `{typography.title-md}` | 1.125rem | 600 | Card titles |
| `{typography.title-sm}` | 1rem | 600 | Form group titles |
| `{typography.body-md}` | 1rem | 400 | Default body and form text |
| `{typography.body-sm}` | 0.875rem | 400 | Table cells, metadata, helper text |
| `{typography.caption}` | 0.75rem | 400 | Secondary labels and timestamps |
| `{typography.label}` | 0.75rem | 600 | Badges, field labels, compact nav |

### Principles

- Prefer readable density over tiny text.
- Use font weight and spacing before adding decorative separators.
- Keep form labels visible and explicit.
- Use short helper text for risky actions, imports, backup/restore, and exports.

## Layout

### Page Structure

Use a consistent application shell:

1. Top-level navigation.
2. Page header with title, summary, and primary action.
3. Optional filters/search panel.
4. Main content area.
5. Contextual empty/error/loading state.

### Spacing

- Use `p-4`, `p-6`, `gap-4`, and `gap-6` as default spacing primitives.
- Use tighter spacing only in repeated table rows, grid slots, and copy counters.
- Avoid large marketing-style whitespace; this is an operational tool.

### Responsive Behavior

- Mobile: stack panels vertically, keep forms single-column, avoid horizontal overflow.
- Mobile page-header actions should stack full-width; restore compact inline action rows at tablet and desktop widths.
- Mobile filter panels should start single-column, then step up to two/four columns only when controls remain readable.
- Tablet: allow two-column cards and filter/action rows.
- Desktop: use tables and multi-column grids where comparison matters.
- Wide desktop: increase content density carefully; do not stretch line lengths excessively.

## Elevation & Depth

Use simple depth:

| Level | Treatment | Use |
|---|---|---|
| Page | `bg-base-100` | App background |
| Panel | `bg-base-200 border border-base-300` | Cards, forms, filter panels |
| Nested | `bg-base-300` | Table headers, slot containers, nested metadata |
| Modal | daisyUI modal/card styles | Confirmations and focused editing |

Do not use heavy shadows as the primary separation mechanism. Prefer borders, background steps, and spacing.

## Shapes

- Use daisyUI defaults for buttons, inputs, cards, badges, modals, and alerts.
- Use `rounded-lg` for major panels.
- Use `rounded-md` for compact nested cards and slot containers.
- Use `rounded-full` only for pills, badges, avatar-like indicators, and circular icon controls.
- Do not create a competing radius scale.

## Components

### App Shell

The app shell should be stable and quiet. Navigation must make it easy to move between:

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

Use semantic nav styling and active states. Avoid decorative backgrounds.

### Page Header

A page header contains:

- Clear title.
- One-sentence purpose.
- Primary action, if any.
- Optional status summary badges.

Example intent:

```svelte
<header class="space-y-2">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-2xl font-bold">Weapons</h1>
      <p class="text-sm opacity-70">Manage registry weapons and owned copy state.</p>
    </div>
    <button class="btn btn-primary">Add weapon</button>
  </div>
</header>
```

### Panel Card

Default structural container:

```svelte
<section class="card bg-base-200 border border-base-300">
  <div class="card-body">
    ...
  </div>
</section>
```

Use this for dashboards, form sections, export options, sync panels, and backup status.

### Tables

Tables are for comparison-heavy data: characters, weapons, summons, teams, and task history.

Guidelines:

- Keep columns predictable.
- Put names and identifiers left.
- Put status, ownership, and validation badges near the name.
- Put row actions right.
- Use compact but accessible row height.
- Provide empty states and loading states.

### Badges

Use badges for compact metadata:

- Element
- Version/series/type
- Owned/unowned
- Stars
- Transcendence level
- Awakening type/level
- Team type: `FA`, `Manual`, `Burst`, `OTK`
- Completion/validation states
- Export scope

Do not use badges as replacements for important explanatory text.

### Forms

Forms should be explicit and safe:

- Use visible labels.
- Use helper text for domain-specific fields.
- Validate before destructive actions.
- Preserve user-managed data during sync/import flows.
- Use confirmation text for destructive backup restore.

Preferred classes:

```svelte
<input class="input input-bordered w-full" />
<select class="select select-bordered w-full" />
<textarea class="textarea textarea-bordered w-full" />
```

### Grid Builder

The grid builder is one of the most important product surfaces.

Design requirements:

- Mainhand must be visually distinct from basic and extra slots.
- Basic weapon slots should support quick scanning of duplicates and missing entries.
- Extra weapon slots should be grouped separately.
- Summon slots should distinguish main, friend, sub, and sub-aura roles.
- Highlander state should be visible only when relevant and enabled.
- Slot cards must show enough copy/equipped metadata to avoid confusion.

### Team Builder

Team builder should emphasize linked setup completeness:

- Team name and type.
- Linked grid.
- MC class and MC skills.
- Character slots 0–4.
- Essential character flags.
- Missing setup warnings.
- Export readiness.

Use warnings for incomplete setup, not generic red error states unless the setup is invalid.

### Recurring Tasks

Recurring task UI should feel checklist-like:

- Daily, weekly, monthly sections.
- Priority badges.
- Completion state.
- Period key/status.
- Custom notes.
- Enabled/disabled overrides.

Use `alert-info` for reset-period guidance and `badge-success` or equivalent semantic treatment for completed tasks.

### Sync Tool

Sync/import surfaces must communicate preservation rules clearly:

- Registry rows may update from Wiki sync.
- User-managed copy state must be preserved.
- Character ownership and notes must be preserved.
- Weapon/summon copy tables must not be overwritten by registry imports.

Use progress/status panels rather than dramatic loading screens.

### Export

Export UI should make scope and payload meaning explicit:

- Full export
- Owned characters
- Character by element
- Team by element
- Element scope
- Include unowned
- Include character details

Show payload stats after generation when available. Clarify that this export is for external AI agents, not in-app AI chat.

#### Export Prompt UI Patterns

**Export actions row**: "Generate Export JSON" and "Download JSON" — grouped inline on
desktop, stacked full-width on mobile.

**Prompt actions row**: "Generate Prompt", "Copy Prompt", "Download Prompt" — same grouping rule.

**Prompt detail selector**: Rendered as a `select select-bordered` or segmented radio group
above the generate action. Options: Full detail / Compact / Fast names only / Characters only.

**Stale prompt warning**: When export options or scope change after a prompt is generated,
show an `alert alert-warning` inline above the prompt output:
> "Prompt may be stale — regenerate to reflect current options."

**Large prompt warning**: When estimated prompt character count exceeds a reasonable threshold,
show an `alert alert-warning`:
> "This prompt is large. Consider Compact or Fast names only mode to reduce token usage."

**Limitation warning**: For Compact, Fast names only, and Characters only modes, show an
`alert alert-info` below the detail selector explaining which data is omitted.

#### Readiness Panel Statuses

| Status | daisyUI treatment | Notes |
|---|---|---|
| Good | `alert alert-success` or `badge badge-success` | All checks passed |
| Limited | `alert alert-warning` | Partial data, non-blocking |
| Not ready | `alert alert-error` | Missing critical data; non-blocking unless action is destructive |

Fix links within readiness panels use `btn btn-sm btn-ghost` or inline text links — not `btn-error`.

### Backup and Restore

Backup/restore is a high-risk surface.

Design requirements:

- Export backup should look safe and routine.
- Import/restore should look destructive and require explicit confirmation.
- Use `alert-warning` for destructive restore explanation.
- Use `btn-error` only for final destructive confirmation.
- Explain schema/table/column validation in user-facing language.

## Interaction States

### Loading

Use skeletons or subtle loading indicators for table and card content. Avoid blocking the entire screen unless the action is truly global.

### Empty

Empty states should explain the next action:

- No characters synced yet → go to sync tool.
- No weapon copies → add copy state.
- No grids → create a grid.
- No teams → create a team after building a grid.
- No backup found/status unknown → export a backup.

### Error

Errors should use project API error shape when coming from endpoints. Use documented error codes in server responses and show user-facing messages in `alert-error`.

### Success

Success states should be brief and non-disruptive. Use `alert-success`, toast-like feedback, or inline status text.

## Domain Design Rules

### Registry vs Copy State

Always distinguish canonical registry data from user-owned copy state.

- Registry: character/weapon/summon canonical information.
- Copy state: owned weapon/summon quantities, stars, awakening, transcendence, notes.
- Equipped state: grid slots and team slots.

Do not design UI that implies registry sync owns user inventory.

### Mainhand Distinction

Mainhand is not a normal basic weapon slot. It must be visually and semantically distinct in grid UI and export interpretation.

### Highlander Behavior

Highlander checks are opt-in and grid-controlled.

- Only run when explicitly enabled.
- Check basic and extra weapon slots.
- Ignore mainhand.
- When disabled, show minimal disabled state, not stale duplicate details.

### AI Export Role

The product is not an in-app chatbot. It is a structured database and exporter for external AI analysis.

Design implications:

- Export pages should emphasize payload clarity and scope selection.
- Do not add chat UI patterns.
- Do not imply AI recommendations are generated inside the app.

## Do's and Don'ts

### Do

- Use daisyUI semantic classes.
- Preserve `fantasy` and `night` theme readability.
- Prefer compact, clear, operational layouts.
- Use badges for scannable metadata.
- Use alerts for import/export/backup clarity.
- Keep destructive actions visually and textually explicit.
- Keep grid/team setup completeness visible.
- Use shared components/helpers for repeated domain labels.

### Don't

- Do not use hardcoded Tailwind color classes for core UI.
- Do not add unnecessary `dark:*` variants.
- Do not build a separate theme system beside daisyUI.
- Do not turn the app into a marketing/landing-page aesthetic.
- Do not hide destructive restore behind generic buttons.
- Do not blur registry data, owned copy data, and equipped grid data.
- Do not introduce an in-app AI chatbot pattern.
- Do not use copyrighted/game brand assets as UI chrome unless explicitly licensed.

## Responsive Behavior

### Breakpoints

| Name | Width | Key Changes |
|---|---:|---|
| Mobile | `< 768px` | Single-column forms/cards; stacked actions; horizontal tables need wrappers |
| Tablet | `768–1024px` | Two-column cards; compact filters; stacked table alternatives where needed |
| Desktop | `1024–1440px` | Full tables, grid builders, side-by-side forms |
| Wide | `> 1440px` | Wider comparison surfaces; avoid excessive text line length |

### Touch Targets

- Buttons and form controls should remain comfortably tappable, with `min-h-11` preferred for shared mobile navigation and high-frequency selectors.
- Icon-only controls require accessible labels.
- Slot cards should not rely on tiny click targets.

### Mobile Action Group Pattern

Action groups appear across Export, Grids, Backup, and roster filter surfaces.

- **Mobile** (`< 768px`): Stack action buttons `w-full` in a `flex flex-col gap-2` container.
- **Tablet/Desktop** (`>= 768px`): Render as a horizontal `flex flex-wrap gap-2` row.

Preferred structure:

```svelte
<div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
  <button class="btn btn-primary w-full sm:w-auto">Primary Action</button>
  <button class="btn btn-secondary w-full sm:w-auto">Secondary Action</button>
</div>
```

Apply this pattern consistently across all surfaces — do not build one-off stacking logic per page.

## Accessibility

- Preserve visible focus states.
- Use semantic buttons for actions.
- Use labels for form controls.
- Use headings in order.
- Do not rely on color alone for element/status meaning.
- Ensure badge text remains readable in both themes.
- Confirm dialogs must clearly state what will happen.

## Iteration Guide

1. Start from daisyUI components before creating custom CSS.
2. If a pattern repeats three times, extract a Svelte component.
3. If a domain label repeats, use a shared helper or component.
4. Keep page-specific styling local unless it becomes a system pattern.
5. Test both `fantasy` and `night`.
6. Check mobile layout for every new major surface.
7. Prefer server/API contract preservation over UI convenience.
8. For behavior changes, update tests and docs in the same patch.

## Architectural Decisions Preserved

This design system preserves the existing architectural intent:

- The app is a database and exporter, not an AI chatbot.
- External agents consume structured JSON exports.
- Cloudflare D1 compatibility remains a hard constraint.
- User-managed inventory/copy state must not be overwritten by registry sync.
- Mainhand, Highlander, transcendence, backup/restore, and export semantics remain domain-critical.
- Schema/API/export contracts should not change due to visual design work.

## Known Gaps

- This document describes design direction and implementation rules; it is not a full component inventory.
- Element-specific visual treatments need a shared implementation before stronger color coding is allowed.
- Mobile alternatives for complex grid/team builders may need additional design passes.
- Screenshots or visual regression tests are recommended after large UI changes.
- If a future full redesign moves away from daisyUI, this document must be rewritten rather than patched incrementally.
