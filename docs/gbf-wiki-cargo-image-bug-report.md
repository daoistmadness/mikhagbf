# GBF Wiki Cargo `characters.image` exception

## Summary

The GBF Wiki Cargo API returns HTTP 200 with `internal_api_error_MediaWiki\\Exception\\MWException` whenever the `image` field is selected from the `characters` table. The failure is reproducible across rows and is independent of `_pageName`, field combinations, pagination size, and the SSR filter.

## Failing request

```text
GET https://gbf.wiki/api.php?action=cargoquery&format=json&origin=*&tables=characters&fields=id%2Cimage&where=rarity%3D%27SSR%27&limit=1&offset=0
```

Response:

```json
{
  "error": {
    "code": "internal_api_error_MediaWiki\\Exception\\MWException",
    "info": "Caught exception of type MediaWiki\\Exception\\MWException",
    "errorclass": "MediaWiki\\Exception\\MWException"
  }
}
```

The same failure occurs at `offset=1` with the same `id,image` field list.

## Isolation evidence

- `weapons` with `id,name` succeeds.
- `characters` with `id,name` and `where=rarity='SSR'` succeeds (`Gawain`, offset 0).
- `characters` with `id,name,element,rarity,series` succeeds at the same offset.
- Adding only `image` causes the exception.
- `characters` with `id,name,_pageName=link` succeeds at offsets 0 and 1.
- Core `imageinfo` for page title `Gawain` returns no image metadata.
- Core `imageinfo` for `File:Gawain.png`, `File:Narmaya (Grand).png`, and `File:Lancelot (Grand).png` resolves valid image URLs.

Captured request/response pairs are available in the application repository under `tests/fixtures/wiki-cargo/`, including `image-alone-offset0-*`, `image-alone-offset1-*`, `page-title-offset*-*`, and `file-naming-candidates-*`.

## Temporary client workaround

The client attempts the normal Cargo `image` field first. On this specific exception, it retries Cargo without `image` but with `_pageName=link`, then tries a bounded `File:<page-title>.png` lookup through the core `imageinfo` API. If no valid image is found, the sync leaves image fields empty while preserving existing cached values.

This report is prepared for upstream review and has not been sent.
