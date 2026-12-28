# Home server GBF Wiki sync agent

## Status

Approved. This supersedes the browser-direct CORS transport proposal in
[`production-wiki-sync-client-transport.md`](production-wiki-sync-client-transport.md).
Phase 1 implementation is complete. Deterministic checks pass; home-server
service-account and non-production staging qualification remain pending.
Production imports and deployments still require separate authorization.

## Goal

Use a Bun CLI on the home server to retrieve public GBF Wiki data, transform it,
and submit each registry snapshot to MikhaGBF's existing authenticated API.

## Current implementation audit

- `scripts/sync-wiki.ts` already contains the Cargo queries, upstream fetch,
  transformation, import POST, and CLI entry point. Keep these functions and
  extend this script.
- The CLI already accepts `--url` or `TARGET_URL`. It defaults to
  `http://localhost:3000`, so it cannot safely identify production unless an
  operator overrides the default.
- The CLI already accepts `--token` or `ADMIN_TOKEN` and sends a bearer header
  when the value is not cookie-shaped. The server does not accept that bearer
  value. `authenticateRequest()` resolves only the `auth_session` cookie, and
  the import route then requires the current D1 user role to be `admin`.
- The CLI splits one registry snapshot into HTTP requests of 250 rows. The
  import service splits each request into SQL writes of 10 rows and commits
  those writes in sequence. A later failure can leave earlier writes applied.
- `syncImportSchema` currently accepts up to 1,000 loose row records. The
  service silently skips empty names, duplicate names, and unsupported weapon
  types instead of rejecting the full request before writing.
- The repository already has `executeAtomicBatch()` for atomic D1 batches and
  Bun SQLite transactions. The registry importer does not use it yet.
- The script has no dry-run mode, concurrency lock, structured logs, or bounded
  retry policy. Its current fetch and transform helpers are covered by
  `tests/sync-wiki-cli.test.ts`.
- A read-only probe from the current host (`oprserver`, Bun 1.5.0) fetched one
  public character Cargo row with HTTP 200 and valid JSON using the existing
  descriptive user agent. This does not replace the required check from the
  installed home-server service account.
- A bounded full-catalog read from this host measured 692 characters at 54,141
  payload bytes, 2,137 weapons at 246,039 bytes, and 323 summons at 26,133
  bytes. This supports a 3,000-row and 2 MiB request cap with headroom.

## Decision

The home-server process is an outbound client. It fetches public Wiki data,
transforms the rows, and calls the deployed MikhaGBF API over HTTPS. It never
connects to D1 and opens no inbound port.

Reuse `scripts/sync-wiki.ts`, `fetchWikiCargo()`,
`transformCargoToImportPayload()`, and the existing query configuration. Keep
the current one-registry-per-run model. Do not add another app, database,
Cloudflare Worker, Queue, Durable Object, or package manager.

Keep `--url` and `TARGET_URL`, but remove the implicit localhost default. A run
must receive an explicit application URL before it fetches Wiki data. The
production URL can be supplied through the restricted service environment or
the CLI option. Keep the existing `--type` values for characters, weapons, and
summons.

The agent does not depend on browser CORS, CSP, cookies, or a same-origin Wiki
proxy. It uses the existing descriptive user agent and normal public Cargo API
requests. It honors upstream limits. If the Wiki returns a challenge, denial,
or an unsupported response, the agent stops and reports it. It does not rotate
addresses or identities, use a proxy, or otherwise evade upstream access
controls.

Keep the current browser sync path only as a rollback option during staging
qualification. The agent does not call it. After the home-server service passes
Phase 2 and production activation is separately authorized, retire browser
Cargo fetching and the `/api/wiki` proxy. Return `410 Gone` from `/api/wiki`
without contacting the Wiki. Keep `/sync-tool` as operator guidance for the
home-server commands. Any retained import client must submit one complete
registry snapshot per request.

## Import authentication

Add a dedicated high-entropy bearer credential for registry imports because the
current route accepts only administrator session cookies.

- Store the credential as a Cloudflare Worker secret and as a restricted
  systemd environment value on the home server. Do not store it in D1, source
  control, command arguments, logs, or request diagnostics.
- Accept the credential only on `POST /api/sync/import/{type}`. It grants no
  session, account access, or permission to call other routes.
- Keep the existing same-origin administrator-cookie path for current browser
  callers. The agent uses only the dedicated bearer path.
- Reject missing or invalid credentials before reading the request body.
- Require HTTPS for deployed bearer requests. Permit loopback only in local
  development and tests. Do not enable CORS for the bearer path.
- Revoke the credential by removing or rotating the Worker secret and replacing
  the home-server value. Stage and production credentials are separate.
- Configure and qualify the credential in the existing staging deployment
  first. Do not add new Cloudflare resources for qualification.

## Import validation and atomicity

Keep the server as the authority for validation. Parse the full request before
executing any statement.

- Replace the loose row record with strict, type-specific character, weapon,
  and summon schemas. Bound request bytes, row count, string lengths, and
  nested `wiki_details` size and depth. Reject unknown or malformed fields.
- Validate allowed element, version, weapon type, and registry series values.
  Validate image filenames and URLs against the existing GBF Wiki image policy.
  Do not trust a client-provided image freshness timestamp.
- Normalize and deduplicate canonical names deterministically. Preserve
  variant-aware character identities such as `Alexiel (Grand)` and
  `Alexiel (Summer)`. Reject invalid rows instead of silently dropping them.
- Set explicit body and row caps that cover the current full catalog with
  headroom and fit the Worker request and D1 batch limits. If a snapshot is too
  large, reject it before writing. Do not split one type across multiple HTTP
  requests.
- Build the complete upsert batch and run it through the existing
  `executeAtomicBatch()`. A constraint or statement failure rolls back every
  row in that registry request.
- Upsert canonical registry metadata only. Never delete a registry row because
  it is absent from an upstream response. Preserve ownership, copies, grids,
  teams, and notes. Preserve existing image metadata when the new row omits it.
- Keep the current success response fields used by callers, including
  `success`, `type`, `received`, and `processed`. A failure must not report a
  committed partial count.

Use a 3,000-row cap and a 2 MiB request-body cap. The bounded snapshot above is
within both limits. Reject larger snapshots before any database statement.

## CLI behavior

Extend the existing CLI with the smallest behavior needed for safe operation.

- `--dry-run` performs retrieval and transformation, reports counts, and never
  submits data.
- Read the import credential from `WIKI_SYNC_IMPORT_TOKEN`; remove the existing
  `ADMIN_TOKEN` fallback and do not accept secrets in command-line arguments.
- Emit one JSON log record per state transition. Include type, phase, status,
  attempt, row counts, and elapsed time. Never log credentials, request bodies,
  row data, or upstream and application response bodies. Use stable status and
  error codes, and exit nonzero when a run does not complete.
- Bound transient retries for Wiki reads and import submissions. Retry only
  network errors, `429`, and transient `5xx` responses, with a small fixed
  attempt limit and capped backoff. Do not retry validation, authentication,
  access-denial, or challenge responses. Replaying an identical import payload
  is safe because the server uses atomic canonical-name upserts.
- Acquire one process-wide exclusive lock before retrieval and hold it through
  submission. A second run exits clearly without starting another fetch. A
  later run must be able to identify and clear a stale lock after a crashed
  process.
- Keep the script usable with Bun 1.5.0 and the existing `bun run sync:wiki`
  script. Do not add a dependency or use Aube.

## API shape

The agent sends one complete request for one type:

```http
POST /api/sync/import/characters
Authorization: Bearer <registry-import-token>
Content-Type: application/json
```

```json
{
  "rows": [
    {
      "title": {
        "name": "Alexiel",
        "element": "Earth",
        "series": "Grand"
      }
    }
  ]
}
```

Keep the existing transformed row shape where it meets the strict schema. The
server response identifies the registry type and accepted row counts. Do not
return raw SQL or upstream bodies in errors.

After browser transport retirement, `GET /api/wiki` returns `410 Gone` and
makes no upstream request.

## Phase 1: CLI and staging qualification

1. Update the CLI and server import route using the contracts above.
2. Keep tests deterministic. Use fixtures and mocked fetches for Wiki retrieval
   and CLI retry behavior. Do not add live Wiki calls to routine CI.
3. From the home server, verify one bounded public Cargo request as the service
   account. Record status and parsed row count without saving response data.
4. Run a dry-run for each registry type and confirm there is no import request.
5. Submit each full registry snapshot to the existing non-production staging
   URL and D1 database. Verify counts, repeat-import behavior, preservation of
   user-owned records, and atomic rollback on an injected staging failure.
6. Stop if the complete snapshot exceeds the configured request or D1 batch
   limits. Do not work around that limit with partial HTTP commits.

Do not run production imports or deploy to production during this phase.

## Phase 2: home-server deployment

Provide one systemd oneshot service that runs as a dedicated unprivileged
account with the pinned Bun 1.5.0 executable. The unit must listen on no port.

- Store the application URL and bearer credential outside the repository in a
  root-owned environment file readable only by the service account.
- Keep the code checkout read-only to the service account. Restrict writable
  paths to runtime lock state and temporary files.
- Provide manual commands for dry-run, per-type sync, status, and logs. Do not
  add a timer or automatic polling in this phase.
- Document installation, Bun version checks, code updates, service logs,
  credential rotation, disabling the service, and rollback to the previous
  script and unit version.
- Keep production activation separate. A production URL and secret can be
  configured only after separate authorization, and a production import
  requires its own explicit authorization.

## Phase 3: deferred

Do not build a local dashboard or website-triggered polling mechanism in this
proposal. Evaluate either option only after Phases 1 and 2 pass and a concrete
operational need is documented.

## Files to create or modify after approval

- `scripts/sync-wiki.ts` for explicit target configuration, dry-run, structured
  logs, retries, and the process lock.
- `app/routes/api/sync/import/$type.ts` and `app/lib/services/sync.ts` for
  import-only authentication and an atomic per-type import.
- `app/routes/api/wiki.ts`, `app/lib/wiki-proxy.ts`, and browser Cargo fetch
  code in `app/lib/wiki-sync.ts` for retirement after Phase 2 and separate
  production authorization.
- `app/lib/validation/` for strict shared import schemas.
- Runtime environment typing for the Worker secret.
- `alchemy.run.ts` for stage-scoped Worker secret configuration.
- `app/routes/sync-tool.tsx` if it continues to use the shared endpoint, so it
  can display home-server operator guidance and submit a full registry type
  in one request while staging qualification is in progress.
- `tests/sync-wiki-cli.test.ts` and focused API/service tests for auth,
  validation, dry-run, retries, locking, preserved user state, and rollback.
- `tests/wiki-sync.test.ts`, `tests/wiki-proxy.test.ts`, and
  `tests/wiki-sync-operations.playwright.ts` for the browser-path retirement
  and operator guidance.
- A minimal systemd oneshot unit under a deployment directory.
- `README.md`, `PROJECT_CONTEXT.md`, `ARCHITECTURE.md`, `docs/API.md`, and
  `docs/wiki-sync-debugging.md` for the supported operator path and API contract.

Do not add a D1 migration or a home-server database.

## Acceptance criteria

- The Bun 1.5.0 agent retrieves public Wiki data from the home server when the
  upstream permits the request.
- The agent uses an explicitly configured application URL and a dedicated
  bearer credential. The credential authorizes registry imports only and can
  be revoked by rotating or removing the Worker secret.
- The agent submits one fully validated request per registry type. No direct
  D1 access, browser CORS, browser CSP, inbound home-server port, new database,
  Worker, Queue, or Durable Object is involved.
- Invalid rows and oversized snapshots fail before any database statement.
  Valid imports are atomic per registry type.
- Repeated requests converge to the same canonical registry state. Existing
  user-owned records and registry identities remain intact.
- A failed sync does not leave a partially imported registry type.
- The app continues to operate when the home server is offline.
- Routine CI remains deterministic and has no live Wiki dependency.
- Staging qualification passes before any production secret or import is used.
- No production import or deployment occurs without separate authorization.

## Out of scope

- Production import or deployment.
- New Cloudflare infrastructure or D1 schema.
- Home-server database, inbound listener, dashboard, or scheduled polling.
- Any proxy, identity rotation, or other upstream access-control bypass.
- A change to backup or roster export contracts.
