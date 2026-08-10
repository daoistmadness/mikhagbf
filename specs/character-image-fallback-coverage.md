# Spec: Character Image Fallback — Extension Coverage

## Status

Measurement complete; implementation is not requested in this pass. The result is
to keep the shipped `.png` naming fallback and not build a multi-extension retry.
This spec is awaiting explicit sign-off before any follow-up implementation work.

## 1. Background

The `characters.image` Cargo projection is systemically broken on gbf.wiki. The
shipped recovery path first tries that field, falls back to Cargo page-title data
when the known `MWException` occurs, and resolves `File:<page title>.png` through
MediaWiki core `imageinfo`.

The `.png` naming tier had previously been validated against only Gawain, Narmaya
(Grand), and Lancelot (Grand). This measurement checks the complete current SSR
character result set instead of extrapolating from those three rows.

## 2. Problem Statement

Before adding retries for `.jpg`, `.webp`, or other extensions, we need to know
whether the current `.png` convention leaves a meaningful number of characters
without images.

## 3. Measurement Method

On 2026-08-10, the existing browser-sync functions were run once against the full
`characters` Cargo result set matching `rarity='SSR'`:

- Cargo pagination used the shipped 100-row pages and 150 ms inter-page delay.
- The primary `id,name,element,rarity,series,image` request failed with the known
  MediaWiki exception and automatically switched to
  `id,name,element,rarity,series,_pageName=link`.
- Image resolution used the shipped 50-title batches and three concurrent workers.
- No registry import or database write was performed; this was a measurement-only
  run of fetch, fallback, and image resolution.
- Structured events were captured in-process, and the returned image progress and
  output rows were used to verify actual resolution rather than counting requests
  alone.

## 4. Measurement Results

| Result | Count | Percent |
| --- | ---: | ---: |
| Characters processed | 671 | 100.0% |
| Tier 1: Cargo `image` field | 0 | 0.0% |
| Page-title Cargo fallback activated | 1 fallback event | — |
| Tier 3: `File:<title>.png` lookup resolved | 671 | 100.0% |
| Unresolved after the fallback chain | 0 | 0.0% |

The image resolver reported `synced=671`, `preserved=0`, `missing=0`, and
`failed=0`. Every returned row contained a valid image file after resolution.
The structured log breakdown contained one
`wiki.cargo.image_field_fallback` event and 671
`wiki.image.resolved` events with `tier=filename-guess`.

The measured SSR catalog contains 671 rows, rather than the earlier rough estimate
of approximately 859 rows.

## 5. Unresolved Character Spot-Check

No spot-check was required: the unresolved set was empty. There are no unresolved
names suggesting an alternate extension or a different filename convention.

## 6. Decision

**No-go: do not build a multi-extension retry.**

The unresolved rate was 0%, well below the 5% guideline, and the full measured
catalog resolved through `.png`. Adding `.jpg`, `.webp`, or other speculative
probes would increase request volume and complexity without evidence of a current
gap.

Keep the existing ordering and behavior:

1. Try Cargo `image` so the path self-heals if gbf.wiki repairs the field.
2. On the specific Cargo exception, fetch page-title data through Cargo.
3. Resolve `File:<page title>.png` through core `imageinfo`.
4. Leave the image empty when no valid result is available.

Revisit this decision only if a future full measurement records unresolved rows or
gbf.wiki changes its character file naming convention.

## 7. Design

Not applicable because section 6 concluded that an extension retry is not warranted.
No implementation should be started from this spec without new evidence and
explicit approval.

## 8. Acceptance Criteria

- [x] Full current SSR character coverage was measured.
- [x] Tier 1, fallback `.png`, and unresolved counts are documented.
- [x] The result is backed by actual resolver output and structured events.
- [x] A clear go/no-go recommendation is recorded.
- [x] No extension-retry code was added.

## 9. Sign-Off Gate

Measurement and the no-go recommendation are complete. Stop here and wait for
explicit sign-off before making any implementation changes related to extension
coverage.
