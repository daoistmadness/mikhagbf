# Mikhagbf Roster Manager Project Context

This is the default onboarding/context pack for future AI coding agents. Read this first, then inspect the relevant source files before editing.

## Starting a Session

Before making any changes, run the following prompt to gather full project context:

> Before we begin any work on mikhagbf-roster-manager, gather and share the following
> context with me. Do not start editing anything yet.
>
> 1. Read and output the full contents of `PROJECT_CONTEXT.md` and `SKILL.md`.
> 2. Read and output the Drizzle schema file (likely `schema.ts`). If multiple schema
>    files exist, list all paths and output each one.
> 3. Read and output `.env.example`, or list env vars from `wrangler.toml` if no
>    example file exists.
> 4. Output only the scripts block from `package.json`.
> 5. Search for a seed or DB init script. Output path and contents if found, otherwise
>    say explicitly: "No seed script found."
> 6. Output `ARCHITECTURE.md` if it exists, otherwise say so.
> 7. Stop and wait for instructions. Do not propose changes, open other files, or run
>    any commands.

Once context is confirmed, proceed with the task.

### Follow-up session (already contextual)

If you are continuing work in an already-established session and already have
`PROJECT_CONTEXT.md`, `SKILL.md`, and `schema.ts` in context, use this lighter prompt instead:

> I'm continuing work on mikhagbf. Before we proceed:
> 1. Confirm you have PROJECT_CONTEXT.md, SKILL.md, and schema.ts in context.
> 2. Summarize the task I'm about to describe in one sentence.
> 3. Classify it using the Task Classification in AGENTS.md and name the skill to load.
> 4. Stop and wait for instructions.

## Project Summary

Mikhagbf Roster Manager is a SvelteKit app for managing Granblue Fantasy account state: rosters, weapons, summons, grids, teams, recurring tasks, database backups, and AI-ready roster exports.

The product model is a structured database and exporter for external AI analysis. It is not an in-app AI chatbot. External agents consume exported JSON from `/api/export/roster` or the Export page.

## Tech Stack

- SvelteKit / Svelte 5
- Bun 1.3.14
- Node.js 20.19+ or 22.12+ (Required for Vite 8.0.16/Wrangler tooling)
- Cloudflare Pages
- Cloudflare D1 / SQLite
- Drizzle ORM
- Tailwind CSS 4.x
- DaisyUI 5.x
- Playwright
- Bun test runner
- Vite 8.0.16

## Agent Tooling (added 2026-06-04)
- `SKILL.md` — prepended with stack header and skill loading order; existing execution skills preserved
- `skills/SKILL_TEMPLATE.md` — template for future skill generation
- `skills/drizzle-d1.md` — Drizzle ORM, D1 migrations, userId scoping
- `skills/api-conventions.md` — apiOk/apiError, ErrorCode, parseJsonBody
- `skills/auth-session.md` — token+PIN flow, bcrypt, session lifecycle
- `skills/backup-export.md` — backup v7, export builders, public share
- `skills/local-tooling.md` — optional local dev, Portless, agent-browser, and browser-state guidance
- `skills/dependency-maintenance.md` — Bun package updates, lockfile review, and audit triage guidance
- `specs/` — spec-driven workflow directory (see specs/README.md)
- Cloudflare platform skills may be available through local `.agents/skills/` or an installed plugin, but those generated/imported artifacts are not committed project source.

## Data Model Summary

Core entities and relationships at a glance. Do not infer schema details beyond what is listed here - inspect `schema.ts` for authoritative column definitions.

User-owned account state is scoped by `user_id` and must always be queried with the authenticated `event.locals.user.id`. Shared registry tables remain global. Tables that hang directly off a scoped parent, such as `grid_weapons`, `grid_summons`, and `team_characters`, inherit isolation through their parent FK and should be accessed through the parent grid/team.

### Registry tables (populated via Wiki sync)

- **Characters** - canonical registry row per variant name (`name` unique). Columns: `element`, `version`, `wiki_details`, `image_file`, `image_url`, `image_synced_at`. Ownership and notes are stored per-user in `character_ownership`.
- **Weapons** - `name` unique. Columns: `element`, `type`, `series`, `is_highlander_eligible`, `image_file`, `image_url`, `image_synced_at`.
- **Summons** - `name` unique. Columns: `element`, `series`, `image_file`, `image_url`, `image_synced_at`.

### Auth tables

- **Users** - `token_hash` (bcrypt), `pin_hash` (bcrypt), `pin_set` bool, `public_slug`, `public_export`. No email or username stored.
- **Sessions** - UUID session rows with `user_id`, `expires_at`. 30-day TTL with sliding refresh after 24h. Expired sessions are lazily pruned on every new session creation for the same user.
- **RateLimitCounters** - IP-keyed counters with `attempts` and `window_start` for login and share rate limiting. Expired counters are lazily deleted on each rate limit check.

### Copy tables (user-managed, never overwritten by sync)

- **CharacterOwnership** - per-user join table for `(user_id, character_id)` pairs. Tracks `is_owned`, `notes`. Cascades on user and character delete.
- **WeaponCopies** - user-owned rows unique per `(user_id, weapon_id, stars)`. Tracks `quantity`, `awakening_type`, `awakening_level`, `transcendence_level`, `notes`. Cascades on user delete and weapon delete.
- **SummonCopies** - user-owned rows unique per `(user_id, summon_id, stars)`. Tracks `quantity`, `transcendence_level`, `notes`. Cascades on user delete and summon delete.

### Grid tables

- **Grids** - user-owned rows with `name`, `element`, `category`, `highlander_enabled`, `highlander_reason`.
- **GridWeapons** - slot types: `mainhand` (index 0 only), `basic` (0-8), `extra` (0-2). Unique per `(grid_id, slot_type, slot_index)`. FK to weapon is RESTRICT (weapon cannot be deleted while in use in a grid). Optional `weapon_copy_id` binds a slot to an exact owned copy and is SET NULL if the copy is removed. Stores nullable `augmentation` text for backward compatibility plus structured `key_skill_2` and `key_skill_3` fields for Opus/Draconic/Ultima keys.
- **GridSummons** - slot types: `main` (index 0), `friend` (index 0), `sub` (0-3), `sub_aura` (0-1). FK to summon is RESTRICT. Optional `summon_copy_id` binds a slot to an exact owned copy and is SET NULL if the copy is removed.

### Team tables

- **Teams** - user-owned rows unique per `(user_id, name)`. Links to one Grid via `grid_id` (RESTRICT). Stores `mc_class`, `mc_skills` (JSON string array), `mc_notes`, `mainhand_note`, `type` (FA/Manual/Burst/OTK).
- **TeamCharacters** - join table. `slot_index` 0-4 per team, one character per slot per team (both unique). `is_essential` flag and `slot_role` (`Standard`, `Sacrifice`, `Swap Target`) per slot. FK to character is RESTRICT.

### Recurring task tables

- **RecurringTaskTemplates** - one row per task slug. `frequency` (daily/weekly/monthly), `category`, `priority`, `min_rank`, `is_default`.
- **RecurringTaskStatuses** - user-owned completion rows per `(user_id, template_id, period_key)`.
- **RecurringTaskCustomizations** - user-owned per-template overrides: `is_enabled`, `custom_priority`, `custom_notes`.

### Account and progression tables

- **AccountProfile** - one row per user keyed by `user_id`.
- **UniteAndFight** - one row per user keyed by `user_id`.
- **Eternals / Evokers** - per-user seeded progression rows unique per `(user_id, name)`. Seeded automatically on registration.
- **SandboxZones / ProudQuests** - per-user progression rows unique per `(user_id, name)`. Seeded automatically on registration.

### Key constraints to preserve

- All timestamps are stored as Unix milliseconds integers (not ISO strings).
- `weapons.id` and `summons.id` are RESTRICT-deleted - grid slots must be cleared before a weapon/summon can be removed.
- `grids.id` is RESTRICT-deleted - teams must be unlinked before a grid can be removed.
- Highlander duplicate checks run only on `basic` and `extra` GridWeapon slots; `mainhand` is excluded.
- `transcendence_level` is stored on `weapon_copies`, `summon_copies`, `grid_weapons`, and `grid_summons`. Range 0-5. Default 0. Distinct from `stars` - represents GBF transcendence stages (Level 210-250), not uncap depth.

## SvelteKit, UI, Accessibility, SEO, and daisyUI Rules

> For detailed guidance and review checklists, see [`docs/UI_ENGINEERING_GUIDELINES.md`](docs/UI_ENGINEERING_GUIDELINES.md).

### Performance and Data Loading

- Keep SvelteKit SSR enabled unless there is a clear documented reason to disable it.
- Use server `load` functions for data required during initial page render.
- Avoid fetching required page data in `onMount`.
- Avoid client/server waterfalls and chained fetches when the data can be loaded in parallel.
- Use dynamic `import(...)` only for non-critical or conditional code paths.
- Minimize third-party browser scripts.
- Use production-like validation with `bun run build`, not only dev mode.

### Accessibility

- Prefer semantic HTML and accessible controls.
- Keep focus states visible.
- Do not use unnecessary `autofocus`.
- Ensure icon-only buttons have accessible names.
- Use meaningful image `alt` text, or `alt=""` only for decorative images.

### SEO and Metadata

- Use `<svelte:head>` with a unique `<title>` for every meaningful route.
- Add route descriptions with `<meta name="description">` for public or indexable pages.

### Images and Icons

- Prefer optimized local image handling for important local images.
- Use responsive image `sizes` where appropriate.
- Prefer CSS/Iconify-style icons instead of large Svelte component icon libraries.

### daisyUI and Tailwind CSS

- Prefer daisyUI semantic classes and theme tokens (`base-100`, `base-content`, `primary`, `btn`, `badge`, `alert`, etc.).
- Avoid hardcoded color utilities such as `bg-red-500`, `text-slate-700`, `border-blue-400`, and unnecessary `dark:*`.
- Preserve readability in both `fantasy` and `night` themes.
- Use Tailwind utilities for layout, spacing, and responsive design.
- Avoid custom CSS unless Tailwind/daisyUI cannot express the design cleanly.
- Avoid `!` utility overrides except as a last resort.

### Platform and API

- Preserve Cloudflare Pages/D1 compatibility.
- Do not introduce Node-only runtime APIs.
- Preserve current API and export contracts.
- Use `apiOk` and `apiError` for new API endpoints.
- Use documented `ErrorCode` values from `docs/API.md`.
- Do not make schema changes unless explicitly required.
- Preserve Unix millisecond integer timestamps.

## Core Engineering Rules

- Preserve Cloudflare D1 compatibility.
- Preserve current API and export contracts.
- Do not make schema changes unless explicitly required.
- Keep patches small, targeted, and reviewable.
- Add or update tests for behavior changes.
- Prefer pure helper extraction for business logic when it reduces risk or duplication.
- Use DaisyUI/Tailwind semantic theme classes such as `bg-base-100`, `bg-base-200`, `text-base-content`, `btn`, `badge`, `alert`, and `border-base-300`.
- Avoid hardcoded color classes such as `bg-red-500`, `text-slate-700`, `border-blue-400`, and unnecessary `dark:*`.
- Use `apiError` and `apiOk` from `src/lib/server/api-response.ts` for all new API endpoints. Error responses must use a documented `ErrorCode` value. See `docs/API.md` for the full error shape and code registry.
- Retrofit existing endpoints to use `apiError` opportunistically when modifying them for other reasons - do not retrofit in isolation.
- Preserve readability in both `fantasy` and `night` themes.

## Main Features

- **Authentication**: Token + PIN login with no PII collected. Tokens are 20-digit random numerics, shown once on registration and non-recoverable. Sessions are 30-day cookie-based with sliding refresh.
- Roster management for characters, weapons, and summons via `character_ownership` join table.
- Weapon/summon copy state management.
- Grid builder with Mainhand, basic weapon, extra weapon, and summon slots.
- Team builder with linked grids, MC class, MC skills, notes, and character slots.
- Recurring tasks for daily, weekly, and monthly account chores.
- Browser-first GBF Wiki sync via `/sync-tool` and `/api/sync/import/*`; direct Cargo requests fall back to the bounded admin-only `/api/wiki` proxy when browser CORS or a wiki challenge blocks them.
- AI roster export via `/api/export/roster` (full or per-scope).
- **Public share export** via `/share/[slug]` — optional, user-controlled, unauthenticated endpoint.
- **Public pSEO Resources Hub** at `/gbf` — public SEO-optimized planning resource library containing detail manuals and templates (`/gbf/roster-planner`, `/gbf/weapon-grid-planner`, `/gbf/team-planner`, `/gbf/ai-roster-analysis-export`, `/gbf/daily-weekly-checklist`, `/gbf/unite-and-fight-planner`, `/gbf/account-progression-tracker`, `/gbf/grid-notes-template`, `/gbf/team-notes-template`) to support search engine discoverability.
- **Admin-authored setup guides** at `/setups` — public curated guide library for committed team/grid notes and optional public structured setup payloads. These guides are separate from `/gbf`, file-based in `src/lib/content/setup-guides.ts`, and do not expose private roster exports or user account data.
- Conservative omen simulation helpers under `src/lib/raid-db.ts`, `src/lib/grid-diagnostics.ts`, and `src/lib/omen-simulator.ts`.
- Client-side material planning helpers under `src/lib/material-db.ts` and `src/lib/farming-planner.ts`.
- Full database backup and destructive restore via `/backup` and `/api/backup/*`.
- **Per-user reset utilities**: Reset to clean slate or create a Rank 120 Wind Omega starter account via `/setup` and `/api/setup/*`.

## Important Domain Rules

- Character names are canonical and variant-aware. `Alexiel (Grand)` and `Alexiel (Summer)` must remain separate.
- Registry re-sync must preserve user-managed data.
- Character imports preserve `is_owned` and `notes`.
- Weapon imports preserve `weapon_copies`.
- Summon imports preserve `summon_copies`.
- Copy state is authoritative. Do not invent or mutate copy data in exports.
- Omen simulation must not invent damage, HP, summon aura, weapon skill, or base stat constants. Return conditional/unprovable when the current schema cannot prove a threshold.
- Material planning must not invent upgrade costs. Add exact curated recipes only, and return unsupported-step messages when a requested upgrade span is not covered by verified recipe data.
- Mainhand is distinct from regular weapon grid slots.
- Highlander checks are optional and grid-controlled.
- Highlander checks only run when explicitly enabled.
- Highlander duplicate checks ignore Mainhand.
- Highlander duplicate checks include basic and extra weapon slots.

## Key API Contracts

Most endpoints return JSON and expect `application/json`.

### Auth

```text
POST /api/auth/register
POST /api/auth/set-pin
POST /api/auth/login
POST /api/auth/logout
```

Login is rate-limited to 10 attempts per IP per 15 minutes. Blocked requests return `429 RATE_LIMITED`. Successful logins reset the counter. Session cookies are `HttpOnly`, `Secure`, `SameSite=Strict`, 30-day TTL.

### Public Export Settings

```text
GET  /api/settings/public-export/status
POST /api/settings/public-export/enable
POST /api/settings/public-export/disable
POST /api/settings/public-export/regenerate
```

### Public Share

```text
GET /share/[slug]
GET /share/[slug]/json
```

No auth required. `/share/[slug]` returns the read-only HTML profile showcase. `/share/[slug]/json` returns the raw JSON roster export for the matching user. Both are rate-limited to 10 requests per IP per minute (returns plain `429` for JSON / page). Returns `404` for unknown or disabled slugs.

`/share/[slug]/json` query parameters mirror `/api/export/roster` for `include_unowned`, `include_character_details`, `include_unowned_characters` (default `true`, when `false` filters unowned characters), `characters`, `include`, `format`, `recurring_tasks`, `scope`, and `element`.

### Setup Utilities

```text
POST /api/setup/clear-account
POST /api/setup/create-simple-account
```

Both require an explicit `confirmation` string in the request body. Scoped strictly to the authenticated user's data.

### Grids

```text
GET /api/grids?element=[element]
GET /api/grids/[element]?grid_id=[id]
POST /api/grids
PUT /api/grids/[element]
DELETE /api/grids/[element]
```

Grid deletion must not silently orphan linked teams. Deleting a grid linked to an active team is rejected server-side with a conflict response.

Mainhand is represented separately from `basic` and `extra` weapon slots.

### Teams

```text
GET /api/teams
POST /api/teams
PUT /api/teams
DELETE /api/teams
```

Teams link to a valid same-element grid. MC skills are normalized/truncated by the API and empty values are filtered from the AI export.

### Export

```text
GET /api/export/roster
```

Important options:

```text
include_unowned=true
include_unowned_characters=false
include_character_details=true
prompt_optimized=true
format=compact
scope=full
scope=owned-characters
scope=characters&element=Fire
scope=team&element=Fire
scope=element&element=Fire
```

Default full export behavior:

- Characters are exported as the full registry and include `is_owned`.
- Weapons and summons are owned-only by default.
- `include_unowned=true` includes unowned weapon and summon registry rows.
- `include_unowned_characters=false` reduces character array to owned-only (~63 KB vs ~247 KB).
- `prompt_optimized=true` omits empty optional character fields from unowned rows for prompt use while keeping owned rows explicit.
- `characters=all` includes the full character registry, while `characters=owned` restricts exports to owned characters only. The legacy `include_unowned_characters` boolean still works and overrides `characters` when explicitly provided.
- `include=...` trims the export to the requested root-level keys, but `meta` and `summary` always remain for schema and payload statistics.
- `format=nested` preserves the existing inline grid weapon and summon objects, while `format=compact` replaces them with `weapon_id` / `summon_id` references. Both modes keep `meta.format` plus `summary.payload_stats.format` explicit. It composes with `characters`, `include_unowned_characters`, and `prompt_optimized`.
- `recurring_tasks=full` returns the complete recurring-task payload, `summary` returns only the completion totals, `pending` keeps the completion totals plus pending task entries only, and `none` omits `recurring_tasks` entirely.
- Compact mode saves only a small amount on a single-grid account (~2.5 KB additional here) but scales with larger grid counts.
- Registry timestamps are intentionally omitted.
- `summary.payload_stats` contains useful counts, estimated JSON byte size, and `unowned_characters_excluded` flag (always present).
- `meta` contains schema version (`2.2.0`), generated timestamp, export type, format, and interpretation notes.
- Schema `2.2.0` exports character QoL fields (`level`, awakening fields, EMP notes, ring/earring notes, role tags, favorite) and copy QoL fields for weapons/summons (`plus_marks`, favorites, weapon `skill_level`/`ax_skills`, summon `sub_aura_relevance`) for external AI interpretation.
- Weapon registry objects use `is_highlander_eligible`; grid weapon and summon slots use `slot_index`; nested grid registry objects omit `createdAt` and `updatedAt`.

Exported teams should include:

- `id`
- `name`
- `type` (`FA`, `Manual`, `Burst`, or `OTK`)
- `is_complete`
- `missing_setup`
- `linked_grid_id`
- `mc.class`
- `mc.skills`
- `mc.notes`
- `mc.mainhand_note`
- character slots with `slot_index`, `position`, `character_id`, `character_name`, `element`, and `is_essential`

Exported grid Highlander state must be clean when disabled:

```json
{
  "highlander": {
    "enabled": false
  }
}
```

When Highlander is enabled, duplicate/readiness data is derived from basic and extra weapon slots only.

### Export Page — AI Prompt UX (client-side)

The Export page provides a client-side prompt builder layered on top of `/api/export/roster`.
This is **not** a change to the API contract — it is a presentation layer only.

**Export actions**:
- **Generate Export JSON** — fetches `/api/export/roster` with chosen scope/options and displays the raw JSON payload with stats.
- **Download JSON** — saves the last generated export JSON to a `.json` file.

**Prompt actions** (built client-side from the export JSON via `src/lib/prompt-builder.ts`):
- **Generate Prompt** — assembles a system prompt from the export payload. Marked stale if any export option or scope changes after generation.
- **Copy Prompt** — copies the generated prompt to clipboard.
- **Download Prompt** — saves the prompt as a `.txt` file. Content must exactly match what is shown in the UI.
- **Build Full Auto Team coverage** — Single element preserves the element-specific workflow. All six elements generates one combined prompt covering Fire, Water, Earth, Wind, Light, and Dark from a full-account payload; it is prompt coverage, not a new `/api/export/roster` scope.

**Prompt detail levels**:

| Level | Description | Limitation warning |
|---|---|---|
| Full detail | Preserves full export; no data omission | None |
| Compact | Omits rarely-used fields to reduce token size | Shown |
| Fast names only | Character/weapon/summon names only | Shown — readiness/copy data omitted |
| Characters only | Character roster only | Shown — grid/team/task data omitted |

Rules:
- Export scope controls which roster data `/api/export/roster` returns. Prompt coverage controls what the generated prompt asks an external AI to analyze.
- All-element Full Auto prompt generation may refresh the loaded JSON to a suitable full-account export so the displayed payload and prompt source remain aligned.
- Compact, Fast names only, and Characters only modes **must** show a limitation warning.
- Downloaded prompt must exactly match the generated prompt displayed in the UI.
- Generated prompts are not cached, persisted, or logged server-side.

### Sync Imports

```text
POST /api/sync/import/characters
POST /api/sync/import/weapons
POST /api/sync/import/summons
```

These endpoints accept browser-fetched GBF Wiki Cargo rows, chunk input conservatively, and use SQL-level Drizzle upserts keyed by canonical registry name.

### Backup

```text
GET /api/backup/status
GET /api/backup/export
POST /api/backup/import
POST /api/backup/reset
```

Backup/restore is separate from AI roster export. Current backup schema is `9`; schema `8` and `7` imports remain compatibility-supported. Schema `9` backups include Phase 3B-2 QoL fields for owned characters, weapon copies, and summon copies. Restore is destructive and requires explicit confirmation plus backup type, schema, table, column, scalar value, and user-scope validation. `/api/backup/reset` provides explicit-confirmation admin utilities for clearing copy-state data and seeding the deterministic Wind Omega simulator fixture without deleting canonical registry tables.

## Testing Baseline

Run these before completing behavior changes:

```bash
bun run check
bun run build
bun run test
bun run test:e2e
git diff --check
```

Current automated coverage includes:

- auth service tests (token generation, PIN hashing, session lifecycle)
- rate limiter tests (login and share limits, lazy counter cleanup, IP isolation)
- session cleanup tests (lazy expiry prune, user isolation)
- registration seeding tests (per-user seed after PIN set)
- public export tests (slug generation, enable/disable, enumeration prevention)
- multi-tenant isolation tests
- setup reset tests (clear account, create simple account)
- export service tests
- API route-handler contract tests
- sync/import preservation tests
- backup/restore safety tests
- Highlander logic tests
- Playwright smoke tests for core UI flows

Live HTTP Bun tests may be opt-in with `BASE_URL`, while core API contract coverage runs against an isolated in-memory SQLite/Drizzle test database.

Historical test counts from the pre-promotion source checkout are not the
current promoted-root baseline. On 2026-08-09, the promoted root reported:
- `bun run test`: 34 passing, 1 failing, 165 `expect()` calls across 35 tests in 5 active files. The failure is the recurring-period rollover fixture's SQLite foreign-key setup.
- `bun run test:e2e`: 12 passing tests in the promoted compatibility/landing suite.
- The preserved `.legacy-sveltekit-tests/` inventory still contains 42 unit files and 51 Playwright declarations, including the 11-test compatibility spike; approximately 40 additional legacy declarations are not in the promoted active suite.

Docs-only changes normally require only:

```bash
bun run check
git diff --check
```

## Local Dev Quickstart

### Prerequisites

- Bun (package manager and script runner)
- Wrangler CLI (bundled via devDependencies, no global install needed)
- Node.js 20.19+ or 22.12+ (required by Vite 8 / Wrangler toolchain — matches Tech Stack above)

### Environment

No `.env` file is required. All bindings are declared in `wrangler.toml`:

| Binding | Type | Purpose |
|---------|------|---------|
| `DB` | Cloudflare D1 | Primary SQLite database |

The local D1 state persists at `./wrangler-state` (gitignored). Delete this directory to reset local state.

### First-time setup

```bash
bun install
./start-dev.sh up              # Preferred: starts Vite + Wrangler + D1 together
```

Alternatively, run services manually:

```bash
bun run db:migrate:local       # Applies all migrations to local D1
bun run dev                    # Starts dev server at http://localhost:3000
```

After first boot, use `/sync-tool` in the browser to import characters, weapons, and summons from the GBF Wiki. There is no standalone seed script for production data - the sync tool is the intended onboarding path.

`start-dev.sh` also supports `status`, `down`, and `reset` subcommands. See `README.md` for the full reference.

### Running tests

```bash
bun run check                  # Type check (required before all PRs)
bun run test                   # Unit + integration tests (in-memory SQLite)
bun run test:e2e               # Playwright smoke tests (requires dev server)
bun run build                  # Verify production build
```

Unit tests use an isolated in-memory SQLite database (see `tests/helpers/test-db.ts`). They do not require a running server or Wrangler. E2E tests require the dev server; set `BASE_URL` to run against a different host.

Recurring task templates are seeded automatically in-app on first load - no manual step needed.

### Deploying schema changes

Follow `docs/RELEASE_CHECKLIST.md` before releasing. For production D1 migrations, back up production first, apply only intended migrations, verify columns/tables and row counts, then deploy code.

```bash
bun run db:generate            # Generate new Drizzle migration from schema diff
bun run db:migrate:local       # Apply locally
bun run db:migrate:prod        # Apply to production D1 (destructive - confirm first)
```

## Documentation Maintenance Rule

Every code change must include a **documentation impact check**. Update only the docs that are genuinely affected by the behavior change. If no docs need updating, the final response must explicitly say: `Documentation impact: no doc changes required`.

- If API request or response shapes change, update `docs/API.md`.
- If architecture, storage, sync, export, or deployment behavior changes, update `ARCHITECTURE.md`.
- If setup, scripts, commands, or onboarding changes, update `README.md`.
- If AI export interpretation or external-agent instructions change, update `AGENTS.md` and `MEMORY.md`.
- If command references change, update `COMMANDS.md`.
- If style, naming, module-boundary, or review conventions change, update `CONVENTIONS.md`.
- If recurring errors or debugging notes change, update `ERRORS.md`.
- If user-facing features, verified baselines, tests, or notable fixes change, update `CHANGELOG.md`.
- If project-wide rules, testing baseline, or recent major context changes, update `PROJECT_CONTEXT.md`.
- If frontend, UI, accessibility, or daisyUI conventions change, update `docs/UI_ENGINEERING_GUIDELINES.md`.
- If no docs need updating, the final response must explicitly say: `Documentation impact: no doc changes required`.

## Recent Important Changes

See `CHANGELOG.md` for full version history.

**v0.4.0 (2026-06-01) — Public Release Hardening (Phases 1–6)**:
- Full Token + PIN authentication with no PII (Phases 1–2).
- Per-user registration seeding: `account_profile`, `unite_and_fight`, Eternals, Evokers, Sandbox zones (Phase 3).
- Public shareable export links via random slug (Phase 4).
- Per-user reset utilities: clear slate and Wind Omega starter seed (Phase 5).
- D1-backed IP rate limiting for login and public share; lazy session and counter cleanup; bcryptjs cost 8 (Phase 6).

**Behaviorally significant for agents**:
- `characters.is_owned` and `characters.notes` no longer exist. Query `character_ownership` joined on `user_id` and `character_id` instead.
- All user data endpoints require `event.locals.user.id`. Never query user-owned tables without scoping by this field.
- Highlander duplicate evaluation is extracted into a pure server helper — do not inline duplicate logic in new endpoints.

## Future Agent Instructions

1. Read `PROJECT_CONTEXT.md` first.
2. Read `SKILL.md` and load the relevant sub-skill for your task
   (see SKILL.md for the loading order map).
3. Read `AGENTS.md`, `COMMANDS.md`, `CONVENTIONS.md`, and `docs/UI_ENGINEERING_GUIDELINES.md` for coding workflow and repo rules.
4. Inspect relevant source files before editing.
5. Preserve API, schema, and export compatibility.
6. Preserve Highlander opt-in behavior.
7. Preserve Mainhand distinction from normal grid weapon slots.
8. Use DaisyUI semantic theme classes.
9. Ensure accessibility basics on all UI changes.
10. Add `<title>` and metadata for meaningful routes.
11. Add or update tests for behavior changes.
12. Run the relevant verification commands.
13. Return a concise summary of files changed, behavior changed, tests, and verification results.

## Preferred Completion Format

```markdown
## Files Changed

## Summary

## Behavior Changes

## Tests Added or Updated

## Documentation Impact

## Verification Results

## Remaining Gaps
```
