# [ARCHITECTURE.md]
# [Technical design and architectural decisions]
# [Tech Stack: SvelteKit / Bun / Cloudflare D1]

# Technical Architecture

This document outlines the architectural design, technical stack, and key engineering decisions made for the GBF Roster Manager.

## 1. System Overview

```text
[ GBF Wiki (Cargo API) ]
          |
          | (1) Fetch via Browser (CORS)
          v
[ Browser Sync Tool (SvelteKit Page) ]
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

### 3.1 Browser-Side Synchronization (The "403 Fix")

To bypass Cloudflare IP blocks on the GBF Wiki, all data fetching happens in the user's browser via the Sync Tool. This avoids server-side `403` failures and keeps the wiki fetch path close to the user session.

The browser posts raw Cargo rows to:

- `POST /api/sync/import/characters`
- `POST /api/sync/import/weapons`
- `POST /api/sync/import/summons`

### 3.2 Shared Import Utilities

All registry import endpoints use shared server helpers for chunking, timing, success payloads, failure payloads, and sample-name extraction. The helpers live under `src/lib/server/sync/import-utils.ts`.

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

### 3.7 Consolidated Task Tracking

To reduce architectural complexity, the legacy `routine` system has been retired in favor of the **Recurring Tasks** system. This system is period-aware (Daily/Weekly/Monthly) and optimized for both UI tracking and AI agent consumption.

### 3.8 DaisyUI Modernization & Design System

In v0.2.0, the application underwent a complete visual modernization. All hardcoded Slate/Blue Tailwind classes were replaced with DaisyUI theme-aware tokens.

- **Semantic Tokens**: The UI uses `base-100` (backgrounds), `base-content` (text), and `primary`/`error`/`success` (actions) to ensure full compatibility with dark mode (`night` theme).
- **Component Consistency**: Tables, Buttons, Badges, and Form inputs follow DaisyUI semantic patterns across all pages (Characters, Summons, Weapons, Teams, Grids).
- **Protected Logic**: Styling changes were strictly decoupled from inventory mutation logic (Awakening, Copy management) and infinite-scroll sentinels.

## 4. Current Verified Baseline

As of the latest sync and onboarding milestone (v0.3.0):

- **Modernized UI**: 100% of pages migrated to theme-aware tokens.
- Characters: 656 registry rows
- Weapons: 2,087 unique registry rows
- Summons: 314 unique registry rows
- Default AI export size: about 90 KB
- Full registry export size: about 415 KB
- Default export filters unowned weapons and summons
- `?include_unowned=true` includes the full weapon/summon registry
- Registry imports use SQL-level upsert
- User/copy data is preserved during re-sync

---
*Last Updated: 2026-05-18*
