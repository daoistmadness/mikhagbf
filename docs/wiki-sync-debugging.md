# Wiki Cargo sync debugging

Cargo sync debugging is fixture-first. A live capture is permitted only when the exact failing request and response are not already present, and it must be followed by offline iteration. Tests inject their fetch implementation and install a hard guard that rejects `gbf.wiki` access.

## Request and response boundaries

Keep these concerns separate:

- Cargo expression syntax is the value sent in `fields`, `tables`, and `where`.
- URL encoding is the transport representation produced by `URLSearchParams`.
- A HTTP 200 response can still be a failed MediaWiki API response when it contains an `error` object or `MediaWiki-API-Error` header.

The browser sync path is `app/lib/wiki-sync.ts`, called by the sync-tool route through the same-origin `/api/wiki` proxy when direct access is unavailable. The standalone `scripts/sync-wiki.ts` CLI has a separate Cargo request builder and must keep its configured fields aligned with the browser path.

## Captured failure

The initial capture returned HTTP 200 with `internal_api_error_MediaWiki\\Exception\\MWException` on the first `characters` page. The captured request is stored in `tests/fixtures/wiki-cargo/failing-request.json`; its response is stored in `tests/fixtures/wiki-cargo/failing-response.json`.

The query’s only registry-specific suspect was the special `_pageName=link` projection. Renaming it to the documented `_pageName=Page` alias still reproduced the same live exception, so the final offline fix removes the `_pageName` projection entirely and relies on the already-requested `name` field. The response parser continues to reject HTTP 200 API errors. The existing `Page`, `_pageName`, and `link` fallbacks remain defensive compatibility paths for older fixtures or other callers.

The successful comparison request and response are stored in `tests/fixtures/wiki-cargo/success-request-1.json` and `tests/fixtures/wiki-cargo/success-response-1.json`. These fixtures prove client parsing, transformation, encoding, and pagination behavior; they do not by themselves prove MediaWiki backend behavior.

## Current-fix live result

The no-`_pageName` query was later tested live as its own single request. It used `fields=id,name,element,rarity,series,image` and still returned HTTP 200 `internal_api_error_MediaWiki\\Exception\\MWException`. That failure is stored in `tests/fixtures/wiki-cargo/failing-request-current-fix.json` and `tests/fixtures/wiki-cargo/failing-response-current-fix.json`.

This means the `_pageName` projection was not the complete root cause. A bounded live differential isolated the `characters.image` field: `id,name` and `id,name,element,rarity,series` succeeded for the same SSR offset, while adding only `image` reproduced the exception. The current policy avoids that projection and uses a type-specific minimal recovery query if a safe request still fails; image extraction continues through supported bounded lookups.

The follow-up `id,image` probes also failed at offsets 0 and 1, proving this is systemic rather than a poisoned Gawain row. The captured probes are `image-alone-offset0-*` and `image-alone-offset1-*` in `tests/fixtures/wiki-cargo/`.

The normal browser path now avoids the known-broken `image` projection entirely. Characters request `_pageName=link` as a supported filename source; weapons and summons request metadata only. If a safe Cargo query still returns the exact MWException, the client makes one minimal-field recovery query. Character candidates can then be checked through bounded core `imageinfo`; weapon and summon filenames are not guessed from display names. If lookup has no valid result, the importer leaves image fields empty and preserves existing cached values.

## Weapon and summon recovery

The sync tool has also reported the same HTTP 200 `MediaWiki\\Exception\\MWException`
response while selecting `image` from the `weapons` and `summons` tables. The
browser path now applies a low-volume recovery policy to all three registry types:

1. Try the safe configured Cargo query without `image`; characters include
   `_pageName=link`, while weapons and summons use metadata-only fields.
2. On this exact MediaWiki API error, retry once with minimal type-specific
   fields.
3. Resolve a bounded `<page title>.png` candidate through core `imageinfo` for
   characters. Weapon and summon fallback rows retain existing image metadata;
   their ID-based filenames are not guessed from display names.

The fallback query remains allowlisted by `/api/wiki`, and a caller-supplied
custom Cargo field list does not silently change to the fallback. This keeps the
normal query self-healing while preserving the proxy's bounded-query policy.

## Bandwidth and write policy

- Cargo pages default to 500 rows with a one-second delay between pages.
- Image metadata is requested in batches of at most 50 titles, with at most two
  concurrent batches and 250ms spacing before later batches.
- Fresh validated image metadata is reused for 180 days. Weapon and summon rows
  without a Cargo image candidate make no `imageinfo` request.
- Per-row image diagnostics are not printed. The browser emits one aggregate
  `wiki.image.summary` event per preview, which keeps the console useful without
  changing upstream traffic.
- No database write occurs during fetch, preview, or image resolution. After the
  administrator selects **Confirm & Commit Sync**, the UI posts the complete
  registry snapshot once. The server applies all SQL chunks in one atomic D1
  batch. A lost response can be reconciled by retrying the same snapshot.

## Home-server CLI agent (`sync:wiki`)

The Bun 1.5.0 CLI reuses the Cargo query and transform behavior above, fetches
from the host where it runs, and sends one complete snapshot to the explicit
`TARGET_URL`. It uses the import-only bearer secret from
`WIKI_SYNC_IMPORT_TOKEN`; it does not use an administrator cookie or connect to
D1. Set credentials in the service environment, never in command arguments:

```bash
export TARGET_URL=https://staging.example
read -rsp 'Registry import token: ' WIKI_SYNC_IMPORT_TOKEN
export WIKI_SYNC_IMPORT_TOKEN
echo
bun run sync:wiki -- --type=characters --dry-run
bun run sync:wiki -- --type=characters
```

Dry-run performs Wiki retrieval and transformation without an application POST.
The CLI emits JSON state logs, applies a 20-second request timeout, retries
transient network errors and `429` or selected `5xx` statuses at most three
times, and uses an OS lock so overlapping runs do not fetch concurrently. A Wiki
challenge or access denial is reported and not retried or bypassed. The API
enforces the 2 MiB and 3,000-row caps,
type-specific schemas, and atomic writes. The dedicated credential is accepted
only by the three registry import POST routes; HTTPS is required except for
loopback development. Production imports and deployments require separate
authorization.
