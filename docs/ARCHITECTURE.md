# Technical Architecture (ARCHITECTURE.md)

This document outlines the architectural design, technical stack, and key engineering decisions made for the GBF Roster Manager.

## 1. System Overview

```text
[ GBF Wiki (Cargo API) ]
          |
          | (1) Fetch via Browser (CORS)
          v
[ Browser Sync Tool (SvelteKit Page) ]
          |
          | (2) POST Raw JSON Chunks (100 rows)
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
[ AI Agent (Claude / Sonnet 3.5) ]
```

## 2. Technology Stack

- **Frontend/Backend**: [SvelteKit](https://kit.svelte.dev/) (Cloudflare Pages).
- **Database**: [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite).
- **ORM**: [Drizzle ORM](https://orm.drizzle.team/) (v0.30.0+).
- **Styling**: Tailwind CSS 4.x.
- **Verification**: [Playwright](https://playwright.dev/) for local UI/End-to-End checks.

## 3. Key Architectural Decisions

### 3.1 Browser-Side Synchronization (The "403 Fix")

Originally, the application attempted to fetch data from the GBF Wiki Cargo API server-side. However, Cloudflare's shared IP ranges are frequently flagged and 403-blocked by the Wiki's WAF.

- **Solution**: The `Sync Tool` performs all Wiki API requests directly in the user's browser.
- **Benefit**: Requests originate from the user's local IP, ensuring high reliability and zero server-side rate limiting issues.

### 3.2 Batch Insertion & D1 Constraints

Cloudflare D1 has a limit on the number of parameters per statement.

- **Implementation**: The `chunkArray` utility splits large datasets (e.g., 3,000 characters) into chunks of **100 rows** per `INSERT` statement.
- **Result**: Ensures stability during bulk imports without hitting D1 payload or complexity limits.

### 3.3 Name-Based Upsert Resolution

- **Rationale**: Wiki IDs are not guaranteed to be stable or unique across all tables (Characters vs weapons).
- **Strategy**: Upserts are handled by matching the `name` field (normalized with `style_name` for characters).
- **Preservation**: On re-sync, user-provided data (e.g., `is_owned`, `stars`, `notes`, `awakening_level`) is **never overwritten**. Only metadata like `element`, `series`, and `type` is updated.

### 3.4 Highlander Detection Logic

The "Highlander" (Caim/Scale of Dominion) requirement requires no duplicate weapons in the active grid.

- **Logic**: The detection service checks `basic` and `extra` weapon groups.
- **Exclusion**: The `mainhand` slot is excluded from the uniqueness check.
- **Filtering**: Only weapons marked as `isHighlanderEligible` in the database are counted towards duplicates (e.g., excluding "filler" weapons that don't trigger the skill).

### 3.5 SQLite Timestamp Strategy

To bypass Drizzle-ORM runtime issues with `timestamp_ms` mode in serverless environments:

- **Storage**: All `createdAt` and `updatedAt` columns are defined as raw `integer` types.
- **Application Logic**: The application passes `Date.now()` (numeric milliseconds) directly to the database.
- **Formatting**: Timestamps are kept as integers in the database for performance and only converted to ISO strings in the final Export layer.

### 3.6 Normalized Roster (Registry vs. Copies)

To support players with multiple copies of the same weapon (e.g., 3 separate 4★ Landslide Scepters):

- **Registry**: `weapons` and `summons` tables store immutable metadata (Element, Type, Series).
- **Inventory**: `weapon_copies` and `summon_copies` store specific instances (Stars, Quantity, Awakening, Notes).
- **Interface**: The UI uses an "Expanded Row" pattern where a single registry item can be expanded to manage multiple uncapped versions.

### 3.7 Team-Grid Linking

Teams are first-class entities that bind Characters to a specific Grid.

- **Constraint**: A Team's element must match the linked Grid's element (enforced via API validation).
- **Protection**: A Grid cannot be deleted if it is referenced by one or more Teams.
- **Flexibility**: Team slots are open to any character in the roster to allow for tactical "off-element" support units in the backline.

### 3.8 Clean Separation of AI

AI Chat features were explicitly removed from the application scope.

- **Rationale**: AI models (like Claude) evolve faster than the app. The app's responsibility is to be a **Perfect Source of Truth** via the structured JSON exporter, leaving the chat interaction to dedicated AI interfaces.

## 4. Data Flow

1. **Wiki Query**: Browser fetches SSR-only rows from Cargo API (`rarity='SSR'`).
2. **Normalization**: `src/lib/utils.ts` maps wiki-strings (e.g., "Six Dragon") to internal Enums ("Six Dragons").
3. **Storage**: D1 stores records.
4. **Aggregation**: The export endpoint performs multiple joins and element-based grouping to produce the final payload.
