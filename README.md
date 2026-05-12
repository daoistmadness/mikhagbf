# [README.md]
# [Main project entry point and quick start guide]
# [Tech Stack: SvelteKit / Bun / Cloudflare D1]

# Mikhagbf Roster Manager

A high-performance SvelteKit application for managing Granblue Fantasy rosters, optimized for AI agent consumption and local development with Bun and Cloudflare D1.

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
- **Styling**: Tailwind CSS 4
- **Testing**: [Playwright](https://playwright.dev/) for E2E
- **Deployment**: [Cloudflare Pages](https://pages.cloudflare.com/)

## Local Development

Ensure you have [Bun](https://bun.sh/) installed in your WSL environment.

```bash
# Install dependencies
bun install

# Verify type safety
bun run check

# Production build
bun run build

# Run E2E tests (Requires the local app server to be running)
# Note: Restart the dev server after dependency or build changes to avoid stale chunk URLs.
./start-dev.sh up
bun run test:e2e
```

## Documentation

- [Architecture Overview](file:///home/mikhailryu/projects/mikhagbf/docs/ARCHITECTURE.md)
- [API Reference](file:///home/mikhailryu/projects/mikhagbf/docs/API.md) - Includes documentation for new **Scoped Export** modes.
- [Setup Guide](file:///home/mikhailryu/projects/mikhagbf/docs/SETUP.md)
- [AI Agent Instructions](file:///home/mikhailryu/projects/mikhagbf/AGENTS.md) - Guidelines for choosing the right export scope.

---
*Version 0.1.0 - Clean Release*
