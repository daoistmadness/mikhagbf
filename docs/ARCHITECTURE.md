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
[ AI Agent (Gemini / Claude) ]
```

## 2. Technology Stack

- **Frontend/Backend**: SvelteKit (Cloudflare Pages adapter).
- **Core Library**: Svelte 5 (Runes-based state management).
- **Runtime**: Bun (Package manager and script runner).
- **Database**: Cloudflare D1 (SQLite).
- **ORM**: Drizzle ORM.
- **Styling**: Tailwind CSS 4.x.
- **Verification**: Playwright for E2E checks.

## 3. Key Architectural Decisions

### 3.1 Browser-Side Synchronization (The "403 Fix")

To bypass Cloudflare IP blocks on the GBF Wiki, all data fetching happens in the user's browser via the Sync Tool. This ensures requests originate from a reliable local IP.

### 3.2 Batch Insertion & D1 Constraints

We use a `chunkArray(100)` strategy to split large datasets during import, ensuring we stay within D1 parameter limits per statement.

### 3.3 Name-Based Upsert Resolution

Upserts match on the `name` field. User-provided data (ownership, stars, notes) is **never overwritten** during re-syncs; only metadata is updated.

### 3.4 SQLite Timestamp Strategy

Timestamps are stored as raw `integer` (milliseconds) to ensure compatibility with serverless environments and Drizzle's performance requirements in D1.

### 3.5 Consolidated Task Tracking

To reduce architectural complexity, the legacy `routine` system has been retired in favor of the **Recurring Tasks** system. This system is period-aware (Daily/Weekly/Monthly) and optimized for both UI tracking and AI agent consumption.

### 3.6 AI-Ready Export

The application focuses on being a **Perfect Source of Truth**. Instead of building complex AI features into the UI, it provides a high-density JSON export (`/api/export/roster`) optimized for external agents (like Claude 3.5 or Gemini 1.5 Pro).

---
*Last Updated: 2026-05-11*
