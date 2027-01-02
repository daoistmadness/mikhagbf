# [API.md]
# [API endpoint documentation and data standards]
# [Tech Stack: TanStack Start / React 19 / Bun / Cloudflare D1]

# API Reference

Most API endpoints return JSON and expect `application/json`. The public share profile at `/share/[slug]` is an HTML page; its raw JSON export lives at `/share/[slug]/json`.

## Error Responses

All endpoints return errors in the following shape:

```json
{
  "error": "Human-readable description of the failure.",
  "code": "MACHINE_READABLE_CODE",
  "issues": []
}
```

### Error codes

| Code | Typical HTTP status | When used |
|---|---|---|
| `NOT_FOUND` | 404 | Requested resource does not exist |
| `UNAUTHORIZED` | 401 | Missing, expired, or invalid authentication |
| `FORBIDDEN` | 403 | Authenticated but lacks sufficient permissions |
| `VALIDATION_ERROR` | 400 | Request body or parameters failed validation |
| `CONFLICT` | 409 | Generic resource conflict |
| `GRID_LINKED` | 409 | Grid deletion blocked by a linked active team |
| `INTERNAL_ERROR` | 500 | Unhandled server error |
| `RATE_LIMITED` | 429 | Too many requests within the rate limit window |

New endpoints must use `apiError` from `app/lib/api-response.ts` and must use a code from the table above. To add a new code, update both the `ErrorCode` type and this table in the same patch.

Validation failures may include an optional `issues` array with structured validation details.

## 1. Resource CRUD

### Auth

- `POST /api/auth/register` — Creates a token-only account and returns `{ token, message }`. The token is a 20-digit numeric string and is shown once. A short-lived pending-registration cookie is set so the next step can set the PIN.
- `POST /api/auth/set-pin` — Accepts `{ "token": "<20-digit recovery token>", "pin": "1234" }` for a pending registration. PINs must be 4–8 digits. The token must belong to the pending account. On success, issues the `auth_session` cookie and clears the pending-registration cookie; same-account retries can recover a committed setup whose response was lost.
- `POST /api/auth/login` — Accepts `{ "token": "20 digits", "pin": "4 to 8 digits" }`. Wrong token and wrong PIN both return `401 UNAUTHORIZED` with the same message.
- `POST /api/auth/logout` — Deletes the current session row when present and clears the `auth_session` cookie.

Login is protected by a D1-backed IP counter: 10 attempts are allowed per 15-minute window, and a successful login resets the counter.

### Backup

- `GET /api/backup/export` — Authenticated schema-v9 JSON backup download with per-user scope.
- `POST /api/backup/import` — Destructive schema-v9 restore. Requires `confirmation: "RESTORE FULL DATABASE BACKUP"`, `allow_destructive_restore: true`, and matching `meta.user_id`.
- `GET /api/backup/status` — Authenticated per-user row counts and schema version.
- `POST /api/backup/reset` — Authenticated clear/seed utility with action-specific confirmation.

Backup import is an intentional exception to the standard `apiOk` envelope and returns `{ success, error }` or the successful restore summary, preserving the established API contract.

Session cookies are `HttpOnly`, `Secure`, `SameSite=Strict`, and scoped to `/`. Sessions expire after 30 days and are refreshed after a day of use.

### Characters, Weapons, & Summons

- `GET /api/[type]` - List all items.
- `POST /api/[type]` - Create registry item (validated via Zod).

TanStack Start currently exposes the character parity surface at `GET /api/characters`, `POST /api/characters`, `PUT /api/characters`, and `PATCH /api/characters`. Character reads and ownership/progression writes are scoped to the authenticated session user; `PATCH` accepts `{ "updates": [{ "id": number, ...ownershipFields }] }` for bulk updates. Registry deletion remains forbidden for regular users.

The TanStack inventory surfaces expose `GET|POST|PUT|DELETE /api/weapons` and `GET|POST|PUT|DELETE /api/summons` for registry metadata, plus user-scoped copy operations at `/api/weapons/:id/copies` and `/api/summons/:id/copies`. Copy upserts are keyed by authenticated user, registry id, and `stars`; `transcendence_level` is stored independently, and quantity `0` removes that copy state.
- `PUT /api/[type]` - Update metadata/notes (validated via Zod).
- `DELETE /api/[type]` - Remove item.

### Inventory Copies
- `GET /api/[weapons|summons]/[id]/copies` - List owned copies.
- `POST /api/[weapons|summons]/[id]/copies` - Upsert a copy (`stars`, `quantity`, optional `transcendence_level`; weapons also accept awakening fields).

### Grids & Teams
- `GET /api/grids?element=[element]` - List authenticated-user grids for an element (includes Highlander readiness and linked-team counts).
- `GET /api/grids/[element]?grid_id=[id]` - Get a scoped grid and grouped mainhand/basic/extra and main/friend/sub/sub-aura slots.
- `POST /api/grids` - Create a new grid (accepts optional `highlanderEnabled` and `highlanderReason`).
- `POST /api/grids/[element]` - Upsert or clear a scoped grid weapon/summon slot. Slot payloads accept `stars` and `transcendenceLevel`/`transcendence_level`. Weapon slots also accept optional user-owned `weaponCopyId`, `keySkill2`, and `keySkill3`; summon slots accept optional user-owned `summonCopyId`.
- `PUT|PATCH /api/grids/[element]` - Update scoped grid metadata (accepts `highlanderEnabled` and `highlanderReason`).
- `DELETE /api/grids/[element]` - Delete a grid only after linked teams are removed; returns `GRID_LINKED` on conflict.
- `GET /api/teams` - List authenticated-user teams with scoped grid and character slot details.
- `POST /api/teams` - Create a team; the linked grid must belong to the user and match the team element.
- `PUT|PATCH /api/teams` - Update team metadata and replace character slots. Character slot payloads accept `isEssential` and `slotRole` values: `Standard`, `Sacrifice`, or `Swap Target`; slots 0–4 and character uniqueness are enforced.
- `DELETE /api/teams` - Delete one authenticated-user team; linked grids remain protected by the grid deletion `GRID_LINKED` check.

### Account Profile

- `GET /api/profile` — Returns the current stored account profile. Always returns `200`. If no profile row exists, returns a default shape with null stored fields and `hard_mode_unlocked: false`.
- `PUT /api/profile` — Upserts stored profile fields. All fields are optional; omitted fields are not overwritten on an existing row. Returns the full updated profile shape on success.

Fields: `rank` (integer or null, min 1), `default_mc_class` (string or null, max 64), `master_level` (integer 0–30 or null), `hard_mode_unlocked` (boolean), `notes` (string or null, max 500). `updated_at` is server-managed (Unix ms) and is never accepted from the client.

### Setup Guides

- `GET /api/setups` — List setup guides. Requires authentication. Anonymous requests receive `401 UNAUTHORIZED`. Authenticated regular users receive published guides only; authenticated administrators (`users.role = 'admin'`) receive all published and draft guides.
- `GET /api/setups/:slug` — Get a setup guide by slug. Returns `404 NOT_FOUND` if the slug does not exist or if unpublished and requested by a non-admin.
- `POST /api/setups` — Create a new setup guide. Requires admin authorization (`users.role = 'admin'`).
- `PUT /api/setups/:slug` — Update an existing setup guide. Requires admin authorization.
- `DELETE /api/setups/:slug` — Delete a setup guide. Requires admin authorization.

Public web pages (`/setups` and `/setups/$slug`) load published guides directly via server functions (`app/lib/ssr-loader.functions.ts`) rather than calling these authenticated API endpoints.

### Public Export Settings

- `GET /api/settings/public-export/status` — Returns `{ enabled, slug, url }`.
- `POST /api/settings/public-export/enable` — Generates a slug if missing, enables export, returns the status shape.
- `POST /api/settings/public-export/disable` — Disables export, retains slug, returns the status shape.
- `POST /api/settings/public-export/regenerate` — Generates a new slug, enables export, returns the status shape. Note: Rate-limiting for these endpoints is deferred.

### Unite & Fight

- `GET /api/unite-and-fight` — Returns the current stored Unite & Fight tier. Always returns `200`. If no row exists, returns `{ "tier": null, "updated_at": null }`.
- `PUT|PATCH /api/unite-and-fight` — Upserts the authenticated user’s Unite & Fight tier. Returns the full updated shape on success.

### Readiness

- `GET /api/readiness` — Returns authenticated-user element readiness, AI export checks, grid/team diagnostics, and recurring-task summary. Canonical registry metadata is shared, while copy, grid, team, and task state is user-scoped.

Fields: `tier` (string or null). Valid tier values are `'Tier 1'`, `'Tier 2'`, `'Tier 3'`, `'Tier 4'`, or `'Nightmare'`. Passing `null` clears the tier. `updated_at` is server-managed (Unix ms) and is never accepted from the client.

### Eternals

- `GET /api/eternals` — Returns all 10 Eternal progression rows ordered by canonical seed order. Always returns `200`. Rows are pre-seeded by migration; if somehow absent, returns an empty array.
- `PUT /api/eternals/:name` — Upserts progression fields for a single Eternal by name. `:name` must match a canonical Eternal name exactly (URL-encoded). Returns the full updated row on success.

Fields (all optional on `PUT`): `obtained` (boolean), `uncap_stage` (integer 0–5), `revenant_weapon` (boolean), `revenant_weapon_flb` (boolean), `transcendence_stage` (integer; valid values: `0`, `515`, `520`, `525`, `530`, `535`). Deprecated aliases `domain_weapon` and `domain_weapon_flb` are still accepted and returned during the 2.1 compatibility window. `updated_at` is server-managed (Unix ms) and is never accepted from the client.

Singleton enforcement: rows are seeded at migration time keyed by name. Updates use `onConflictDoUpdate` on the primary key.

### Evokers

- `GET /api/evokers` — Returns all 10 Evoker progression rows ordered by canonical seed order. Always returns `200`. Rows are pre-seeded by migration; if somehow absent, returns an empty array.
- `PUT /api/evokers/:name` — Upserts progression fields for a single Evoker by name. `:name` must match a canonical Evoker name exactly (URL-encoded). Returns the full updated row on success.

Fields (all optional on `PUT`): `obtained` (boolean), `uncap_stage` (integer 0–5), `sephira_domain` (boolean), `nwf_weapon_stage` (integer 0–3). Deprecated aliases `domain_summon` and `providence_key_stage` are still accepted and returned during the 2.1 compatibility window. `updated_at` is server-managed (Unix ms) and is never accepted from the client.

Singleton enforcement: rows are seeded at migration time keyed by name. Updates use `onConflictDoUpdate` on the primary key.

## 2. Services

### Sync
- `GET /api/wiki` — Admin-only same-origin compatibility proxy for the browser sync tool. It accepts only the configured Cargo queries and bounded MediaWiki `imageinfo`/`parse` requests, always targets `https://gbf.wiki/api.php`, and forces JSON output. Unknown actions, tables, fields, parameters, oversized pages, and unbounded title lists are rejected with `400 VALIDATION_ERROR`. Upstream status and a sanitized response body are preserved for diagnostics; responses are not cached.
- `POST /api/sync/import/characters` — Import one complete character registry snapshot. Accepts an administrator session or the dedicated `WIKI_SYNC_IMPORT_TOKEN` bearer secret.
- `POST /api/sync/import/weapons` — Import one complete weapon registry snapshot with the same authentication options.
- `POST /api/sync/import/summons` — Import one complete summon registry snapshot with the same authentication options.

The bearer secret is scoped to these three POST routes and creates no user session. It is accepted only over HTTPS, except on loopback, and does not enable CORS. The existing browser path still requires an administrator session. The sync page first tries the public Wiki endpoint from the browser and falls back to `/api/wiki` when browser CORS blocks the direct request. The proxy is a bounded compatibility path and does not bypass Wiki challenges.

Each request must contain the complete registry snapshot for one type. The API rejects bodies above 2 MiB, more than 3,000 rows, unsupported fields, and invalid row values before running SQL. It builds all upsert statements and executes them in one atomic D1 batch; a failure leaves the previous registry unchanged. The caller can safely replay the same snapshot.

The request payload can include `image_file` and `image_url`. `image_synced_at` is accepted for compatibility but ignored; the server manages image freshness. When image values are omitted, existing stored image values are preserved.

These endpoints use SQL-level Drizzle upserts keyed by canonical registry name. Registry metadata is updated, but user/copy data is preserved:

- characters: per-user `is_owned`, `notes` from `character_ownership` (not legacy registry columns)
- weapons: `weapon_copies`
- summons: `summon_copies`

#### Import response shape

Successful responses include backward-compatible fields for the sync tool:

- `success`
- `type`
- `received`
- `processed`
- `upserted`
- `inserted`
- `updated`
- `failed`
- `total`
- `chunks`
- `chunkSize`
- `durationMs`

Failures use the standard API error shape. They never include upstream response bodies or a partial committed count.

### Exceptions

The sync import endpoints (`POST /api/sync/import/characters`, `/weapons`, `/summons`) use the standard API error shape on failure:

```json
{
  "error": "Registry import failed.",
  "code": "INTERNAL_ERROR"
}
```

An import error does not report a partial committed count because the full registry batch rolls back.

The following endpoints are retired tombstones and return `410 Gone` with `{ success: false, error: string }`:

- `GET /api/sync/status`
- `POST /api/sync/characters`
- `POST /api/sync/weapons`
- `POST /api/sync/summons`
- `GET|PUT /api/routine`

`POST /api/backup/import` returns the backup restore contract shape `{ success, error }` and is also an intentional exception.

### Setup Guides (`/api/setups`)

- **GET `/api/setups`**: Authenticated listing of setup guides. Anonymous callers and callers with a missing, invalid, or expired `auth_session` receive `401 UNAUTHORIZED`. Authenticated users with `role = 'user'` receive published guides only; authenticated users with `role = 'admin'` receive all guides, including drafts. Without `?slug`, the response is a direct JSON array. With `?slug=...`, the response is a direct guide object, filtered by the caller's published/draft visibility, or `404 NOT_FOUND` when unavailable.
- Public `/setups` and `/setups/$slug` page loaders do not call this API. They use a separate published-only server-function boundary so the public page contract and authenticated API contract remain distinct.
- **POST `/api/setups`**: Admin endpoint (`users.role = 'admin'` required). Creates a new database-backed setup guide. Body expects `{ slug, title, summary, element, contentType, difficulty, teamType, tags, published, sections, setup }`. Returns HTTP 201.
- **PUT `/api/setups`**: Admin endpoint (`users.role = 'admin'` required). Updates an existing database-backed setup guide by `id` or `slug`. Returns HTTP 200.
- **DELETE `/api/setups?id=...`**: Admin endpoint (`users.role = 'admin'` required). Deletes a database-backed setup guide by `id`. Returns HTTP 200.


### Export (`/api/export/roster`)

**GET** `/api/export/roster`
Returns a JSON representation of the player's account. The default payload is optimized for AI consumption and keeps the registry compact.

**GET** `/share/[slug]`
Public, unauthenticated, read-only profile showcase rendered as HTML. Accessed via a generated 16-character slug if the user has enabled public export. Returns 404 for unknown slugs or if public export is disabled. Includes dynamic SEO, Open Graph, Twitter Card, and `ProfilePage` JSON-LD metadata derived from controlled roster summary fields.

**GET** `/share/[slug]/json`
Raw AI-ready roster export for the same public share slug. Returns the same JSON export payload used by `/api/export/roster`, including support for scoped export selectors. Returns 404 for unknown slugs or if public export is disabled.

#### `/api/export/roster` Query Parameters

- **`scope`**: (Optional) The granularity of the export. Defaults to `full`.
  - `full`: Complete account representation.
  - `owned-characters`: Only owned characters, grouped by element.
  - `characters`: Characters for a specific element (requires `element`).
  - `team`: Saved team for a specific element (requires `element`).
  - `element`: Compact package for one element, including roster, team, grid, and referenced items (requires `element`).
- **`include_unowned`**: (Optional) Boolean string (`true` or `false`). Defaults to `false`. When `true`, includes all unowned weapons and summons in the registry instead of filtering them.
- **`include_unowned_characters`**: (Optional) Boolean string (`true` or `false`). Defaults to `true`. When `false`, omits unowned character registry rows from the `characters` array. Owned characters are always included.
- **`characters`**: (Optional) String (`'all'` or `'owned'`). Defaults to `'all'`. `all` includes the full character registry, while `owned` restricts exports to owned characters only. If `include_unowned_characters` is explicitly provided, it takes precedence over `characters`.
- **`include`**: (Optional) Comma-separated list of root-level keys to keep in the export payload. Examples: `characters,weapons`, `grids,teams`, `profile,unite_and_fight`. `meta` and `summary` are always included, even if omitted here. Unknown keys are ignored.
- **`include_character_details`**: (Optional) Boolean string (`true` or `false`). Defaults to `false`. When `true`, character objects include the optional detailed `wiki_details` payload synced from GBF Wiki pages.
- **`prompt_optimized`**: (Optional) Boolean string (`true` or `false`). Defaults to `false`. When `true`, unowned character rows omit empty optional text fields, default `is_favorite: false`, and default `awakening_level: 0` while keeping owned character rows and grid/team/weapon/summon data explicit.
- **`format`**: (Optional) String (`'nested'` or `'compact'`). Defaults to `'nested'`. When `compact`, grid weapon slots emit `weapon_id` references and grid summon slots emit `summon_id` references instead of inline objects. Unresolved slots fall back to inline objects. `meta.format` and `summary.payload_stats.format` always reflect the active mode.
- **`recurring_tasks`**: (Optional) String (`'full'`, `'summary'`, `'pending'`, or `'none'`). Defaults to `'full'`. `full` emits the complete recurring-task payload. `summary` keeps only the completion totals. `pending` keeps the completion totals plus only currently pending tasks. `none` removes the `recurring_tasks` block entirely.

#### `/share/[slug]/json` Query Parameters

- **`include_unowned`**: (Optional) Boolean string (`true` or `false`). Defaults to `false`. When `true`, includes all unowned weapons and summons in the registry instead of filtering them.
- **`include_unowned_characters`**: (Optional) Boolean string (`true` or `false`). Defaults to `true`. When `false`, omits unowned character registry rows from the `characters` array. Owned characters are always included.
- **`characters`**: (Optional) String (`'all'` or `'owned'`). Defaults to `'all'`. `all` includes the full character registry, while `owned` restricts exports to owned characters only. If `include_unowned_characters` is explicitly provided, it takes precedence over `characters`.
- **`scope`**: (Optional) The granularity of the export. Defaults to `full`.
  - `full`: Complete account representation.
  - `owned-characters`: Only owned characters, grouped by element.
  - `characters`: Characters for a specific element (requires `element`).
  - `team`: Saved team for a specific element (requires `element`).
  - `element`: Compact package for one element, including roster, team, grid, and referenced items (requires `element`).
- **`element`**: (Optional, required for `characters`, `team`, and `element` scopes) String element selector. Supported values: `Fire`, `Water`, `Earth`, `Wind`, `Light`, `Dark`, `Any`.
- **`include`**: (Optional) Comma-separated list of root-level keys to keep in the export payload. Examples: `characters,weapons`, `grids,teams`, `profile,unite_and_fight`. `meta` and `summary` are always included, even if omitted here. Unknown keys are ignored.
- **`include_character_details`**: (Optional) Boolean string (`true` or `false`). Defaults to `false`. When `true`, character objects include the optional detailed `wiki_details` payload synced from GBF Wiki pages.
- **`format`**: (Optional) String (`'nested'` or `'compact'`). Defaults to `'nested'`. When `compact`, grid weapon slots emit `weapon_id` references and grid summon slots emit `summon_id` references instead of inline objects. Unresolved slots fall back to inline objects. `meta.format` and `summary.payload_stats.format` always reflect the active mode.
- **`recurring_tasks`**: (Optional) String (`'full'`, `'summary'`, `'pending'`, or `'none'`). Defaults to `'full'`. `full` emits the complete recurring-task payload. `summary` keeps only the completion totals. `pending` keeps the completion totals plus only currently pending tasks. `none` removes the `recurring_tasks` block entirely.

Query parameter behavior matches `GET /api/export/roster` for the supported export selectors. `scope` and `element` are supported here and follow the same validation rules as the authenticated export endpoint.

The public raw JSON route respects the same export selectors as `/api/export/roster`. The HTML public profile at `/share/[slug]` ignores query parameters and always renders the share showcase.

**Schema Version:** `2.2.0`

#### Key Object Structures

- **`meta`**: Contains `schema_version`, `generated_at`, `export_type`, `format`, and important `notes` regarding interpreting the payload.
- **`profile`**: Stored account context plus derived account-size/progression counts for downstream AI advisors. This key appears after `meta` and before `readiness_summary`. Stored fields include `rank`, `default_mc_class`, `master_level`, `hard_mode_unlocked`, and `notes`. `profile.derived` values are computed from the same export snapshot as the rest of the payload, so they are internally consistent with the exported data but should not be treated as separate live database counts.
- **`unite_and_fight`**: Stored Unite & Fight tier representation for downstream AI advisors. This key appears after `profile` and before `eternals`. Structure: `{ "tier": string | null }`. The `updated_at` timestamp is intentionally omitted from the export payload.
- **`eternals`**: Array of 10 Eternal progression objects in canonical seed order. Boolean fields (`obtained`, `revenant_weapon`, `revenant_weapon_flb`) are serialized as booleans; `transcendence_stage` is an integer. Deprecated aliases `domain_weapon` and `domain_weapon_flb` are included for now. `id` and `updated_at` are intentionally omitted. This key appears after `unite_and_fight` and before `evokers`.
- **`evokers`**: Array of 10 Evoker progression objects in canonical seed order. Boolean fields (`obtained`, `sephira_domain`) are serialized as booleans; `uncap_stage` and `nwf_weapon_stage` are integers. Deprecated aliases `domain_summon` and `providence_key_stage` are included for now. `id` and `updated_at` are intentionally omitted. This key appears after `eternals` and before `sandbox_zones`.
- **`sandbox_zones` / `proud_quests`**: Progression trackers for Replicard Sandbox and Proud free quest clear state. These keys appear after `evokers` and before `readiness_summary`.
- **`readiness_summary`**: High-level status of the account, including incomplete team count, empty grid count, a derived `overall_status`, and AI export checks generated from the exported account state.
- **`summary.payload_stats`**: Export size/count guidance for downstream agents, including registry counts, the UTF-8 byte length of the final JSON payload in `estimated_json_bytes`, `format`, `prompt_optimized`, and `unowned_characters_excluded`.
- `include` never removes `meta` or `summary`; those blocks always remain for schema and payload statistics.
- **`characters`**: Flat array of characters. Timestamps are intentionally omitted. Includes `is_owned` in snake_case. Schema `2.2.0` also includes character ownership QoL fields across full, owned-characters, characters-by-element, and element package scopes: `level`, `awakening_type`, `awakening_level`, `emp_notes`, `ring_earring_notes`, `role_tags`, and `is_favorite`.
  - `level`, `awakening_type`, and `awakening_level`: Stored character readiness fields from the roster editor.
  - `emp_notes`, `ring_earring_notes`, and `role_tags`: User-authored planning context for EMP investment, ring/earring notes, and team-role labels. External AI agents should cite these as user notes, not verified game mechanics.
  - `is_favorite`: User preference signal. It can guide prioritization but does not prove objective meta priority.
  - `wiki_details`: Optional phase-1 detailed GBF Wiki payload when synced through `/sync-tool` and requested with `include_character_details=true`, containing parsed stats, charge attack, skills, and support skills. This is raw character detail JSON preserved on the character row for future normalization.
- **`weapons` / `summons`**: Registry payload with exact copy state. By default, only owned items are exported.
  - `is_owned`: Boolean indicating possession.
  - `total_copies`: Total quantity.
  - Weapon registry objects use `is_highlander_eligible` in snake_case. Registry timestamps are intentionally omitted.
  - Weapon `copies`: Array containing `stars`, `quantity`, `transcendence_level`, `awakening_type`, `awakening_level`, `notes`, `skill_level`, `plus_marks`, `ax_skills`, and `is_favorite`.
  - Summon `copies`: Array containing `stars`, `quantity`, `transcendence_level`, `notes`, `plus_marks`, `sub_aura_relevance`, and `is_favorite`.
  - Copy QoL fields are copy-specific readiness signals. External AI agents should treat weapon `skill_level`, weapon/summon `plus_marks`, weapon `ax_skills`, and summon `sub_aura_relevance` as inventory quality/context fields, not global registry metadata.
- **`grids`**: Object keyed by element (for example `grids.Fire`, `grids.Water`). Lists weapons/summons grouped by slot.
  - Grid weapon and summon slots include `slot_index`, `stars`, and `transcendence_level`; `transcendence_level` is distinct from uncap stars and ranges from 0 to 5.
  - In compact mode, grid weapon slots use `weapon_id` instead of inline `weapon` objects, and grid summon slots use `summon_id` instead of inline `summon` objects. When a slot cannot be resolved through the top-level lookup arrays, the inline object is retained as a fallback.
  - A null slot uses `weapon_id: null` or `summon_id: null` in compact mode instead of omitting the key.
  - Grid weapon slots also include a nullable string `augmentation` field containing the name of any attached Pendulums, Gauph Keys, or Transcendence Keys.
  - Grid weapon slots include `weapon_copy_id`, `key_skill_2`, and `key_skill_3`. Copy IDs bind slots to exact inventory copies when available; key fields are structured Dark Opus, Draconic, or Ultima key metadata.
  - Grid summon slots include `summon_copy_id` when the slot is bound to an exact inventory copy.
  - Nested grid `weapon` and `summon` registry objects omit registry timestamps; nested weapons use `is_highlander_eligible`.
  - `highlander`: Object containing `enabled: boolean` (authoritative) and `reason: string | null`. Evaluates duplicate weapon names and readiness metrics **only** when `enabled` is `true`. If `enabled` is `false`, it returns a clean `{ "enabled": false }` state.
- **`teams`**: Object keyed by element.
  - `id`: Numeric team ID.
  - `name`: Team name.
  - `is_complete`: Boolean determining if the team is viable.
  - `missing_setup`: Array of strings explaining why `is_complete` is false.
  - `linked_grid_id`: ID of the linked grid, if any.
  - `mc`: Object containing `class`, `skills` (trimmed strings without empty values), `notes`, and `mainhand_note`.
  - `characters`: Array of characters explicitly defined with `slot_index`, `position` (`frontline`, `backline`, or `sub`), `character_id`, `character_name`, `element`, `is_essential`, and `slot_role`.
- **`recurring_tasks`**: Period-aware daily, weekly, and monthly task tracker state plus completion totals for external AI advisors. Shape depends on `recurring_tasks` query mode: `full` includes `generated_at`, `daily`, `weekly`, `monthly`, and `summary`; `summary` includes only `summary`; `pending` includes `generated_at`, filtered `daily`/`weekly`/`monthly` arrays of pending tasks, and `summary`; `none` omits the block entirely.
- **Deprecated summary buckets**: The export no longer emits legacy placeholder arrays such as `grand_characters`, `providence_summons`, or `revans_weapons`. Note: `eternals`, `evokers`, `sandbox_zones`, and `proud_quests` **are** part of the authoritative export contract as of schema version `2.1.0` and remain present in schema `2.2.0`; they appear as first-class progression arrays before `readiness_summary`.

### Database Backup (`/backup`)

The `/backup` page is a power-user database portability tool for moving the current user's D1/SQLite account state between local Wrangler and production Cloudflare D1 environments.

This backup system is separate from `/api/export/roster`. The roster export is optimized for AI analysis, while database backup/export preserves raw user-owned table rows for account restore. Shared registry tables (`characters`, `weapons`, `summons`, and `recurring_task_templates`) are not included in user backups and can be re-synced.

- `GET /api/backup/status` - Returns current user's scoped table counts and backup schema metadata.
- `GET /api/backup/export` - Downloads a JSON backup containing current user's managed account tables only.
- `POST /api/backup/import` - Restores a user backup into the current account after validating the backup user metadata.
- `POST /api/backup/reset` - Clears current user's copy-state data or clears and seeds deterministic Wind Omega test data.

Backups from the single-tenant database format are not compatible with the multi-tenant backup format. The backup payload now has `backup_type: "mikhagbf_user_backup"` and includes `meta.user_id`; imports reject backups created for a different user.

Backup schema version is `9`. Schema `9` backups include the Phase 3B-2 roster QoL fields in raw table form:

- `weapon_copies`: `plus_marks`, `ax_skills`, `skill_level`, `is_favorite`
- `summon_copies`: `plus_marks`, `sub_aura_relevance`, `is_favorite`
- `character_ownership`: `level`, `awakening_type`, `awakening_level`, `emp_notes`, `ring_earring_notes`, `role_tags`, `is_favorite`

Imports also accept schema `8` and `7` backups for compatibility. Schema `8` backups receive safe defaults for missing weapon/summon QoL columns and do not contain `character_ownership` rows. Schema `7` backups map deprecated progression columns to the renamed columns during validation.

Restore is destructive: `/api/backup/import` performs a full database overwrite after validating the backup type, schema version, table set, row columns, scalar JSON values, user scope metadata, exact confirmation phrase, and destructive restore opt-in. It is not a merge/import tool.

The `/backup` page performs convenience-only client preview validation when a JSON file is selected. It shows filename, file size, backup type, schema version, generated date, total rows, and per-table counts, but server validation remains authoritative. Export, restore, clear, and seed actions expose visible in-progress, success, and error results; failed responses display safe user-facing messages and error codes when provided.

### `POST /api/backup/reset`
- **Request:** `{"action": "clear" | "seed", "confirmation": "DELETE ALL ACCOUNT COPY STATE" | "SEED DUMMY TEST DATA"}`
- **Response:** `200 OK`
- **Notes:** Destructive. Clear affects only the signed-in account. Dummy seeding also writes shared registry data and requires an administrator in the local or e2e stage.

## Setup Utilities

Setup utilities offer irreversible and destructive operations scoped per-user. They do not operate on standard CRUD patterns.

### `POST /api/setup/clear-account`
- **Request:** `{"confirmation": "RESET TO CLEAN SLATE"}`
- **Response:** `200 OK` `{"success": true, "message": "Account data cleared."}`
- **Notes:** Purges the current user's copy-state, grids, teams, and progression data safely. Global registry remains untouched.

### `POST /api/setup/create-simple-account`
- **Request:** `{"confirmation": "CREATE SIMPLE ACCOUNT"}`
- **Response:** `200 OK` `{"success": true, "message": "Starter account initialized."}`
- **Notes:** Clears account and seeds a Rank 120 Wind Omega preset.

`clear` deletes copy-state/user setup tables (`weapon_copies`, `summon_copies`, grids, teams, recurring task status/customization rows) and resets profile/progression flags while preserving canonical character, weapon, summon, and recurring task template registries. `seed` performs the same clear first, then inserts the deterministic Wind Omega test fixture for local simulator QA.

### Recurring Tasks
- `GET /api/recurring-tasks` — Lists seeded task templates with authenticated-user status/customization, period keys, and effective priorities.
- `POST /api/recurring-tasks/[template_id]/complete` — Marks the current or supplied `period_key` complete.
- `POST /api/recurring-tasks/[template_id]/uncomplete` — Clears completion for the current or supplied period.
- `POST /api/recurring-tasks/[template_id]/skip` — Skips a period with an optional `skip_reason`.
- `PUT /api/recurring-tasks/[template_id]/customize` — Upserts user-scoped `is_enabled`, `custom_priority`, and `custom_notes`.

Default recurring templates include 2026-era daily high-rank chores for Magna II Pro skips, Revans progression hosts, and Replicard Sandbox AAP/luster farming.

## 3. Data Standards

- **Timestamps**: Numeric integers (Unix ms).
- **Highlander**: Validated across basic/extra slots, ignoring Mainhand.
- **Recurring task totals**: `daily_completed`, `weekly_completed`, and `monthly_completed` are derived from the exported task statuses.
- **Registry timestamps**: Omitted from export payloads by design.

---

## 4. Deprecated

> [!WARNING]
> Server-side fetchers below are prone to **403 Forbidden** errors. Use browser-side `/api/sync/import/` instead.

- `POST /api/sync/characters`
- `POST /api/sync/weapons`
- `POST /api/sync/summons`

### Legacy Routine API

The legacy routine endpoint is retired and replaced by the canonical Recurring Tasks system.

- `GET|PUT /api/routine` - Returns `410 Gone`.
- `/routine` (UI) - Redirects to `/recurring-tasks`.
