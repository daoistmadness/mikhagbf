# ERRORS.md

Recurring errors and the first things to check when they happen.

## GBF Wiki Fetch Failures

- Symptom: sync or audit requests return `403` or Cloudflare-blocked responses.
- Likely cause: server-side wiki fetching or a browser/session issue.
- Fix: use the browser-side Sync Tool and the `/api/sync/import/*` endpoints instead of server-side fetching.

## Missing D1 Binding

- Symptom: `D1 binding "DB" is not configured.`
- Likely cause: Cloudflare binding is missing in the running environment or the local stack is not started correctly.
- Fix: check `alchemy.run.ts` and `.env`, confirm the local dev stack is running with `./start-dev.sh up`, and verify the dev database state.

## Linked Grid Deletion Block

- Symptom: deleting a grid returns `GRID_LINKED`.
- Likely cause: the grid is still attached to a team.
- Fix: unlink or delete the team first, then delete the grid.

## Stale Build Output

- Symptom: the app serves old code, unexpected 404s, or the local preview no longer matches source changes.
- Likely cause: the `dist/` Worker build is stale.
- Fix: run `./start-dev.sh rebuild` or restart the dev stack so the build is regenerated.

## Live Test Skips

- Symptom: API validation or Playwright tests are skipped or cannot reach the app.
- Likely cause: `BASE_URL` is missing or the dev server is not running.
- Fix: start the stack with `./start-dev.sh up` or set `BASE_URL` to a reachable host.

## Backup Restore Rejections

- Symptom: restore fails during backup import.
- Likely cause: the backup type, schema version, table set, or confirmation phrase is invalid.
- Fix: verify the backup payload and use the documented destructive restore flow.

## Unknown or New Errors

- If a failure pattern repeats and does not fit the cases above, add a short note here with the observed symptom, cause, and fix.

## Parallel Playwright Local-State Race

- Symptom: a parallel browser run can miss a hydrated UI interaction or hit a D1 contention failure while the same suite passes serially.
- Likely cause: shared local Alchemy/D1 state and concurrent Worker startup/request timing.
- Fix: report the default run honestly, then run `bunx playwright test --workers=1`; CI intentionally uses the serial mode until per-worker D1 isolation is implemented.
