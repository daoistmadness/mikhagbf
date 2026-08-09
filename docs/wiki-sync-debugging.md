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

This means the `_pageName` projection was not the complete root cause. A bounded live differential isolated the `characters.image` field: `id,name` and `id,name,element,rarity,series` succeeded for the same SSR offset, while adding only `image` reproduced the exception. The shipped character query should therefore omit `image`; character image extraction remains deferred until the wiki field is healthy or a separate supported lookup is identified.

The follow-up `id,image` probes also failed at offsets 0 and 1, proving this is systemic rather than a poisoned Gawain row. The captured probes are `image-alone-offset0-*` and `image-alone-offset1-*` in `tests/fixtures/wiki-cargo/`.

The recovery chain now first attempts the Cargo `image` field so it can self-heal if the wiki repairs it. On the specific MWException, it retries Cargo with `_pageName=link`, then resolves `<page title>.png` through the bounded core `imageinfo` API. If that lookup has no valid result, the importer leaves image fields empty and preserves existing cached values.
