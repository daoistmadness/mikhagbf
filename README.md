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

Ensure you have [Bun](https://bun.sh/) installed in your WSL environment.

```bash
# Install dependencies
bun install

# Verify type safety and UI consistency
bun run check

# Production build
bun run build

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

- [Architecture Overview](/home/mikhailryu/projects/mikhagbf/docs/ARCHITECTURE.md)
- [API Reference](/home/mikhailryu/projects/mikhagbf/docs/API.md)
- [Setup Guide](/home/mikhailryu/projects/mikhagbf/docs/SETUP.md)
- [Contributing Standards](/home/mikhailryu/projects/mikhagbf/docs/CONTRIBUTING.md)
- [AI Agent Instructions](/home/mikhailryu/projects/mikhagbf/AGENTS.md)

## Key Workflows

1. Browser-side GBF Wiki sync through `/sync-tool`, which avoids Cloudflare-side fetch failures.
2. AI-ready roster export through `/api/export/roster`, with owned-only weapons and summons by default and `?include_unowned=true` for the full registry.
3. Full database backup and destructive restore through `/backup` and `/api/backup/*`, separate from AI roster exports.
4. Fully reactive roster management with real-time star/quantity updates and theme-aware visual feedback.

---
*Version 0.3.0 - Sync Hardening & Onboarding Milestone*
