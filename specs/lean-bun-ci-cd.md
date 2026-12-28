# Lean Bun CI/CD

## Goal

Make CI/CD use Bun 1.5.0 as the sole dependency manager and reduce routine and deployment runner time without weakening current required checks, migration safeguards, or test coverage.

## Before-change baseline

Representative successful PR run #36 took 6m15s wall-clock. Its validation job took 5m23s and the preview job 32s, for approximately 5m55s of combined runner time (the remaining 20s was queue/gap time).

| Step                                  | Observed time |
| ------------------------------------- | ------------: |
| Dependency installation in validation |            9s |
| Lint, formatting, typecheck combined  |      about 3s |
| Bun tests                             |            6s |
| Production build                      |            5s |
| Chromium system/browser install       |           22s |
| Isolated Playwright suite             |         4m33s |
| Preview job dependency install        |            9s |
| Alchemy preview deploy                |           19s |

E2E dominates both wall-clock and runner consumption. Repeated installs are
small but measurable; caching is not assumed to help until its transfer and
restore cost is compared with the locked install.

## Files to create or modify

- `.github/workflows/ci.yml`
- `package.json` and `bun.lock`
- `mise.toml` and generated `mise.lock`
- Root package-manager workspace configuration (remove after migrating its overrides and patches)
- Nested Alchemy package-manager workspace configuration (remove after migrating its overrides)
- `alchemy-app/package.json` and `alchemy-app/bun.lock`
- `scripts/admin-role.ts` and `scripts/run-e2e-isolated.ts`
- `scripts/assert-ci-current.ts` and `tests/ci-current-revision.test.ts`
- `README.md`, `AGENTS.md`, `SKILL.md`, `PROJECT_CONTEXT.md`
- `docs/CI_CD.md`, `docs/SETUP.md`, `docs/SECURITY.md`, `docs/typescript-toolchain.md`, `docs/CHANGELOG.md`
- `skills/dependency-maintenance.md`
- Current setup instructions in completed specs and the migration log that refer to the package-manager commands

## Acceptance criteria

- Root and nested Alchemy dependency installs use `bun ci`, with Bun 1.5.0 declared in `package.json` and `mise.toml`.
- Existing package overrides and all nine Distilled Effect peer metadata patches remain effective under Bun; lockfile-only dependency changes do not upgrade unrelated direct dependencies.
- The high/critical dependency audit gate uses Bun's matching severity threshold.
- No operational setup, script, workflow, or current contributor documentation requires the former package manager. Node.js remains in mise unless execution evidence demonstrates it can be removed from the supported local toolchain.
- The validation job installs dependencies once, retains typecheck, lint baseline, scoped formatting, audit, unit/integration tests, production build, Chromium E2E, and whitespace checks, and cancels only superseded validation work.
- The three independent static checks run in parallel only after a five-pair local benchmark showed a lower median wall time (3.39s versus 3.94s sequential); each exit code remains mandatory.
- Playwright traces, screenshots, video, and HTML reports upload only when the browser gate fails, with a seven-day retention period.
- Preview deployment and cleanup serialize without canceling an in-progress infrastructure mutation. A queued preview must verify that the PR is still open at the exact head before deployment. Production planning, deployment, and health checks run under one non-cancelable production lock and reject superseded `main` revisions before mutation.
- Existing required status checks remain meaningful. PR preview remains an automatic required check unless repository protection is explicitly changed in a separate owner-authorized operation.
- Cloudflare credentials are scoped only to Alchemy plan/deploy/destroy steps; dependency installation and verification run without deployment credentials.
- Caching is adopted only if measured end-to-end installation improves; E2E sharding is adopted only after every shard has distinct ports and disposable Alchemy/D1 state and the complete test inventory passes.
- Local verification preserves the existing 470+ Bun test and 105 Chromium test coverage with the one existing Playwright fixme.
- No Wiki synchronization, migration SQL, production resource, or production data changes are included.

## Out of scope

- Changes to Wiki synchronization or transport.
- New dependencies, orchestration infrastructure, production migration execution, production deployment, or production data mutation for benchmarking.
- Removing Node.js from the local mise toolchain without compatibility evidence.
- Rewriting Git history, altering remote repository protection, or changing branch-protection requirements.

## Local qualification results

- Root `bun ci` passed from an empty `node_modules`; the measured first install
  took 5.31 seconds and resolved the existing lock without changing `bun.lock`.
- Nested Alchemy `bun ci` passed from an empty `alchemy-app/node_modules` in
  10.13 seconds. The nested lock records the migrated overrides; direct
  dependency versions are unchanged.
- `bun audit --audit-level high` passed with no reported vulnerabilities.
- `bun pm untrusted` reported no untrusted install-script dependencies in
  either package. Bun's curated script allowlist does not provide a strict
  build jail or publisher-provenance checks; deployment credentials are
  therefore scoped to the individual Alchemy mutation steps in CI.
- The full Bun suite passed: 476 tests, 3,274 assertions, 54 files, zero
  failures. Four tests cover deployment revision freshness guards.
- The full serial isolated Chromium suite passed: 105 tests, one existing
  `fixme` skipped, zero failures (106 discovered).
- Production build, TypeScript check, native lint baseline, scoped Prettier,
  dependency audit, and `git diff --check` passed locally.
- `mise lock --check` passed, and actionlint 1.7.12 accepted the final workflow.
- The local Wrangler invocation used by `scripts/admin-role.ts` resolves
  without a download: `bun x --no-install wrangler --version` returned
  4.177.0.
- Five local static-check timing pairs measured a 3.94-second sequential
  median and a 3.39-second parallel median. This is a small local sample, not a
  hosted-runner performance claim.
- A two-process E2E sharding experiment used separate ports and disposable
  Alchemy/D1 state and passed all 105 tests plus the existing `fixme`. The
  observed shard times were 4.2 and 5.0 minutes on a shared four-vCPU host;
  a later serial run took 6.0 minutes. Since this was one noisy local trial,
  sharding remains exploratory and CI keeps the serial browser gate.
- A package-only Bun cache experiment measured 11.21 seconds cold and 0.23
  seconds warm with an approximately 1.15 GB cache archive taking 15.5 seconds
  to package. CI does not add cache transfer because that local result does
  not establish an end-to-end runner win.
- The installed Alchemy beta.88 `Cloudflare.Website.Vite` integration owns
  its Vite build and exposes workspace memoization, but no supported input for
  reusing the separate validation build. CI keeps the validation build and
  lets Alchemy build its deploy artifact; passing build output between jobs
  would require an unsupported coupling.
- Hosted validation, preview deployment, production planning, and production
  deployment were not run for this unpushed worktree. The baseline timings
  above remain the only hosted before-change evidence.
- GitHub jobs pin `ubuntu-24.04` instead of following the moving `latest`
  label. The supported image currently includes Node 22.23.5, which satisfies
  Vite 8's Node 22.12+ requirement; project scripts run under Bun, so CI does
  not install a second Node toolchain.
