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

The Bun 1.5.0 CLI fetches public Cargo data and submits one complete registry
snapshot per run. It logs JSON state transitions, uses a 20-second request
timeout, and makes up to three attempts for transient failures. A Wiki
challenge or access denial ends the run. The import API enforces the 2 MiB and
3,000-row caps, validates by registry type, and writes atomically.

### Install or update on the home server

Use a Linux host with systemd socket bind filtering, `flock` (from util-linux),
trusted CA certificates, and outbound DNS and HTTPS access. Run the examples
in Bash. Qualify the service against staging first. Production configuration
and imports require separate authorization.

The target host has a dedicated non-login account named `mikhagbf-sync`
(UID 993, GID 981). Verify its identity; do not replace or modify the personal
UID 1000 account. If the service account is missing, stop and provision a
dedicated unprivileged account before proceeding. Verify the pinned runtime.

```bash
id mikhagbf-sync
sudo -u mikhagbf-sync /opt/mikhagbf-sync/bin/bun --version
```

Confirm the version prints `1.5.0` before proceeding. From a clean checkout of
the qualified merged revision, prepare its root-owned source and locked
dependencies. Set `qualified_sha` to the SHA verified on protected `main`.
For an update, wait for all syncs and dry-runs to finish. Record the previous
release path with `readlink /opt/mikhagbf-sync/source` and keep it for rollback.

```bash
set -euo pipefail
qualified_sha='replace-with-verified-main-sha'
test "$(git rev-parse HEAD)" = "$qualified_sha"
release="/opt/mikhagbf-sync/releases/$qualified_sha"
if sudo test -e "$release"; then
  printf 'Release already exists; verify it instead of overwriting it.\n' >&2
  exit 1
fi
sudo install -d -o root -g root -m 0755 /opt/mikhagbf-sync/bin /opt/mikhagbf-sync/releases "$release"
git archive HEAD | sudo tar -x --no-same-owner -C "$release"
sudo /opt/mikhagbf-sync/bin/bun install --cwd "$release" --frozen-lockfile --ignore-scripts
```

Proceed after those commands succeed. Create the restricted environment file
on first install and edit it with `sudoedit`. Set `TARGET_URL` to the explicit
staging HTTPS application origin and `WIKI_SYNC_IMPORT_TOKEN` to the matching
staging import credential. Keep those two settings out of the checkout and
the command line.

```bash
if ! sudo test -e /etc/mikhagbf-sync.env; then
  sudo install -o root -g mikhagbf-sync -m 0640 /dev/null /etc/mikhagbf-sync.env
fi
sudoedit /etc/mikhagbf-sync.env
```

Point the service at the prepared release and load the unit definition.

```bash
sudo ln -sfnT "$release" /opt/mikhagbf-sync/source
sudo install -D -o root -g root -m 0644 "$release/deploy/systemd/mikhagbf-sync@.service" \
  /etc/systemd/system/mikhagbf-sync@.service
sudo systemctl daemon-reload
```

### Dry-run and sync one registry at a time

The direct dry-run uses the explicit staging URL and the same runtime lock
directory as systemd. It fetches and validates Wiki data, prints counts, and
makes no import POST. Run each type in sequence and stop if one fails.

```bash
staging_url=https://gbf-account-manager-staging.mikhailryu.workers.dev
set -euo pipefail
sudo install -d -o mikhagbf-sync -g mikhagbf-sync -m 0700 /run/mikhagbf-sync
for type in characters weapons summons; do
  sudo -u mikhagbf-sync env -i PATH=/usr/bin:/bin XDG_RUNTIME_DIR=/run/mikhagbf-sync \
    /opt/mikhagbf-sync/bin/bun /opt/mikhagbf-sync/source/scripts/sync-wiki.ts \
    --type="$type" --url="$staging_url" --dry-run
done
```

After checking the dry-run counts, start one instance and inspect its result.
Then repeat with `weapons` and `summons`, checking each result before starting
the next. All instances and the direct dry-runs share one lock file under
`/run/mikhagbf-sync`. The runtime directory stays in place between runs.

```bash
sudo systemctl start mikhagbf-sync@characters.service
sudo systemctl status mikhagbf-sync@characters.service
sudo systemctl show -p Result -p ExecMainStatus mikhagbf-sync@characters.service
sudo journalctl -u mikhagbf-sync@characters.service -n 50 --no-pager
```

A successful oneshot exits and returns to `inactive (dead)` because it has
finished its work. Check for `Result=success`, `ExecMainStatus=0`, and the
CLI's final success event in the journal.

### Rotate credentials, disable, or roll back

For rotation, wait for current runs to finish and hold new starts. Update the
Worker's `WIKI_SYNC_IMPORT_TOKEN` through the reviewed staging Alchemy plan.
Verify the plan preserves the existing Worker and D1 bindings. Then replace
the service token with `sudoedit /etc/mikhagbf-sync.env` and verify the file
remains root-owned, group-readable by `mikhagbf-sync`, and mode `0640`. Do not
put the separate `ADMIN_USER_ID` Worker binding in the service environment.
The next manual start reads the updated file.

To disable manual systemd starts, wait for current runs to finish. Remove the
installed template and reload systemd. Starts fail until you restore the file.

```bash
sudo rm /etc/systemd/system/mikhagbf-sync@.service
sudo systemctl daemon-reload
```

To resume manual starts, restore the template from the active release and
reload systemd.

```bash
sudo install -D -o root -g root -m 0644 \
  /opt/mikhagbf-sync/source/deploy/systemd/mikhagbf-sync@.service \
  /etc/systemd/system/mikhagbf-sync@.service
sudo systemctl daemon-reload
```

For a release rollback, hold new starts, wait for current runs to finish, and
use the previous release path recorded during the update.

```bash
previous=/opt/mikhagbf-sync/releases/PREVIOUS_COMMIT
sudo ln -sfnT "$previous" /opt/mikhagbf-sync/source
if sudo test -f "$previous/deploy/systemd/mikhagbf-sync@.service"; then
  sudo install -D -o root -g root -m 0644 \
    "$previous/deploy/systemd/mikhagbf-sync@.service" \
    /etc/systemd/system/mikhagbf-sync@.service
else
  sudo rm -f /etc/systemd/system/mikhagbf-sync@.service
fi
sudo systemctl daemon-reload
```

If the previous release predates the template, the rollback removes the unit.
Use the existing browser sync tool if needed. A release rollback changes the
code used by future runs. Review any completed import separately.
