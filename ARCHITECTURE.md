# [ARCHITECTURE.md]
# [Technical design and architectural decisions]
# [Tech Stack: TanStack Start / React 19 / Bun / Cloudflare D1]

# Technical Architecture

This document outlines the architectural design, technical stack, and key engineering decisions made for the GBF Roster Manager.

## 1. System Overview

```text
[ Home-server Bun CLI ] -- GET Cargo --> [ GBF Wiki API ]
          |
          +-- POST one complete snapshot per type --> [ Worker Import API ]
                                                           |
[ Browser Sync Tool ] -- POST one complete snapshot/type --+
                                                           |
                                                           | atomic batch/type
                                                           v
                                                   [ Cloudflare D1 ]
                                                           |
                                                           | SQL query & aggregation
                                                           v
                                              [ Export Service (/api/export/roster) ]
                                                           |
                                                           | aggregated roster JSON
                                                           v
                                                  [ AI Agent ]

[ Browser Sync Tool ] -- GET /api/wiki --> [ Wiki Proxy ] -- fixed upstream --> [ GBF Wiki API ]
```

## 2. Technology Stack

- **Frontend/Backend**: TanStack Start with React 19 and TanStack Router.
- **Core Library**: React 19 with TanStack Start SSR loaders and route handlers.
- **Runtime**: Bun (Package manager and script runner).
- **Database**: Cloudflare D1 (SQLite).
- **ORM**: Drizzle ORM.
- **Styling**: Tailwind CSS 4.x with DaisyUI 5.x.
- **Verification**: Bun for unit/fixture integration, Playwright for local browser E2E, and opt-in `@alchemy.run/test/Bun` for disposable real-cloud lifecycle checks.
- **Local persistence**: Alchemy local/e2e stages persist under `.alchemy/`; `wrangler-state/` is retained only for direct Wrangler compatibility workflows.

### 2.1 Testing and Deployment layers

1. Bun unit/domain tests.
2. Bun SQLite/Drizzle fixture integration.
3. Playwright browser E2E through `alchemy dev --stage e2e`, local workerd, and local D1.
4. Ephemeral PR preview environments (`pr-<number>`) deployed with isolated `StageDatabase` and Cloudflare Worker.
5. Explicit `bun run test:cloud` real-cloud integration using a unique ephemeral Worker and D1 managed by `@alchemy.run/test/Bun`.
6. Read-only anonymous production smoke checks.
7. Manual, approval-gated authenticated production acceptance via GitHub Environment `production`.

The cloud suite and PR preview environments supplement rather than replace Bun or Playwright. Their job is to prove the real Cloudflare resource graph, bindings, D1 migrations, HTTP runtime, and safe destroy lifecycle. Production D1 is structurally excluded by stage classification and resource-name assertions. See [`docs/CI_CD.md`](docs/CI_CD.md).

## 3. Key Architectural Decisions

### 3.1 Home-server Wiki Ingestion and Browser Preview
The Phase 1 ingestion path is a Bun 1.5.0 CLI on the home server. It fetches public GBF Wiki Cargo data from that host, transforms one registry type, and submits one complete snapshot to the existing Worker API. It has no D1 credentials or inbound listener. The browser Sync Tool remains available during staging qualification; it fetches Cargo data in the administrator's browser and uses the same import API. Its same-origin `/api/wiki` compatibility proxy remains bounded and always targets the fixed GBF Wiki API origin.

The browser and home-server CLI submit one complete snapshot to these REST endpoints:

- `POST /api/sync/import/characters`
- `POST /api/sync/import/weapons`
- `POST /api/sync/import/summons`

The `/sync-tool` page and `/api/wiki` proxy require an administrator session. The three import endpoints accept either that existing session or a dedicated bearer secret scoped only to registry import POST requests. The bearer secret grants no user session or access to other routes, requires HTTPS except on loopback, and is not exposed through CORS. The browser caller uses the administrator session; the home-server CLI uses the bearer secret.

The API enforces a 2 MiB body cap, a 3,000-row cap, and strict type-specific schemas before writes. It prepares SQL chunks and sends them through one atomic D1 batch for the full registry type. Canonical registry upserts preserve ownership, notes, copy state, grids, and other user data; rows missing from Cargo are never deleted. The CLI retries only bounded transient network and HTTP failures and stops on Wiki challenges or access denials.

#### 3.1.1 Image Caching and Bounded MediaWiki Resolution
To optimize synchronizations and prevent unnecessary MediaWiki API lookup requests:
- **Client Caching**: The browser client fetches existing database records to check if their image details are fresh (stored image filename matches Cargo candidate, valid image URL exists, and `image_synced_at` is under 180 days old). For fresh entries, lookups are skipped and the client omits image fields from the import payload.
- **Server Upsert Preservation**: When the server imports registry rows, it uses SQL `coalesce` to preserve the existing cached image properties of omitted fields.
- **MediaWiki lookup pipeline**: For uncached or expired rows, the browser client resolves image URL metadata directly using a rate-limited and circuit-broken MediaWiki pipeline:
  - **Batching**: Filename requests are batched in groups of up to 50 items.
  - **Concurrency**: Parallel lookups are throttled to a maximum concurrency of 3.
  - **Exponential Backoff**: Transient network and HTTP 429 errors are retried up to 3 times.
  - **Circuit Breaker**: Halts remaining fetches for the registry type after 5 consecutive batch failures to prevent API abuse.
  - **URL Verification**: Validates redirect URLs to ensure they strictly begin with `https://gbf.wiki/Special:Redirect/file/` with a valid hostname and no credentials.

### 3.2 Shared Import Utilities

The import route authenticates before reading the request body, applies the bounded JSON parser and type-specific schema, then calls `importRegistryRows()` in `app/lib/services/sync.ts`. The service returns the existing success payload shape and logs failures at the route boundary without including request data.

### 3.3 Batch Insertion & D1 Constraints

The service groups Drizzle `onConflictDoUpdate` statements in ten-row SQL chunks, then submits every chunk for that registry type through one atomic D1 batch. The Bun SQLite test adapter uses one transaction. A failure rolls back the full registry snapshot. Canonical-name conflict targets make repeated imports idempotent without fetching the whole registry first.

### 3.4 Canonical Registry Identity

`characters.name` is the canonical, variant-aware identity for character registry rows. The raw GBF Wiki name is no longer used on its own. Variant names such as `Alexiel (Grand)` and `Alexiel (Summer)` are preserved as separate rows.

For re-syncs:

- per-user character ownership and notes in `character_ownership` are preserved
- weapon and summon copy tables are never touched by registry refreshes
- only registry metadata such as name, element, and version/series are updated

### 3.5 SQLite Timestamp Strategy

Timestamps are stored as raw `integer` values in milliseconds to ensure compatibility with serverless environments and Drizzle's performance requirements in D1.

### 3.6 AI-Ready Export

The application focuses on being a compact source of truth for downstream agents. `/api/export/roster` is optimized for AI consumption:

- default export keeps the full character registry with merged per-user `is_owned` state
- default export keeps weapons and summons owned-only
- `?include_unowned=true` returns the full weapon/summon registry
- registry timestamps are intentionally omitted from exported objects
- `summary.payload_stats` provides export size and count guidance
- teams expose `is_complete`, `missing_setup`, structured `mc`, and explicit character positions
- grid slots can expose exact inventory copy bindings plus structured Opus/Draconic key fields
- team character slots expose tactical role tags for Evoker sacrifice and swap setups

All user-owned export queries are scoped by the authenticated user resolved from the request session or identified via `publicSlug` matching (when public export is enabled) in the `/share/[slug]` route. Export schema version `2.2.0` renames misleading progression fields while retaining deprecated aliases for compatibility; profile, copy state, grids, teams, recurring tasks, and progression arrays are isolated per user.

### 3.6.1 Multi-Tenant Data Isolation

The public release data model treats `users.id` as the owner key for account state. User-owned root tables carry `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`; deleting a user cascades their account data.

Shared registry tables are global and do not carry `user_id`:

- `characters`
- `weapons`
- `summons`
- `recurring_task_templates`

User-owned root tables include account profile, Unite & Fight, weapon/summon copies, grids, teams, recurring task statuses/customizations, Eternals, Evokers, Sandbox zones, and Proud quests. `account_profile` and `unite_and_fight` are keyed directly by `user_id` instead of the old singleton `id = 1` pattern. Tables such as `grid_weapons`, `grid_summons`, and `team_characters` inherit isolation through their parent grid/team and must be queried through that parent scope.

### 3.6.2 Readiness Validation

The readiness engine checks whether grid slot copy bindings still match owned inventory copy state. It also surfaces high-level Magna/Omega versus Primal aura mismatches when a grid's basic/extra weapon pool is dominated by one boost series but the main summon is the opposite series.

### 3.6.3 Conservative Omen Simulation

The Track 1 omen simulator is preserved in the archived source where applicable. Active TanStack modules live under `app/lib/`. It uses curated raid profiles and deterministic roster/export diagnostics only. It must not invent weapon coefficients, summon aura values, base attack values, HP totals, or damage caps from names or series labels. When current schema data cannot prove a damage or survival threshold, the simulator returns a conditional/unprovable result instead of a numeric pass.

Siete HL is modeled as a Wind raid for Fire attackers with a universal 77,777,777 damage omen cancel and a 10% Carro Magnifico survival check for 77,777 plain damage to all allies.

### 3.6.4 Material & Farming Planner

The Track 2 farming planner is preserved in the archived source where applicable. It is a client-side calculation engine: it reads weapon copy state already loaded by roster/grid views, compares it against a curated recipe catalog, and cross-references linked material drops against recurring task slugs. It does not add tables or persist generated plans.

Recipe entries must be exact enough to verify against source pages. Unsupported upgrade spans return explicit unsupported-step messages instead of fabricated material totals. The initial catalog covers verified Dark Opus 5★, Dark Opus Stage 5 transcendence, Sette di Spade 4★, and Omega Rebirth 4★ material steps.

### 3.6.5 Large-Account D1 Query Batching

Cloudflare D1 (SQLite) enforces a maximum parameter limit on prepared statements. When accounts contain hundreds of owned weapons, summons, or character progression records, performing `WHERE id IN (...)` queries with unbounded parameter lists causes statement preparation failures.

To ensure safety at scale:
- `app/lib/services/readiness-service.ts` and `app/routes/api/export/roster.ts` batch queries in fixed chunks (`BATCH_SIZE = 100`).
- Results are aggregated into unified lookup maps before assembling readiness assessments and export payloads.
- Validated with large-account stress tests in `tests/d1-batching.test.ts`.

### 3.6.6 Highlander Slot Evaluation Boundaries

Highlander duplicate weapon evaluation is opt-in and calculated in real-time by `app/lib/services/highlander.ts`:
- **Evaluated slots**: Basic weapon slots (slots 1–9) and Extra weapon slots (slots 10–12).
- **Excluded slot**: Mainhand weapon slot (slot 0). A grid containing duplicate weapons between the Mainhand and a basic/extra slot remains valid under Granblue Fantasy game mechanics.

### 3.7 Consolidated Task Tracking

To reduce architectural complexity, the legacy `routine` system has been retired in favor of the **Recurring Tasks** system. This system is period-aware (Daily/Weekly/Monthly) and optimized for both UI tracking and AI agent consumption.

The default daily set includes modern high-rank chores for Magna II Pro skips, Revans progression hosts, and Replicard Sandbox AAP/luster farming.

### 3.7.1 Backup Reset & Test Seed Utilities

The backup area includes explicit-confirmation admin flows for clearing current-user copy-state data and seeding a deterministic Wind Omega simulator fixture. These flows live behind `POST /api/backup/reset` and preserve canonical character, weapon, summon, and recurring task template registries. Clear operations delete only the authenticated user's copy state, grids, teams, task completion/customization rows, and reset their profile/progression flags. Seed operations run the same scoped clear first, then insert the Wind Omega test grid, team, owned character flags, copy rows, and summon copy used for local simulator QA.

Database backup export/import is also per-user. Backup payloads use `backup_type: "mikhagbf_user_backup"`, include `meta.user_id`, exclude shared registry tables, and reject imports whose backup user metadata does not match the authenticated user.

### 3.8 Design System & Modernized UI Architecture

The interface uses a modern-minimal tactical command deck design system built with shadcn / Base UI primitives, Tailwind CSS 4.x, and semantic CSS variables (see `DESIGN.md`):

- **Semantic Tokens**: The UI uses semantic tokens (`background`, `foreground`, `card`, `muted`, `border`, `input`, `primary`, `destructive`). The active runtime theme is dark-only (`data-theme="dark"`).
- **Surface Modernization**: Weapons, Summons, Grids, Teams, Recurring Tasks, Wiki Sync, Backup/Restore, Export/Readiness, and Auth pages use server-rendered data loaders and responsive Base UI components.
- **Protected Logic**: Styling changes are strictly decoupled from inventory mutation logic and API service boundaries.

### 3.9 Security and Rate Limiting

To prepare the application for public release, a robust, decentralized security and performance architecture was implemented:

- **Deterministic Login Lookup**: Login computes a SHA-256 `token_lookup` from the submitted token and queries the indexed `users.token_lookup` column before bcrypt-verifying `token_hash` and `pin_hash`. Legacy users with a null lookup can still authenticate through the old fallback path, which backfills `token_lookup` after successful token and PIN verification.
- **D1-Backed Rate Limiting**: Both `/api/auth/login` and `/share/[slug]` utilize a D1 database-backed rate limiter keyed by client IP addresses from Cloudflare request headers. Login attempts are restricted to 10 failures per 15 minutes, while public share links are rate-limited to 10 requests per minute to prevent scrapers.
- **Expired Session and Counter Handling**: An expired session is deleted when that
  session is validated or its user creates another session. A rate-limit window
  resets only when its key is reused; the global cleanup helper has no runtime
  caller or schedule, so abandoned keys can persist.
- **Isolate Performance Optimization**: The `bcryptjs` cost factor was reduced from 10 to 8 to avoid Cloudflare Workers CPU limit timeout errors on the free/paid isolate tiers, ensuring login processing times remain under ~60ms while retaining robust PIN cryptosecurity.

### 3.10 Production Schema Reconciliation

If a remote D1 database drifts from the repo schema, treat it as an operational recovery event rather than a routine migration:

- Capture a read-only schema dump from the remote database before changing anything.
- Compare the remote `sqlite_master` schema and `d1_migrations` journal against `schema.ts`, `migrations/`, and `migrations/meta/_journal.json`.
- Prefer additive repairs for live data; only rebuild empty user-owned tables when a production outage has already proven they contain no rows.
- After the repair, validate the migration path on a fresh local D1 state with `bun run db:migrate:local`, then run the standard check/build/test suite before the next deploy.
- Keep legacy registry columns when dropping them would require a destructive rebuild of populated shared tables; defer that cleanup to a separate, deliberate migration.

### 3.11 Public pSEO Resources Hub

The `/gbf` route hosts a public, unauthenticated SEO-optimized planning resource library. Pages include `/gbf/roster-planner`, `/gbf/weapon-grid-planner`, `/gbf/team-planner`, `/gbf/ai-roster-analysis-export`, `/gbf/daily-weekly-checklist`, `/gbf/unite-and-fight-planner`, `/gbf/account-progression-tracker`, `/gbf/grid-notes-template`, and `/gbf/team-notes-template`. These pages are static or near-static and do not require authentication. A sitemap route supports search engine discoverability.

### 3.11.1 Admin-Authored Setup Guides & SSR Data Boundary

The `/setups` route hosts public, admin-authored GBF setup guides backed by the D1 `setup_guides` table (migration `0008`):
- **Public Reading**: `/setups` and `/setups/$slug` use dedicated server functions in `app/lib/ssr-loader.functions.ts` (`publishedOnly: true`) that render directly on the server without client credentials.
- **Admin Management**: `/setups/manage` is protected by database-backed `users.role = 'admin'` authorization and uses `loadSetupManagePageDataForAuthenticatedUser` server functions directly invoking the service layer.
- **Public Safety**: Setup guide content is manually authored public notes; it never exposes private user roster data, private tokens, or session IDs.

### 3.12 Prompt Builder Module

AI system prompt assembly is handled by `app/lib/prompt-builder.ts`, a pure TypeScript module that produces structured system prompts for external AI analysis. It is unit-tested in `tests/prompt-builder.test.ts`.

**Architecture note — client-side prompt modes are not export contract changes.**
`/api/export/roster` remains the canonical server-side export contract. The Export page applies client-side reductions to the fetched payload to produce AI prompts at four detail levels:

| Mode | Description |
|---|---|
| Full detail | No reduction — preserves the full export payload |
| Compact | Omits low-value fields to reduce prompt token count |
| Fast names only | Names/elements only; omits readiness and copy data |
| Characters only | Character roster only; omits grids, teams, and tasks |

Compact, Fast names only, and Characters only modes are prompt UX conveniences. They do **not** change the `/api/export/roster` response shape. Full detail mode preserves existing export behavior.

**Full Auto coverage is prompt-level state.**
The Export page distinguishes export scope from Full Auto team coverage. `scope=full`, `scope=element`, and related query parameters still control the `/api/export/roster` payload. The client-side prompt builder controls whether `build-fa-team` asks for one element or one combined all-element recommendation. All-element Full Auto generation uses at most one replacement full-account export request when the currently loaded JSON is too narrow, then displays and downloads prompts from that same loaded payload.

**No private prompt persistence.** Generated prompts may contain private roster and account state. They are assembled client-side for user-initiated actions (copy/download) and are never stored, cached, or logged server-side.

Feature development follows a spec-driven workflow: new features are specced under `specs/` and confirmed before implementation. `specs/README.md` documents the workflow. Agent sub-skills are in `skills/`.

### 3.12.1 TanStack UI integration

The application uses TanStack Table v9 as a typed, headless state engine for the characters registry and admin setup-guide inventory. Shared rendering lives in `app/lib/components/data-table.tsx`; each route owns its typed columns, filters, sorting, row actions, and responsive presentation. The current loader still fetches the bounded character dataset from the existing API, so Table does not replace server-side data ownership or introduce client pagination over an unbounded registry.

Non-trivial profile and setup-guide editing use `@tanstack/react-form`. Shared field feedback lives in `app/lib/components/form-fields.tsx`. Client validators are UX guidance only: route APIs, service validation, authenticated session resolution, and D1-backed `users.role` authorization remain authoritative. The Start-specific Form adapter is deliberately not installed because these routes preserve the existing HTTP API boundary rather than using Start server functions.

TanStack CLI is repository-local discovery/composition tooling only. This existing application was not scaffolded or replaced; future agents must review any add-on in a disposable copy before applying it. TanStack Intent is configured as consumer guidance with an `@tanstack/*` allowlist. Installed React Table/Start skills are loaded selectively, while React Form uses its installed declarations and official documentation because the package currently exposes no Intent skill.

The active runtime theme is dark-only during the current design cycle. `app/styles/app.css` retains the light/Skyfall definitions for a future redesign, but SSR emits `data-theme="dark"`, hydration enforces dark, and no theme toggle is exposed.

The post-TanStack UI baseline keeps the headless table and form layers thin and
uses the existing semantic tokens and Base UI/DaisyUI primitives. Shared table
rows, labels, focus states, and touch targets are tuned for tablet-sized work
surfaces without changing API, schema, or authorization behavior. Readiness
copy, export output, grid-slot controls, and roster filters use readable
secondary text and explicit action states; simple static tables remain plain
semantic markup.

### 3.13 TanStack Start and Alchemy boundary

The promoted repository root is the active TanStack Start application; the former
`spike-tanstack-alchemy/` directory was moved to the root and no longer exists.
TanStack server route handlers use the same Drizzle schema and D1 binding as the
archived SvelteKit app. Authentication is resolved from the request session cookie
before user-owned queries; public export resolves only an enabled `publicSlug`.
The root route enforces this boundary before private loaders run: anonymous `/` and
private deep links redirect to `/landing` with a validated same-origin `next` path.
The `/api/auth/session` endpoint is private and non-cacheable, while every private
API independently returns `401` without a valid session. Admin APIs distinguish an
authenticated non-admin (`403`) from an anonymous request (`401`).
`app/env.ts` proxies `cloudflare:workers` for dev-server compatibility, and route
loaders use `app/lib/api-fetch.ts` to resolve server-relative URLs against the
current request. Wrangler local preview runs the built Worker entry with
`dist/client` assets and the repository migrations directory. Alchemy's production
`ProductionDatabase` is explicitly adopted and binds the existing D1 resource;
local/staging use `StageDatabase`.

Alchemy resource logical names are part of deployment state identity. A plan must be
reviewed after any resource refactor, with zero unexplained deletes. Production
deployment and custom-domain routing are separate gates.

The P1 inventory/grid surfaces follow the same boundary: canonical weapon and summon registry rows are separate from user-owned copies, and grid slots are always reached through a user-scoped parent grid. Grid writes validate copy ownership and matching stars/transcendence; Highlander evaluation reuses the pure evaluator and considers only basic/extra slots, while grid deletion explicitly enforces the team-link restriction.

## 4. Current Verified Baseline

As of the latest sync and onboarding milestone (v0.3.0):

- **Modernized UI**: 100% of pages migrated to theme-aware tokens.
- Characters: 656 registry rows
- Weapons: 2,087 unique registry rows
- Summons: 314 unique registry rows
- Default AI export size: ~90 KB (historical estimate; varies with roster size and `format` option)
- Full registry export size: ~415 KB (historical estimate; `format=compact` reduces grid payload size)
- Default export filters unowned weapons and summons
- `?include_unowned=true` includes the full weapon/summon registry
- Registry imports use SQL-level upsert
- User/copy data is preserved during re-sync

---
*Last Updated: 2026-08-14*
