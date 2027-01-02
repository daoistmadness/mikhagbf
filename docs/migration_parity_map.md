# Migration Parity Map & Cutover Status

This document records SvelteKit-to-TanStack migration parity decisions. The
SvelteKit implementation is decommissioned; it is not a rollback target or source
tree.

---

## 1. Sync Tool Surface Analysis (`/sync-tool`, `/api/sync/*`, `/api/wiki`)

| Capability | Source Implementation | Target Status | Safe for Cutover? | Cutover Impact / Follow-up |
| :--- | :--- | :--- | :--- | :--- |
| **Cargo JSON Bulk Import** | `POST /api/sync/import/[type]` bulk insertion for characters, weapons, summons | 🟢 **Ported** | Yes | Primary admin catalog ingestion pipeline in target. |
| **Same-Origin Wiki Proxy** | `/api/wiki` proxy for gbf.wiki Cargo query API | 🟢 **Ported** | Yes | Bypasses CORS; enables client/admin script fetching of raw Wiki JSON. |
| **Local CLI Scraper Script** | Admin CLI script `scripts/sync-wiki.ts` (`bun run sync:wiki`) | 🟢 **Ported / Added** | Yes | Added in Pre-Cutover Fix Round 2. Queries gbf.wiki from residential/non-datacenter IPs and posts transformed payloads into `/api/sync/import/[type]`. |
| **Server-Side Sync Trigger** | `/api/sync/trigger` server-side background fetch | 🔴 **Retired** | Yes | Retired due to Cloudflare WAF bot challenges on Worker egress IPs. Superseded by local CLI scraper + manual JSON import. |
| **Full Audit Engine & Visual Diff UI** | Client-side visual diff panel (`fetchAuditWikiWindow`, missing/wrong type/series audit) | 🟡 **Deferred** | Yes | Admin-only visual audit tool not used by regular users. DB catalog is imported via CLI script / proxy APIs. |

---

## 2. GBF Info Hub Surface Analysis (`/gbf`, `/gbf/[slug]`)

| Capability | Source Implementation | Target Status | Safe for Cutover? | Cutover Impact / Follow-up |
| :--- | :--- | :--- | :--- | :--- |
| **Library Hub Index** | `/gbf` index with 3 categories (Core, Workflows, Templates) | 🟢 **Ported** | Yes | Full hub UI ported with SEO metadata and privacy notices. |
| **Guide Detail Pages** | `/gbf/[slug]` markdown guide renderer | 🟢 **Ported** | Yes | All 10 curated guides rendered with navigation and head metadata. |
| **Interactive Search & Category Tabs** | Client-side filter tabs for hub items | 🟡 **Deferred** | Yes | Static single-page layout fits all 10 curated guides cleanly. Logged as post-cutover follow-up. |

---

## 3. Setup Guides Surface Analysis (`/setups`, `/setups/[slug]`)

| Capability | Source Implementation | Target Status | Safe for Cutover? | Cutover Impact / Follow-up |
| :--- | :--- | :--- | :--- | :--- |
| **Published Setup Index** | `/setups` list of admin-authored guides | 🟢 **Ported** | Yes | Reads published guides directly from database table (`setup_guides`). |
| **Setup Detail View** | `/setups/[slug]` structured setup notes & grid details | 🟢 **Ported** | Yes | Detailed team/grid notes and public setup data rendered from DB. |
| **DB-Backed Setup CRUD Editor** | `/setups/manage` & `/api/setups` admin CRUD UI + API | 🟢 **Beyond-Parity Addition** | Yes | Added in Pre-Cutover Fix Round 2. Replaces static file edits with database-backed in-app admin editing without requiring redeploys. |

---

## 4. Section 8: Migration Completion Summary Table

| Phase / Feature Area | Scope / Endpoints | Parity Status | Cutover Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 1: Dashboard (`/`)** | Logged-out landing plus authenticated dashboard, summaries, readiness, onboarding | 🟡 **Ported, verification gap remains** | **Not yet ready** | Source-faithful logged-out landing is now present at `/` and `/landing`; full source test parity is not yet restored. |
| **Phase 2: Roster & Copies** | `/roster/characters`, `/roster/weapons`, `/roster/summons` | 🟢 **100% Complete** | **Ready** | Fully authenticated, scoped copy CRUD & star levels. |
| **Phase 3: Grids & Teams** | `/grids`, `/teams`, `PATCH /api/grids/[element]`, `POST /api/teams` | 🟢 **100% Complete** | **Ready** | Highlander enforcement, slot validation, RESTRICT delete protection. |
| **Phase 4: Progression & Tasks** | Recurring Tasks, Eternals, Evokers, Sandbox, Proud | 🟢 **100% Complete** | **Ready** | Daily/weekly/monthly rollover, per-user state isolation. |
| **Phase 5: Public Share & Backup**| `/share/$slug`, `/backup`, `/export`, export diff | 🟢 **100% Complete** | **Ready** | 0-field live-write export diff verified against canonical contract. |
| **Beyond-Parity Additions** | `scripts/sync-wiki.ts`, `/setups/manage`, `/api/setups` | 🟢 **100% Complete** | **Ready** | CLI Scraper tool and DB-backed Setup Guide Admin CRUD Editor. |

## 5. Decommission closeout

At base `09ab2ba6c88980273d112c3a9b3a8c7512c2e16f`, the archived SvelteKit source,
archived tests, and Svelte configuration accounted for 166, 57, and 1 tracked
paths. The candidate removes those 224 paths and 39 `.svelte` files. The tracked
tree moves from 803 to 593 paths after 14 focused additions; no `.svelte` source,
legacy archive directory, or Svelte config remains.

Active authentication, account ownership, roster, grid, team, progression,
backup, export, and registry-sync contracts remain in the React application.
Framework-independent grid diagnostics, omen readiness, virtual investment, and
recipe farming calculations are retained as TypeScript modules with behavior
tests and synthetic fixtures. Svelte page markup and framework-specific routes
are retired; no additional UI port was identified as required for this cleanup.

No package manifest or lockfile, schema, migration, Alchemy resource definition,
or CI workflow changed. The existing package graph had no active Svelte runtime
or compiler dependency. The architecture guard runs in the normal Bun test suite.

The remaining reusable calculations are canonical TypeScript in `app/lib/`:

- Grid diagnostics and Siete omen readiness (`grid-diagnostics.ts`,
  `omen-simulator.ts`, `raid-db.ts`).
- Virtual weapon/summon investment simulation (`investment-simulator.ts`).
- Recipe-backed farming plans (`material-db.ts`, `farming-planner.ts`).

Their behavior tests and synthetic fixtures are under `tests/`. Former Svelte page
markup and SvelteKit-specific routes are retired; API, auth, ownership, backup,
export, grid, team, progression, and sync behavior remain in the active app.
`tests/framework-architecture-guard.test.ts` prevents Svelte source, archives,
configuration, direct dependencies, or active imports from returning.
