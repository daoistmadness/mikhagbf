# [ARCHITECTURE.md]
# [Technical design and architectural decisions]
# [Tech Stack: TanStack Start / React 19 / Bun / Cloudflare D1]

# Technical Architecture

This document outlines the architectural design, technical stack, and key engineering decisions made for the GBF Roster Manager.

## 1. System Overview

```text
[ GBF Wiki (Cargo API) ]
          |
          | (1) Fetch via same-origin proxy
          v
[ Browser Sync Tool (SvelteKit Page) ]
          |
          | (1a) GET /api/wiki
          v
[ SvelteKit Wiki Proxy Route ]
          |
          | (2) POST Raw JSON Chunks
          v
[ SvelteKit API Endpoints (+server.ts) ]
          |
          | (3) Drizzle ORM Mapping & Batch Upsert
          v
[ Cloudflare D1 (SQLite) ]
          |
          | (4) SQL Query & Aggregation
          v
[ Export Service (/api/export/roster) ]
          |
          | (5) Aggregated JSON (Teams + Grids + Roster)
          v
[ AI Agent (Gemini / Claude) ]
```

## 2. Technology Stack

- **Frontend/Backend**: SvelteKit (Cloudflare Pages adapter).
- **Core Library**: Svelte 5 (Runes-based state management).
- **Runtime**: Bun (Package manager and script runner).
- **Database**: Cloudflare D1 (SQLite).
- **ORM**: Drizzle ORM.
- **Styling**: Tailwind CSS 4.x with DaisyUI 5.x.
- **Verification**: Playwright for E2E and UI regression checks.
- **Local persistence**: Deterministic Wrangler/D1 state at `./wrangler-state`.

## 3. Key Architectural Decisions

### 3.1 Browser-First Wiki Synchronization and Gating
The Sync Tool fetches GBF Wiki Cargo data in the administrator's browser first, then falls back to a same-origin compatibility proxy (`/api/wiki`) when direct browser CORS or a wiki challenge blocks the request. The proxy always targets the fixed GBF Wiki API origin, uses an allowlist for the supported queries, and is not a server-side or scheduled scraper.

The browser posts raw Cargo rows to the following REST endpoints:

- `POST /api/sync/import/characters`
- `POST /api/sync/import/weapons`
- `POST /api/sync/import/summons`

These endpoints, along with the `/sync-tool` page route and `/api/wiki` proxy, are protected by a single-admin gate. Access is granted only if the authenticated user's ID matches the `ADMIN_USER_ID` environment variable retrieved from the Cloudflare platform context (`platform.env`). If this variable is unconfigured, all sync requests are rejected with a `403 Forbidden` response.

The Cargo transport is bounded: it limits page size and offset, retries only transient HTTP failures with a timeout and capped backoff, reads the response as text before parsing JSON, and reports short diagnostics for HTML challenges or malformed responses. Import remains explicit after a local preview, and missing Cargo rows are never deleted automatically.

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

All registry import endpoints use shared server helpers for chunking, timing, success payloads, failure payloads, and sample-name extraction. The helpers live under `app/lib/services/sync.ts`.

### 3.3 Batch Insertion & D1 Constraints

Imports are chunked conservatively and written through Drizzle SQL-level `onConflictDoUpdate` upserts. The unique conflict target is the canonical registry name for each table, which keeps re-syncs idempotent without fetching the whole registry first.

### 3.4 Canonical Registry Identity

`characters.name` is the canonical, variant-aware identity for character registry rows. The raw GBF Wiki name is no longer used on its own. Variant names such as `Alexiel (Grand)` and `Alexiel (Summer)` are preserved as separate rows.

For re-syncs:

- character `is_owned` and `notes` are preserved
- weapon and summon copy tables are never touched by registry refreshes
- only registry metadata such as name, element, and version/series are updated

### 3.5 SQLite Timestamp Strategy

Timestamps are stored as raw `integer` values in milliseconds to ensure compatibility with serverless environments and Drizzle's performance requirements in D1.

### 3.6 AI-Ready Export

The application focuses on being a compact source of truth for downstream agents. `/api/export/roster` is optimized for AI consumption:

- default export keeps characters full registry with `is_owned`
- default export keeps weapons and summons owned-only
- `?include_unowned=true` returns the full weapon/summon registry
- registry timestamps are intentionally omitted from exported objects
- `summary.payload_stats` provides export size and count guidance
- teams expose `is_complete`, `missing_setup`, structured `mc`, and explicit character positions
- grid slots can expose exact inventory copy bindings plus structured Opus/Draconic key fields
- team character slots expose tactical role tags for Evoker sacrifice and swap setups

All user-owned export queries are scoped by the authenticated `event.locals.user.id` or identified via `publicSlug` matching (when public export is enabled) in the `/share/[slug]` route. Export schema version `2.2.0` renames misleading progression fields while retaining deprecated aliases for compatibility; profile, copy state, grids, teams, recurring tasks, and progression arrays are isolated per user.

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

The Track 1 omen simulator lives under `src/lib/raid-db.ts`, `src/lib/grid-diagnostics.ts`, and `src/lib/omen-simulator.ts`. It uses curated raid profiles and deterministic roster/export diagnostics only. It must not invent weapon coefficients, summon aura values, base attack values, HP totals, or damage caps from names or series labels. When current schema data cannot prove a damage or survival threshold, the simulator returns a conditional/unprovable result instead of a numeric pass.

Siete HL is modeled as a Wind raid for Fire attackers with a universal 77,777,777 damage omen cancel and a 10% Carro Magnifico survival check for 77,777 plain damage to all allies.

### 3.6.4 Material & Farming Planner

The Track 2 farming planner lives under `src/lib/material-db.ts` and `src/lib/farming-planner.ts`. It is a client-side calculation engine: it reads weapon copy state already loaded by roster/grid views, compares it against a curated recipe catalog, and cross-references linked material drops against recurring task slugs. It does not add tables or persist generated plans.

Recipe entries must be exact enough to verify against source pages. Unsupported upgrade spans return explicit unsupported-step messages instead of fabricated material totals. The initial catalog covers verified Dark Opus 5★, Dark Opus Stage 5 transcendence, Sette di Spade 4★, and Omega Rebirth 4★ material steps.

### 3.7 Consolidated Task Tracking

To reduce architectural complexity, the legacy `routine` system has been retired in favor of the **Recurring Tasks** system. This system is period-aware (Daily/Weekly/Monthly) and optimized for both UI tracking and AI agent consumption.

The default daily set includes modern high-rank chores for Magna II Pro skips, Revans progression hosts, and Replicard Sandbox AAP/luster farming.

### 3.7.1 Backup Reset & Test Seed Utilities

The backup area includes explicit-confirmation admin flows for clearing current-user copy-state data and seeding a deterministic Wind Omega simulator fixture. These flows live behind `POST /api/backup/reset` and preserve canonical character, weapon, summon, and recurring task template registries. Clear operations delete only the authenticated user's copy state, grids, teams, task completion/customization rows, and reset their profile/progression flags. Seed operations run the same scoped clear first, then insert the Wind Omega test grid, team, owned character flags, copy rows, and summon copy used for local simulator QA.

Database backup export/import is also per-user. Backup payloads use `backup_type: "mikhagbf_user_backup"`, include `meta.user_id`, exclude shared registry tables, and reject imports whose backup user metadata does not match the authenticated user.

### 3.8 DaisyUI Modernization & Design System

In v0.2.0, the application underwent a complete visual modernization. All hardcoded Slate/Blue Tailwind classes were replaced with DaisyUI theme-aware tokens.

- **Semantic Tokens**: The UI uses `base-100` (backgrounds), `base-content` (text), and `primary`/`error`/`success` (actions) to ensure full compatibility with dark mode (`night` theme).
- **Component Consistency**: Tables, Buttons, Badges, and Form inputs follow DaisyUI semantic patterns across all pages (Characters, Summons, Weapons, Teams, Grids).
- **Protected Logic**: Styling changes were strictly decoupled from inventory mutation logic (Awakening, Copy management) and infinite-scroll sentinels.

### 3.9 Security and Rate Limiting

To prepare the application for public release, a robust, decentralized security and performance architecture was implemented:

- **Deterministic Login Lookup**: Login computes a SHA-256 `token_lookup` from the submitted token and queries the indexed `users.token_lookup` column before bcrypt-verifying `token_hash` and `pin_hash`. Legacy users with a null lookup can still authenticate through the old fallback path, which backfills `token_lookup` after successful token and PIN verification.
- **D1-Backed Rate Limiting**: Both `/api/auth/login` and `/share/[slug]` utilize a D1 database-backed rate limiter keyed by client IP addresses (sourced from SvelteKit's `getClientAddress()`). Login attempts are restricted to 10 failures per 15 minutes, while public share links are rate-limited to 10 requests per minute to prevent scrapers.
- **Lazy Session & Counter Cleanup**: Instead of setting up active, external cron scheduling (which adds infrastructure complexity), expired session records and rate limit counters are lazily pruned during session creation.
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

### 3.11.1 Admin-authored Setup Guides

The `/setups` route hosts public, admin-authored GBF setup guides outside the `/gbf` pSEO hub. Guide content is file-based in `src/lib/content/setup-guides.ts` and bundled at build time for Cloudflare Pages compatibility. Only guides with `published: true` are listed, routed, or included in the sitemap. Setup guide content and optional structured setup payloads are manually authored public notes; they do not call `/api/export/roster`, read private user data, or modify `/share/[slug]`. The content architecture is file/registry-backed by design for simplicity in v1, and may transition to a D1-backed table only if content volume scales significantly or admin editing requirements justify the schema/API complexity.

### 3.12 Prompt Builder Module

AI system prompt assembly is handled by `src/lib/prompt-builder.ts`, a pure TypeScript module (no Svelte imports) that produces structured system prompts for external AI advisors. It supports four intents (`build-fa-team`, `review-grid`, `account-audit`, `next-upgrades`), five provider targets (`openai`, `gemini`, `claude`, `grok`, `universal`), and options for `promptOptimized` and `includeUnownedCharacters` modes. The module is unit-tested in `tests/prompt-builder.test.ts`.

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

### 3.13 TanStack Start migration boundary

The isolated `spike-tanstack-alchemy/` target uses TanStack Start server route handlers backed by the same Drizzle schema and D1 binding. Its P0 services preserve the SvelteKit contracts for registration seeding, D1 health checks, login/public-share rate limiting, schema-v9 backup operations, and export schema 2.2.0. Authentication is resolved from the request session cookie before user-owned queries; public export resolves only an enabled `publicSlug`. Wrangler local preview runs the built Worker entry with `dist/client` assets and the repository migrations directory. Export aggregation reads registry rows and user-owned copy rows separately before combining them, avoiding D1 duplicate-column join collisions while preserving the external JSON shape.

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
*Last Updated: 2026-06-14*
