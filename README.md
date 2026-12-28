# [README.md]
# [Main project entry point and quick start guide]
# [Tech Stack: TanStack Start / Bun / Cloudflare D1]

# Mikhagbf Roster Manager

A high-performance TanStack Start application for managing Granblue Fantasy rosters, optimized for browser-first GBF Wiki sync, account planning, database backups, and AI-ready roster export.

## Quick Start

The fastest way to get started is using the project-local mise tasks:

```bash
# First time only: create ignored local configuration and set both required keys.
cp .env.example .env

# Install exact runtimes and dependencies
mise install
bun ci

# Start the full Alchemy-owned dev stack (TanStack Start + workerd + local D1)
mise run dev
```

Stop the foreground session with `Ctrl-C`. The underlying `start-dev.sh`
commands remain troubleshooting implementation details.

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
- **Package Manager and JavaScript Runtime**: [Bun](https://bun.sh/) 1.5.0 with `bun.lock`
- **Database**: [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite)
- **ORM**: [Drizzle ORM](https://orm.drizzle.team/)
- **Styling**: [Tailwind CSS 4.x](https://tailwindcss.com/) with Base UI primitives and semantic CSS tokens (see `DESIGN.md`)
- **Type Checking**: TypeScript 7.1.2 with `tsc --noEmit`
- **Linting and Formatting**: Bun native lint and Prettier 3.10.3
- **Build Tooling**: [Vite](https://vite.dev/) 8.4.6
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

### Local Verification Baseline (2026-12-27)

- Unit & integration tests: 49 test files in `tests/` (`mise exec -- bun run test`).
- Playwright E2E suite files: 22 files under `tests/*.playwright.ts`.

## Home-server Wiki sync agent (`sync:wiki`)

The Bun CLI fetches public Wiki Cargo data from the machine where it runs and submits one complete registry snapshot to MikhaGBF. It does not connect to D1. Configure an explicit application URL and the scoped registry-import credential in the process environment; keep the credential out of shell history and command arguments:

```bash
export TARGET_URL='https://your-staging-worker.example'
read -rsp 'Registry import token: ' WIKI_SYNC_IMPORT_TOKEN
export WIKI_SYNC_IMPORT_TOKEN
echo

# Fetch and transform without submitting anything.
bun run sync:wiki -- --type=characters --dry-run

# Submit one complete registry type. Repeat for weapons and summons.
bun run sync:wiki -- --type=characters
bun run sync:wiki -- --type=weapons
bun run sync:wiki -- --type=summons
unset WIKI_SYNC_IMPORT_TOKEN
```

`TARGET_URL` is required; HTTPS is required except for loopback development URLs. The CLI uses the dedicated `WIKI_SYNC_IMPORT_TOKEN`, retries only transient network and HTTP failures, emits structured JSON logs, and prevents overlapping runs with a process lock. If the Wiki returns an access denial or challenge, the CLI stops without attempting to bypass it. The API validates the whole request and commits each registry snapshot atomically while preserving user-owned records.

Production imports and deployments need separate authorization. Phase 1 has no systemd unit; the home-server installation and service account are Phase 2.

## Local Development


Use the project-local mise toolchain on `oprserver`: Bun 1.5.0 and Node 24.19.0.
Connect from Windows through SSH/Tailscale; WSL is not part
of the current workflow.

```bash
# Install exact project runtimes and dependencies
mise install
bun ci

# Verify type safety and UI consistency
mise run check

# Production build
mise run build

# Run unit and integration tests
mise run test

# Start the deterministic local stack in the foreground
mise run dev
```

### Optional Named Host and Agent Browser

The standard local URL remains `http://localhost:3000`; Portless and agent-browser are optional and are not project dependencies. Their current reviewed releases use the project-selected Node.js 24 toolchain. See [docs/SETUP.md](./docs/SETUP.md#7-optional-portless-and-agent-browser) for pinned installation, cleanup, and browser-download details.

With the local stack already running, register its fixed port without changing `start-dev.sh`:

```bash
portless alias gbf-account-manager 3000
# https://gbf-account-manager.localhost
```

Contributors who do not install these tools continue to use `mise run dev` and
`http://localhost:3000` exactly as before.

## Documentation

- [Project Context Pack](./PROJECT_CONTEXT.md) - Compact onboarding and operating rules for AI coding agents.
- [Architecture Overview](./ARCHITECTURE.md)
- [API Reference](./docs/API.md)
- [Setup Guide](./docs/SETUP.md)
- [TypeScript and Engineering Toolchain](./docs/typescript-toolchain.md)
- [Admin-authored Setup Guides](./docs/SETUP_GUIDES.md)
- [Contributing Standards](./docs/CONTRIBUTING.md)
- [AI Agent Instructions](./AGENTS.md)

## Key Workflows

1. Token + PIN account access with no email required. Save the generated recovery token before setting the PIN.
2. GBF Wiki synchronization through the home-server `sync:wiki` CLI or `/sync-tool`; each complete registry import preserves user-managed ownership, copy state, and notes.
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
