# Spec: Audit, Optimize, and Redesign the GBF Wiki Sync Tool End-to-End

## Status

Audit complete; implementation is intentionally paused for approval. This spec
records the current production-relevant behavior, the measured character scope,
the trust gaps in the current counts, and the proposed backend/UI redesign.

No source, schema, migration, or generated files are changed by this audit pass.

## 1. Current-State Flow

The browser path is the preferred implementation. The local CLI is a separate
fallback that fetches Cargo directly and posts a transformed payload to the same
import endpoints.

```text
Admin opens /sync-tool
        |
        v
Select characters, weapons, or summons
        |
        v
Fetch: fetchAllCargoRows() in the browser
  - Cargo pages through gbf.wiki, then /api/wiki if needed
  - transformCargoToImportPayload()
  - no D1 write
        |
        v
Ready state: first 8 names and unique-row count only
        |
        v
Import reviewed rows
  - fetch current registry rows from /api/{type}
  - resolve image metadata in core imageinfo batches
  - POST /api/sync/import/{type}
        |
        v
Server authenticates and validates the envelope
        |
        v
importRegistryRows()
  - normalize and deduplicate again
  - upsert chunks of 10 rows
  - preserve user-owned tables and omitted image fields
        |
        v
Current response: received / processed / upserted plus a duration,
but no authoritative before/after totals or real inserted/updated split.
```

Fetch is read-only. D1 is modified only after the explicit import button is
clicked. Manual JSON follows the same `ready` then explicit import path.

## 2. Current Queries and Scope

The browser configuration in `app/lib/wiki-sync.ts` is:

| Registry | Cargo `where` | Fields | Browser page size |
| --- | --- | --- | ---: |
| Characters | `rarity='SSR'` | `id,name,element,rarity,series,image` with `_pageName=link` fallback | 100 |
| Weapons | `rarity='SSR'` | `id,name,element,rarity,type,series,awakening,image` | 100 |
| Summons | `rarity='SSR' OR rarity='SSR+'` | `id,name,element,rarity,series,image` | 100 |

The CLI uses the same registry scopes but a 500-row page size and maintains a
separate request builder. Characters are SSR-only; R and SR characters are not
part of the production sync population. The previous image measurement therefore
covers the actual character scope and does not need an R/SR extension pass.

## 3. Measured Character Coverage

The full browser fetch and image-resolution functions were run on 2026-08-10
without importing or writing to D1:

| Rarity | Rows in sync population | Cargo image field | `.png` fallback | Other | Unresolved | Success |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| SSR | 671 | 0 | 671 | 0 | 0 | 100% |
| SR | 0 | — | — | — | — | Not in query |
| R | 0 | — | — | — | — | Not in query |
| **Total** | **671** | **0** | **671** | **0** | **0** | **100%** |

The Cargo image projection failed once with the known MediaWiki exception, then
seven 100-row fallback pages returned 671 rows. The measured direct path made:

- 1 failed primary Cargo request;
- 7 successful fallback Cargo page requests;
- 14 core `imageinfo` requests at the shipped 50-title batch size;
- 4.9 seconds for the fetch plus image-resolution measurement run.

The resolver reported `synced=671`, `preserved=0`, `missing=0`, and `failed=0`.
The payload byte size, duplicate count, and post-import database counts were not
instrumented by the current implementation and must not be presented as measured
values until the new metrics contract exists.

## 4. Count Semantics: Current vs. Required

The current code does not expose all of the concepts needed by the UI:

| Concept | Current behavior | Required meaning |
| --- | --- | --- |
| `requestsMade` | Not tracked; only progress offset is exposed | All Cargo/image requests attempted, including controlled fallback attempts |
| `pagesFetched` | Implicit in progress callbacks | Successfully parsed Cargo pages |
| `rawRowsFetched` | `rows.length` exists internally | Rows received before normalization |
| `uniqueRows` | Deduplication occurs but count is not returned | Canonical identities after normalization |
| `validRows` / `invalidRows` | Invalid rows are silently skipped in import normalization | Explicit validation result counts and samples |
| `duplicateRows` | Deduplication occurs but is not reported | Raw rows excluded because canonical identity was already seen |
| `newRows` / `changedRows` / `unchangedRows` | No diff is computed | Comparison against current registry metadata |
| `insertedRows` / `updatedRows` | Response hard-codes `inserted: 0`, `updated: processed` | Actual database mutation counts |
| `databaseRowsBefore` / `databaseRowsAfter` | Not returned | Counts queried from D1 before and after import |

The existing `processed` value means normalized rows accepted by the service, not
rows successfully inserted or updated. The current response is therefore not safe
to use as a trustworthy completion summary.

## 5. Completeness and Safety Findings

### Fetch completeness

`fetchAllCargoRows()` throws on HTTP/API/parse failures and has bounded offset and
row guards, which prevents many silent failures. However, it does not return an
explicit completeness object. A short final page is treated as completion without
an upstream total, continuation cursor, or proof that the page was not truncated.
The UI receives only `{ offset, rows }`, so it cannot distinguish a proven complete
catalog from a response that merely ended early.

The import action must be disabled unless the client-observed fetch result is
explicitly complete. A failed or incomplete run must remain preview-only and must
state that no database changes occurred.

### Import transactionality

`importRegistryRows()` writes each chunk independently. A later chunk failure can
leave earlier chunks committed, while the failure response does not report how
many chunks were already written. The service is idempotent by canonical-name
upsert, and it preserves ownership/copy tables, but it is not atomic enough for the
proposed “database unchanged on failure” claim.

The approved implementation must either use the repository-supported D1/Drizzle
transaction or an explicit compensating-safe batch strategy, and must test the
failure boundary. It must never report a full successful import after partial
commit.

### Server validation

The current server schema bounds the outer row array at 1,000 records, but accepts
arbitrary row objects. Per-registry field validation, duplicate reporting, URL and
filename validation, and invalid-row samples are mostly performed implicitly or
not at all. The browser must remain untrusted; the server must recalculate
normalization and mutation counts.

### User-owned state

Registry tables are separate from `character_ownership`, `weapon_copies`, and
`summon_copies`. The current upserts do not write those user-owned tables, and
omitted image metadata is preserved with SQL `coalesce`. The redesign must retain
this boundary and must not delete rows merely because a fetch is incomplete or a
row is absent from one Wiki response.

## 6. Proposed Backend Contract

Keep route handlers thin and add a shared sync-result contract around the existing
import service. The exact wire shape can preserve the current top-level fields for
compatibility while adding authoritative nested data:

```ts
{
  success: true,
  registryType: 'characters',
  fetch: {
    complete: true,
    requestsMade: 8,
    pagesFetched: 7,
    rawRowsFetched: 671,
    durationMs: 4900,
    errors: []
  },
  normalization: {
    uniqueRows: 671,
    validRows: 671,
    invalidRows: 0,
    duplicateRows: 0,
    invalidSamples: []
  },
  diff: {
    newRows: 0,
    changedRows: 0,
    unchangedRows: 671,
    skippedRows: 0
  },
  import: {
    insertedRows: 0,
    updatedRows: 0,
    unchangedRows: 671,
    skippedRows: 0,
    failedRows: 0
  },
  database: {
    rowsBefore: 0,
    rowsAfter: 0
  },
  images: {
    cargo: 0,
    pngFallback: 671,
    other: 0,
    unresolved: 0
  },
  durationMs: 4900
}
```

The example values are illustrative except where they match the measured
character fetch. The backend must calculate diff/import/database values itself;
client-supplied counts may be retained only as fetch telemetry after sanity
validation. A failed or incomplete import must return a precise failure envelope
and must not claim rows that were not committed.

No sync-history migration is proposed in this phase. Until durable run history is
justified, the UI should omit “last successful sync” or label any derived timestamp
precisely rather than inventing one.

## 7. Proposed `/sync-tool` Workflow

Use explicit states:

```text
Idle
  → Fetching
  → Review ready
  → Import confirmation
  → Importing
  → Success
  ↘ Error / incomplete fetch
```

### Idle / current database

Show the selected registry’s current D1 row count and reliable image count. If no
durable sync timestamp exists, say that plainly. Show the policy message:
“Fetching does not modify your database.”

### Fetching

Show registry type, page number, rows received, request count, and an accessible
progress/status region. Disable duplicate starts and support cancellation through
`AbortController` if it can be threaded through the existing fetch layer without
weakening retry or cleanup behavior.

### Review

Show raw rows, unique rows, valid rows, duplicates, invalid rows, fetch completeness,
image diagnostics, and a compact diff summary. Use a manageable preview with
search/filter and a small sample instead of rendering the full raw Cargo payload.
Make it unmistakable that nothing has been written yet.

### Confirmation and import

State exactly how many rows will be inserted, updated, remain unchanged, skipped,
or rejected. Confirm that ownership, copies, grids, teams, notes, and progression
are not modified. Disable repeated submits.

### Success / error

Show authoritative database-before/after counts, actual committed insert/update/
unchanged/failed counts, image resolution counts, request/page counts, and duration.
On incomplete fetch, validation failure, or import failure, state whether D1 was
untouched or partially committed and provide a retry path.

Move manual JSON into a collapsed Advanced/Troubleshooting section while retaining
the same normalization and server import path.

## 8. Fetch Optimization and Budgets

Measure before changing query shape. The current browser page size of 100 is safe
and produced seven fallback pages for 671 SSR rows. The CLI’s 500-row page size is
a separate local fallback and should not be silently treated as the browser
contract.

The implementation should expose and enforce bounded values for:

- maximum pages and offsets;
- maximum raw and normalized rows;
- maximum request attempts and retry delays;
- maximum payload bytes at the import boundary;
- maximum image-title batch size and concurrent batches.

Do not add speculative image extensions or unbounded concurrency. The measured
100% `.png` coverage provides no evidence that additional extension probes would
improve the current production-sync population.

## 9. Testing Plan

Add deterministic offline coverage for:

- all three registry query scopes and count semantics;
- successful pagination, API-level Cargo errors, malformed/HTML responses, timeout,
  duplicate cursor, short/partial page, and maximum-page guard behavior;
- normalization, per-registry validation, duplicate and invalid-row counts;
- preview diff counts against seeded D1 rows;
- exact idempotent second import behavior;
- authoritative inserted/updated/unchanged/database-before/database-after counts;
- transaction or partial-commit failure behavior;
- preservation of user-owned rows and omitted image metadata;
- incomplete fetch disabling import;
- UI state transitions, manual JSON fallback, error states, and double-submit
  protection.

Use fixture-backed Playwright/E2E tests only. Normal tests must not call live
gbf.wiki, and no production deployment, migration, or registry import is part of
this work.

## 10. Approval Gate

This spec is the audit deliverable. Please approve or revise the proposed contract,
transaction policy, and UI workflow before implementation begins.
