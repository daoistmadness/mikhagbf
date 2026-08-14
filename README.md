# [README.md]
# [Main project entry point and quick start guide]
# [Tech Stack: TanStack Start / Bun / Cloudflare D1]

# Mikhagbf Roster Manager

A high-performance TanStack Start application for managing Granblue Fantasy rosters, optimized for browser-first GBF Wiki sync, account planning, database backups, and AI-ready roster export.

## Quick Start

The fastest way to get started is using the unified development script:

```bash
# First time only: create ignored local configuration and set both required keys.
cp .env.example .env

# Start the full Alchemy-owned dev stack (TanStack Start + workerd + local D1)
./start-dev.sh up

# Check service status
./start-dev.sh status

# Stop all services
./start-dev.sh down

# Restart and clear build caches (reset and rebuild are aliases)
./start-dev.sh reset
```

## First-Time App Setup

For a new roster account, the recommended path is:

1. Create an account with Token + PIN login. No email, username, or PII is required.
2. Save the generated 20-digit recovery token safely. It is shown once and cannot be recovered if lost.
3. Open `/sync-tool` and preview/import the character, weapon, and summon registry data from GBF Wiki. The browser tries the wiki directly and uses the bounded admin proxy only as a fallback.
4. Mark owned characters and add weapon/summon copies. Registry re-syncs preserve user-managed ownership, copy state, and notes.
5. Use `/setup` only when intentionally clearing account data or creating the Rank 120 Wind Omega starter account.
6. Use `/export` when you want structured roster JSON for external AI analysis.
7. Use `/backup` before destructive restore, setup resets, starter-account creation, or major manual changes you may want to recover.

## Tech Stack

- **Framework**: [TanStack Start](https://tanstack.com/start) with React 19
- **Runtime/Package Manager**: [Bun](https://bun.sh/)
- **Database**: [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite)
- **ORM**: [Drizzle ORM](https://orm.drizzle.team/)
- **Styling**: [Tailwind CSS 4.x](https://tailwindcss.com/) with Base UI primitives and semantic CSS tokens (see `DESIGN.md`)
- **Build Tooling**: [Vite](https://vite.dev/) 8.0.16
- **Testing**: [Playwright](https://playwright.dev/) for E2E and UI verification, Bun for unit/integration tests
- **Deployment**: Cloudflare Workers through [Alchemy](https://alchemy.run/)

## Current Verified Baseline

- **UI**: Modern-minimal tactical workbench built with Base UI primitives, semantic tokens, and server-side data loaders across all active routes.
- **Theme**: Dark-only active runtime theme (`data-theme="dark"`).
- **Registry & Sync**: Characters, weapons, and summons synced via browser-side Wiki sync tool with MediaWiki caching and database-backed admin authorization.
- **Grids & Teams**: Interactive 10-slot weapon grid builder with Highlander validation (basic + extra slots, excluding mainhand) and team loadout composition.
- **Setup Guides**: Database-backed public guide library (`/setups`) and admin management (`/setups/manage`).
- **Export & Backup**: Large-account batched AI exports (schema `2.2.0`) and schema-versioned database backup/restore (schema `9`).

### Verified Release Baseline (2026-08-14)

Production release `a858047632022954c3738af626edd529625d2a78` is fully deployed and verified:
- Unit & integration tests: 28 test files in `tests/`.
- Playwright E2E browser tests: 16 test suites run serially against the automated fixture bootstrap harness (`tests/e2e-global-setup.ts`).
- Production endpoints: `https://gbfroster.mikuy.my.id` and `https://gbf-account-manager-production.mikhailryu.workers.dev`.

## Optional Admin CLI Fallback (`sync:wiki`)

The supported path is the browser sync tool. If the wiki challenges the browser path, the CLI is an optional local fallback and still requires an authorized admin token; it is not a background or production scraper:

```bash
cd /home/mikhailryu/projects/mikhagbf

# Run scraper for characters (default URL: http://localhost:3000)
bun run sync:wiki -- --type=characters --token=<ADMIN_TOKEN>

# Run scraper for weapons or summons
bun run sync:wiki -- --type=weapons --token=<ADMIN_TOKEN>
bun run sync:wiki -- --type=summons --token=<ADMIN_TOKEN>
```

This script queries the GBF Wiki Cargo API from your local connection, formats the response into the canonical import schema, and posts the payload into `/api/sync/import/[type]`. It does not bypass the wiki challenge or change the browser/proxy safety boundary.

## Local Development


Ensure you have [Bun](https://bun.sh/) 1.3.14 and Node.js 20.19+ or 22.12+ (required for Vite 8.0.16/Wrangler tooling) installed in your WSL environment.

```bash
# Install dependencies
bun install

# Verify type safety and UI consistency
bun run check

# Production build
bun run build

# Build and analyze bundle size
bun run build:analyze

# Start the deterministic local stack
./start-dev.sh up

# Restart and clear build caches (reset and rebuild are aliases)
./start-dev.sh reset

# Inspect current status
./start-dev.sh status

# Stop the local stack
./start-dev.sh down
```

### Optional Named Host and Agent Browser

The standard local URL remains `http://localhost:3000`; Portless and agent-browser are optional and are not project dependencies. Their current reviewed releases require a separately selected Node.js 24 toolchain. See [docs/SETUP.md](./docs/SETUP.md#7-optional-portless-and-agent-browser) for pinned installation, WSL permissions, cleanup, and browser-download details.

With the local stack already running, register its fixed port without changing `start-dev.sh`:

```bash
portless alias gbf-account-manager 3000
# https://gbf-account-manager.localhost
```

Contributors who do not install these tools continue to use `./start-dev.sh` and `http://localhost:3000` exactly as before.

## Documentation

- [Project Context Pack](./PROJECT_CONTEXT.md) - Compact onboarding and operating rules for AI coding agents.
- [Architecture Overview](./ARCHITECTURE.md)
- [API Reference](./docs/API.md)
- [Setup Guide](./docs/SETUP.md)
- [Admin-authored Setup Guides](./docs/SETUP_GUIDES.md)
- [Contributing Standards](./docs/CONTRIBUTING.md)
- [AI Agent Instructions](./AGENTS.md)

## Key Workflows

1. Token + PIN account access with no email required. Save the generated recovery token before setting the PIN.
2. Same-origin GBF Wiki sync through `/sync-tool`, which proxies wiki requests through the app to avoid browser CORS failures and imports registry rows while preserving user-managed ownership, copy state, and notes.
3. AI-ready roster export through `/api/export/roster`, with owned-only weapons and summons by default and `?include_unowned=true` for the full registry.
4. Optional detailed character wiki sync stores parsed stats, charge attacks, skills, and support skills as JSON on character rows; AI exports include it only when `?include_character_details=true` is requested.
5. Account setup utilities through `/setup` for clearing account data or creating the Rank 120 Wind Omega starter account.
6. Full database backup and destructive restore through `/backup` and `/api/backup/*`, separate from AI roster exports.
7. Fully reactive roster management with real-time star/quantity updates and theme-aware visual feedback.

### Database Backup & Restore

The `/backup` page provides a full database backup and restore workflow for power users.

- Export downloads a portable JSON backup containing raw D1 table rows.
- Restore performs a destructive full overwrite of the current database state.
- Restore requires an explicit confirmation phrase and destructive-restore confirmation.
- Export a backup before destructive restore, setup resets, starter-account creation, or major manual changes.
- This is useful for preserving snapshots before major changes or moving a locally synced database state into another environment.

This backup format is separate from `/api/export/roster`, which is optimized for AI roster analysis and should not be used for database restore.

---
*Last updated: 2026-08-14*
