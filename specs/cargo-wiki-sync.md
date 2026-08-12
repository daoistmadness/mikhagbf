# Spec: Browser-First GBF Wiki Cargo Synchronization

Access-policy note: the active root application keeps the browser sync page,
bounded `/api/wiki` proxy, and registry import endpoints administrator-only via
the authenticated user's database-backed `users.role = 'admin'`. The former
`ADMIN_USER_ID` binding is retired. The intermediate authenticated-user policy in
[`specs/sync-authenticated-access.md`](sync-authenticated-access.md) was rejected
before release.

## Goal

Restore a resilient administrator sync workflow that reads GBF Wiki Cargo data in the browser, previews and imports it safely, and preserves the existing registry/import contracts.

## Status

Implemented after explicit approval. The remaining release step is live administrator-browser acceptance against the current GBF Wiki challenge state; no production sync was run.

## Current Findings

- `app/routes/sync-tool.tsx` fetches Cargo data in the browser, shows bounded fetch/image progress, stages a preview, and retains manual JSON as a fallback. It retries transient responses and exposes bounded HTML/Cloudflare challenge diagnostics.
- `app/routes/api/wiki.ts` forwards only the bounded allowlisted query shapes to `https://gbf.wiki/api.php` and requires an authenticated session with `users.role = 'admin'`.
- `app/routes/api/sync/import/$type.ts` and `app/lib/services/sync.ts` provide the administrator-authorized, idempotent registry import path and preserve user-owned state. Their response shape should remain compatible.
- The legacy `.legacy-sveltekit-src/lib/wiki-audit.ts` contains a tested tolerant Cargo fetch layer: bounded pagination, timeout, exponential backoff for `429`/`5xx`, non-JSON detection, and isolated row warnings.
- The legacy sync page also contains image metadata caching, bounded MediaWiki image lookup, URL validation, and optional character detail enrichment. These are suitable for a focused port, but the full visual diff/audit engine should remain a separate follow-up unless explicitly included.
- Direct non-browser requests to `gbf.wiki/api.php` currently receive a Cloudflare challenge. This confirms that sync must remain an interactive/browser-first workflow; a Worker or scheduled server scraper must not be introduced.

## Scope

### Files to create or modify

- `app/lib/wiki-sync.ts` — shared client-side Cargo configuration, response diagnostics, retry/timeout fetch layer, pagination, image lookup helpers, and payload preparation.
- `app/routes/sync-tool.tsx` — replace paste-only UI with fetch/preview/import workflow for characters, weapons, and summons; retain manual JSON import as a fallback.
- `app/routes/api/wiki.ts` — authenticate the request as the configured administrator, whitelist supported MediaWiki actions and Cargo/image parameters, cap pagination and title batch sizes, and preserve upstream status/body diagnostics without creating an SSRF surface.
- `tests/wiki-sync.test.ts` — unit tests for Cargo configuration, pagination, retry/timeout behavior, challenge/non-JSON diagnostics, image URL validation, and payload transformation.
- `tests/wiki-proxy.test.ts` — route tests for authenticated access, allowed query forwarding, rejected actions/parameters, and upstream error preservation.
- `docs/API.md` — document the hardened `/api/wiki` proxy boundary and retain the existing import response contract.
- `ARCHITECTURE.md` — document browser-first transport, proxy fallback, retry limits, and image metadata caching.
- `README.md` and `PROJECT_CONTEXT.md` — update onboarding and operational sync instructions if they currently describe paste-only or server-side behavior.

### Explicitly out of scope

- No schema changes, migrations, generated-file edits, or backup/export contract changes.
- No server-side, scheduled, queue, Durable Object, or Worker background scraper.
- No production sync, deployment, DNS change, or credential handling.
- No replacement of `/api/sync/import/characters`, `/weapons`, or `/summons` response shapes.
- No full registry visual-diff/audit engine in this change; it may be specified separately after the baseline sync workflow is restored.
- No automatic deletion of registry rows missing from a Cargo response.

## Transport and security design

1. The sync page runs only for an authenticated administrator whose current D1 role is `admin`. The import routes remain the authority for writes.
2. The browser tries the public MediaWiki Cargo endpoint with `origin=*` where CORS permits; it falls back to the same-origin `/api/wiki` proxy when direct browser access is blocked. The proxy is a compatibility path, not a Cloudflare challenge bypass.
3. The proxy always targets the fixed `https://gbf.wiki/api.php` origin. It permits only:
   - `cargoquery` for the three configured tables and configured field/where combinations;
   - `query` for bounded `imageinfo` filename lookups;
   - `parse` for bounded character detail requests if detail enrichment is retained.
4. The proxy forces JSON output, rejects unknown/unsafe parameters, caps Cargo page size at a conservative client-compatible limit, caps non-negative offsets, and caps image title count/length.
5. No request, response body, roster row, token, cookie, or generated prompt is logged. Error diagnostics expose only status, content type, MediaWiki error header, and a short sanitized body preview.

## Cargo configuration and data handling

The normal queries use the smallest known-safe fields:

```ts
characters: {
  tables: 'characters',
  fields: 'id,name,element,rarity,series,_pageName=link',
  where: "rarity='SSR'"
}
weapons: {
  tables: 'weapons',
  fields: 'id,name,element,rarity,type,series,awakening',
  where: "rarity='SSR'"
}
summons: {
  tables: 'summons',
  fields: 'id,name,element,rarity,series',
  where: "rarity='SSR' OR rarity='SSR+'"
}
```

- Use bounded 500-row pages and a one-second inter-page delay.
- Read upstream responses as text first, then parse JSON so Cloudflare HTML challenges and malformed responses produce actionable diagnostics.
- Retry only transient `429`, `500`, `502`, `503`, and `504` responses, with a bounded exponential backoff and per-request timeout. Do not retry `403` challenges indefinitely.
- Deduplicate by the canonical normalized name before POSTing to the existing import endpoint.
- Preserve variant-aware character identity, including `style name`/`style_name` handling such as `Alexiel (Grand)` and `Alexiel (Summer)`.
- Show fetched rows/counts to the administrator before any database write. Import is an explicit action.

## Image metadata behavior

- Keep image lookup in the browser and only send validated metadata to the existing import endpoint.
- The normal Cargo queries omit the known-broken `image` projection. If a safe query returns the known MediaWiki exception, retry once with minimal fields. Characters resolve page-title candidates through bounded core `imageinfo`; weapon and summon filenames are not guessed from display names.
- Reuse stored image metadata when filename, URL, and freshness match the incoming Cargo row; use the existing 180-day freshness window.
- Resolve filenames in batches of at most 50, with at most 2 concurrent batches, 250ms spacing before later batches, bounded retries, and a circuit breaker after 5 consecutive batch failures.
- Accept only HTTPS `gbf.wiki` image URLs or the canonical `https://gbf.wiki/Special:Redirect/file/` URL form; reject credentials, alternate hosts, and arbitrary external URLs.
- If image resolution fails, omit new image fields so the importer’s existing SQL `coalesce` behavior preserves valid stored metadata.
- After preview, commit rows in sequential authenticated requests of at most 250 rows. Fetch, preview, and image resolution do not write to the database; only the explicit commit phase performs idempotent upserts.
- Character detail enrichment remains optional and must be visibly separate from the core registry sync; a detail failure must not discard a valid registry row.

## Existing API input/output contracts

### Wiki proxy input

```text
GET /api/wiki?action=cargoquery&format=json&origin=*&tables=...&fields=...&where=...&limit=...&offset=...
GET /api/wiki?action=query&format=json&origin=*&prop=imageinfo&iiprop=url&titles=File:...|File:...
GET /api/wiki?action=parse&format=json&origin=*&prop=text&redirects=1&page=...
```

The proxy returns the upstream JSON body and status for allowed requests, copies only safe diagnostic headers, and returns the project’s standard error shape for local validation/authentication failures.

### Registry import input

Unchanged:

```json
{
  "rows": [
    {
      "title": {
        "name": "Alexiel",
        "element": "Earth",
        "series": "Grand",
        "style_name": "Grand",
        "image": "Npc_zoom_....png"
      }
    }
  ]
}
```

The existing response fields remain: `success`, `type`, `received`, `processed`, `upserted`, `failed`, `total`, `chunks`, `chunkSize`, and `durationMs`, plus the existing failure envelope.

## Acceptance criteria

- An administrator can select each registry type, fetch all Cargo pages, see progress, and preview the resulting row count before importing.
- A transient upstream failure retries within bounded limits; a Cloudflare challenge, non-JSON body, malformed JSON, timeout, or terminal HTTP failure produces a clear diagnostic and does not cause an infinite loop.
- Direct browser fetch and same-origin proxy fallback are both testable with injected fetch functions.
- Unauthenticated callers cannot use the wiki proxy or import routes; authenticated non-admin callers receive `403 FORBIDDEN`.
- Unsupported proxy actions, tables, fields, where clauses, oversized limits/offsets, and oversized image-title batches are rejected before upstream fetch.
- Import remains explicit, idempotent, and preserves character ownership/notes plus weapon/summon copy state.
- Existing manual JSON import remains available for recovery when the wiki is unavailable.
- Image lookup never stores an unvalidated external URL and does not overwrite a valid cached image when lookup fails.
- `bun run check`, targeted sync/proxy tests, `bun run test`, `bun run build`, and `git diff --check` pass after implementation.
- No schema/migration/generated-state/production files are changed.

## Verification plan

```bash
bun run check
bun test tests/wiki-sync.test.ts tests/wiki-proxy.test.ts tests/sync-wiki-cli.test.ts
bun run test
bun run build
git diff --check
```

After local implementation, use the supported local stack and an admin test account for a browser smoke check. Do not use production credentials or run a production import without separate approval.
