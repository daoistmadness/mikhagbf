# [README.md]
# [Main project entry point and quick start guide]
# [Tech Stack: SvelteKit / Bun / Cloudflare D1]

# Mikhagbf Roster Manager

A high-performance SvelteKit application for managing Granblue Fantasy rosters, optimized for browser-side GBF Wiki sync and AI-ready roster export.

## Quick Start

The fastest way to get started is using the unified development script:

```bash
# Start the full dev stack (Vite + Wrangler + D1)
./start-dev.sh up

# Check service status
./start-dev.sh status

# Stop all services
./start-dev.sh down

# Reset environment
./start-dev.sh reset
```

## Tech Stack

- **Framework**: [SvelteKit](https://kit.svelte.dev/) (Svelte 5)
- **Runtime/Package Manager**: [Bun](https://bun.sh/)
- **Database**: [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite)
- **ORM**: [Drizzle ORM](https://orm.drizzle.team/)
- **Styling**: [Tailwind CSS 4.x](https://tailwindcss.com/) with [DaisyUI 5.x](https://daisyui.com/)
- **Testing**: [Playwright](https://playwright.dev/) for E2E and UI verification
- **Deployment**: [Cloudflare Pages](https://pages.cloudflare.com/)
- **CI Deploy**: GitHub Actions publishes `main` through Cloudflare Pages using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets

## Current Verified Baseline

As of the latest sync and onboarding milestone (v0.3.0):

- **Modernized UI**: 100% of pages and components migrated to DaisyUI theme-aware tokens.
- **Theme Support**: Full support for `fantasy` (light) and `night` (dark) modes.
- Characters: 656 registry rows
- Weapons: 2,087 unique registry rows
- Summons: 314 unique registry rows
- Default AI export size: about 90 KB
- Full registry export size: about 415 KB
- Default export filters unowned weapons and summons
- `?include_unowned=true` includes the full weapon/summon registry
- Registry imports use SQL-level upsert
- User/copy data is preserved during re-sync

## Local Development

Ensure you have [Bun](https://bun.sh/) and Node.js 20.19+ or 22.12+ (required for Vite 8/Wrangler tooling) installed in your WSL environment.

```bash
# Install dependencies
bun install

# Verify type safety and UI consistency
bun run check

# Production build
bun run build

# Build and analyze bundle size (outputs to .svelte-kit/output/client/stats.html)
bun run build:analyze

# Start the deterministic local stack
./start-dev.sh up

# Reset local state and rebuild the stack
./start-dev.sh reset

# Inspect current status
./start-dev.sh status

# Stop the local stack
./start-dev.sh down
```

## Documentation

- [Project Context Pack](./PROJECT_CONTEXT.md) - Compact onboarding and operating rules for AI coding agents.
- [Architecture Overview](./ARCHITECTURE.md)
- [API Reference](./docs/API.md)
- [Setup Guide](./docs/SETUP.md)
- [Contributing Standards](./docs/CONTRIBUTING.md)
- [AI Agent Instructions](./AGENTS.md)

## Deployment

- Production deploys run through GitHub Actions on `main` pushes via [`.github/workflows/cloudflare-pages-deploy.yml`](./.github/workflows/cloudflare-pages-deploy.yml).
- The workflow builds the app with Bun and publishes `.svelte-kit/cloudflare` to Cloudflare Pages.
- Required repository secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

## Key Workflows

1. Browser-side GBF Wiki sync through `/sync-tool`, which avoids Cloudflare-side fetch failures.
2. AI-ready roster export through `/api/export/roster`, with owned-only weapons and summons by default and `?include_unowned=true` for the full registry.
3. Optional detailed character wiki sync stores parsed stats, charge attacks, skills, and support skills as JSON on character rows; AI exports include it only when `?include_character_details=true` is requested.
4. Full database backup and destructive restore through `/backup` and `/api/backup/*`, separate from AI roster exports.
5. Fully reactive roster management with real-time star/quantity updates and theme-aware visual feedback.

### Database Backup & Restore

The `/backup` page provides a full database backup and restore workflow for power users.

- Export downloads a portable JSON backup containing raw D1 table rows.
- Restore performs a destructive full overwrite of the current database state.
- Restore requires an explicit confirmation phrase and destructive-restore confirmation.
- This is useful for moving a locally synced database state into production or preserving snapshots before major changes.

This backup format is separate from `/api/export/roster`, which is optimized for AI roster analysis and should not be used for database restore.

---
*Version 0.3.0 - Sync Hardening & Onboarding Milestone*
