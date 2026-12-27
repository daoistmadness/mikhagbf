# Alchemy dependency migration history and beta.88 qualification

## Motivation

The release baseline uses Alchemy beta.70. Its Cloudflare runtime dependency
chain resolves the vulnerable archive extractor below:

```text
alchemy@2.0.0-beta.70
→ @distilled.cloud/cloudflare-runtime/vite-plugin@0.16.1
→ @puppeteer/browsers@2.13.2
→ extract-zip@2.0.1
```

`extract-zip <=2.0.1` is reported by the high-severity audit as
`GHSA-jmr9-qjv8-65gv` (unvalidated symlink path traversal), which blocks the
release gate.

## Rejected approaches

The following alternatives were investigated before this migration:

- A nested npm alias for `extract-zip` was rejected because Aube 1.38.0 with
  the frozen Bun lockfile refuses the alias under strict registry-integrity
  validation.
- Alchemy beta.70 with `@puppeteer/browsers@3.2.0` removes the advisory, but
  generated approximately 1,401 lines of broad lockfile churn unrelated to
  this remediation.
- Alchemy beta.71 still resolves `@puppeteer/browsers@2.13.2`, leaves the
  advisory in place, and is incompatible with the repository's Effect
  beta.102 runtime.
- Alchemy beta.72 without the coordinated Effect update still resolves the
  advisory and is incompatible with Effect beta.102.

## Selected migration

The selected dependency baseline is:

```text
alchemy              2.0.0-beta.72
effect               4.0.0-rc.109
@effect/platform-bun 4.0.0-beta.105
@effect/platform-node 4.0.0-beta.105
@puppeteer/browsers  3.2.0 through the narrow package override
```

## Peer compatibility follow-up — beta.72 stage, superseded 2026-12-26

The beta.72 dependency graph resolved Alchemy's Effect SQL and Node platform
packages at `4.0.0-rc.109`. `aube peers check` initially found the root
`effect@4.0.0-beta.105` below those packages' peer range. That historical
resolution was later replaced by the beta.87 graph, then by the beta.88 target
documented below.

At that stage, the peer check reported `ioredis@5.11.1` and
`vitest@4.1.12`. The Effect Node shared, SQL D1, SQL SQLite DO, and Vitest
adapters were pinned to `4.0.0-rc.109`. Those versions and peers were replaced
when the Alchemy beta.87 peer contract changed.

## Current target — Alchemy beta.88, 2026-12-27

The current stack is pinned to `alchemy@2.0.0-beta.88`, with Effect modules
aligned to `4.2.2`, the latest patch allowed by beta.88's published peers:

```text
alchemy                      2.0.0-beta.88
@alchemy.run/axiom           2.0.0-beta.88
@alchemy.run/cloudflare      2.0.0-beta.88
@alchemy.run/github          2.0.0-beta.88
@alchemy.run/test            2.0.0-beta.88
effect                       4.2.2
@effect/platform-bun         4.2.2
@effect/platform-node        4.2.2
@effect/platform-node-shared 4.2.2 (override)
@effect/sql-d1                4.2.2 (override)
@effect/sql-sqlite-do         4.2.2 (override)
@effect/vitest                4.2.2 (override)
@distilled.cloud/*             1.0.0-rc.23 (beta.88 transitive pins)
@cloudflare/workers-types    5.20261117.1
redis                      5.10.0 (peer)
vitest                     5.1.2 (peer)
```

Published npm peer metadata for Alchemy beta.88 requires `effect`,
`@effect/platform-bun`, and `@effect/platform-node` at `~4.2.0`. The beta.88
blog text says `~4.1.7`; this graph follows the peer metadata shipped with the
packages. Its Cloudflare package pins `@cloudflare/workers-types` to
`5.20261117.1`, which this project adopts. The node adapter's peer is
`redis` (`>=5.1.0 <7.0.0`),
and `@alchemy.run/test` requires Vitest `^5.0.4` plus the optional
`@effect/vitest` peer. These peers are installed for package compatibility
only; the application still uses Bun Test and does not introduce a Redis
service.

All Effect packages use exact `4.2.2` resolutions to keep the public Effect
module graph aligned. The beta.72 graph failed against an unstable Effect HTTP
export at 4.2.2; that result predates the beta.88 peer contract and does not
qualify this graph. Typecheck, tests, build, E2E, and Cloudflare lifecycle
checks are required against beta.88 before accepting the update. Vitest 5.0.0
initially surfaced two moderate `@vitest/mocker` advisories, so the exact peer
was raised to 5.1.2; `aube audit` then reported no known vulnerabilities.

Alchemy beta.88's published packages pin nine `@distilled.cloud/*` packages to
rc.23, whose Effect peers require `~4.1.7`; beta.88's npm peer metadata
requires `~4.2.0`. Distilled rc.24 and rc.25 align with Effect 4.2, but they
move the Cloudflare secrets-store module to `unstable/secrets_store`; rc.25
also renames operations that beta.88 calls. The project keeps beta.88's rc.23
runtime packages. Nine Aube package patches change only their peer declaration
from `effect: ~4.1.7` to `effect: ~4.2.0`, the range required by Alchemy and
already exercised with Effect 4.2.2 by the Bun, E2E, build, and disposable
Cloudflare lifecycle checks. No Distilled implementation code changes. The
Bun lock's peer records match the patched package metadata so
`aube peers check` validates the effective graph.

Aube 2.2.12's lock-based peer checker does not apply patch metadata by itself,
so keep the nine lock records synchronized when regenerating the graph. A
clean `aube ci --frozen-lockfile` applies the patches and preserves the
validated peer metadata.

Alchemy beta.88 has 24 documented breaking changes. This application uses
Alchemy's Worker, Website, D1, and provider resource definitions, and does not
use Alchemy Domain, sandbox, SQL/Drizzle provider APIs, `proxyChain`, or the
changed Cloudflare resource types. The E2E, typecheck, unit, and production
build checks are required against this graph before accepting the update.

The beta.84 provider split is applied: provider code now comes from
`@alchemy.run/cloudflare`, `@alchemy.run/axiom`, and `@alchemy.run/github`; the
Bun test adapter comes from `@alchemy.run/test/Bun`. Core `alchemy` retains the
Stack engine, state, `Stage`, `Output`, and adopt policy imports. Effect's
`Config.string` constructor is now `Config.String`. D1's migration input is
now `migrations: './migrations'`; `migrationsDir` is an output attribute and
no longer configures migration application.

Alchemy beta.88's installed launcher uses `node:module.registerHooks` for its
Oxc loader and documents Node `>=24.11.1` support. Bun 1.5.0 does not export
`registerHooks`, so the local launcher now invokes Alchemy with the pinned
Node.js 24.19.0 runtime; Bun remains the package manager and application test
runner.

Beta.88 moves the Cloudflare provider state-store format to v9 so state records
can carry secrets encrypted with a `StateEncryption` layer. After local
validation, bootstrap the shared non-application `alchemy-state-store` to v9
without `--force`. This updates the state-store Worker only; it does not deploy
the app Worker or mutate its D1 database. The project keeps its explicit Worker
compatibility date and does not need a date change for beta.88.

The beta.88 update changes dependency resolutions and the shared Alchemy state
store version. It does not change application behavior, schema, migration
contents, authentication, authorization, or UI behavior.

Aube's paranoid maturity policy remains enabled with no Alchemy or provider
package exclusions. The beta.88 graph is beyond the policy's release-age
window, so no exception is needed; later package updates remain subject to
the same policy.

## Safety invariants

- `TanStackStart`, `ProductionDatabase`, and `StageDatabase` logical resource
  names remain unchanged.
- Production D1 remains `gbf-account-db` with physical ID
  `4208d1ff-4b33-43b3-a8e5-900b43ee37cf`.
- `ProductionDatabase` remains the adopted production resource. Alchemy
  compatibility edits in `alchemy.run.ts` use the split provider packages,
  Effect's `Config.String`, and the beta.88 D1 migration input API; they do
  not change the production database identity or its adoption policy.
- Existing SQL migration statements are preserved. The migration layout was
  converted to timestamped per-migration directories with snapshots for the
  installed Drizzle Kit format; the disposable lifecycle suite applies these
  migrations. No production migration was run.
- Cloud tests continue to use one uniquely named disposable Worker/D1 stage;
  they never adopt or target production resources.
- No production plan mutation, migration, deployment, DNS, custom-domain, or
  secret operation is authorized by this migration.

## Verification results — 2026-12-27

- `aube ci --frozen-lockfile`: passed from a clean `node_modules`; 476
  packages installed and all nine peer patches applied.
- `aube audit --audit-level high`: passed; no known vulnerabilities.
- `aube peers check`: passed; all peer dependencies satisfied.
- Direct Aube patch inspection: passed for all nine Distilled packages; each
  installed manifest declares `effect: ~4.2.0`.
- `bun run check`: passed. `bun run lint` is an alias for this check.
- `bun run test`: passed; 403 tests across 46 files, 0 failures.
- `bun run build`: passed; existing ineffective dynamic-import and large
  chunk warnings remain.
- Playwright: passed 105 Chromium tests, 0 failures, 1 existing skip. An
  isolated local port and disposable D1 stage were used because the canonical
  port was occupied and no private `.env` file was present.
- `bun run test:cloud`: passed; 2 tests and 26 assertions against one uniquely
  named disposable Cloudflare Worker/D1 stage, with both resources deleted and
  cleanup verified.
- Shared Alchemy state-store bootstrap: updated the non-application store
  from v8 to v9 and read the v9 state back. No application production Worker
  or D1 was changed; no application deployment was performed.
- `git diff --check`: passed. Staging/production plans were not run.

The beta.88 graph is locally compatible after the peer metadata corrections.
The upstream package declarations remain stale and should be removed from the
patch set when Alchemy publishes Distilled packages with Effect 4.2 peer
ranges. Release readiness remains conditional because staging/production plans
and production release qualification were not run.

## Rollback note

The shared Alchemy state store is now v9. Do not roll the dependency graph back
to beta.87 against this store. A beta.87 rollback requires an owner-approved,
verified v8 state-store recovery path; no v8 restore was performed or tested.
Application production deployment and production D1 mutation remain outside
this update.
