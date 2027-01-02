# Engineering Best Practices

This document is the operating standard for Mikhagbf Roster Manager. It describes
the safe path for changing the application and its Cloudflare infrastructure. The
active application is the TanStack Start project at the repository root. Svelte
and SvelteKit are decommissioned; keep reusable domain logic framework-independent
under `app/lib/` and its behavior coverage under `tests/`.

## Infrastructure ownership

Alchemy is the authoritative declaration for the deployed Worker, D1 bindings,
stages, and Website assets. Keep the existing logical resource names stable:

- `TanStackStart` — the application Website/Worker.
- `ProductionDatabase` — the adopted production D1 resource.
- `StageDatabase` — the disposable cloud/local D1 resource for non-production.

Alchemy identifies resources by their logical name in the program as well as by
their physical Cloudflare identity. Renaming a logical resource is not an automatic
rename operation: it can look like delete-old/create-new in a plan. A plan showing
an unexpected replacement or delete is a blocking failure and must be understood
before any apply.

Use resource outputs and `Cloudflare.InferEnv` for binding wiring. Do not copy
Cloudflare IDs into parallel hand-written configuration unless the value is a
documented identity check. The existing production D1 is reused by explicit
adoption; it is never cloned, reset, deleted, or used for tests.

## Alchemy state

`alchemy.run.ts` uses `Cloudflare.state()` for cloud stacks. The state service is
shared infrastructure, but stack records are isolated by stack and stage. The
cloud-test launcher sets `CI=1`, so a missing or outdated state-store Worker fails
closed instead of prompting to bootstrap or upgrade. Local `alchemy dev` state is
kept under ignored `.alchemy/`; `wrangler-state/` is compatibility-only.

Until shared CI state has been explicitly designed and approved:

1. Run plans from a known checkout and record the stage.
2. Review the complete plan before any apply.
3. Never delete `.alchemy/` as a troubleshooting shortcut.
4. If state and Cloudflare reality diverge, inspect both read-only, preserve the
   physical resource, and recover state deliberately before applying changes.

State recovery is not permission to adopt an arbitrary resource or to apply a
production plan. Production recovery requires a human-reviewed plan and explicit
authorization.

## Stage policy

| Stage | Purpose | Database policy | Deployment policy |
| --- | --- | --- | --- |
| `local` | Developer work, hot reload, disposable test data | Local/preview D1 only | Safe to mutate locally |
| `staging` | Cloud integration verification | Independent `gbf-account-db-staging` | Explicitly planned; never production data |
| `production` | Real public Worker and user data | Existing adopted `gbf-account-db` | Plan, human review, explicit authorization |

Future preview environments must use the name `pr-<number>` and an isolated
database. A preview must never inherit `ProductionDatabase` or the production D1
ID. The stage selection must be visible in the plan and in any CI job name.

The local Wrangler wrapper uses `preview_database_id = "local-db-v1"` and now
asserts that this value is not the production database ID before starting.

## Destruction guard

Any future CI cleanup or destroy workflow must reject `production` and `prod`
before invoking Alchemy. Do not rely on a naming convention or on a caller passing
the right flag. The repository guard is:

```bash
bun scripts/assert-safe-stage.ts preview-destroy "$ALCHEMY_STAGE"
```

The guard fails closed when no stage is supplied and refuses both production names.
It must run before any cleanup command. No production destroy workflow exists today.

## Runtime and bindings

The supported binding path is:

```text
Alchemy Website env → WebsiteEnv → app/env.ts → app/lib/runtime.ts → server route/service
```

`app/env.ts` deliberately proxies `cloudflare:workers` because TanStack route
modules can be evaluated by Vite outside an active Worker request. Route and
service modules must not import the Worker binding directly. D1 remains server-only
and is never serialized into browser loader data.

Use `apiOk`/`apiError`, authenticated server-derived user IDs, and service modules
for reusable business logic. Keep route handlers thin. Do not read `process.env`
inside application routes or put secrets in React loader payloads.

## Authentication boundary

The application is private by default. The root route performs a server-side
session check before private route loaders run, and `/` redirects anonymous
visitors to `/landing`. The route policy is centralized in
`app/lib/route-security.ts`; explicit public exceptions are the landing/auth
pages, public GBF/setup content, public shares, robots, sitemap, and the legacy
architectural proof pages used by the disposable E2E harness.

This page guard is not the API security boundary. Every private API must still
call `authenticateRequest`, derive the user ID from the validated `auth_session`
cookie, and return `401` for anonymous access. Admin APIs then apply the centralized
`users.role = 'admin'` check and return `403` for authenticated non-admin users. The
`/api/auth/session` probe is `private, no-store` and refreshes the 30-day session
when it reaches the sliding-refresh threshold.

Return paths are accepted only when they are same-origin application-relative
paths. Reject external, protocol-relative, scheme, control-character, and
backslash variants. Logout invalidates the D1 session, clears the cookie, and
returns the browser to the public landing flow. Auth/API JSON responses use
`private, no-store`; mutation routes reject an explicit foreign `Origin`, while
`SameSite=Strict` remains part of the cookie defense-in-depth model.

## Configuration and secrets

- Public configuration may use normal Alchemy configuration bindings.
- Administrator authorization is database-backed. The current user's `role` is
  loaded from D1 during session validation and is never accepted from a client
  payload, cookie, or environment binding.
- `Alchemy.Random` is for infrastructure-generated machine credentials, not user
  recovery tokens or D1 authentication records.
- Cloudflare Secrets Store is reserved for secrets that genuinely need shared,
  runtime-fetched, independently rotated ownership. Introducing it requires a
  written consumer, ownership, rotation, and recovery plan.

`.env`, `.env.*`, and `.dev.vars*` are ignored. `.env.example` contains names and
safe placeholders only. Never put PINs, recovery tokens, session cookies, API
tokens, hashes, backups, or secret binding values in source, fixtures, screenshots,
logs, or documentation.

## TanStack UI composition

Use TanStack Table v9 as a typed, headless state engine only where a surface
needs sorting, filtering, pagination, selection, or complex row actions. Keep
semantic table markup, responsive overflow/card behavior, accessible sort
controls, and DaisyUI/Base UI styling in the application renderer. The current
shared renderer is `app/lib/components/data-table.tsx`; the selected surfaces
are the characters registry and admin setup-guide inventory.

Use TanStack Form for non-trivial editable state through `useForm`, `form.Field`,
and `form.Subscribe`. Shared field feedback is in
`app/lib/components/form-fields.tsx`. Client validators are for immediate UX
only; server validation, existing API contracts, D1 ownership scoping, and the
database-backed `users.role` authorization boundary remain authoritative.

## Local development

The Alchemy-native command is:

```bash
node ./node_modules/alchemy/bin/cli.js dev --stage local --env-file .env
```

The supported repository wrapper is `./start-dev.sh up`; it delegates directly
to Alchemy and starts the Website resource on `http://localhost:3000`. Alchemy
owns Vite, workerd, HMR, and the local `StageDatabase` emulator. For the `local`
and `e2e` stages, the wrapper forces Alchemy reconciliation so the resource's
`migrations` directory is applied before the Worker is ready; it does not start a
second Wrangler or Vite process and does not delete local Alchemy/D1 state.
`PUBLIC_SITE_URL` must be present as a non-empty value in the
single `.env` file passed by the supported launcher. `bun run dev` remains a
Vite-only UI server and is not the binding-aware SSR workflow.

## Testing and CI

Keep the existing six-layer model:

1. Bun unit/domain tests.
2. Bun SQLite/Drizzle integration fixtures.
3. Playwright browser flows against the local Alchemy `e2e` Worker/D1 stage.
4. Explicit `@alchemy.run/test/Bun` real-cloud integration.
5. Anonymous post-deploy smoke checks, never production test fixtures.
6. Manual authenticated production acceptance with approved credentials.

The opt-in fourth layer is `bun run test:cloud`. It uses `@alchemy.run/test/Bun` and one
unique disposable stage for one deploy, multiple HTTP/resource assertions, and one
destroy. It is intentionally absent from normal unit and Playwright scripts. Run it
manually until cleanup reliability and least-privilege CI credentials have been
reviewed; a later progression may add it to main/release gates and then selected PRs.

The local D1 fixture has historically contended under parallel browser workers.
CI therefore runs Playwright serially (`--workers=1`) instead of hiding the issue
with retries. Local runs should report both the default parallel result and the
serial fallback when the parallel run fails.

Every PR verification job runs install, typecheck, unit/integration tests, build,
serial Playwright, and `git diff --check`. Main verification is automatic; there is
no automatic production deploy. Future deploy jobs must use dedicated least-
privilege credentials, explicit per-environment concurrency, and a reviewed plan.

## Change workflow

For each phase:

1. Inspect the current implementation and working tree.
2. Make the smallest coherent change.
3. Run the relevant verification.
4. Run `git diff --check`.
5. Commit the phase with a descriptive message and report the hash.
6. Continue only from a clean tree.

Do not bundle unrelated UI, schema, infrastructure, and documentation changes into
one opaque commit. Do not push or deploy without explicit authorization.
