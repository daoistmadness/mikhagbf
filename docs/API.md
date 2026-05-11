# API Reference (API.md)

All endpoints return JSON and expect `Content-Type: application/json` for requests with bodies.

## 1. Resource CRUD Endpoints

Endpoints for managing individual roster items.

### **Characters**

- **`GET /api/characters`**: Returns all characters.
- **`POST /api/characters`**: Create a new character (registry).
- **`PUT /api/characters`**: Update character notes/ownership (requires `id`).
- **`DELETE /api/characters`**: Delete a character.

### **Weapons**

- **`GET /api/weapons`**: Returns all weapons, including an array of `copies` per weapon.
- **`POST /api/weapons`**: Create a new weapon (registry).
- **`PUT /api/weapons`**: Update weapon registry metadata (Name, Element, Type, Series).
- **`DELETE /api/weapons`**: Delete a weapon registry item (and all its copies).

#### **Weapon Copies**

- **`GET /api/weapons/[id]/copies`**: Returns all inventory copies for a specific weapon.
- **`POST /api/weapons/[id]/copies`**: Upsert an inventory copy.
  - Payload: `{ "stars": 0-5, "quantity": number, "awakening_type": string, "awakening_level": 0-9, "notes": string }`
  - Note: Setting `quantity: 0` deletes the copy for that star level.

### **Summons**

- **`GET /api/summons`**: Returns all summons, including an array of `copies`.
- **`POST /api/summons`**: Create a new summon (registry).

#### **Summon Copies**

- **`GET /api/summons/[id]/copies`**: Returns all inventory copies for a specific summon.
- **`POST /api/summons/[id]/copies`**: Upsert an inventory copy.
  - Payload: `{ "stars": 0-5, "quantity": number, "notes": string }`

### **Grids**

- **`GET /api/grids/[element]`**: Returns the latest grid for an element.
- **`POST /api/grids/[element]`**: Update/Save the grid configuration.
- **`DELETE /api/grids/[element]`**: Delete a grid (forbidden if linked to a Team).

### **Teams**

- **`GET /api/teams`**: Returns all teams grouped by element.
- **`POST /api/teams`**: Create or update a team.
  - Payload: `{ "id": number (optional), "name": string, "element": string, "type": string, "grid_id": number, "mc_class": string, "characters": Array<{ characterId: number, slotIndex: 0-4, isEssential: boolean }> }`
- **`DELETE /api/teams`**: Delete a team (requires `id` in payload).

---

## 2. Infrastructure & Data Endpoints

### **Sync Service**
- **`POST /api/sync/import/[characters|weapons|summons]`**: Batch import registry items from the wiki.
  - **Request Body**: `{ rows: [...] }`
  - **Logic**: Performs a batch upsert. Matches existing records by name.
  - **Preservation**: Does NOT overwrite `is_owned`, `stars`, `notes`, or `quantity`.

### **Export Service**
- **`GET /api/export/roster`**: Aggregates all owned characters, weapons (with copies), summons (with copies), and teams into a structured JSON payload for AI agents.

## 3. Data Standards

### **Timestamps**
All `createdAt` and `updatedAt` fields are numeric integers (millisecond unix epoch).

### **Highlander Validation**
Grids are checked for duplicates across `basic` and `extra` slots, respecting the `isHighlanderEligible` flag.

---

## 5. Deprecated Endpoints

> [!WARNING]
> The following endpoints are server-side fetchers and are prone to **403 Forbidden** errors due to Cloudflare IP flagging. Use the `/api/sync/import/` endpoints instead via the `Sync Tool` UI.

- `POST /api/sync/characters`
- `POST /api/sync/weapons`
- `POST /api/sync/summons`
