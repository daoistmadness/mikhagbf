# Mikhagbf Roster Manager — Project Context

This is the cold-start context for agents working on the current repository. It
describes the promoted TanStack Start application, its archived SvelteKit source,
the shared production D1 boundary, and the verification/deployment practices that
must be followed. Treat live and remote-state notes as dated evidence, not as
deployment authority; recheck them before mutating infrastructure or claiming
release acceptance.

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

Latest recorded environment evidence is from 2026-08-12:

- `https://gbfroster.mikuy.my.id` resolves through Cloudflare and serves the
  TanStack Start application, not the archived SvelteKit app.
- The Alchemy-managed Worker is also reachable at
  `https://gbf-account-manager-production.mikhailryu.workers.dev`.
- `/api/health` is healthy and reports a successful D1 query on both production
  URLs.
- The production Worker and custom domain both return the expected anonymous
  redirects and login/health responses. The health response reports production
  D1 binding presence, a successful query, export schema `2.2.0`, and backup
  schema `9`.
- The repository, Drizzle journal, and production `d1_migrations` journal now
  agree through `0012_tidy_timeslip.sql`. The original production migration
  bytes and exact generating commit are not recoverable; Git proves the
  equivalent historical `routine_tasks` cleanup, while production D1 currently
  also has the database-backed `users.role` column and one `admin` role.
- The read-only production Alchemy plan resolves `ProductionDatabase` to noop,
  `TanStackStart` to update, with no administrator secret/config resource. No
  delete, replacement, database recreation, adoption, or bootstrap operation was
  proposed. The update is not a deployment approval.
- Read-only Worker deployment history records the latest production deployment
  deleting the obsolete `ADMIN_USER_ID` secret. The current source now derives
  administrator authorization from `users.role`; the secret must not be recreated.
- The source contains the authenticated SSR/direct-service and Worker-first asset
  fixes from commits `fe2847d` and `d956849`. Recheck the deployed Worker and
  custom domain independently before claiming that the live dashboard and assets
  are healthy; source verification is not deployment verification.
- Authenticated production acceptance remains incomplete unless secure existing
  credentials are available. Anonymous health, routing, and asset probes do not
  substitute for authenticated SSR, logout, deep-link restoration, or roster CRUD
  acceptance.

Do not infer release readiness from `/api/health` alone. Production URL routing,
authenticated SSR, and the primary dashboard must be checked separately.

## 2. Current Tech Stack

- **Framework:** TanStack Start, TanStack Router, React 19, TypeScript.
- **Runtime/tooling:** Bun 1.3.14; Node.js 20.19+ or 22.12+ for the Vite/Wrangler
  toolchain.
- **Cloud:** Cloudflare Workers and D1, managed by Alchemy v2.
- **Database:** SQLite/D1 through Drizzle ORM; `schema.ts` is the schema reference.
- **Build/UI:** Vite 8, Tailwind CSS 4, shadcn/Base UI primitives, semantic theme tokens, TanStack Table v9, and TanStack Form.
- **Agent tooling:** repository-local TanStack CLI 0.70.2 and Intent 0.3.6 with an explicit `@tanstack/*` skill allowlist. CLI is discovery/composition tooling; this existing app must not be scaffolded over.
- **Verification:** Bun unit/integration tests and local Alchemy-backed Playwright browser tests.
- **Wiki sync:** Browser-first GBF Wiki Cargo/MediaWiki image synchronization, with
  a bounded same-origin administrator proxy fallback.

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
- `migrations/` — generated SQL migrations `0000` through `0012` plus Drizzle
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

The repository currently contains thirteen migrations, `0000_initial_schema.sql` through
`0012_tidy_timeslip.sql`. Migration `0006_watery_morlun.sql` is
documented as a ledger reconciliation: its QoL columns were already present in
production, so the repair reconciled migration state rather than blindly replaying
those column additions. `0009_registry_copy_constraints.sql` adds the declared
non-negative copy-table checks while preserving copy rows, grid references, and
foreign-key behavior. `0012_tidy_timeslip.sql` is a replay-safe cumulative
reconciliation: it drops the obsolete `routine_tasks` table if present and defines
the database-backed `users.role` column with its `user`/`admin` default and check
constraint. Git proves that an older migration lineage used the same cleanup; the
original production `0012` SQL bytes, role-column provenance, and generating commit
are unavailable.

The 2026-08-12 read-only verification found production at `0012_tidy_timeslip.sql`,
with no `routine_tasks` table. Repository SQL files, `migrations/meta/_journal.json`,
and production `d1_migrations` have the same ordered `0000`–`0012` names. Staging
historical evidence remains documented separately; current release decisions must
use a fresh stage-specific check. Staging is `gbf-account-db-staging`
(`a7194219-a4cf-40b6-9e26-112c74a255f2`); production is `gbf-account-db`
(`4208d1ff-4b33-43b3-a8e5-900b43ee37cf`). See
[`docs/registry-schema-reconciliation.md`](docs/registry-schema-reconciliation.md)
and [`docs/d1-migration-ledger-compatibility.md`](docs/d1-migration-ledger-compatibility.md)
for the evidence. Treat any future production schema drift as an operational
recovery event; follow the read-only comparison, backup, approval, and verification
steps in [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md).

The committed Drizzle metadata file `migrations/meta/_journal.json` ends at `0012`
and matches the active SQL migration list. Do not hand-edit that generated metadata;
check the migration generator/list output before creating another migration and
resolve any metadata drift deliberately.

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

Administrator authorization is database-backed. `validateSession()` loads the
current `users.role` value from D1, and admin-only surfaces require
`role = 'admin'`. The role is not copied into a session row or cookie and is not
accepted from a client payload. The former `ADMIN_USER_ID` binding was retired;
its absence from production is expected.

## 7. Infrastructure and Deployment — Alchemy v2

`alchemy.run.ts` defines three stages: `local`, `staging`, and `production`.

- `ProductionDatabase` is the production logical resource and uses explicit
  `adopt(true)` for the existing D1 above.
- `StageDatabase` is used for local/staging and maps to stage-specific databases.
- `TanStackStart` is a module-level `Cloudflare.Website.Vite` resource with
  `assets.runWorkerFirst: true`, `DB`, and
  `PUBLIC_SITE_URL` bindings. Static `/assets/*` requests must be delegated to
  `env.ASSETS.fetch(request)` in `app/server.ts` before falling through to the
  TanStack handler.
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

The committed active unit/integration suite has 20 files and the current run reports
108 passing tests, 0 failures, and 797 `expect()` calls:

`admin-role.test.ts`, `api-fetch.test.ts`, `auth-route-security.test.ts`,
`backup-restore.test.ts`, `export-prompt-signature.test.ts`,
`cloud-stage-safety.test.ts`, `ledger-compatibility.test.ts`, `live-export-diff.test.ts`,
`migration-safety.test.ts`, `observability.test.ts`, `p0-services.test.ts`,
`prompt-builder.test.ts`, `registry-schema-parity.test.ts`,
`runtime-identity.test.ts`, `setup-guides.test.ts`, `ssr-data-boundary.test.ts`,
`sync-wiki-cli.test.ts`, `wiki-cargo-fixtures.test.ts`, `wiki-proxy.test.ts`, and
`wiki-sync.test.ts`.

The current Playwright suite has four files: `admin-authorization.playwright.ts`,
`authentication.playwright.ts`, `spike.playwright.ts`, and `ui-roadmap.playwright.ts`. The committed Playwright
configuration runs one worker with `fullyParallel: false` because local shared-D1
contention previously caused false failures. Do not treat a serial pass as proof
that parallel isolation is solved.

Verification on 2026-08-13 for the current uncommitted UI/validation baseline reported:

- `aube ci --frozen-lockfile`: passed with the lockfile regenerated for the current Aube
  workspace overrides; project Wrangler is `4.121.0`.
- `bun run test`: 108 passing tests, 0 failures, 797 `expect()` calls across 20
  files.
- `bun run check`, `bun run lint`, `bun run build`, and the high-severity
  dependency audit passed.
- The isolated `E2E_STAGE=e2e` Alchemy E2E stage reported 37 passed, 0 failed, and 1
  intentionally skipped test. Alchemy emitted a teardown exit-143 warning only
  after the complete passing summary; no processes remained afterward.
- The `E2E_STAGE=local` admin fixture is intentionally unavailable; the complete
  admin suite uses the isolated `e2e` stage and does not point at production.
- A historical two-worker `bun run test:e2e` run reproduced a disposable
  cookie-login failure under shared local-D1 contention; the complete suite passed
  serially. The committed configuration now makes serial execution explicit while
  the underlying isolation issue remains a future test-harness concern.

The recurring-task UI E2E has previously flaked while waiting for the post-response
`aria-pressed` update, then passed on an immediate retry. The tracking note is in
[`MIGRATION_LOG.md`](MIGRATION_LOG.md). Investigate if it recurs. Run the current
commands again after runtime or harness changes; historical counts are not a
substitute for a fresh result from the current checkout.

Live HTTP tests must be explicitly gated and must not write to production D1.
Unit tests use isolated SQLite/Drizzle fixtures. Playwright uses `start-dev.sh` and
the Alchemy `e2e` stage with local workerd/D1 state under `.alchemy/`; it may create
disposable local rows. `bun run test:cloud` is a separate manual real-cloud gate:
it uses a strict unique stage, creates a disposable Worker and D1, verifies health,
migrations through `0012`, routing, and the anonymous admin boundary, then destroys
and independently checks both resources. It is not included in `bun run test` or
`bun run test:e2e`.

The post-TanStack UI baseline keeps the dark runtime theme authoritative, improves
shared control sizing/contrast/focus behavior, and adds durable mobile, tablet, and
desktop browser checkpoints. Application validation uses Zod; the direct Valibot
dependency is retired, while an Alchemy-owned transitive copy may remain in the
lockfile. See [`specs/post-tanstack-ui-modernization.md`](specs/post-tanstack-ui-modernization.md)
and [`specs/validation-standardization.md`](specs/validation-standardization.md).

## 9. Design System and Images

`app/styles/app.css` defines custom semantic `skyfall` and `dark` token themes with layered
midnight surfaces, cool sky-blue primary actions, restrained warm gold emphasis,
and semantic success/warning/error colors. It also defines GBF element utility tokens for Fire, Water, Earth,
Wind, Light, and Dark. The intended UI language is a tactical command deck: dense,
readable, game-aware, and semantic-token driven.

The active runtime theme is temporarily dark-only: SSR emits `data-theme="dark"`,
hydration normalizes persisted values back to dark, and the theme toggle is hidden
while only one runtime theme is available. The retained light/Skyfall CSS is not an
active selectable theme and remains available for a future redesign. Do not
introduce dead theme names or stock theme presets.

The current TanStack Table migrations cover the characters registry and admin
setup-guide inventory through the shared `app/lib/components/data-table.tsx`
renderer. Profile and setup-guide editing use `@tanstack/react-form` with shared
field error/hint composition in `app/lib/components/form-fields.tsx`. Client
validation is UX feedback; API/service validation and D1-backed `users.role`
authorization remain authoritative. Weapons, summons, grids, teams, recurring
tasks, copy editors, sync, backup, login, and registration are intentional
follow-up candidates rather than mechanically migrated surfaces.

Active application schemas use Zod. The direct Valibot dependency is retired;
only tooling-owned transitive Valibot copies may remain in the lockfile. See
`specs/validation-standardization.md` for the boundary and dependency rule.

The post-TanStack UI baseline keeps dark as the only active runtime theme and
tunes shared controls, focus states, table separation, and secondary-text
contrast for tablet-sized work surfaces. See
`specs/post-tanstack-ui-modernization.md` for the intentionally limited
surface-by-surface scope.

Character roster imagery is data-driven. The roster reads `characters.image_url`
first and falls back to `characters.image_file` through the validated GBF Wiki
redirect builder, then falls back to initials if no image is available. The Wiki
sync pipeline populates and preserves `image_url`, `image_file`, and
`image_synced_at` for characters, weapons, and summons. If Cargo returns the
known HTTP 200 MediaWiki exception while selecting `image`, it uses one minimal
Cargo recovery query. Normal queries omit `image`; characters include a bounded
page-title source for `imageinfo`, while weapon and summon rows without an image
candidate make no image request and preserve existing image metadata because
their filenames are ID-based and must not be guessed from display names. Cargo
uses 500-row pages with one-second spacing; imageinfo uses 50-title batches, two
concurrent batches, 250ms spacing, and a 180-day cache. Missing-image diagnostics
are aggregated, and database writes happen only after preview in sequential
250-row authenticated upsert requests. Do not replace this with a guessed
`/assets/characters/${id}.png` convention.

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

Alchemy's `--env-file` selects one dotenv file; it does not merge `.env` and
`.dev.vars`. The supported launcher defaults to `.env` and requires a non-empty
`PUBLIC_SITE_URL` value without printing it. Use a separate
file only by explicitly setting `ALCHEMY_ENV_FILE` and re-checking the selected
stage.

The optional `scripts/sync-wiki.ts` CLI needs an authenticated administrator
session and posts to the local app. The browser `/sync-tool` path remains preferred.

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
- [`docs/registry-schema-reconciliation.md`](docs/registry-schema-reconciliation.md)
  — canonical registry drift, `0009`, and environment snapshots.
- [`docs/d1-migration-ledger-compatibility.md`](docs/d1-migration-ledger-compatibility.md)
  — Alchemy/Wrangler ledger mismatch, repair evidence, and staging execution.

Last updated: 2026-08-13.
