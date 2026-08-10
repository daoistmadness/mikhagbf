# Spec: Registry Image Synchronization

The original design below documents the legacy single-admin implementation. For
the active root application, its administrator-only sync requirements are
superseded by [`specs/sync-authenticated-access.md`](sync-authenticated-access.md):
authenticated users may use `/sync-tool`, `/api/wiki`, and `/api/sync/import/*`.
`ADMIN_USER_ID` remains applicable to setup-guide mutations and unrelated admin
surfaces.

Status: Historical legacy design; active access policy is superseded.

Scope:
- [schema.ts](file:///home/mikhailryu/projects/mikhagbf/schema.ts)
- [src/hooks.server.ts](file:///home/mikhailryu/projects/mikhagbf/src/hooks.server.ts)
- [src/routes/sync-tool/+page.server.ts](file:///home/mikhailryu/projects/mikhagbf/src/routes/sync-tool/+page.server.ts) [NEW]
- [src/routes/sync-tool/+page.svelte](file:///home/mikhailryu/projects/mikhagbf/src/routes/sync-tool/+page.svelte) [MODIFY]
- [src/routes/api/sync/import/characters/+server.ts](file:///home/mikhailryu/projects/mikhagbf/src/routes/api/sync/import/characters/+server.ts) [MODIFY]
- [src/routes/api/sync/import/weapons/+server.ts](file:///home/mikhailryu/projects/mikhagbf/src/routes/api/sync/import/weapons/+server.ts) [MODIFY]
- [src/routes/api/sync/import/summons/+server.ts](file:///home/mikhailryu/projects/mikhagbf/src/routes/api/sync/import/summons/+server.ts) [MODIFY]
- [src/lib/server/services/characters-service.ts](file:///home/mikhailryu/projects/mikhagbf/src/lib/server/services/characters-service.ts) [MODIFY]
- [src/lib/server/services/weapons-service.ts](file:///home/mikhailryu/projects/mikhagbf/src/lib/server/services/weapons-service.ts) [MODIFY]
- [src/lib/server/services/summons-service.ts](file:///home/mikhailryu/projects/mikhagbf/src/lib/server/services/summons-service.ts) [MODIFY]
- [PROJECT_CONTEXT.md](file:///home/mikhailryu/projects/mikhagbf/PROJECT_CONTEXT.md) [MODIFY]
- [docs/API.md](file:///home/mikhailryu/projects/mikhagbf/docs/API.md) [MODIFY]
- [docs/CHANGELOG.md](file:///home/mikhailryu/projects/mikhagbf/docs/CHANGELOG.md) [MODIFY]
- [tests/sync-import.test.ts](file:///home/mikhailryu/projects/mikhagbf/tests/sync-import.test.ts) [MODIFY]
- [tests/wiki-import.test.ts](file:///home/mikhailryu/projects/mikhagbf/tests/wiki-import.test.ts) [MODIFY]

---

## 1. Summary

This specification outlines the design and plan to introduce registry image metadata and synchronization capabilities to the roster manager. The goal is to obtain, validate, cache, and display stable artwork redirect links from `gbf.wiki` for character zoom portraits, weapon icons, and summon card artwork. 

To protect the integrity of the shared registry, sync operations are gated behind a single-admin authorization check using a private environment identifier `ADMIN_USER_ID` read from Cloudflare Platform context. Browser-side synchronization logic retrieves image metadata dynamically using a cached, rate-limited, and circuit-broken MediaWiki lookup pipeline that avoids redundant wiki API calls for fresh, unchanged, and unexpired cached records.

---

## 2. Problem Statement & Goals

### Problem Statement
The registry tables (`characters`, `weapons`, and `summons`) lack associated visual assets, compromising the visual aesthetics of the grid editor, team planner, and roster lists. At the same time, we must protect the registry from unauthorized updates, avoid bloating user data backups with static image metadata, and prevent redundant network requests to `gbf.wiki` APIs.

### Goals
- **Stable Redirect Storage**: Store raw wiki filenames and derived redirect URLs in the global registry database.
- **Admin-Gated Imports**: Allow only the configured administrator (defined via `ADMIN_USER_ID` secret in platform context) to invoke import endpoints and load the sync-tool view.
- **Deduplicated & Fresh Client-Side Lookup**: Sync image metadata via browser-side MediaWiki query, using a local SQLite cache check to skip lookup requests for known, unchanged entities within a 180-day freshness window.
- **Resilient Pipeline**: Limit MediaWiki batch sizes (50 items), cap concurrency, utilize exponential backoff, and use a circuit breaker to abort fetches upon consecutive network errors.

### Non-Goals
- No server-side HTTP fetching or scraping of `gbf.wiki` pages or image binary assets.
- No role-based access control tables, multiple-admin arrays, or permissions schemas (admin state is defined strictly by a single static environment variable).
- No visual interface layout modifications or visual components built in this feature lifecycle.
- **Strictly No Export Changes**: `/api/export/roster` and roster export/share serialization schemes remain completely unchanged and untouched by this spec.

---

## 3. Audited Context & Baseline Findings

A read-only audit of the codebase established the following baseline constraints:
1. **Schema Role State**: The `users` table contains no `role`, `is_admin`, or `permissions` column. All users are structurally equal in the schema.
2. **Session Content**: `event.locals.user` contains a validated `AuthUser` object carrying `id`, `pinSet`, `publicSlug`, `publicExport`, and `session` details.
3. **Existing Gating**: Gating of routes is handled strictly in [src/hooks.server.ts](file:///home/mikhailryu/projects/mikhagbf/src/hooks.server.ts). All routes not in the public prefix list require a valid session (returning 401 for `/api/*` and 302 redirect to `/login` for pages). There are no endpoint-level permission checks.
4. **Environment Variables**: Private variables are read directly from Cloudflare platform bindings via `platform?.env` in server routes.
5. **API Error Conventions**: The file [src/lib/server/api-response.ts](file:///home/mikhailryu/projects/mikhagbf/src/lib/server/api-response.ts) exposes `apiError()` supporting `'UNAUTHORIZED'` (401) and `'FORBIDDEN'` (403) `ErrorCode` tokens.
6. **Layout Hierarchy**: There is no redirect routing in [src/routes/+layout.server.ts](file:///home/mikhailryu/projects/mikhagbf/src/routes/+layout.server.ts); gating relies on the server hook.

### The Twelve Required Audit Answers (Wiki Transport, CSP, Privacy)
- **API Transport**: The browser client fetches from `gbf.wiki`'s public MediaWiki endpoint (`https://gbf.wiki/api.php`) via browser-side fetches (routing through `/api/wiki` proxy only if Cloudflare blocks direct calls).
- **Cargo Tables & Columns**: Characters first query `tables: 'characters'` / `fields: 'id,name,element,rarity,series,image'`. If the known `characters.image` exception occurs, the fallback query uses `id,name,element,rarity,series,_pageName=link` and resolves a bounded `<page title>.png` candidate through core `imageinfo`. Weapons query `tables: 'weapons'` / `fields: 'id,name,element,rarity,type,series,image'`. Summons query `tables: 'summons'` / `fields: 'id,name,element,rarity,series,image'`.
- **Naming Conventions**: Cargo returns raw MediaWiki filenames like `Npc_zoom_3040070000_01.png` or `Wpn_3040070000.png`.
- **MediaWiki Construction**: Filename spaces are replaced with underscores (`_`), URL-encoded, and prepended with the stable redirect base: `https://gbf.wiki/Special:Redirect/file/<encoded_name>`.
- **Content Security Policy (CSP)**: `img-src` in `src/hooks.server.ts` must allow `https://gbf.wiki` and its redirect pathways.
- **User Privacy**: `<img>` tags displaying registry artwork must use `referrerpolicy="no-referrer"` to prevent sending the host domain's URL to the external wiki logs.
- **Canvas Tainting**: Rendered images must use `crossorigin="anonymous"` to keep canvas buffers writeable for future roster-grid image export generators.
- **Broken Image Handlers**: Client-side `<img>` elements will use Svelte-bound `onerror` callbacks to swap broken links with local theme placeholder graphics.
- **Missing/Null Filenames**: If Cargo returns no filename, `image_file` and `image_url` are stored as `null`, rendering a generic initials/silhouette vector fallback.
- **SSRF Prevention / Host Validation**: Ingested URLs must be strictly parsed using structured SvelteKit `URL` validation, matching the `https://gbf.wiki/Special:Redirect/file/` prefix, checking for URL formatting, and throwing a validation error on hostnames that mismatch `gbf.wiki`.
- **Special Character Handling**: Raw strings are trimmed, spaces are normalized to underscores, and characters are normalized via standard `encodeURIComponent` formatting.
- **Path and Domain Restrictions**: Accepted hosts are strictly restricted to `gbf.wiki` (or a defined alias if configured).

---

## 4. Legacy Admin-Restricted Sync Design (Superseded)

The following design and its phase checklist are retained for historical context
only. They do not describe authorization in the active root application; use
`specs/sync-authenticated-access.md` for the current policy.

- **Admin Identifier**: A single environment-supplied string secret `ADMIN_USER_ID` is defined. This is read at runtime using SvelteKit's Cloudflare bindings:
  ```typescript
  const adminUserId = platform?.env?.ADMIN_USER_ID;
  ```
- **Authorization Gating Rules**:
  - Unauthenticated requests: Handled by [src/hooks.server.ts](file:///home/mikhailryu/projects/mikhagbf/src/hooks.server.ts) (returns a 401 response for APIs and redirects to login for pages).
  - Authenticated but non-admin users: If `locals.user.id !== adminUserId`, the endpoint returns a `403 Forbidden` response using the `'FORBIDDEN'` error code for APIs or throws a 403 SvelteKit error for pages.
- **Endpoints Gated**:
  - `src/routes/sync-tool/+page.server.ts` (New load file throwing `error(403, 'Forbidden')` for non-admins).
  - `src/routes/api/sync/import/characters/+server.ts` (POST)
  - `src/routes/api/sync/import/weapons/+server.ts` (POST)
  - `src/routes/api/sync/import/summons/+server.ts` (POST)
- **Defensive Audits in Tests**:
  - Existing tests in [tests/sync-import.test.ts](file:///home/mikhailryu/projects/mikhagbf/tests/sync-import.test.ts) invoke the router handlers by executing `POST({ request, platform })`. Since they do not define a SvelteKit `locals` block, the routing checks must use optional chaining (`locals?.user?.id !== adminUserId`) or tests must be updated to pass a mock admin configuration context to prevent Null Pointer Exceptions.

---

## 5. Schema & Migration Changes

We propose adding three additive columns to the authoritative schema. These fields are added *only* to the registry tables. The user's ownership inventory, copy states, and grids remain entirely untouched.

### Columns to Add:
1. `image_file` (`text`): Stores the raw filename returned by Cargo (e.g. `Npc_zoom_3040070000_01.png`).
2. `image_url` (`text`): Stores the generated, validated redirect URL (e.g. `https://gbf.wiki/Special:Redirect/file/Npc_zoom_3040070000_01.png`).
3. `image_synced_at` (`integer`): Stores the Unix millisecond timestamp when the image metadata was successfully synchronized or validated.

### Schema Definition Modifications (`schema.ts`):
```typescript
// schema.ts
export const characters = sqliteTable('characters', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  version: text('version', { enum: characterVersions }).notNull(),
  wikiDetails: text('wiki_details', { mode: 'json' }).$type<Record<string, unknown> | null>(),
  imageFile: text('image_file'),
  imageUrl: text('image_url'),
  imageSyncedAt: integer('image_synced_at'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('characters_name_unique').on(table.name)
}));

export const weapons = sqliteTable('weapons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  type: text('type', { enum: weaponTypes }).notNull(),
  series: text('series', { enum: weaponSeries }).notNull(),
  isHighlanderEligible: integer('is_highlander_eligible', { mode: 'boolean' }).notNull().default(true),
  imageFile: text('image_file'),
  imageUrl: text('image_url'),
  imageSyncedAt: integer('image_synced_at'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('weapons_name_unique').on(table.name)
}));

export const summons = sqliteTable('summons', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  element: text('element', { enum: elements }).notNull(),
  series: text('series', { enum: summonSeries }).notNull(),
  imageFile: text('image_file'),
  imageUrl: text('image_url'),
  imageSyncedAt: integer('image_synced_at'),
  createdAt: integer('created_at').notNull().default(nowMs),
  updatedAt: integer('updated_at').notNull().default(nowMs)
}, (table) => ({
  nameUnique: uniqueIndex('summons_name_unique').on(table.name)
}));
```

### Planned SQL Migration:
SQLite requires additive column definitions. To prevent unsafe table rebuilds, generated migrations are modified to use direct alter table statements:
```sql
-- migration file: XXXX_add_registry_image_urls.sql
ALTER TABLE "characters" ADD COLUMN "image_file" TEXT;
ALTER TABLE "characters" ADD COLUMN "image_url" TEXT;
ALTER TABLE "characters" ADD COLUMN "image_synced_at" INTEGER;

ALTER TABLE "weapons" ADD COLUMN "image_file" TEXT;
ALTER TABLE "weapons" ADD COLUMN "image_url" TEXT;
ALTER TABLE "weapons" ADD COLUMN "image_synced_at" INTEGER;

ALTER TABLE "summons" ADD COLUMN "image_file" TEXT;
ALTER TABLE "summons" ADD COLUMN "image_url" TEXT;
ALTER TABLE "summons" ADD COLUMN "image_synced_at" INTEGER;
```

---

## 6. Wiki Load & Caching Resolution Design

To perform synch-tool updates efficiently, we implement a client-side lookup validation pipeline before sending data to the server.

### Caching and Freshness Rules
1. **Freshness Window**: Locked at **180 Days** as the approved cache window duration limit, since wiki artwork filenames change extremely rarely.
2. **Skip Query Condition**: A record's image metadata resolution is skipped if and only if all of these conditions hold:
   - The locally stored `image_file` is populated and matches the incoming Cargo `image` payload exactly.
   - The stored `image_url` is non-null and valid.
   - The difference `Date.now() - image_synced_at` is less than `180 * 24 * 60 * 60 * 1000` (180 days).
3. **Trigger Query Condition**: A lookup request is executed if:
   - The item is a newly discovered entity.
   - The existing `image_file` or `image_url` is missing/null.
   - The incoming Cargo `image` name has changed relative to the cached value.
   - The stored `image_synced_at` timestamp exceeds the 180-day freshness limit.

### Server API Data Payload Optimization
To minimize server request body bloat, the browser client **omits all image fields** from the API update payload for cached, skipped entries. The API handlers are updated to preserve the existing database values if the request payload does not contain image properties. Only newly resolved or refreshed items include the updated `image_file`, `image_url`, and `image_synced_at` values in their request body payload.

### Resolution Pipeline Execution Details
- **MediaWiki Batching**: Request filenames from MediaWiki `imageinfo` API in batches of up to 50 titles (e.g. `File:Name1.png|File:Name2.png...`) per request to respect MediaWiki query limit boundaries.
- **Deduplication**: Deduplicate image filenames prior to batch creation.
- **Concurrency Control**: Limit simultaneous HTTP fetches to `gbf.wiki` to a maximum of 3 concurrent requests.
- **Transient Failures and Retries**:
  - Retry only on transient errors: HTTP status codes `429`, standard network connection timeouts, and generic 5xx server failures. Do not retry on 400 or 404 responses.
  - Implement exponential backoff with jitter.
  - Respect `Retry-After` headers if returned by the wiki.
  - Limit attempts to 3 retries max before marking the lookup as failed.
  - Bind fetches to Svelte's navigation lifecycle using an `AbortController`.
- **Circuit Breaker**: 
  - The 5-consecutive-failure circuit breaker is configured **per-entity-type** (e.g. 5 consecutive failures when querying characters will trigger the characters breaker and halt characters queries, but will not prevent weapons or summons from executing their synchronization).
  - Once active, halt all subsequent MediaWiki fetches immediately for the remainder of the sync execution of that specific entity type.
  - Fall back to preserving existing cached records, marking the remaining un-queried items as `lookup_failed`.
- **Counters and UI Feedback**:
  - `reused`: Count of registry items matching fresh cache hits.
  - `synced`: Items successfully updated or newly populated.
  - `preserved`: Items where query failed or returned invalid formats, preserving the existing database metadata.
  - `missing`: Cargo returned no filename.
  - `lookup_failed`: Network timeouts, rate limit triggers, or circuit breaker activation.

---

## 7. URL Validation & Security Requirements

To protect against Server-Side Request Forgery (SSRF) and HTML injection:
1. **Host Validation**: The derived URL must parse as a valid URI matching the allowlist hostnames `gbf.wiki` or `Special:Redirect/file/` pathways. No raw IPs, credentials, or custom subdomains are accepted.
2. **Schema and Protocol**: Enforce the `https` protocol exclusively.
3. **Strict Characters**: Strip control characters, strip double slashes, and execute `encodeURIComponent` on name parts.
4. **Length Gating**: Reject filenames exceeding 255 characters to protect column storage boundaries.

---

## 8. Data Flow & Re-Sync Semantics

### Re-Sync Preservation Logic
When an import payload is received, the server database performs an upsert:
- For characters, [src/routes/api/sync/import/characters/+server.ts](file:///home/mikhailryu/projects/mikhagbf/src/routes/api/sync/import/characters/+server.ts) utilizes `.onConflictDoUpdate`.
- Update the `.onConflictDoUpdate` rules to include `imageFile`, `imageUrl`, and `imageSyncedAt`:
  ```typescript
  imageUrl: sql`coalesce(excluded.image_url, ${characters.imageUrl})`,
  imageFile: sql`coalesce(excluded.image_file, ${characters.imageFile})`,
  imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${characters.imageSyncedAt})`
  ```
- If the incoming payload contains new/updated image fields, they overwrite the existing database columns. If they are absent from the payload, Drizzle's `coalesce` preserves the existing database records, ensuring cached rows are untouched.

---

## 9. Implementation Phases

```mermaid
graph TD
  Phase1[Phase 1: Source Audit & Spec Approval] --> Phase2[Phase 2: Schema Migration Columns]
  Phase2 --> Phase3[Phase 3: Import Endpoint Support & Admin Gating]
  Phase3 --> Phase4[Phase 4: Client Caching & Bounded Resolution Pipeline]
  Phase4 --> Phase5[Phase 5: Automated Testing, Docs & Verification]
```

### Phase 1: Source Audit & Spec Approval (Current Phase)
- Execute audit and deliver the specification for confirmation.

### Phase 2: Schema Migration Columns
- Modify [schema.ts](file:///home/mikhailryu/projects/mikhagbf/schema.ts) to define `imageFile`, `imageUrl`, and `imageSyncedAt`.
- Generate migrations with `bun run db:generate`.
- Replace generated migrations with explicit additive `ALTER TABLE` D1 scripts.

### Phase 3: Import Endpoint Support & Admin Gating
- Implement the `ADMIN_USER_ID` checks on POST handlers in `/api/sync/import/*`.
- Support new columns in the upsert paths.

### Phase 4: Client Caching & Bounded Resolution Pipeline
- Create [src/routes/sync-tool/+page.server.ts](file:///home/mikhailryu/projects/mikhagbf/src/routes/sync-tool/+page.server.ts) to restrict sync page access to the admin user.
- Modify [src/routes/sync-tool/+page.svelte](file:///home/mikhailryu/projects/mikhagbf/src/routes/sync-tool/+page.svelte) to incorporate the client-side caching pipeline (180 days limit), MediaWiki batching (50 titles limit), concurrency limits (3 parallel fetches), retry handlers, and the circuit breaker (5 consecutive errors limit, scoped per-entity-type).

### Phase 5: Automated Testing, Docs & Verification
- Write tests confirming: admin vs non-admin authorization gates (403), client-side cache hits/misses, concurrency/backoff bounds, and the circuit-breaker trigger.
- Update documentation and checklist guidelines.

---

## 10. Test Plan

We must implement tests covering the new functionality:
1. **Authorization Gating Tests**:
   - Verify that requests to import endpoints and `/sync-tool` server load return a 403 response code for authenticated, non-admin users.
   - Verify that import requests succeed if the caller's ID matches the configured `ADMIN_USER_ID`.
2. **Caching & Freshness Validation Tests**:
   - Verify that lookups are bypassed ("reused") for records where `image_file` is unchanged and `image_synced_at` is within the 180-day window.
   - Verify that lookups are executed if the cached timestamp is older than 180 days.
   - Verify that existing data is preserved on lookup failure.
3. **Pipeline Bounds & Fault Tolerance Tests**:
   - Assert that MediaWiki fetches are batched up to 50 elements.
   - Assert that fetches respect the 3-concurrency maximum threshold.
   - Assert that the circuit breaker triggers and halts processing after 5 consecutive MediaWiki API failures for that specific entity type, while leaving other entity types unblocked.

---

## 11. Acceptance Criteria

1. Add `image_file`, `image_url`, and `image_synced_at` columns to `characters`, `weapons`, and `summons` tables in the SQLite database.
2. Synchronizing registry records correctly URL-encodes filenames and saves them.
3. Only the configured admin user (matching `ADMIN_USER_ID` in platform configuration) can trigger `/sync-tool` page loads or call registry import endpoints; all other authenticated callers receive a `403 Forbidden` response.
4. Ordinary user reads (e.g. roster tables, grid views) are completely unaffected by the new admin checks.
5. Imageinfo fetches are skipped for fresh, unchanged, and unexpired cached registry records.
6. The client circuit breaker halts subsequent wiki requests after 5 consecutive fetch failures within a single run (scoped per-entity-type).
7. `/api/export/roster` is completely unaffected and remains unchanged (no schema schema version bump is executed).
8. Existing backups (versions 7, 8, 9) remain fully compatible and restorable.
9. All automated checks (`bun run check`, `bun run lint`, and `bun run test`) pass.

---

## 12. Verification Commands

- `git diff --check`
- `git diff --name-only`
- `git diff -- specs/registry-image-sync.md`
- `test ! -f package-lock.json`
