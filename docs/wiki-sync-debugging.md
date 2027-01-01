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
from the host where it runs, and publishes verified snapshots. It uses the
import-only bearer secret from `WIKI_SYNC_IMPORT_TOKEN`; it does not use an
administrator cookie or connect to D1. Set credentials in the service
environment, never in command arguments:

```bash
read -rsp 'Registry import token: ' WIKI_SYNC_IMPORT_TOKEN
export WIKI_SYNC_IMPORT_TOKEN
echo

# Durable local snapshots, all three registries (fetch/normalize/validate first)
mise run sync-prepare

# Inspect stored snapshot counts, checksums, publication IDs, and intents
mise run sync-preview

# Publish prepared snapshots to staging (or prepare + publish together)
mise run sync-publish
mise run sync

# Inspect local intent status; add -- --env=staging for remote revision status
mise run sync-status

# Reuse publication IDs and retry only unresolved registries, without refetching
mise run sync-resume
```

The CLI emits JSON state logs, applies a 20-second request timeout, retries
transient network errors and `429` or selected `5xx` statuses at most three
times, and uses an OS lock so overlapping runs do not fetch concurrently. A
Wiki challenge or access denial is reported and not retried or bypassed. The
single-registry no-subcommand flow remains for diagnostics and the existing
service template:
`bun run sync:wiki -- --type=characters --dry-run` (no application request) or
`bun run sync:wiki -- --type=characters`. A publishing run reads the current
revision before fetching Cargo and submits a versioned publication, so a
publication or legacy import accepted during the fetch makes it conflict.
The API continues accepting bare `{ rows }` requests from older clients; those
requests retain their legacy last-committer behavior because they carry no
revision baseline.

### Snapshots, intents, and publication outcomes

- Snapshots live outside the repository at `$MIKHAGBF_SYNC_STATE_DIR`, otherwise
  `$XDG_DATA_HOME/mikhagbf/sync`, otherwise `~/.local/share/mikhagbf/sync`. Each
  registry stores normalized canonical records, schema version, record count,
  timestamp, and deterministic SHA-256 checksum. Writes use a temp file, fsync,
  atomic rename, and directory fsync. Invalid or partially written files are
  ignored so the last valid snapshot stays available.
- Defaults are three valid snapshots per registry and a 64 MiB total budget.
  Override with `MIKHAGBF_SYNC_SNAPSHOT_RETENTION` and
  `MIKHAGBF_SYNC_SNAPSHOT_BUDGET_BYTES`. Snapshots referenced by an unresolved
  intent are pinned until it resolves.
- Publication intent is persisted before any POST as `PREPARED`, then
  `PENDING`, `IN_FLIGHT`, and finally `CONFIRMED`, `CONFLICT`, `FAILED`, or
  `UNKNOWN`. `resume` reuses the same publication ID and expected revision and
  only retries unresolved registries; it never refetches Wiki data or rebases a
  stale snapshot onto a newer revision.
- The server recomputes the checksum and record count, checks registry/schema/
  target origin, rejects publication-ID reuse with different content, and
  enforces `expectedRevision` with a conditional update plus a database trigger
  guard. Revision head, registry upserts, and receipt insert commit in one
  atomic D1 batch. Outcomes are `COMMITTED`, `ALREADY_COMMITTED`, `UNCHANGED`
  (HTTP 200), `CONFLICT` (409), `INVALID` (400), or client-side `UNKNOWN`.
- Receipt history is bounded to 50 per registry; the revision counter lives in
  `registry_sync_heads` so pruning never resets it. Legacy `{rows}` imports
  advance revisions without a publication ID, and direct admin registry
  mutations/restore/seed paths invalidate the accepted checksum.
- Cross-origin redirects are rejected for both status GET and publication POST.
  `sync --env=staging`, `publish --env=staging`, and `status --url=...` only
  accept the configured staging origin (`MIKHAGBF_SYNC_STAGING_URL` or
  `STAGING_TARGET_URL`, defaulting to the canonical staging origin); `--url`
  and `TARGET_URL` cannot override it. `resume` applies the same check to
  unresolved staging intents before sending. Canonical production intents still
  require `MIKHAGBF_SYNC_ALLOW_PRODUCTION=1`. The legacy single-registry
  `--type` flow without `--env` still uses its explicit URL; adding
  `--env=staging` applies the staging-origin check. Custom staging origins
  require `MIKHAGBF_SYNC_STAGING_URL` or `STAGING_TARGET_URL`. Target URLs must
  be HTTPS except for loopback development.

### Staging rollout and rollback requirements (not executed here)

This repository change adds local source, tests, and a proposed systemd unit; it
does not deploy, migrate, or modify installed services.

**Rollout (staging):**

1. Review and approve the additive `20261231000000_registry_sync_publishing`
   D1 migration (`registry_sync_heads`, `registry_sync_receipts`, trigger, and
   index) and apply it through the normal staging migration/deploy flow before
   using versioned publishing. Keep the existing backup/rollback runbook and
   confirm user-owned data tables are untouched.
2. Deploy the Worker artifact with `PUBLIC_SITE_URL` matching the staging
   origin and `WIKI_SYNC_IMPORT_TOKEN` set to the scoped import credential.
3. The source `mikhagbf-sync@.service` and `mikhagbf-sync.service` templates pass
   `--env=staging`. This repository change updates source only; an installed
   systemd service remains unchanged until the updated template is installed
   through the normal rollout. The all-registry unit keeps `ProtectHome=yes`
   and `ProtectSystem=strict`, stores snapshots under the systemd-managed
   `/var/lib/mikhagbf-sync/sync` directory, and shares the existing runtime lock.
   `TARGET_URL` in `/etc/mikhagbf-sync.env` must match the canonical staging
   origin unless `MIKHAGBF_SYNC_STAGING_URL` or `STAGING_TARGET_URL` explicitly
   configures a custom staging origin. The CLI rejects any other target before
   fetching Wiki data.
4. The CLI stops work after ten minutes and allows five seconds for termination.
   The unit has an eleven-minute start limit to leave time for that grace period,
   and a five-second stop limit. Start the unit manually after the reviewed
   Worker and migration are ready. Do not add or enable a timer as part of this
   rollout.
5. Run `mise run sync-prepare`, `mise run sync-preview`, then `mise run
sync-publish` against staging with the token. Verify `mise run sync-status --
--env=staging` reports expected revision, checksum, receipt, and
   `CONFIRMED`; verify a repeat publish reports `UNCHANGED`/`ALREADY_COMMITTED`
   without duplicate writes and that user ownership/copies/notes remain intact.

**Rollback (staging):**

1. Stop the manual staging sync service; do not delete snapshots, intents, or D1
   tables. No timer is part of this rollout. The additive tables are safe to
   leave in place for a previous Worker artifact.
2. Restore the previously approved staging Worker artifact if the server change
   must be backed out. Because the migration is additive, the old Worker can
   continue running; it will not read the new heads/receipts.
3. If only the client needs rollback, use a previously reviewed CLI artifact
   that submits bare `{ rows }` requests (heads still advance on legacy
   imports), or leave the service stopped until a reviewed fix is ready.
4. If a bad publication committed, do not hand-edit D1. Roll forward with a
   newly prepared snapshot and current `expectedRevision` through the normal
   publish path, or use the approved database backup/restore runbook for a
   verified restore. Never force a stale snapshot over a newer revision.

**Production:** not authorized by this local change. Production requires
explicit approval plus `MIKHAGBF_SYNC_ALLOW_PRODUCTION=1`,
`MIKHAGBF_SYNC_PRODUCTION_URL=https://gbfroster.mikuy.my.id`, the normal
production migration/deploy review, runtime secret provisioning, state
directory provisioning, and a separate verification/rollback sign-off.
