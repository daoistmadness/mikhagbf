# AGENTS.md

This file is for coding agents working in this repository. If you are consuming exported roster JSON for tactical analysis, read `PROJECT_CONTEXT.md` instead.

## Agent Operating Principles

- Ask clarifying questions when requirements are ambiguous.
- Prefer the simplest working solution before adding abstraction.
- Do not modify unrelated files or refactor outside the requested scope.
- Clearly state uncertainty, assumptions, and tradeoffs.
- Read existing code and docs before making changes.
- Verify changes with tests, linting, or type checks when available.
- Do not claim success unless verification actually ran.
- Minimize surprise: explain destructive, broad, or irreversible changes before doing them.

## Project Overview

- SvelteKit app for managing Granblue Fantasy roster data.
- Tracks characters, weapons, summons, grids, teams, and recurring tasks.
- Uses browser-side GBF Wiki sync to avoid server-side fetch failures.
- Keeps registry rows separate from user-owned copy state.
- Exports AI-ready JSON from `/api/export/roster` and the Export page.
- Provides full database backup and destructive restore flows.
- Runs on Cloudflare Pages with D1/SQLite and deterministic local Wrangler state.
- Uses DaisyUI and Tailwind for the UI and keeps SSR enabled by default.

## Tech Stack

- TypeScript
- Svelte 5 and SvelteKit
- Bun 1.3.14 for package management, scripts, and tests
- Cloudflare Pages, Cloudflare D1, and Wrangler
- Drizzle ORM and Drizzle Kit
- Tailwind CSS 4 and DaisyUI 5
- Playwright for end-to-end checks
- Vite 8.0.16 for builds and local UI development
- Node.js 20.19+ or 22.12+ for the Vite/Wrangler toolchain

## Repository Structure

- `src/routes/` contains pages and API routes. Keep route handlers thin and contract-preserving.
- `src/lib/server/` contains server-only services, validation, sync helpers, and HTTP response helpers.
- `src/lib/components/` contains reusable UI components.
- `schema.ts` is the authoritative Drizzle schema and should be treated as the source of truth for database shape.
- `migrations/` contains generated SQL migrations. Do not edit them casually.
- `tests/` contains Bun unit/integration tests, fixtures, and Playwright smoke tests.
- `docs/` contains API, setup, UI, and contribution guidance.
- `ARCHITECTURE.md` and `PROJECT_CONTEXT.md` contain higher-level project decisions and onboarding context.
- `start-dev.sh` is the deterministic dev launcher for the local stack.
- `wrangler.toml` defines the Cloudflare Pages/D1 bindings.
- `.svelte-kit/`, `.wrangler/`, `playwright-report/`, `test-results/`, and `wrangler-state/` are generated or local-state directories and should not be edited casually.
- `skills/` contains agent sub-skills for drizzle, API, auth, and backup patterns.
- `specs/` contains feature specs for the spec-driven workflow.

## Common Commands

Verified commands only:

- Install dependencies: `bun install`
- Start the full local stack: `./start-dev.sh up`
- Stop the local stack: `./start-dev.sh down`
- Check local stack status: `./start-dev.sh status`
- Reset local state and rebuild: `./start-dev.sh reset`
- Rebuild without a full reset: `./start-dev.sh rebuild`
- Start the app with Wrangler pages dev: `bun run dev`
- Start the UI-only Vite server: `bun run dev:ui`
- Build for production: `bun run build`
- Typecheck and sync Svelte types: `bun run check`
- Alias for check: `bun run lint`
- Run unit and integration tests: `bun run test`
- Run recurring-period tests: `bun run test:periods`
- Run Playwright smoke tests: `bun run test:e2e`
- Run Playwright headed: `bun run test:e2e:headed`
- Run Playwright UI mode: `bun run test:e2e:ui`
- Open the Playwright report: `bun run test:e2e:report`
- Generate Drizzle migrations: `bun run db:generate`
- Apply migrations locally: `bun run db:migrate:local`
- Apply migrations to production D1: `bun run db:migrate:prod`
- Release/deploy runbook: `docs/RELEASE_CHECKLIST.md`
- Production deploys currently use manual Wrangler Pages deploys or the configured Cloudflare Pages Git integration; confirm the active deployment path before release.
- Start via the script alias: `bun run start`
- Preview with Wrangler local mode: `bun run preview`
- Whitespace check before finishing: `git diff --check`

No dedicated formatting script is defined in `package.json`; match the surrounding file style and avoid broad reformatting.

## Coding Standards

- Preserve API and export contracts unless the change explicitly requires a contract update.
- Use `apiOk` and `apiError` from `src/lib/server/api-response.ts` for new API endpoints.
- Use documented `ErrorCode` values from `docs/API.md`.
- Keep timestamps as Unix millisecond integers.
- Treat registry rows as canonical metadata and copy tables as authoritative user state.
- Preserve variant-aware character identity, including names such as `Alexiel (Grand)` and `Alexiel (Summer)`.
- Keep Highlander checks opt-in and evaluate duplicate weapons only from basic and extra grid slots.
- Keep Mainhand distinct from regular weapon slots.
- For AI export interpretation, if `summary.payload_stats.all_characters_level_zero` is true, treat character level and awakening fields as unpopulated data gaps.
- For AI grid interpretation, treat null `key_skill_2` or `key_skill_3` on Dark Opus, Ultima, or Draconic weapons as priority-fix signals.
- Prefer SSR and server `load` functions for initial page data.
- Avoid `onMount` fetches for required initial content.
- Use DaisyUI semantic tokens and theme classes instead of hardcoded color utilities.
- Keep accessible labels, focus states, and semantic controls in UI work.
- Match existing import paths and module boundaries: route code in `src/routes`, shared logic in `src/lib`, server-only logic in `src/lib/server`.
- Keep formatting local to the edited file; do not reformat unrelated files.
- Use `console.error` for unexpected failures only; avoid adding noisy logging.
- Tests in `tests/` should remain focused and deterministic; live HTTP tests should be gated when they depend on a running server.

## Agent Workflow

1. Read `SKILL.md` first, then load the relevant sub-skill for the task.
2. Read the relevant docs and source files.
3. Make the smallest safe change.
4. Update or add tests when behavior changes.
5. Run the most relevant verification command.
6. Summarize files changed, reasoning, and verification results.

## Boundaries

Do not do these without explicit permission:

- Broad refactors
- Dependency upgrades
- Database schema changes
- Deleting files
- Changing public APIs or export contracts
- Modifying generated files
- Changing security, auth, or payment logic
- Rewriting formatting across unrelated files
- Introducing Node-only runtime APIs in Cloudflare runtime code
- Editing local generated state under `wrangler-state/`, `.svelte-kit/`, `.wrangler/`, `playwright-report/`, or `test-results/` unless the task is specifically about those artifacts

## Decision Memory

- `SKILL.md` and `skills/` are the committed sources of truth for repo stack patterns, coding conventions, and known pitfalls. Cloudflare-specific skills may be available from local `.agents/skills/` or an installed plugin, but those are optional local agent-tooling artifacts rather than required repo state. Load the relevant sub-skill before writing any code when it is available.
- This agent uses registered Cloudflare MCP servers (defined in `mcp_config.json`: `cloudflare`, `cloudflare-docs`, `cloudflare-bindings`, `cloudflare-builds`, `cloudflare-observability`) for platform operations, docs retrieval, and build/deploy actions.

- `specs/` contains feature specs. Write a spec and wait for confirmation
  before implementing new features.
- `MEMORY.md` is the concise durable decision log for this repo.
- `PROJECT_CONTEXT.md` is the compact onboarding and maintenance pack.
- `ARCHITECTURE.md` records the system design and historical implementation choices.
- `docs/API.md` is the source of truth for API contracts and error codes.
- `docs/UI_ENGINEERING_GUIDELINES.md` is the source of truth for SvelteKit and UI conventions.
- When these docs disagree with current source, trust the current source and update the docs in the same patch if the change is intentional.

## Known Issues and Error Patterns

- Server-side GBF Wiki fetches can fail with 403 or Cloudflare blocking; use the browser-side sync tool and `/api/sync/import/*` instead.
- `D1 binding "DB" is not configured` usually means the Cloudflare binding or local dev stack is misconfigured.
- `GRID_LINKED` means a grid is still linked to a team and cannot be deleted yet.
- Live API and Playwright tests may require `BASE_URL` or a running dev server.
- Stale build output or unexpected 404s after source edits usually mean the `.svelte-kit/cloudflare` build needs a rebuild.
- If a new recurring failure appears, record it in `ERRORS.md`.

## When to Ask First

Stop and ask before proceeding when:

- Requirements are unclear or multiple implementations are plausible.
- The requested change is destructive or hard to reverse.
- The task touches security-sensitive logic.
- Required environment variables, credentials, or bindings are missing.
- Tests fail in a way that appears unrelated to the change.
- A requested behavior conflicts with existing docs or contracts.
- A database migration or public API change is needed but not explicitly requested.
