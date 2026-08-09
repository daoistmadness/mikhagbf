# Spec: Registry Image URLs

Status: Awaiting confirmation

Scope:
- `schema.ts`
- `src/lib/wiki-audit.ts`
- `src/routes/api/sync/import/characters/+server.ts`
- `src/routes/api/sync/import/weapons/+server.ts`
- `src/routes/api/sync/import/summons/+server.ts`
- `src/lib/server/services/export-service.ts`
- `src/lib/server/services/characters-service.ts`
- `src/lib/server/services/weapons-service.ts`
- `src/lib/server/services/summons-service.ts`
- `PROJECT_CONTEXT.md`
- `docs/API.md`
- `docs/CHANGELOG.md`
- `tests/wiki-import.test.ts`
- `tests/export-service.test.ts`

## 1. Status

Proposed / Awaiting confirmation.

## 2. Summary

This specification describes adding image support to the global registry tables (`characters`, `weapons`, and `summons`). The filenames will be fetched from the GBF Wiki Cargo database using the browser-side synchronization tool. These filenames will be normalized to stable redirect URLs pointing to the wiki's public file redirects (`https://gbf.wiki/Special:Redirect/file/<filename>`). The normalized URLs will be exposed in list APIs and data exports to power a future visual grid-builder, while keeping prompt-optimized exports compact and per-user backups completely unaffected.

## 3. Current Registry Schema

The current authoritative schema in `schema.ts` defines these global registry tables:
- **`characters`**: `id` (integer PK), `name` (text unique), `element` (text enum), `version` (text enum), `wikiDetails` (json), `createdAt` (integer), `updatedAt` (integer)
- **`weapons`**: `id` (integer PK), `name` (text unique), `element` (text enum), `type` (text enum), `series` (text enum), `isHighlanderEligible` (boolean), `createdAt` (integer), `updatedAt` (integer)
- **`summons`**: `id` (integer PK), `name` (text unique), `element` (text enum), `series` (text enum), `createdAt` (integer), `updatedAt` (integer)

None of these tables currently store image paths, filenames, or asset IDs.

## 4. Current Wiki Cargo Queries and Row Formats

The wiki synchronization retrieves rows via the browser-side sync tool, routing through `/api/wiki` or direct browser requests to bypass Cloudflare WAF blocks.
Current tables and fields queried are:
- `characters`: `tables: 'characters'`, primary `fields: 'id,name,element,rarity,series,image'`, with page-title fallback `id,name,element,rarity,series,_pageName=link`
- `weapons`: `tables: 'weapons'`, `fields: 'id,name,element,rarity,type,series,awakening'`
- `summons`: `tables: 'summons'`, `fields: 'id,name,element,rarity,series'`

Sample incoming Cargo rows resemble:
- **Character**: `{ "title": { "id": "101", "_pageName": "Anila_Summer", "name": "Anila", "element": "fire", "rarity": "SSR", "series": "Summer", "style name": "Summer" } }`
- **Weapon**: `{ "title": { "id": "201", "name": "Test Sword", "element": "fire", "rarity": "SSR", "type": "sabre", "series": "Class Champion" } }`
- **Summon**: `{ "title": { "id": "301", "name": "Bahamut", "element": "dark", "rarity": "SSR", "series": "Six Dragon" } }`

## 5. Problem Statement

The application lacks visual identity for characters, weapons, and summons in roster lists, grid slot editors, and planning views. This makes slot selection less intuitive and compromises visual excellence. Adding hosted image URLs dynamically retrieved from the GBF Wiki will bridge this gap without bloating local storage or relying on custom server-side scraping.

## 6. Goals

- Store a stable, normalized image URL for each character, weapon, and summon registry item.
- Update the browser-side sync queries and backend importers to extract and store image data.
- Avoid computing or hardcoding MD5-hashed storage subdirectories (`/images/a/a2/...`).
- Guarantee zero impact on the schema and size of user-scoped database backups.
- Exclude image data from prompt-optimized exports to protect downstream AI token budgets.
- Support robust URL encoding and graceful client-side broken-image recovery.

## 7. Non-Goals

- No server-side downloading, caching, or proxying of image binary files.
- No changes to user-owned copy state or local inventory ownership structures.
- No retroactive conversion of historical user backups.
- No visual UI component updates or visual grid-builder implementation in Phase 1.

## 8. Source-Field Findings by Registry Type

On `gbf.wiki`, Cargo tables define `image` column containing the filename of the primary artwork uploaded to the wiki:
- **Characters**: The `image` column in the `characters` table contains the filename of the character's zoom portrait (e.g., `Npc_zoom_3040070000_01.png` or `Anila_Summer.png`).
- **Weapons**: The `image` column in the `weapons` table contains the filename of the weapon icon or card (e.g., `Wpn_3040070000.png` or `Wpn_m_3040070000.png`).
- **Summons**: The `image` column in the `summons` table contains the filename of the summon card artwork (e.g., `Summon_3040070000.png` or `Summon_zoom_3040070000.png`).

These fields contain raw MediaWiki filenames, not complete URLs or relative paths. They can be null or empty for newly added items.

## 9. Image Storage Options

1. **Absolute resolved URL (CDN path)**: Store `https://gbf.wiki/images/a/a2/Filename.png`. Prone to breakage if internal hashes or domains change.
2. **MediaWiki filename only**: Store `Filename.png` and construct URLs at runtime. Highly compact, but shifts construction overhead to all client/API consumers.
3. **Derived redirect URL**: Store the stable redirect endpoint: `https://gbf.wiki/Special:Redirect/file/Filename.png`. This resolves instantly, handles redirects/renames internally, and behaves like a direct image URL to browsers.
4. **ID-derived fallback URL**: Derive filenames directly from the game asset ID (e.g. `3040000000`). Breaks frequently due to irregular filenames for holiday/variant styles or skin releases.

## 10. Recommended Image Normalization Strategy

We recommend **Option 3 (Derived redirect URL)**.
The database schema will store a nullable `image_url` column. During sync, the importer parses the `image` field. If present, it url-encodes the filename and prepends `https://gbf.wiki/Special:Redirect/file/`. 
- **Format**: `https://gbf.wiki/Special:Redirect/file/<urlencoded-filename>`
- **Space handling**: MediaWiki filenames treat spaces and underscores interchangeably; to maintain safety, spaces will be replaced by underscores (`_`) before url-encoding.
- **Protocol/Host restrictions**: Normalized URLs are strictly validated to begin with `https://gbf.wiki/Special:Redirect/file/`. User-provided arbitrary domains or raw IPs are rejected.

## 11. Schema and Migration Changes

Add a nullable `imageUrl` column to the `characters`, `weapons`, and `summons` tables in `schema.ts`:

```typescript
// schema.ts modifications

export const characters = sqliteTable('characters', {
  // ...
  imageUrl: text('image_url'),
  // ...
});

export const weapons = sqliteTable('weapons', {
  // ...
  imageUrl: text('image_url'),
  // ...
});

export const summons = sqliteTable('summons', {
  // ...
  imageUrl: text('image_url'),
  // ...
});
```

### Migration Policy and Planned SQL
The migration will be generated via `bun run db:generate`. Since SQLite on D1 can produce unsafe table rebuilds, any generated rebuild must be manually replaced with explicit additive `ALTER TABLE` statements:

```sql
-- migration file: XXXX_add_registry_image_urls.sql
ALTER TABLE "characters" ADD COLUMN "image_url" TEXT;
ALTER TABLE "weapons" ADD COLUMN "image_url" TEXT;
ALTER TABLE "summons" ADD COLUMN "image_url" TEXT;
```

## 12. Sync Query, Validation, and Importer Changes

1. Update `WIKI_CARGO_CONFIG` in `src/lib/wiki-audit.ts` to include `image` in fields:
   - `characters`: `id,name,element,rarity,series`
   - `weapons`: `id,name,element,rarity,type,series,awakening,image`
   - `summons`: `id,name,element,rarity,series,image`
2. Update the import handlers `POST /api/sync/import/[entity]` (in SvelteKit routes):
   - Update `CargoCharacterTitle`, `CargoWeaponTitle`, and `CargoSummonTitle` typings to accept `image?: string | null;`.
   - Implement the mapping function:
     ```typescript
     function normalizeWikiImageUrl(imageName: string | null | undefined): string | null {
       if (!imageName || typeof imageName !== 'string') return null;
       const trimmed = imageName.trim();
       if (!trimmed) return null;
       // Standardize spaces to underscores and encode characters safely
       const sanitized = trimmed.replace(/ /g, '_');
       return `https://gbf.wiki/Special:Redirect/file/${encodeURIComponent(sanitized)}`;
     }
     ```
   - In each importer loop, apply this mapping and assign to the `imageUrl` insert property.

## 13. Conflict-Update and Re-Sync Behavior

On conflict (duplicate name), we perform a metadata refresh. Update `.onConflictDoUpdate` targets in all three importers to overwrite the registry URL:

```typescript
// characters importer update target
set: {
  element: sql`excluded.element`,
  version: sql`excluded.version`,
  wikiDetails: sql`coalesce(excluded.wiki_details, ${characters.wikiDetails})`,
  imageUrl: sql`excluded.image_url`, -- Overwrite with synced image
  updatedAt: now
}
```

This guarantees image corrections on the wiki propagate on the next synchronization.

## 14. Existing-Row and Missing-Image Behavior

- Existing database registry records will contain `NULL` for `image_url` until the user runs a sync.
- If a synced Cargo record contains no image name, `image_url` is stored as `null`.
- In the Svelte frontend, `<img>` tags will include a graceful fallback:
  - If `imageUrl` is null, display a CSS-styled placeholder (silhouette or initials).
  - Include an `onerror` handler to swap in a local broken-image fallback graphic in case the wiki CDN returns a 404 or becomes unreachable.

## 15. Backup Impact

- **Conclusion: No backup impact.**
- **Evidence**: `characters`, `weapons`, and `summons` registry tables are excluded from `BACKUP_TABLES` in `src/lib/server/services/backup-service.ts`. Backup and restore only operate on per-user copy state and settings.
- Bumping `BACKUP_SCHEMA_VERSION` is **not** required, and existing schema `9` backups remain 100% valid and restorable.

## 16. Export and Public-Share Impact

- **Conclusion: Schema version bump required (`2.2.0 -> 2.3.0`).**
- **Affected Builders**: `buildRosterExport`, `buildOwnedCharactersExport`, `buildElementCharactersExport`, and element package builders in `export-service.ts`.
- **Key Implementation Rules**:
  - Add `imageUrl` to the select schemas in each builder.
  - Enforce explicit null mapping during serialization: `image_url: row.imageUrl ?? null`.
  - **Prompt-Optimized Guard**: In `omitPromptNoise` and registry mapping, if `promptOptimized` is `true`, delete `image_url` to keep AI prompt payload compact.
  - **Compact Grid Layout**: Grid slot serializers already reference objects by ID (`weapon_id`/`summon_id`) in compact format, meaning image URL data is not repeated in grid slots.
  - **Public Share**: `/share/[slug]/json` will naturally receive `image_url` fields at the registry arrays level.

## 17. API and Page-Data Impact

- **Registry endpoints**:
  - Update Drizzle `select` objects in `listCharacters` (`characters-service.ts`), `listWeapons` (`weapons-service.ts`), and `listSummons` (`summons-service.ts`) to retrieve `imageUrl`.
  - Update `createCharacter` and `updateCharacter` service outputs.
- **Grids/Teams endpoints**:
  - Grid page details endpoint `/api/grids/[element]` uses inner joins to `weapons` and `summons`. These select statements will automatically carry `imageUrl` to the UI, enabling instant visual rendering.

## 18. Security, Privacy, CSP, and Host Validation

- **Content Security Policy (CSP)**: `img-src` must include `https://gbf.wiki` and `https://gbf.wiki/Special:Redirect/` to allow external image load.
- **Referrer Leakage**: Client browser loading external images will send the app origin page referrer by default. To protect user privacy, all `<img>` tags displaying registry images must include `referrerpolicy="no-referrer"`.
- **SSRF / Host Validation**: In the API, ensure imported image names produce URLs that start strictly with `https://gbf.wiki/Special:Redirect/file/`. Do not accept arbitrary external URLs from requests.
- **CORS / Canvas safety**: To allow future canvas/image-export operations without canvas tainting, all `<img>` tags should use `crossorigin="anonymous"`.

## 19. Test Plan

- **Importer mapping tests** (`tests/wiki-import.test.ts`):
  - Mock Cargo rows with valid image filename, spaced filename, null image, and missing field, and verify correct mapping.
  - Verify that sync conflict updates update the `imageUrl` column.
- **Export serialization tests** (`tests/export-service.test.ts`):
  - Assert that `image_url` is serialized as string or null in standard exports.
  - Assert that `image_url` is completely omitted when `prompt_optimized` is active.
- **Local DB test helpers**:
  - Update `tests/helpers/test-db.ts` to include sample `imageUrl` paths on seeded registry rows.

## 20. Documentation Impact

- **`PROJECT_CONTEXT.md`**: Update key schemas and data contracts.
- **`docs/API.md`**: Document the new `image_url` field under Key Object Structures.
- **`docs/CHANGELOG.md`**: Record the schema version bump and image synchronization capabilities.

## 21. Rollout and Re-Sync Plan

1. Deploy schema migrations to the local/D1 databases.
2. Direct users to the `/sync-tool` page.
3. Users click "Characters", "Weapons", and "Summons" sync to query Cargo and automatically populate the database columns.

## 22. Rollback Plan

1. Drop the `image_url` columns from `characters`, `weapons`, and `summons`.
2. Restore previous codebase state (reverting `export-service.ts` modifications).

## 23. Acceptance Criteria

- `image_url` column is successfully added to `characters`, `weapons`, and `summons` tables in SQLite.
- Synchronizing registry entries correctly url-encodes filenames and stores them.
- `/api/export/roster` returns `image_url` for characters, weapons, and summons (as a string or null).
- When `prompt_optimized=true` is set, `image_url` is excluded.
- Existing database backups (schema version 7, 8, 9) remain fully compatible and restorable.
- Type check and build execute successfully without errors.

## 24. Verification Commands

- `git diff --check`
- `git diff --name-only`
- `git diff -- specs/registry-image-urls.md`
- `test ! -f package-lock.json`

## 25. Risks and Mitigations

- **Risk**: External request privacy leak. **Mitigation**: Standardize `referrerpolicy="no-referrer"` on all visual image tags.
- **Risk**: Cloudflare blocking client image fetches. **Mitigation**: MediaWiki CDN endpoints typically allow public GET requests; using the redirect endpoint is extremely robust.

## 26. Open Questions

None at this stage. Image filename sync is direct and stable.
