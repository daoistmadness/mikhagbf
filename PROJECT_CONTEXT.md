# Mikhagbf Roster Manager — Project Context

This is the cold-start context for agents working on the current repository. It
describes the promoted TanStack Start application, its archived SvelteKit source,
the shared production D1 boundary, and the verification/deployment practices that
must be followed.

For deeper history and contracts, see [`MIGRATION_LOG.md`](MIGRATION_LOG.md),
[`docs/migration_parity_map.md`](docs/migration_parity_map.md),
[`ARCHITECTURE.md`](ARCHITECTURE.md), and [`docs/API.md`](docs/API.md).

## 1. Project Overview

Mikhagbf Roster Manager is a private Granblue Fantasy account-planning workspace.
It tracks characters, weapons, summons, owned-copy state, grids, teams, recurring
tasks, progression, backups, and structured JSON exports for external AI analysis.
It is not an in-app AI chatbot and does not connect to the game account.

The active application is TanStack Start with React 19, deployed as a Cloudflare
Worker backed by D1. The former SvelteKit implementation is archived for reference
and rollback; it is not the active development target.

As checked on 2026-08-09:

- `https://gbfroster.mikuy.my.id` resolves through Cloudflare and serves the
  TanStack Start application, not the archived SvelteKit app.
- The Alchemy-managed Worker is also reachable at
  `https://gbf-account-manager-production.mikhailryu.workers.dev`.
- `/api/health` is healthy and reports a successful D1 query on both production
  URLs.
- The currently deployed Worker still renders a dashboard SSR error for the root
  dashboard (`Invalid URL: /api/characters?owned=true&limit=1`). The merged source
  contains the request-context URL fix, but a new deployment and post-deploy smoke
  check are required before treating the live UI as fully healthy.

Do not infer release readiness from `/api/health` alone. Production URL routing,
authenticated SSR, and the primary dashboard must be checked separately.

## 2. Current Tech Stack

- **Framework:** TanStack Start, TanStack Router, React 19, TypeScript.
- **Runtime/tooling:** Bun 1.3.14; Node.js 20.19+ or 22.12+ for the Vite/Wrangler
  toolchain.
- **Cloud:** Cloudflare Workers and D1, managed by Alchemy v2.
- **Database:** SQLite/D1 through Drizzle ORM; `schema.ts` is the schema reference.
- **Build/UI:** Vite 8, Tailwind CSS 4, DaisyUI 5, semantic theme tokens.
- **Verification:** Bun unit/integration tests and Playwright browser tests.
- **Wiki sync:** Browser-first GBF Wiki Cargo/MediaWiki image synchronization, with
  a bounded same-origin admin proxy fallback.

The SvelteKit application and its preserved tests are archived, not deleted:

- `.legacy-sveltekit-src/` — archived SvelteKit application source.
- `.legacy-sveltekit-tests/` — archived SvelteKit unit, integration, fixture, and
  Playwright tests.

Do not add new feature work to those archives. Consult them for parity, rollback,
or historical behavior only.

## 3. Repository Layout

The repository was promoted from the old `spike-tanstack-alchemy/` layout. That
subdirectory no longer exists; the active application is at the repository root.

- `app/` — TanStack Start routes, server handlers, DB client/schema, services,
  middleware, runtime helpers, and UI components.
- `app/routes/` — page routes and API route handlers. Keep handlers thin and put
  reusable server behavior in `app/lib/services/`.
- `app/env.ts` — dev-safe Proxy around `cloudflare:workers` bindings.
- `app/lib/runtime.ts` — typed runtime binding access and request IP helpers.
- `alchemy.run.ts` — Alchemy v2 stages, D1 resources, Worker bindings, and Stack.
- `migrations/` — generated SQL migrations `0000` through `0008` plus Drizzle
  metadata. Do not edit migration SQL casually.
- `schema.ts` — root schema reference; the active runtime imports the identical
  `app/db/schema.ts` copy.
- `tests/` — active Bun tests and Playwright suites.
- `scripts/sync-wiki.ts` — optional local CLI fallback for the browser-first Wiki
  sync flow; it is not a background scraper.
- `.legacy-sveltekit-src/`, `.legacy-sveltekit-tests/` — preserved rollback/parity
  material.
- `dist/`, `wrangler-state/`, `playwright-report/`, and `test-results/` — generated
  or local state; do not commit them.

Useful source-of-truth documents are `AGENTS.md`, `ARCHITECTURE.md`,
`docs/API.md`, `docs/RELEASE_CHECKLIST.md`, `docs/SMOKE_TESTS.md`, and
`MIGRATION_LOG.md`.

## 4. Core Domain and Business Rules

- Every user-owned root-table query must be scoped by the authenticated user ID.
  Never rely on a client-supplied user ID.
- `grid_weapons`, `grid_summons`, and `team_characters` are child tables. Access
  them only through a grid/team parent already scoped to the authenticated user.
- Registry tables (`characters`, `weapons`, `summons`, and recurring templates) are
  shared canonical metadata. Sync must preserve user-owned copy/ownership state.
- RESTRICT behavior is intentional: weapons/summons cannot be deleted while used
  by grid slots; grids cannot be deleted while linked to teams.
- Highlander duplicate checks apply only to `basic` and `extra` weapon slots.
  `mainhand` is always excluded. The shared logic is in
  `app/lib/services/highlander.ts`.
- `transcendence_level` is an integer from 0–5 and is distinct from `stars`.
- Timestamps are Unix millisecond integers, not ISO strings.
- New API handlers use `apiOk`/`apiError` from `app/lib/api-response.ts` and the
  documented error codes in `docs/API.md`.
- `characters.is_owned` and `characters.notes` are confirmed-dead legacy columns.
  Ownership and notes belong to `character_ownership`; do not resurrect reads or
  writes to registry columns.
- Registration seeds `account_profile`, `unite_and_fight`, `eternals`, `evokers`,
  `sandbox_zones`, and `proud_quests` for every new user.
- Character identity is variant-aware: `Alexiel (Grand)` and `Alexiel (Summer)`
  are separate canonical registry rows.
- Mainhand remains distinct from normal weapon slots in grids, validation, exports,
  and Highlander evaluation.

## 5. Database and Schema

Production D1 is:

- **Name:** `gbf-account-db`
- **ID:** `4208d1ff-4b33-43b3-a8e5-900b43ee37cf`

The production `d1_migrations` ledger currently records all nine repository
migrations, `0000_initial_schema.sql` through `0008_setup_guides.sql`. Migration
`0006_watery_morlun.sql` is documented as a ledger reconciliation: its QoL columns
were already present in production, so the repair reconciled migration state rather
than blindly replaying those column additions. Treat any future production schema
drift as an operational recovery event; follow the read-only comparison and backup
steps in [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md).

The committed Drizzle metadata file `migrations/meta/_journal.json` currently ends
at `0007` even though `0008_setup_guides.sql` exists and is recorded remotely. Do
not hand-edit that generated metadata; check the migration generator/list output
before creating another migration and resolve any metadata drift deliberately.

The SQL files live in `migrations/`. `schema.ts` and `app/db/schema.ts` are the
authoritative Drizzle definitions; inspect them before changing schema or generating
a migration. The production D1 itself is not a safe test database.

## 6. Authentication and Admin

Authentication is Token + PIN with no email or other required PII:

- Registration creates a one-time 20-digit recovery token and a PIN-protected
  account. The token cannot be recovered if lost.
- Token/PIN verification uses hashed values; token lookup is indexed where present,
  with a compatibility fallback for legacy rows.
- Authenticated requests use an `auth_session` cookie. It is HttpOnly, Secure on
  HTTPS, `SameSite=Strict`, path `/`, with a 30-day TTL and sliding refresh.
- Login is rate-limited to 10 failed attempts per IP per 15 minutes. Public share
  access is rate-limited separately to 10 requests per IP per minute.
- Session and rate-limit cleanup is lazy and D1-backed; there is no cron dependency.

The configured `ADMIN_USER_ID` identifies the confirmed administrator account. It
is supplied through Alchemy's redacted secret/config mechanism and must remain in
the secret store or local ignored environment files, not in source or routine
documentation. The admin gate protects Wiki sync/proxy and setup-guide mutations.

## 7. Infrastructure and Deployment — Alchemy v2

`alchemy.run.ts` defines three stages: `local`, `staging`, and `production`.

- `ProductionDatabase` is the production logical resource and uses explicit
  `adopt(true)` for the existing D1 above.
- `StageDatabase` is used for local/staging and maps to stage-specific databases.
- `TanStackStart` is a module-level `Cloudflare.Website.Vite` resource with
  `assets.runWorkerFirst: true`, `DB`, redacted `ADMIN_USER_ID`, and
  `PUBLIC_SITE_URL` bindings.
- `Alchemy.Stack` yields the Website and selected database and returns the Worker
  URL and database metadata.
- `app/env.ts` is required because TanStack route modules can be evaluated by the
  dev server outside a Worker request. Do not import `cloudflare:workers` directly
  at the top level of route/service modules; use the proxy/runtime helper.

Production D1 uses **direct binding reuse**, not a copy. The production Worker
binds to the same existing database. Any write made through any environment that
points at this binding—including a production-stage `workers.dev` URL before DNS
routing—is a real production write. There is no safe sandbox at the production
stage.

Typical commands:

```bash
bun install
bun alchemy dev --stage local --env-file .env
bun alchemy plan --stage production --env-file .env
bun alchemy deploy --stage production --env-file .env
```

Never run the production deploy/apply command without explicit confirmation. DNS
and custom-domain changes are manual Cloudflare Dashboard operations and are not
part of the Alchemy command.

Always run a plan preview before applying. Alchemy identifies resources by their
logical names in code, not only by their underlying Cloudflare IDs. Renaming
`ProductionDatabase` to `Database`, for example, can produce delete-old/create-new
behavior instead of a rename. After any `alchemy.run.ts` refactor, require the
expected resource names and zero unexplained deletes.

Current production Worker URL:

`https://gbf-account-manager-production.mikhailryu.workers.dev`

As of the last direct check, the custom domain already resolves to the TanStack
application. Recheck the custom domain and Worker independently before any future
cutover or smoke-test claim.

## 8. Testing

Run the full verification gate for runtime changes:

```bash
bun run check
bun run test
bun run build
bun run test:e2e
git diff --check
```

The current active unit/integration suite has 10 files:

`api-fetch.test.ts`, `backup-restore.test.ts`, `live-export-diff.test.ts`,
`migration-safety.test.ts`, `p0-services.test.ts`, `prompt-builder.test.ts`,
`setup-guides.test.ts`, `sync-wiki-cli.test.ts`, `wiki-proxy.test.ts`, and
`wiki-sync.test.ts`.

The current Playwright suite has two files: `spike.playwright.ts` and
`ui-roadmap.playwright.ts`.

Fresh verification during this context rewrite reported:

- `bun run test`: 45 passing tests, 0 failures, 206 `expect()` calls across 10
  files.
- `bun run check` and `bun run build`: passed; Vite emitted only deprecation and
  plugin-timing warnings.
- The default `bun run test:e2e` uses two workers and reproduced one failure in
  `TEST 6 & 7 — Cookie login flow succeeds`: 22 passed, 1 skipped, 1 failed.
- The same complete Playwright suite passed serially with
  `bunx playwright test --workers=1`: 23 passed, 1 skipped.

The recurring-task UI E2E has previously flaked while waiting for the post-response
`aria-pressed` update, then passed on an immediate retry. The tracking note is in
[`MIGRATION_LOG.md`](MIGRATION_LOG.md). Investigate if it recurs. The default
two-worker suite has also now reproduced a local D1 contention failure in the
disposable cookie-login proof; the focused test and serial suite pass. Treat the
default E2E gate as not fully clean until that shared-local-state race is fixed or
the suite is deliberately isolated.

Live HTTP tests must be explicitly gated with `BASE_URL` and must not write to
production D1. Unit tests use isolated SQLite/Drizzle fixtures. E2E uses the local
Wrangler/D1 state and may create disposable local rows.

## 9. Design System and Images

`app/styles/app.css` defines custom DaisyUI `skyfall` and `dark` themes with layered
midnight surfaces, cool sky-blue primary actions, restrained warm gold emphasis,
and semantic success/warning/error colors. It also defines GBF element utility tokens for Fire, Water, Earth,
Wind, Light, and Dark. The intended UI language is a tactical command deck: dense,
readable, game-aware, and semantic-token driven.

The root theme toggle uses the declared `skyfall` and `dark` names and persists the
choice locally. Do not introduce dead theme names or stock DaisyUI presets.

Character roster imagery is data-driven. The roster reads `characters.image_url`
first and falls back to `characters.image_file` through the validated GBF Wiki
redirect builder, then falls back to initials if no image is available. The Wiki
sync pipeline populates and preserves `image_url`, `image_file`, and
`image_synced_at` for characters, weapons, and summons. Do not replace this with a
guessed `/assets/characters/${id}.png` convention.

## 10. Operational Lessons

- **Commit at the end of every phase.** Verify → `git diff --check` → commit →
  report the hash → push only when authorized. Never start the next phase on a
  dirty tree without explicitly flagging it.
- **Verify claims against committed state.** Several “fully done” reports during
  the migration described partial or stale working-session state. Recheck the
  clean checkout, full test suite, and actual file history before repeating a
  completion claim.
- **Treat production D1 as shared production.** A production-stage Worker or
  workers.dev preview can write real user data even when the custom domain is not
  involved.
- **Treat Alchemy logical names as state identity.** Resource-name refactors require
  a plan review; a matching physical Cloudflare ID does not make an identifier
  rename safe.
- **Keep the env proxy boundary intact.** The Worker binding context is not always
  available while TanStack route modules are evaluated by Vite/dev tooling.
- **Separate health from UI acceptance.** A healthy D1 query and security headers do
  not prove that authenticated SSR loaders, dashboard data, or browser flows work.
- **Use the browser-first Wiki path.** Server-side Cargo/MediaWiki fetches can be
  challenged; the supported sync flow fetches in the browser and imports bounded,
  validated payloads.
- **Preserve registry/user-state separation.** Wiki re-sync updates canonical
  metadata but must not overwrite ownership, copies, grids, teams, or progression.

## Local Development Quickstart

```bash
bun install
./start-dev.sh up
# or: bun run dev
```

The supported local URL is `http://localhost:3000`. `./start-dev.sh up` delegates
to `bun alchemy dev --stage local --env-file .env`; Alchemy owns Vite, workerd,
HMR, and the local `StageDatabase` emulator. Local Alchemy state is kept under
`.alchemy/` and is gitignored. The wrapper's reset command preserves Alchemy and
D1 state. Do not use `bun run db:migrate:prod` without an explicit production
migration gate and approval.

The optional `scripts/sync-wiki.ts` CLI needs an authorized local admin token and
posts to the local app. The browser `/sync-tool` path remains preferred.

## Documentation Map

- [`MIGRATION_LOG.md`](MIGRATION_LOG.md) — migration chronology, audit corrections,
  and known flakes.
- [`docs/migration_parity_map.md`](docs/migration_parity_map.md) — source-to-port
  parity details.
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — system design and storage decisions.
- [`docs/API.md`](docs/API.md) — endpoint shapes and error codes.
- [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md) — release and production
  gates.
- [`docs/SMOKE_TESTS.md`](docs/SMOKE_TESTS.md) — post-deploy smoke expectations.

Last updated: 2026-08-09.
