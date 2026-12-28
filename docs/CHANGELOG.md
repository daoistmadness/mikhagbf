# Changelog (CHANGELOG.md)

All notable changes to this project will be documented in this file.

## [2026-12-28] — Lean Bun CI/CD

### Changed
- **Canonical Package Tooling**: Standardized dependency installation on Bun 1.5.0 and `bun ci`, moved existing overrides and patches into Bun-supported configuration, and removed the former package-manager actions and workspace files while retaining Node.js 24 in mise for local tooling compatibility.
- **CI Efficiency and Safety**: Replaced the audit command with Bun's high-severity audit, updated GitHub Actions dependencies, canceled superseded read-only validation only, prevented stale PR/main revisions from reaching Alchemy mutations, and consolidated production planning, deployment, and health checks under one protected non-cancelable job.
- **Performance Baseline**: Successful run #36 took 6m15s wall-clock; the 4m33s Chromium gate remains the main optimization target. See `specs/lean-bun-ci-cd.md` for the per-step baseline and adoption criteria.

## [2026-12-27] — Engineering Hardening & Stabilization

### Changed
- **Atomic Rate Limiting**: Reworked D1 rate-limit checks into a single `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` upsert so concurrent requests cannot lose increments or overwrite expanded windows. Expired-window reset happens in the same statement; global cleanup moved to `cleanupExpiredRateLimits` off the request hot path.
- **Atomic Batch Boundaries**: Added `executeAtomicBatch` (`app/lib/db-batch.ts`), which requires D1 `batch()` or a SQLite transaction-capable client and throws before mutation otherwise. Wired backup reset and starter-account flows, grid slot replacement, new-user seeding, and team updates through it, removing sequential fallback writes.
- **Local D1 Ledger Compatibility**: Added dry-run-first `scripts/d1-migration-ledger-compat.ts` with transactional `--apply` to map legacy flat ledger names to timestamped migration directories on stopped local/e2e SQLite databases; documented in `docs/d1-migration-ledger-compatibility.md`.
- **Observability**: `logStructuredEvent` now emits a `level` field and routes info/warn/error to matching console methods; health D1 failures log at error severity.
- **Repository & CI Hygiene**: Removed the duplicate CI lint step, added ignore rules for ad-hoc roster exports and public-safe handover bundles (without deleting existing artifacts), mirrored package overrides in workspace configuration, and removed the unused `@types/bcryptjs` dependency.
- **Documentation Drift**: Updated README, SKILL, SECURITY, and dependency-maintenance guidance for TanStack Start, current toolchain versions, test counts, and the migration directory layout.

### Verification
- Typecheck, 417 Bun tests across 49 files, production build, frozen dependency install, peer check, high-severity audit, and whitespace check pass. A disposable local D1 ledger copy upgrades successfully under Alchemy beta.88 after running the compatibility script. Playwright E2E and remote/staging/production operations were not run.

## [2026-12-26] — Dependency Security and Compatibility Closure

### Changed
- **Framework and Tooling**: Updated TanStack Start, Router, Form, Table, React, React DOM, Vite, TanStack CLI, Shadcn CLI, and Playwright within the existing architecture. Bun 1.5.0 and the pinned Node toolchain remain in use.
- **Effect Peer Alignment**: Aligned the root Effect runtime to 4.0.0-rc.109, matching the peer range selected by Alchemy's resolved SQL/platform packages. Two unused peer integrations (Redis and Vitest) remain absent and are documented.
- **Zod Security**: Migrated request validation to Zod 4.6.7 and updated the record schema for its explicit key/value API. The Zod resolution is shared with CLI tooling to remove affected Zod 3 copies.
- **Dependency Security**: Updated vulnerable transitive packages and pinned Vite 8.4.6 and ws 8.23.0 across the graph. The then-current frozen install and CI audit workflow was documented.
- **Public Export Rate Limits**: Limited authenticated enable, disable, and regeneration mutations to 20 operations per user per hour.
- **Verification**: Typecheck, 403 Bun tests, production build, and 105 of 106 Chromium E2E tests passed; one existing `fixme` remains skipped. The full Bun test run requires two existing ignored historical eval snapshots; without those local snapshots, one unrelated preservation test fails with `ENOENT`. High-severity audits are clear and the production-only Bun audit reports zero findings; the full Bun audit retains five moderate development-tool findings. Peer validation reports zero version mismatches and two unused missing peers.

## [2026-08-14] — Production Release `a858047`

### Added
- **Full UI Modernization**: Modern-minimal tactical workbench built with Base UI primitives and semantic tokens across Weapons Roster, Summons Roster, Weapon Grids, Teams, Recurring Tasks, Wiki Sync, Backup/Restore, Export/Readiness, and Auth workflows.
- **SSR Server Functions**: Dedicated server functions in `app/lib/ssr-loader.functions.ts` for authenticated routes, eliminating SSR HTTP loopback self-fetching across all 8 core application pages.
- **Database-Backed Setup Guides**: Interactive CRUD manager under `/setups/manage` backed by D1 `setup_guides` table and public published-only server function loaders for `/setups` and `/setups/$slug`.
- **Large-Account D1 Query Batching**: Query variable batching (`BATCH_SIZE = 100`) in export and readiness services to prevent SQLite variable limit exhaustion on large accounts.
- **Automated Pristine E2E Bootstrap**: Playwright test harness (`tests/e2e-global-setup.ts`) with deterministic fixture seeding for 16 browser test suites.
- **Sparse Slot Grids & Highlander Validation**: 10-slot weapon grid builder with explicit slot positions, mainhand isolation, and Highlander duplicate checks across basic + extra slots.

### Infrastructure & Deployment
- **Alchemy v2 Production Deployment**: Deployed commit `a858047632022954c3738af626edd529625d2a78` as Cloudflare Worker `gbf-account-manager-production` serving custom domain `https://gbfroster.mikuy.my.id`.
- **D1 Migration State**: Reconciled and verified production D1 database `gbf-account-db` through migration `0012_tidy_timeslip.sql` with 0 pending migrations.

## [2026-08-10] — Architecture Promotion: TanStack Start & Cloudflare Workers

### Changed
- Promoted TanStack Start / React 19 / Vite 8 architecture to repository root.
- Replaced Cloudflare Pages deployment with Alchemy v2 Cloudflare Worker infrastructure.
- Archived legacy SvelteKit implementation under `.legacy-sveltekit-src/` for historical reference.
- Standardized validation schemas on Zod and retired direct Valibot application dependencies.

### Added

- **Registry Image Synchronization & Admin Gating**:
  - `/sync-tool`, the bounded `/api/wiki` proxy, and registry import API endpoints (`/api/sync/import/*`) require an authenticated session whose current `users.role` is `admin`.
  - Added new nullable database columns `image_file`, `image_url`, and `image_synced_at` to characters, weapons, and summons registry tables.
  - Implemented client-side caching pipeline that checks and skips `imageinfo` lookups for cached registry images within a 180-day freshness window.
  - Reduced Wiki traffic with safe metadata-only Cargo defaults, 500-row pages, one-second inter-page spacing, 50-title image batches, two concurrent image batches, and 250ms spacing before later image batches.
  - Large registry commits now use sequential 250-row requests, while per-row missing-image diagnostics are aggregated into one summary event.
  - Ensured skipped cached records omit image fields in import payloads, which the backend importer preserves using SQL `coalesce` overrides.
  - Added type-specific minimal Cargo fallbacks for characters, weapons, and summons when gbf.wiki returns the HTTP 200 MediaWiki exception; character fallback rows use bounded page-title image resolution while weapon and summon image metadata is preserved.
  - Added defensive tests to assert anonymous `401` rejection, authenticated non-admin `403` rejection, bounded query validation, and preservation of user-owned state.

- **All-Element Full Auto Prompt Mode**: Added an `/export` prompt-builder coverage option for Build Full Auto Team so users can generate one combined Fire, Water, Earth, Wind, Light, and Dark recommendation prompt from a suitable full-account payload without changing the roster export API contract.
- **Roster Export Selector Expansion**: Added `include`, `scope`, `element`, `characters`, `format`, and `recurring_tasks` query parameters to both `/api/export/roster` and `/share/[slug]/json`, including compact grid references, scoped public exports, and root-key trimming while preserving `meta` and `summary`.
- **Phase 3B-2 Roster QoL Fields**: Released on 2026-06-06 at commit `9b5b7a0` with Cloudflare Pages production deployment `ed8b1d55-a763-4e99-8331-6a3decb95db9`. Production D1 was backed up to `backups/d1/pre-phase3b2-backup-20260606-0935.sql`, then migrated with `migrations/0006_watery_morlun.sql`. Roster export schema is `2.2.0`; backup schema is `9`. Authenticated manual smoke testing remains pending.
- **SEO Optimizer**: Added global SEO defaults in `+layout.svelte` (`og:image`, `twitter:card`, canonical, route-aware robots defaults), a 1200x630 static `og-image.png` placeholder, dynamic share-page SEO generated from controlled roster summary fields, `WebApplication` JSON-LD on `/welcome`, `ProfilePage` JSON-LD on `/share/[slug]`, dynamic robots/sitemap route coverage, `docs/SEO.md` maintenance rules, and preserved the existing `/share/[slug]/json` raw export contract.
- **Phase 2 pSEO Content System**: Expanded public `/gbf` library with five new evergreen guides and manual templates (`/gbf/daily-weekly-checklist`, `/gbf/unite-and-fight-planner`, `/gbf/account-progression-tracker`, `/gbf/grid-notes-template`, `/gbf/team-notes-template`) containing copyable markdown layout formats and FAQ collapse accordions.
- **Library Restructuring**: Re-categorized the public `/gbf` hub page into "Core Planning Guides", "Workflows & Checklists", and "Manual Planning Templates" for structured usability.
- **Sitemap Expansion**: Updated `sitemap.xml` configuration to register all five new public URLs.
- **Phase 1 pSEO Content System**: Added public Granblue Fantasy planning resource hub at `/gbf` and four detail manuals (`/gbf/roster-planner`, `/gbf/weapon-grid-planner`, `/gbf/team-planner`, `/gbf/ai-roster-analysis-export`) with unique metadata, intro copy, FAQ accordions, and related links.
- **Search Engine Configuration**: Configured `robots.txt` to allow `/gbf` crawling and updated `sitemap.xml` to list all five public resources.
- **Landing Navigation**: Integrated crawlable navigation links to `/gbf` in the `/landing` footer.

### Changed

- **Mobile UI First Pass**: Improved shared page-header action stacking, element switcher tap targets, roster filter layouts, grid builder mobile controls, and `/export` prompt/JSON work so dense pages are easier to use on phones with less eager main-thread work.
- **Advisor Route Positioning Cleanup**: Converted the legacy `/advisor` route into a server-side redirect to `/export` to preserve user bookmarks. Replaced the advisor page component with a minimal template, and updated meta descriptions and links across the landing, export, and readiness pages to refer to "external AI analysis" instead of "AI advisor". Updated Playwright smoke test coverage to verify the redirect behavior.

### Internal

- Applied the reviewed Bun dependency-maintenance groups for Svelte/SvelteKit security, Playwright 1.60 alignment, Tailwind/DaisyUI/PostCSS maintenance, Bun/Node type updates, Svelte Check, and Valibot. Wrangler remains unchanged pending its documented Node.js compatibility decision.
- Documented optional, pinned Portless and agent-browser setup through a separate Node.js 24 toolchain while preserving `start-dev.sh` and direct `http://localhost:3000` fallback behavior.
- Renamed misleading Eternal/Evoker progression columns with safe D1 column-renames, expanded weapon/summon series classifications, bumped roster export schema to `2.1.0`, bumped backup schema to `8`, and retained deprecated API/export/backup aliases for compatibility.
- Fixed the auth hook allowlist so `/sitemap.xml` and `/robots.txt` are publicly readable by search engines instead of redirecting through login.
- Fixed the auth hook allowlist so the public `/gbf` planning library and its detail pages render for anonymous visitors instead of redirecting to `/login`.
- Added skills/ system (drizzle-d1, api-conventions, auth-session, backup-export) for agent context management
- Added specs/ directory for spec-driven workflow
- Redesigned /landing with Hallmark skill (Map/Diagram macrostructure,
  Midnight-adjacent navy/gold theme, Tier-A CSS enrichment)
- Extended same macrostructure and token system to /login
- daisyUI 5 visual refactor: replaced hardcoded px font sizes with rem
  units in DESIGN.md, aligned +layout.svelte to semantic tokens only

### Added

- **Public Landing Page**: Added a beautiful public landing page at `/landing` introducing roster tracking, grid/team planning, recurring task management, AI-ready exports, optional public sharing, and backup/restore workflows.
- **Vite Tooling**: Added Vite development inspection and opt-in bundle analysis tooling with `bun run build:analyze`.
- **Toolchain Refresh**: Updated the pinned Bun package manager to `1.3.14` and Vite to `8.0.16` so the repo matches the current stable local build toolchain.
- **Authenticated Onboarding Checklist**: Added an account setup checklist to the authenticated dashboard that guides new users through registry sync, roster tracking, grid/team setup, and export/share workflows.
- **Onboarding Empty States**: Improved empty and first-run guidance across sync, roster, grid, team, and export pages so new users land on clearer next steps from the dashboard checklist.
- **Wiki Proxy Route**: Added a same-origin `/api/wiki` proxy so the registry audit and wiki fetch flow can work in production without browser CORS failures.

### Changed

- **Production D1 Schema Reconciliation**: Repaired the remote production D1 schema after an emergency outage, rebuilt the empty user-owned tables to the current multi-tenant layout, reconciled the migration journal, and verified registration on the live deployment.
- **Deterministic Login Lookup**: Added `users.token_lookup` with a SHA-256 index lookup for login, preserving bcrypt verification of the token and PIN while keeping legacy null-lookup accounts compatible through one-time backfill on successful login.
- **Account HQ Overhaul**: Refined the profile page into a clearer Account HQ with improved session, sharing, data management, progression, and roster snapshot sections.
- **Auth UX Fixes**: Improved authenticated navigation so logged-in users are redirected away from login/register pages and see app/account CTAs on the public landing page.
- **E2E Test Refinement**: Expanded Playwright coverage to include comprehensive guest vs. authenticated behavior, server-side redirects, Account HQ structure, and full logout flows. Organized tests into specialized files (`tests/e2e/`) and introduced shared auth helpers for better isolation.
- **Export and Share UX**: Improved the AI export page with readiness guidance, clearer scope option copy, download and clipboard feedback, and a direct path to the public share settings on Account HQ.
- **Prompt Export UX**: Split `/export` prompt handling into separate generate/copy/download actions, added prompt size and stale-state warnings, and made large prompt downloads the default recommendation.
- **Prompt Detail Levels**: Added `/export` prompt detail selector modes for Full detail, Compact, Fast names only, and Characters only, with prompt-size reduction, focused payload scoping, and explicit limitation warnings for the smaller modes.
- **Export Readiness Panel**: Added a pre-prompt readiness panel on `/export` that surfaces character, weapon, summon, grid, team, and character-level readiness with direct fix links before prompt generation, while preserving the existing export and prompt workflows.
- **Public Share Showcase**: Changed public share links to render a read-only GBF profile showcase by default, with raw AI-ready JSON export available separately.
- **Release Polish**: Aligned navigation labels, player-facing share copy, E2E assertions, and architecture notes with the current token lookup and AI-ready export flows.

## [0.4.0] - 2026-06-01

### Phase 6 — Security Hardening

- **Login Rate Limiting**: D1-backed IP rate limiter capping authentication attempts to 10 per 15-minute window. Blocked attempts return `429 RATE_LIMITED`. Counters are reset on successful login.
- **Public Share Rate Limiting**: `/share/[slug]` is rate-limited to 10 requests per IP per minute to prevent bulk export scraping. Returns plain `429` without a JSON error body to avoid hinting at rate limit internals.
- **Lazy Session Cleanup**: Expired sessions for the authenticating user are pruned inside `createSession()` on every new login without requiring a cron job or external scheduler.
- **Lazy Counter Cleanup**: Expired rate limit counters for all window types are pruned during every `checkRateLimit` call.
- **bcryptjs Cost Factor Reduction**: Reduced from 10 to 8 rounds to prevent CPU timeout on Cloudflare Workers free-tier isolates while maintaining strong PIN security (~60ms per hash).
- **Token Loss UX — Welcome Page**: Added a DaisyUI warning alert, a "Copy to clipboard" button next to the displayed token, and a "I have saved my token" checkbox gate that disables the PIN submission button until confirmed.
- **Token Loss UX — Login Page**: Added a clear note below the login form explaining that tokens cannot be recovered if lost.
- **`RATE_LIMITED` Error Code**: Registered `RATE_LIMITED` in the `ErrorCode` union in `api-response.ts` and documented it in `docs/API.md`.
- **`docs/SECURITY.md`**: New document covering authentication model, rate limits, hashing decisions, PBKDF2 migration path, public slug entropy, and known deferred gaps.
- **Architecture Update**: `ARCHITECTURE.md` section 3.9 documents D1-backed rate limiting, lazy cleanup, and bcrypt cost-factor rationale.

### Phase 5 — Scoped Database Reset and Starter Seeding

- **Reset to Clean Slate** (`POST /api/setup/clear-account`): Purges all user-owned copy-state, grids, teams, and progression data. Preserves global registries and other users.
- **Create Simple Account** (`POST /api/setup/create-simple-account`): Purges user data then seeds a Rank 120 Wind Omega starter setup with weapons, summons, a grid, a team, and two character ownerships.
- **`/setup` page**: Authenticated UI for the two destructive reset actions with confirmation inputs and result messaging.
- **`resetUserData` service** and **`createSimpleAccountForUser` service** in `backup-service.ts` providing the scoped purge and seed logic.

### Phase 4 — Shareable Public Roster Export

- **`public_slug` and `public_export` columns** on the `users` table.
- **Slug generation utility** (`src/lib/server/slug.ts`): Cryptographically random 16-character alphanumeric slug (~83 bits entropy).
- **Public Export Settings API** (`GET/POST /api/settings/public-export/*`): Status, enable, disable, and regenerate endpoints.
- **`GET /share/[slug]`**: Public, unauthenticated equivalent of the roster export. Resolves slug without exposing user ID. Returns 404 for unknown or disabled slugs to prevent enumeration.
- **Profile page settings card**: UI controls to enable/disable/regenerate the public export link and copy the share URL to clipboard.
- **`hooks.server.ts` update**: `/share/*` routes are explicitly excluded from auth enforcement.

### Phase 3 — Per-User Data Initialization on Registration

- **Account seeding on PIN set**: After a new user sets their PIN, the registration service automatically seeds `account_profile`, `unite_and_fight`, all 12 `eternals` rows, all 10 `evokers` rows, and all 6 `sandbox_zones` / Proud quest rows.
- **`src/lib/server/services/registration-service.ts`**: Centralizes the post-registration seed logic.
- **Defensive null-row handling**: Profile and Unite & Fight services return safe defaults when no row exists rather than crashing.

### Phase 2 — Multi-Tenant Schema

- **`character_ownership` table**: Replaced `characters.is_owned` / `characters.notes` with a dedicated per-user join table (`user_id`, `character_id`, `is_owned`, `notes`). Registry rows are now purely shared.
- **`user_id` scoping** on all user-owned tables: `weapon_copies`, `summon_copies`, `grids`, `teams`, `recurring_task_statuses`, `recurring_task_customizations`, `account_profile`, `unite_and_fight`, `eternals`, `evokers`, `sandbox_zones`, `proud_quests`.
- **AI export scoping**: All export queries use `event.locals.user.id`. Public `/share/[slug]` uses slug-resolved `user_id`.
- **Backup schema version 7**: Per-user account backups. Registry tables excluded, `meta.user_id` required. Single-tenant backups are intentionally incompatible.

### Phase 1 — Token + PIN Authentication Foundation

- **`users` table**: `token_hash` (bcrypt), `pin_hash` (bcrypt), `pin_set` bool.
- **`sessions` table**: UUID session rows with `expires_at`, user cascades.
- **Auth service** (`src/lib/server/auth.ts`): Token generation, PIN hashing, session creation, session validation with sliding refresh.
- **API endpoints**: `POST /api/auth/register`, `POST /api/auth/set-pin`, `POST /api/auth/login`, `POST /api/auth/logout`.
- **`hooks.server.ts`**: Route protection enforcing auth on all routes except `/landing`, `/welcome`, `/login`, `/share/*`, and Cloudflare health paths.
- **`/welcome` page**: Token-reveal registration flow with copy button and save checkbox.
- **`/login` page**: Token + PIN login form with lost-token warning note.
- **`rate_limit_counters` table**: D1-backed counter table for IP rate limiting (added in Phase 6).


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
- **Inventory UI**: Standardized nested copy-management and awakening fields with theme-aware inputs, badges, action buttons.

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
