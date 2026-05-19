# [API.md]
# [API endpoint documentation and data standards]
# [Tech Stack: SvelteKit / Bun / Cloudflare D1]

# API Reference

All endpoints return JSON and expect `application/json`.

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
| `VALIDATION_ERROR` | 400 | Request body or parameters failed validation |
| `CONFLICT` | 409 | Generic resource conflict |
| `GRID_LINKED` | 409 | Grid deletion blocked by a linked active team |
| `INTERNAL_ERROR` | 500 | Unhandled server error |

New endpoints must use `apiError` from `src/lib/server/api-response.ts` and must use a code from the table above. To add a new code, update both the `ErrorCode` type and this table in the same patch.

Validation failures may include an optional `issues` array with structured validation details.

## 1. Resource CRUD

### Characters, Weapons, & Summons

- `GET /api/[type]` - List all items.
- `POST /api/[type]` - Create registry item (validated via Valibot).
- `PUT /api/[type]` - Update metadata/notes (validated via Valibot).
- `DELETE /api/[type]` - Remove item.

### Inventory Copies
- `GET /api/[weapons|summons]/[id]/copies` - List owned copies.
- `POST /api/[weapons|summons]/[id]/copies` - Upsert a copy (`stars`, `quantity`, optional `transcendence_level`; weapons also accept awakening fields).

### Grids & Teams
- `GET /api/grids?element=[element]` - List grids for an element (includes `highlanderEnabled` and `highlanderReason`).
- `GET /api/grids/[element]?grid_id=[id]` - Get details of a specific grid (includes `highlanderEnabled` and `highlanderReason`).
- `POST /api/grids` - Create a new grid (accepts optional `highlanderEnabled` and `highlanderReason`).
- `POST /api/grids/[element]` - Upsert or clear a grid weapon/summon slot. Slot payloads accept `stars` and optional `transcendence_level`.
- `PUT /api/grids/[element]` - Update grid metadata (accepts `highlanderEnabled` and `highlanderReason`).
- `DELETE /api/grids/[element]` - Delete a grid.
- `GET /api/teams` - List teams.
- `POST /api/teams` - Save/Update team (binds characters to grid).

## 2. Services

### Sync
- `POST /api/sync/import/characters` - Batch import character registry rows from browser sync.
- `POST /api/sync/import/weapons` - Batch import weapon registry rows from browser sync.
- `POST /api/sync/import/summons` - Batch import summon registry rows from browser sync.

These endpoints use SQL-level Drizzle upserts keyed by canonical registry name. Registry metadata is updated, but user/copy data is preserved:

- characters: `is_owned`, `notes`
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

Chunk failures return:

- `success: false`
- `type`
- `error`
- `failedChunk`
- `chunkSize`
- `sampleNames`
- `details`

### Exceptions

The sync import endpoints (`POST /api/sync/import/characters`, `/weapons`, `/summons`) return a batch result envelope instead of the standard error shape:

```json
{
  "success": false,
  "imported": 0,
  "errors": ["description of failure"]
}
```

These endpoints are intentional exceptions to the standard error convention.

The following endpoints are retired tombstones and return `410 Gone` with `{ success: false, error: string }`:

- `GET /api/sync/status`
- `POST /api/sync/characters`
- `POST /api/sync/weapons`
- `POST /api/sync/summons`
- `GET|PUT /api/routine`

`POST /api/backup/import` returns the backup restore contract shape `{ success, error }` and is also an intentional exception.

### Export (`/api/export/roster`)

**GET** `/api/export/roster`
Returns a JSON representation of the player's account. The default payload is optimized for AI consumption and keeps the registry compact.

#### Query Parameters

- **`scope`**: (Optional) The granularity of the export. Defaults to `full`.
  - `full`: Complete account representation.
  - `owned-characters`: Only owned characters, grouped by element.
  - `characters`: Characters for a specific element (requires `element`).
  - `team`: Saved team for a specific element (requires `element`).
  - `element`: Compact package for one element, including roster, team, grid, and referenced items (requires `element`).
- **`include_unowned`**: (Optional) Boolean string (`true` or `false`). Defaults to `false`. When `true`, includes all unowned weapons and summons in the registry instead of filtering them.
- **`include_character_details`**: (Optional) Boolean string (`true` or `false`). Defaults to `false`. When `true`, character objects include the optional detailed `wiki_details` payload synced from GBF Wiki pages.

**Schema Version:** `1.0.0`

#### Key Object Structures

- **`meta`**: Contains `schema_version`, `generated_at`, `export_type`, and important `notes` regarding interpreting the payload.
- **`readiness_summary`**: High-level status of the account, including incomplete team count, empty grid count, a derived `overall_status`, and AI export checks generated from the exported account state.
- **`summary.payload_stats`**: Export size/count guidance for downstream agents, including registry counts and the UTF-8 byte length of the final JSON payload in `estimated_json_bytes`.
- **`characters`**: Flat array of characters. Timestamps are intentionally omitted. Includes `is_owned` in snake_case.
  - `wiki_details`: Optional phase-1 detailed GBF Wiki payload when synced through `/sync-tool` and requested with `include_character_details=true`, containing parsed stats, charge attack, skills, and support skills. This is raw character detail JSON preserved on the character row for future normalization.
- **`weapons` / `summons`**: Registry payload with exact copy state. By default, only owned items are exported.
  - `is_owned`: Boolean indicating possession.
  - `total_copies`: Total quantity.
  - `copies`: Array containing `stars`, `quantity`, `transcendence_level`, `awakening_type` (weapons only), `awakening_level` (weapons only), and `notes`.
- **`grids`**: Object keyed by element (for example `grids.Fire`, `grids.Water`). Lists weapons/summons grouped by slot.
  - Grid weapon and summon slots include `stars` and `transcendence_level`; `transcendence_level` is distinct from uncap stars and ranges from 0 to 5.
  - Grid weapon slots also include a nullable string `augmentation` field containing the name of any attached Pendulums, Gauph Keys, or Transcendence Keys.
  - `highlander`: Object containing `enabled: boolean` (authoritative) and `reason: string | null`. Evaluates duplicate weapon names and readiness metrics **only** when `enabled` is `true`. If `enabled` is `false`, it returns a clean `{ "enabled": false }` state.
- **`teams`**: Object keyed by element.
  - `id`: Numeric team ID.
  - `name`: Team name.
  - `is_complete`: Boolean determining if the team is viable.
  - `missing_setup`: Array of strings explaining why `is_complete` is false.
  - `linked_grid_id`: ID of the linked grid, if any.
  - `mc`: Object containing `class`, `skills` (trimmed strings without empty values), `notes`, and `mainhand_note`.
  - `characters`: Array of characters explicitly defined with `slot_index`, `position` (`frontline`, `backline`, or `sub`), `character_id`, `character_name`, `element`, and `is_essential`.
- **`recurring_tasks`**: Period-aware daily, weekly, and monthly task tracker state plus completion totals for external AI advisors.
- **Deprecated summary buckets**: The export no longer emits special category arrays such as `grand_characters`, `eternals`, `evokers`, `providence_summons`, or `revans_weapons`. These were placeholder fields and are intentionally not part of the authoritative export contract.

### Database Backup (`/backup`)

The `/backup` page is a power-user database portability tool for moving the literal D1/SQLite database between local Wrangler and production Cloudflare D1 environments.

This backup system is separate from `/api/export/roster`. The roster export is optimized for AI analysis, while database backup/export preserves raw table rows for full database restore.

- `GET /api/backup/status` - Returns current table counts and backup schema metadata.
- `GET /api/backup/export` - Downloads a full JSON backup containing all managed database tables.
- `POST /api/backup/import` - Restores a full database backup into the current environment.

Restore is destructive: `/api/backup/import` performs a full database overwrite after validating the backup type, schema version, table set, row columns, and explicit restore confirmation. It is not a merge/import tool.

### Recurring Tasks
- `GET /api/recurring-tasks`
- `POST /api/recurring-tasks/[template_id]/complete`
- `POST /api/recurring-tasks/[template_id]/uncomplete`
- `POST /api/recurring-tasks/[template_id]/skip`
- `PUT /api/recurring-tasks/[template_id]/customize`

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
