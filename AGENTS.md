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

- TanStack Start app for managing Granblue Fantasy roster data.
- Tracks characters, weapons, summons, grids, teams, and recurring tasks.
- Uses browser-side GBF Wiki sync to avoid server-side fetch failures.
- Keeps registry rows separate from user-owned copy state.
- Exports AI-ready JSON from `/api/export/roster` and the Export page.
- Provides full database backup and destructive restore flows.
- Runs as a Cloudflare Worker with D1/SQLite through Alchemy v2 and local Alchemy state.
- Uses DaisyUI and Tailwind for the UI and keeps SSR enabled by default.

## Tech Stack

- TypeScript
- React 19, TanStack Start, and TanStack Router
- Bun 1.3.14 for package management, scripts, and tests
- Cloudflare Workers, Cloudflare D1, Alchemy, and Wrangler
- Drizzle ORM and Drizzle Kit
- Tailwind CSS 4 and DaisyUI 5
- Playwright for end-to-end checks
- Vite 8.0.16 for builds and local UI development
- Node.js 20.19+ or 22.12+ for the Vite/Wrangler toolchain

## Repository Structure

- `app/routes/` contains pages and API routes. Keep route handlers thin and contract-preserving.
- `app/lib/` contains shared services, validation, sync helpers, and HTTP response helpers.
- `app/lib/components/` contains reusable UI components.
- `schema.ts` is the authoritative Drizzle schema; the active runtime imports the identical `app/db/schema.ts` copy.
- `alchemy.run.ts` defines Alchemy stages, the adopted production D1 resource, and Worker bindings.
- `migrations/` contains generated SQL migrations. Do not edit them casually.
- `tests/` contains Bun unit/integration tests, fixtures, and Playwright smoke tests.
- `docs/` contains API, setup, UI, and contribution guidance.
- `ARCHITECTURE.md` and `PROJECT_CONTEXT.md` contain higher-level project decisions and onboarding context.
- `start-dev.sh` is the deterministic dev launcher for the local stack.
- `alchemy.run.ts` defines the deployment stages, Worker, Website, and bindings; `wrangler.toml` is retained only for compatibility with direct local tooling.
- `dist/`, `.wrangler/`, `playwright-report/`, `test-results/`, and `wrangler-state/` are generated or local-state directories and should not be edited casually.
- `skills/` contains agent sub-skills for drizzle, API, auth, backup, local-tooling, and dependency-maintenance patterns.
- `specs/` contains feature specs for the spec-driven workflow.

## Common Commands

Verified commands only:

- Install dependencies: `bun install`
- Start the full local stack: `./start-dev.sh up`
- Stop the local stack: `./start-dev.sh down`
- Check local stack status: `./start-dev.sh status`
- Restart and clear build caches (preserves Alchemy/D1 state): `./start-dev.sh reset`
- Rebuild without a full reset: `./start-dev.sh rebuild`
- Start the Vite dev server: `bun run dev`
- Start the Alchemy Worker dev flow: `bun alchemy dev --stage local --env-file .env`
- Build for production: `bun run build`
- Typecheck the TanStack Start app: `bun run check`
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
- Production infrastructure is managed by Alchemy v2; run a plan preview and obtain explicit confirmation before `bun alchemy deploy`.
- Start via the script alias: `bun run start`
- Preview with Wrangler local mode: `bun run preview`
- Whitespace check before finishing: `git diff --check`

No dedicated formatting script is defined in `package.json`; match the surrounding file style and avoid broad reformatting.

## Optional Local Agent Tooling

- Portless and agent-browser are optional global workstation tools, not repository dependencies.
- Use the separate Node.js 24 toolchain documented in `docs/SETUP.md`; do not change the repository Node baseline or update npm globally for these tools.
- Keep `./start-dev.sh` and `http://localhost:3000` as the supported fallback.
- With the stack running, `portless alias gbf-account-manager 3000` exposes the same Alchemy/workerd app at `https://gbf-account-manager.localhost`.
- Basic agent-browser flow: `open`, `snapshot -i`, interact with current refs, re-snapshot after navigation, write screenshots under `/tmp`, then `close`.
- Do not persist browser profiles, credentials, tokens, PINs, cookies, roster data, or screenshots in the repository.
- Do not commit native executables, downloaded browser binaries, Portless state, or browser session artifacts.

## Coding Standards

- Preserve API and export contracts unless the change explicitly requires a contract update.
- Use `apiOk` and `apiError` from `app/lib/api-response.ts` for new API endpoints.
- Use documented `ErrorCode` values from `docs/API.md`.
- Keep timestamps as Unix millisecond integers.
- Treat registry rows as canonical metadata and copy tables as authoritative user state.
- Preserve variant-aware character identity, including names such as `Alexiel (Grand)` and `Alexiel (Summer)`.
- Keep Highlander checks opt-in and evaluate duplicate weapons only from basic and extra grid slots.
- Keep Mainhand distinct from regular weapon slots.
- For AI export interpretation, if `summary.payload_stats.all_characters_level_zero` is true, treat character level and awakening fields as unpopulated data gaps.
- For AI grid interpretation, treat null `key_skill_2` or `key_skill_3` on Dark Opus, Ultima, or Draconic weapons as priority-fix signals.
- Prefer TanStack Start SSR loaders for initial page data.
- Avoid client-only fetches for required initial content.
- Use DaisyUI semantic tokens and theme classes instead of hardcoded color utilities.
- Keep accessible labels, focus states, and semantic controls in UI work.
- Match existing import paths and module boundaries: route code in `app/routes`, shared logic in `app/lib`, database code in `app/db`, and runtime bindings through `app/env.ts`/`app/lib/runtime.ts`.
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
- Editing local generated state under `wrangler-state/`, `dist/`, `.wrangler/`, `playwright-report/`, or `test-results/` unless the task is specifically about those artifacts

## Decision Memory

- `SKILL.md` and `skills/` are the committed sources of truth for repo stack patterns, coding conventions, and known pitfalls. Cloudflare-specific skills may be available from local `.agents/skills/` or an installed plugin, but those are optional local agent-tooling artifacts rather than required repo state. Load `skills/local-tooling.md` for Portless, agent-browser, dev-server, browser, or local-host tasks, and `skills/dependency-maintenance.md` for package, lockfile, Node/Bun/npm, or audit tasks.
- This agent uses registered Cloudflare MCP servers (defined in `mcp_config.json`: `cloudflare`, `cloudflare-docs`, `cloudflare-bindings`, `cloudflare-builds`, `cloudflare-observability`) for platform operations, docs retrieval, and build/deploy actions.

- `specs/` contains feature specs. Write a spec and wait for confirmation
  before implementing new features.
- `MEMORY.md` is the concise durable decision log for this repo.
- `PROJECT_CONTEXT.md` is the compact onboarding and maintenance pack.
- `ARCHITECTURE.md` records the system design and historical implementation choices.
- `docs/API.md` is the source of truth for API contracts and error codes.
- `docs/UI_ENGINEERING_GUIDELINES.md` is the source of truth for UI conventions; active UI code is TanStack Start/React under `app/`.
- When these docs disagree with current source, trust the current source and update the docs in the same patch if the change is intentional.

## Known Issues and Error Patterns

- Server-side GBF Wiki fetches can fail with 403 or Cloudflare blocking; use the browser-side sync tool and `/api/sync/import/*` instead.
- `D1 binding "DB" is not configured` usually means the Cloudflare binding or local dev stack is misconfigured.
- `GRID_LINKED` means a grid is still linked to a team and cannot be deleted yet.
- Live API and Playwright tests may require `BASE_URL` or a running dev server.
- The default two-worker Playwright run can contend on shared local D1 during the disposable cookie-login proof; reproduce serially with `bunx playwright test --workers=1` while investigating.
- Stale build output or unexpected 404s after source edits usually mean `dist/` needs a fresh `bun run build`.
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

## Task Classification

Before editing any files, classify the task as one of:

- UI/mobile/accessibility change
- Export/prompt behavior change
- API/server route change
- Schema/migration change
- Auth/session/security change
- Backup/restore change
- Documentation-only change
- Test-only change

Load the matching skill or doc before editing. If a task spans multiple categories, follow the strictest workflow among them.

## Export and Prompt Workflow Rules

- Preserve `/api/export/roster` JSON shape unless a contract change is explicitly approved.
- Prompt UI changes should prefer client-side transformation unless backend export changes are required.
- Full detail prompt mode must preserve existing behavior.
- Compact, fast names-only, and characters-only prompt modes must include limitation warnings when readiness/copy data is omitted.
- Downloaded prompt content must exactly match the generated prompt shown to the user.
- Changing prompt inputs, detail level, question, scope, or export options must mark generated prompt output as stale.
- Do not cache, persist, or log generated private roster/export prompts.

## Mobile and UI Rules

- Treat `< 768px` as mobile.
- Use single-column layouts on mobile unless comparison requires horizontal scrolling.
- Action groups should stack full-width on mobile.
- Avoid accidental page-level horizontal overflow.
- Tables must use safe overflow wrappers or mobile card/list alternatives.
- Tap targets for primary controls should be comfortable on touch devices.
- Icon-only buttons must have accessible names.
- Use daisyUI semantic classes and theme-safe Tailwind utilities.
- Do not add hardcoded color utilities or px font-size typography.

## Git Hygiene

- Do not commit unless explicitly asked.
- When committing, stage only files related to the approved task.
- Do not include generated artifacts, reports, local state, or unrelated formatting changes.
- Use concise conventional commit messages when possible:
  - `feat: ...`
  - `fix: ...`
  - `docs: ...`
  - `test: ...`
  - `refactor: ...`
- Before committing, run `git diff --check`.

## Required Final Report Format

For implementation tasks, end your response with:

### Files Changed

### Summary

### Behavior Changes

### Tests Added or Updated

### Documentation Impact

### Verification Results

### Remaining Gaps

Do not claim a verification command passed unless it actually ran. If a command was skipped, unavailable, or failed for unrelated reasons, say so explicitly.

## Tooling Failure Policy

- If optional MCP tooling is unavailable, continue with local repo verification when possible.
- Clearly report optional tool failures separately from required verification failures.
- Do not treat optional remote tool failure as implementation failure if local checks pass.
- Do not claim MCP-based fixes were applied unless the tool actually completed.

## Spec Lifecycle

For new features or behavior changes:

1. Create or update a spec under `specs/`.
2. Stop and ask for confirmation.
3. Do not edit source files until confirmed.
4. After implementation, update the spec if behavior changed during implementation.
5. Commit specs separately only when asked.

Small documentation-only fixes and narrow bug fixes may skip a new spec only when the user explicitly asks for direct implementation.
