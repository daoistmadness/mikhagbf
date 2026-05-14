# [API.md]
# [API endpoint documentation and data standards]
# [Tech Stack: SvelteKit / Bun / Cloudflare D1]

# API Reference

All endpoints return JSON and expect `application/json`.

## 1. Resource CRUD

### Characters, Weapons, & Summons

- `GET /api/[type]` - List all items.
- `POST /api/[type]` - Create registry item (validated via Valibot).
- `PUT /api/[type]` - Update metadata/notes (validated via Valibot).
- `DELETE /api/[type]` - Remove item.

### Inventory Copies
- `GET /api/[weapons|summons]/[id]/copies` - List owned copies.
- `POST /api/[weapons|summons]/[id]/copies` - Upsert a copy (stars, quantity).

### Grids & Teams
- `GET /api/grids/[element]` - Get active grid.
- `POST /api/grids/[element]` - Save grid config.
- `GET /api/teams` - List teams.
- `POST /api/teams` - Save/Update team (binds characters to grid).

## 2. Services

### Sync
- `POST /api/sync/import/[type]` - Batch import from browser sync.

### Export (`/api/export/roster`)

**GET** `/api/export/roster`
Returns a JSON representation of the player's account. Scoped exports are recommended for AI chats to reduce payload size and latency.

#### Query Parameters

- **`scope`**: (Optional) The granularity of the export. Defaults to `full`.
  - `full`: Complete account representation.
  - `owned-characters`: Only owned characters, grouped by element.
  - `characters`: Characters for a specific element (requires `element`).
  - `team`: Saved team for a specific element (requires `element`).
  - `element`: Compact package for one element, including roster, team, grid, and referenced items (requires `element`).
- **`include_unowned`**: (Optional) Boolean string (`true` or `false`). Defaults to `false`. When `true`, includes all unowned weapons and summons in the registry instead of filtering them.

**Schema Version:** `1.0.0`

#### Key Object Structures

- **`meta`**: Contains `schema_version`, `generated_at`, `export_type`, and important `notes` regarding interpreting the payload.
- **`readiness_summary`**: High-level status of the account, detailing the count of incomplete teams and empty grids.
- **`characters`**: Flat array of characters. Does not contain internal timestamps. Includes an `is_owned` boolean.
- **`weapons` / `summons`**: Output with exact copy states. By default, only owned items (`is_owned: true`) are exported to save payload size.
  - `is_owned`: Boolean indicating possession.
  - `total_copies`: Total quantity.
  - `copies`: Array containing `stars`, `quantity`, `awakening_type` (weapons only), `awakening_level`, and `notes`.
- **`grids`**: Object keyed by element (e.g., `grids.Fire`, `grids.Water`). Lists all weapons/summons grouped by slot, along with highlander metrics and linked team counts.
- **`teams`**: Object keyed by element.
  - `id`: Numeric team ID.
  - `name`: Name of the team.
  - `is_complete`: Boolean determining if the team is viable (has a matching linked grid, MC class, and at least 1 MC skill).
  - `missing_setup`: Array of strings explaining why `is_complete` is false.
  - `linked_grid_id`: ID of the linked grid, if any.
  - `mc`: Object containing `class`, `skills` (trimmed strings without empty values), `notes`, and `mainhand_note`.
  - `characters`: Array of characters explicitly defined with `slot_index`, `position` (`frontline` or `backline` or `sub`), `character_id`, `character_name`, `element`, and `is_essential`.
- **`recurring_tasks`**: Period-aware daily, weekly, and monthly task tracker state plus completion totals for external AI advisors. (Replaces the legacy `routine` object).

### Recurring Tasks
- `GET /api/recurring-tasks`
- `POST /api/recurring-tasks/[template_id]/complete`
- `POST /api/recurring-tasks/[template_id]/uncomplete`
- `POST /api/recurring-tasks/[template_id]/skip`
- `PUT /api/recurring-tasks/[template_id]/customize`

## 3. Data Standards

- **Timestamps**: Numeric integers (Unix ms).
- **Highlander**: Validated across basic/extra slots, ignoring Mainhand.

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
