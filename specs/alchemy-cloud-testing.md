# Alchemy Real-Cloud Testing

## Purpose

Prove that the repository's actual Alchemy stack can create, run, and destroy a
real disposable Cloudflare Worker and D1 database. This layer validates provider
lifecycle, bindings, migrations, workers.dev routing, runtime identity, and cleanup.

It does not replace Bun tests or Playwright, exercise browser UX, create users, test
admin roles end to end, deploy production, or use production D1.

## Test architecture

1. Bun unit/domain tests — local, deterministic, no cloud.
2. Bun SQLite/Drizzle integration — isolated writable fixtures.
3. Playwright — `start-dev.sh` → `alchemy dev --stage e2e` → local workerd/D1.
4. `@alchemy.run/test/Bun` — explicit real-cloud disposable Worker/D1 lifecycle.
5. Production anonymous smoke — read-only.
6. Authenticated production acceptance — manual and approval-gated.

## Ephemeral stage and naming contract

Accepted stages match one of these strict forms and are at most 48 characters:

- `alchemy-test-<8-or-more lowercase alphanumeric/hyphen characters>`
- `ci-<8-or-more lowercase alphanumeric/hyphen characters>`
- `pr-<positive-number>-<8-or-more lowercase alphanumeric/hyphen characters>`

Literal `test`, `shared`, production aliases, fixed stages, uppercase, punctuation,
paths, and short identifiers are rejected. Manual runs generate and log a unique
`alchemy-test-<time>-<uuid-prefix>` stage.

Resources are deterministic:

```text
Worker: gbf-account-manager-<stage>
D1:     gbf-account-db-<stage>
```

Preflight assertions reject the production logical database, production physical
D1 name/ID, production Worker name, custom domains, and any malformed stage before
`deploy()` or `destroy()`.

## Runtime identity

Production and staging retain exact configured URL validation. Local/e2e retain
localhost validation. Ephemeral stages may omit `PUBLIC_SITE_URL`; health validates
the request as HTTPS on the exact stage-qualified `mikhailryu.workers.dev` host.
This exception cannot make a production identity valid.

## State ownership

Alchemy beta.70 local state has no configurable path, so the cloud harness uses the
existing `Cloudflare.state()` service with unique stack-stage records. The launcher
forces `CI=1`: missing or outdated state infrastructure fails instead of prompting
to bootstrap or auto-upgrade. A plan-only preflight must show only the expected
ephemeral creates before first execution. No automatic confirmation flag is used.

Future CI should keep recoverable remote state with a unique run stage and
least-privilege Cloudflare credentials. Do not enable unattended CI until manual
cleanup reliability is reviewed. Never share a literal test stage.

## Assertions and lifecycle

One suite performs one deploy, then verifies:

- output stage, unique D1 name, and workers.dev URL;
- `/api/health`, runtime identity, D1 binding/query, export `2.2.0`, backup `9`;
- ordered, duplicate-free migrations `0000` through `0012_tidy_timeslip.sql`;
- root redirect to `/landing`, `/login` HTTP 200;
- unauthenticated admin API denial.

One guarded destroy follows even when an assertion fails. Before destroy, stage and
resource identities are revalidated. Wrangler is used only after Alchemy lifecycle
operations for read-only existence checks: the test Worker/D1 must be absent and
the production Worker/D1 must still exist with the known production D1 identity.

## Invocation and failure recovery

```bash
bun run test:cloud
```

This creates real Cloudflare resources and may incur small cost. It is intentionally
separate from `bun run test` and `bun run test:e2e`.

If interrupted, record the logged stage, Worker, and D1 names. Validate that the
stage matches the strict grammar and that neither name equals production. Inspect a
plan for that exact stage before cleanup:

```bash
bun --bun alchemy plan --stage <exact-ephemeral-stage> --env-file .env
```

Only after reviewing the exact identities, use the Alchemy destroy workflow for
that one stage, then confirm the Worker and D1 are absent and production remains.
Never use a wildcard cleanup, delete `gbf-account-db`, target
`gbf-account-manager-production`, or tear down the shared state-store Worker.

## CI progression

- Phase A: manual only.
- Phase B: main/release gate after repeated cleanup proof and least-privilege credentials.
- Phase C: selected PRs with unique `pr-<number>-<run>` stages, concurrency bounds,
  interruption recovery, and orphan monitoring.

Cloud tests must never run on every local unit test. Playwright remains the browser,
hydration, forms, tables, accessibility, cookies, and navigation authority.
Wrangler remains justified for migration/account inspection, explicitly approved
operations, compatibility checks, and post-lifecycle existence verification; it is
not the cloud-test deploy/destroy orchestrator.
