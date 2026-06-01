# Changelog (CHANGELOG.md)

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added

- **Setup & Reset Utilities**: Added `/setup` page and utilities (Phase 5). This provides authenticated users with two destructive but safe database actions: "Reset to Clean Slate" (purging all copy-state while preserving registries) and "Create Simple Account" (which reseeds a Rank 120 Wind Omega starter profile).
- **Public Export Links**: Added public roster export link generation (`/share/[slug]`) and management via the Profile page.
- **Token + PIN Auth Foundation**: Added bcrypt-backed access-token registration, PIN setup, login/logout endpoints, session cookies, route protection hooks, and `/welcome`/`/login` pages for the public multi-tenant release path.
- **Agent Feature Review Prompt**: Added `docs/feature-review-prompt.md` as the versioned workflow artifact for automated feature reviews, including mandatory context loading, no-diff handling, minor-only auto-fix limits, and skip-count baselines (`bun run test`: 16 skipped; `bun run test:e2e`: 2 skipped).
- **Exact Grid Copy Bindings**: Added nullable grid slot bindings to exact weapon/summon inventory copies, structured Opus/Draconic key fields, and team character slot roles for sacrifice/swap setups.
- **2026 Daily Chores**: Added default recurring templates for Magna II Pro skips, Revans progression hosts, and Replicard Sandbox AAP/luster farming.
- **Readiness Aura Validation**: Added warnings for unbound/mismatched grid copy bindings and high-count Omega/Primal weapon grids running under the opposite main summon aura.
- **Conservative Siete Omen Simulator Core**: Added curated Siete HL raid profile, deterministic grid diagnostics, and simulator results that return `CONDITIONAL` instead of inventing damage or HP math when schema data is missing.
- **Material & Farming Planner Core**: Added a verified recipe catalog and client-side planner engine for Dark Opus, Sette di Spade, and Omega Rebirth upgrade steps, including recurring-task sync status and unsupported-step reporting instead of invented costs.
- **Weapon Copy Upgrade Planner UI**: Added an inline Plan panel to owned weapon copies on `/roster/weapons`, allowing target star/transcendence selection and chore-linked material checklist previews.
- **Backup Reset & Dummy Seed Utilities**: Added `/api/backup/reset` plus Backup page controls for explicitly clearing account copy-state data or reseeding the deterministic Wind Omega simulator fixture.

### Changed

- **Multi-Tenant Schema Phase 2**: Added `user_id` scoping to user-owned account, copy, grid, team, recurring-task, and progression tables. Singleton profile tables now use `user_id` as the primary key, and Eternals/Evokers uniqueness is per user.
- **AI Export Schema 2.0.0**: Export queries now scope roster, grid, team, copy, recurring task, and progression data to the authenticated user while preserving the existing top-level export shape.
- **Backup Schema Version 7**: Backups are now per-user account backups. Registry tables are excluded, `meta.user_id` is required, and single-tenant backups are intentionally incompatible.
- **Navigation & Dashboard updates**: Re-routed Step 4 of the home onboarding timeline and quick actions to point to the new premium Advisor route, while keeping a secondary link to the raw JSON export for power users.
- **AI Export Schema 1.5.0**: Export payloads now include `weapon_copy_id`, `summon_copy_id`, `key_skill_2`, `key_skill_3`, and `slot_role` while preserving existing fields.
- **Backup Schema Version 6**: Full database backups now include copy binding, structured key, and team slot role columns.

## [0.3.3] - 2026-05-19

### Added

- **SvelteKit SEO & Accessibility Meta Headers**: Integrated robust `<svelte:head>` blocks containing unique page `<title>` elements and high-quality `<meta name="description">` tags across all 12 key SvelteKit pages (Backup, Sync Tool, Weapons/Summons/Characters Roster, Roster Export, Grids list, Dynamic Element Grid Builder, Readiness, Teams list, and Recurring Tasks), guaranteeing screen-reader announcement support and clean browser title transitions.
- **Dynamic SSR Page Parameters Store Integration**: Structured the element grid builder (`src/routes/grids/[element]/+page.svelte`) dynamic metadata to consume SvelteKit's `$page.params.element` store directly, providing robust fallback reliability during initial server-side rendering (SSR).

### Changed

- **Roster Summons SvelteKit Load Migration**: Migrated the Roster Summons (`/roster/summons`) default page loading from client-side `onMount` data loading to SvelteKit universal `load` (`src/routes/roster/summons/+page.ts`). Pre-fetches the default first page of 50 summons via SvelteKit `fetch` during SSR/navigation, using declarative dependency tracking (`depends('app:roster-summons')`) and targeted invalidation (`invalidate('app:roster-summons')`) for manual refresh.
- **Roster Weapons SvelteKit Load Migration**: Migrated the Roster Weapons (`/roster/weapons`) default page loading from client-side `onMount` data loading to SvelteKit universal `load` (`src/routes/roster/weapons/+page.ts`). Pre-fetches the default first page of 50 weapons via SvelteKit `fetch` during SSR/navigation, using declarative dependency tracking (`depends('app:roster-weapons')`) and targeted invalidation (`invalidate('app:roster-weapons')`) for manual refresh.
- **Roster Characters SvelteKit Load Migration**: Migrated the Roster Characters (`/roster/characters`) default page loading from client-side `onMount` data loading to SvelteKit universal `load` (`src/routes/roster/characters/+page.ts`). Pre-fetches the default first page of 50 characters via SvelteKit `fetch` during SSR/navigation, using declarative dependency tracking (`depends('app:roster-characters')`) and targeted invalidation (`invalidate('app:roster-characters')`) for manual refresh.
- **Teams SvelteKit Load Migration**: Migrated the Teams Dashboard (`/teams`) route initial data loading from client-side `onMount` data loading to SvelteKit universal `load` (`src/routes/teams/+page.ts`). Pre-fetches teams, owned characters (using the optimized parallel pagination logic), and element grids summaries via SvelteKit `fetch` during SSR/navigation, using declarative dependency tracking (`depends('app:teams')`) and targeted invalidation (`invalidate('app:teams')`) for refresh.
- **Grids List SvelteKit Load Migration**: Migrated the Grids Overview (`/grids`) list route from client-side `onMount` data loading to SvelteKit universal `load` (`src/routes/grids/+page.ts`). Pre-fetches all element grids summaries via SvelteKit `fetch` during SSR/navigation, using declarative dependency tracking (`depends('app:grids')`) and targeted invalidation (`invalidate('app:grids')`) for manual refresh.
- **Readiness SvelteKit Load Migration**: Migrated the Readiness Dashboard (`/readiness`) route from client-side `onMount` data loading to SvelteKit universal `load` (`src/routes/readiness/+page.ts`). Pre-fetches audit data and fix-lists on the server via SvelteKit `fetch` during SSR/navigation, using declarative dependency tracking (`depends('app:readiness')`) and targeted invalidation (`invalidate('app:readiness')`) for manual refresh.
- **Dashboard SvelteKit Load Migration**: Migrated the main dashboard (`/`) route from client-side `onMount` data loading to SvelteKit universal `load` (`src/routes/+page.ts`). Pre-fetches counts, lists, tasks, and readiness state in parallel via SvelteKit `fetch` during SSR/navigation, using declarative dependency tracking (`depends('app:dashboard')`) and targeted invalidation (`invalidate('app:dashboard')`) for state updates.
- **Optimized Character-Loading Performance**: Refactored paginated character fetching on the `/teams` list page to eliminate the sequential client-side request waterfall. The new parallelized fetching strategy makes a single initial request to discover the total matching count, and instantly parallelizes all subsequent chunk requests via `Promise.all`, reducing maximum roundtrip latency to at most two cycles.

### Verified

- **Build and Check Safety**: Confirmed 100% build and svelte-check compilation success with zero errors/warnings.
- **Test Baseline Status**: Static/offline suite validations verified clean; live backend integrations (Wrangler/D1 live bindings) could not complete in the local environment and are marked as attempted/unrun.

## [0.3.2] - 2026-05-19

### Added

- **Weapon Augmentation Tracking**: Added a nullable `augmentation` text column to `grid_weapons` database table, SvelteKit slot upsert/GET APIs, and export serialization schemas. Allows tracking attached Pendulums, Gauph Keys, and Transcendence Keys.
- **Backup Schema Version 5 Upgrade**: Promoted database backup format to version `5` containing `augmentation` data while rejecting outdated version 4 backups to prevent data loss.
- **Transcendence Level Tracking**: Added `transcendence_level` to weapon copies, summon copies, grid weapon slots, and grid summon slots for export, backup, and grid API contracts.

## [0.3.1] - 2026-05-18

### Added

- **Optional & Intentional Highlander Checks**: Enabled grid-level Highlander tracking. Duplicates are calculated based on canonical weapon name matching, only when Highlander is explicitly enabled.
- **Svelte UI Configuration Card**: Integrated a clean Highlander Configuration card beneath the grid metadata on `/grids/[element]`, featuring a toggle checkbox and a custom activation reason input field.
- **Selective AI Export**: Refactored the `/api/export/roster` service to evaluate duplicate weapon details and readiness metrics only if `highlanderEnabled === true`. Outputs a clean, lightweight `"highlander": { "enabled": false }` if disabled to prevent downstream AI agent noise.
- **Schema Version 3 Backup**: Promoted backup version to `3`, ensuring highlander grid settings are fully serialized/deserialized while preventing compatibility regression.
- **Isolated Highlander Tests**: Created `tests/grid-highlander.test.ts` to fully verify the CRUD operations, whitespace trimming rules, and export shapes.

## [0.3.0] - 2026-05-18

### Added

- **Timeline Onboarding Flow**: Implemented a visual 4-step checklist timeline on the homepage (`/`) to cleanly guide new users.
- **Readiness Advice Panel**: Integrated visual compartments on the readiness dashboard (`/readiness`) outlining roster parity guidelines for downstream AI agents.
- **Catalog Empty States**: Added premium card-based empty-state panels on Characters, Weapons, and Summons catalog pages, pointing first-time users directly to `/sync-tool`.

### Changed

- **Sync Tool Phrasing**: Softened explanation copy on `/sync-tool` from aggressive scraping terms to robust connection phrasing explaining local browser session fetches.

### Verified

- **Registry baselines**: Characters (656 rows), Weapons (2,087 rows), Summons (314 rows).
- **Default AI export size**: ~90 KB (compressed payload).
- **Full registry export size**: ~415 KB.

## [0.2.0] - 2026-05-16

### Added
- **DaisyUI Integration**: Integrated DaisyUI 5.x with Tailwind CSS 4.x for theme-aware component styling.
- **Dark Mode Support**: Full support for `night` (dark) and `fantasy` (light) themes across all application surfaces.
- **SearchableSelect Modernization**: Migrated the core `SearchableSelect` component to use theme tokens while preserving keyboard and ARIA accessibility.

### Changed
- **UI Modernization**: 100% of application pages (Dashboard, Grids, Teams, Readiness, Recurring Tasks, Sync Tool, Export, Roster) migrated from hardcoded Tailwind colors to DaisyUI semantic tokens.
- **Responsive Roster UI**: Redesigned mobile views for Characters, Weapons, and Summons using card-based layouts for better ergonomics on small screens.
- **Inventory UI**: Standardized nested copy-management and awakening fields with theme-aware inputs, badges, and action buttons.

### Verified
- **Build Safety**: Confirmed 100% build and type-check success across the new styling stack.
- **Logic Persistence**: Verified that styling changes had zero impact on inventory mutation, infinite scroll, or sync logic.

## [0.1.1] - 2026-05-15

### Changed
- **Sync Imports**: Registry imports for characters, weapons, and summons now use SQL-level Drizzle upserts through shared server-side sync helpers.
- **Character Identity**: Fixed the variant-collapsing bug so canonical character names preserve suffixes like `Alexiel (Grand)` and `Alexiel (Summer)`.
- **Deterministic D1**: Local Wrangler/D1 state now uses `./wrangler-state` consistently across migrations, dev server startup, and local queries.
- **AI Export**: Optimized `/api/export/roster` for agent consumption by defaulting weapons and summons to owned-only, removing registry timestamps, and adding payload statistics.

### Verified
- Characters sync/import: 653 rows.
- Weapons sync/import: 1,663 unique registry rows.
- Summons sync/import: 302 unique registry rows.
- Default AI export size: about 77 KB.
- Full registry export size: about 370 KB.

## [0.1.0] - 2026-05-11

### Added
- **Core Backend**: Full Drizzle-managed schema for Characters, Weapons, Summons, Grids, and Roster exports.
- **Browser-Side Sync Tool**: Built a standalone UI for fetching data from the GBF Wiki Cargo API directly in the browser to bypass Cloudflare IP blocks (WAF 403 fix).
- **Batch Import Infrastructure**: Optimized import endpoints using chunked batching to handle bulk data within D1 SQLite parameter limits.
- **Roster Exporter**: Created a high-density JSON export endpoint tuned specifically for consumption by AI agents (Claude 3.5).
- **Grid Builder**: Interactive grid management for all 6 elements, including Highlander eligibility checks.
- **Shared Utility Library**: Centralized mapping logic and normalization in `src/lib/utils.ts`.

### Changed
- **Architecture Refactor**: Pivot from an "All-in-one AI app" to a specialized "Database + Exporter" model.
- **Data Persistence**: Refactored sync logic to prioritize user-managed data (stars, quantity, notes) over Wiki metadata during updates.
- **Runtime Optimization**: Updated project to require **Wrangler 4** and enabled `nodejs_compat` for SvelteKit stability.

### Removed
- **Server-Side Sync**: Deprecated the `/api/sync/[entity]` endpoints that were prone to 403 blocks.
- **AI Chat Interface**: Removed `agent_messages` table and local AI features to focus on structured data provision for external models.

### Fixed
- **D1 Parameter Crash**: Resolved issues where large Wiki syncs would crash the database due to SQLite statement complexity limits.
- **IP Blocking**: Successfully remediated Wiki access issues by moving data-fetching logic to the client side.
