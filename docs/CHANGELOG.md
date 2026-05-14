# Changelog (CHANGELOG.md)

All notable changes to this project will be documented in this file.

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
