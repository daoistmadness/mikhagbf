# CI/CD & Alchemy Infrastructure Workflow

This document details the automated CI/CD pipeline, PR preview environments, and production deployment safety controls for the Mikhagbf Roster Manager.

---

## 1. Overview and Design Principles

The CI/CD pipeline is built on **GitHub Actions** and **Alchemy v2**, configured to achieve complete resource isolation, zero production risk, and frictionless pull-request reviews.

### Core Principles

1. **Strict Production Database Isolation**: Production D1 (`gbf-account-db` / `4208d1ff-4b33-43b3-a8e5-900b43ee37cf`) is adopted live state. Ephemeral PR environments **never** bind to, mutate, migrate, adopt, destroy, or access the production D1 database.
2. **Ephemeral PR Preview Lifecycle**: Pull requests automatically provision isolated preview environments (`pr-<number>`) containing their own Cloudflare Worker and D1 database, migrating schema automatically on deploy and destroying all resources on PR close.
3. **Multi-layer Validation Gate**: All pushes and pull requests run typechecking, linting, unit/integration tests, production build, Playwright browser tests, and whitespace checks prior to any deployment step.
4. **Production Deployment Protection**: The production workflow references the GitHub `production` environment, but that reference gates deployment only when a supported protection rule is configured. On 2026-12-28, GitHub rejected the required-reviewer rule for this private repository and returned `Upgrade to GitHub Pro or make this repository public` for main-branch protection. Public visibility is prohibited; production remains release-blocked until a private-repository approval control is available and verified.
5. **Credentials as Code**: CI tokens are provisioned with least-privilege policies via `stacks/github.ts` using an administrative profile, never hardcoded.

---

## 2. GitHub Actions Workflow Architecture

The workflow definition lives at [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

### Workflow Triggers

```yaml
on:
  push:
    branches:
      - main
  pull_request:
    types:
      - opened
      - reopened
      - synchronize
      - closed
```

### Pipeline Flowchart

```text
[ Pull Request (internal) ]                  [ Push to main ]
            │                                       │
            ▼                                       ▼
   ┌─────────────────┐                     ┌─────────────────┐
   │ validate        │                     │ validate        │
   │ (check/test/    │                     │ (check/test/    │
   │  build/E2E)     │                     │  build/E2E)     │
   └────────┬────────┘                     └────────┬────────┘
            │                                       │
            ▼                                       ▼
   ┌─────────────────┐                     ┌─────────────────┐
   │ preview-deploy  │                     │ production-plan │
   │ (deploy pr-NN,  │                     │ (alchemy plan   │
   │  update comment)│                     │  --stage prod)  │
   └─────────────────┘                     └────────┬────────┘
                                                    │
                                                    ▼
                                           ┌─────────────────┐
                                           │ GitHub Approval │
                                           │ (Env: production│
                                           └────────┬────────┘
                                                    │
                                                    ▼
                                           ┌─────────────────┐
                                           │production-deploy│
                                           │ (alchemy deploy │
                                           │  --stage prod)  │
                                           └────────┬────────┘
                                                    │
                                                    ▼
                                           ┌─────────────────┐
                                           │ smoke-checks    │
                                           │ (/api/health)   │
                                           └─────────────────┘

[ PR Closed / Merged ]
            │
            ▼
   ┌─────────────────┐
   │ preview-cleanup │
   │ (assert safe,   │
   │  destroy pr-NN) │
   └─────────────────┘
```

---

## 3. PR Preview Environment Lifecycle

### Naming & Identity

Preview stages use the format:
```text
pr-<pull-request-number>
```
Examples: `pr-12`, `pr-143`.

### Isolated Resources

Each PR preview environment provisions:
- **Worker**: `gbf-account-manager-pr-<num>`
- **Database**: `gbf-account-db-pr-<num>` (managed via `StageDatabase`, auto-applying the flat historical-identity projection in `d1-migrations/`; canonical Drizzle SQL remains in `migrations/`)
- **Public URL**: `https://gbf-account-manager-pr-<num>.mikhailryu.workers.dev`

### Automatic PR Comments

On each deployment, Alchemy's `GitHub.Comment` resource (`preview-comment`) creates or updates a single markdown comment on the pull request with:
- Deployment status
- Preview URL
- Commit SHA
- Notification that subsequent pushes will update the existing comment.

### Teardown & Idempotent Cleanup

When a PR is closed or merged:
1. The `preview-cleanup` job is triggered.
2. `scripts/assert-safe-stage.ts` verifies that the target stage strictly matches `^pr-[0-9]+$` for the `preview-destroy` operation and rejects protected stages (`production`, `prod`, `staging`, `local`, `e2e`).
3. `bun alchemy destroy --stage pr-<num> --yes` destroys the Worker and D1 database cleanly.

---

## 4. Fork Pull Request Security

- Pull requests from external forks (`github.event.pull_request.head.repo.full_name != github.repository`) run **only** the unprivileged `validate` job.
- Fork PRs do not have access to repository secrets (`CLOUDFLARE_API_TOKEN`) and cannot trigger preview deployments or Cloudflare mutations.
- The pipeline intentionally avoids `pull_request_target` to prevent execution of untrusted fork code in a privileged context.

---

## 5. Production Protection & Deployment Gate

> [!WARNING]
> **Production D1 (`4208d1ff-4b33-43b3-a8e5-900b43ee37cf`) is shared live state.**
> Any writes to `production` alter real user data. `ProductionDatabase` is strictly adopted and never rebuilt.

### Plan and Review Requirement

A push to `main` triggers:
1. `validate`: Complete test & build verification.
2. `production-plan`: Runs `bun alchemy plan --stage production`. The generated plan is logged for review. The plan must confirm:
   - `ProductionDatabase`: `NOOP` / unchanged.
   - `TanStackStart`: `UPDATED` (or unchanged).
   - Zero unexpected creates, replaces, or deletes.
3. `production-deploy`: References the GitHub `production` environment before executing `bun alchemy deploy --stage production --yes`. This pauses for approval only when an effective reviewer rule is configured; the current private-repository plan rejected that rule, so do not merge while protection is unavailable.
4. Post-deploy smoke verification runs immediately against `https://gbfroster.mikuy.my.id/api/health` and `https://gbf-account-manager-production.mikhailryu.workers.dev/api/health`.

### Required One-Time GitHub Configuration

The `production` job's environment reference is not itself a protection rule. The GitHub API rejected required reviewers for this private repository's current plan; the attempted empty environment was removed. Keep release blocked until a supported private-repository control is available. The API explicitly requires GitHub Pro for private main-branch protection (or public visibility, which is not allowed here). Once enabled, protect `main` with pull requests, one approving review, dismissal of stale approvals, required `Validation & Local E2E Gate` and `Deploy PR Preview` checks, admin enforcement, and no force pushes or deletions. This gates the existing production-on-main workflow before merge. Do not treat an unprotected `production` environment as an approval gate.

---

## 6. Credentials as Code (`stacks/github.ts`)

CI credentials are defined in [`stacks/github.ts`](../stacks/github.ts) using Alchemy's credentials-as-code pattern.

### Cloudflare Permissions Requested

The CI token (`mikhagbf-ci-deploy-token`) requests the minimal permissions required for this repository:

| Permission Group | Scope | Purpose |
|---|---|---|
| `Workers Scripts Write` | Account | Deploying the TanStack Start Worker application |
| `Workers KV Storage Write` | Account | Managing Alchemy remote state store (`Cloudflare.state()`) |
| `D1 Write` | Account | Creating and migrating ephemeral PR preview D1 databases |
| `Account Settings Read` | Account | Resolving account environment context and validating identity |
| `Workers Observability Write` | Account | Configuring OpenTelemetry / Worker traces export |

*No permissions are granted for unused services (e.g. Pages, Queues, Hyperdrive, Vectorize, AI Gateway, R2).*

### One-Time Bootstrap Command

To provision the CI token and export `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` to GitHub:

```bash
# Run with a privileged local administrator profile
bun alchemy deploy -s github -c stacks/github.ts --profile admin
```

*(Do not run normal application deployments with the admin profile; normal CI runs with the least-privilege token.)*

The provisioning profile must have the Cloudflare account permission **API Tokens → Write**. The stack uses Alchemy local state because Cloudflare returns the token value only once; that state contains credential material. Run bootstrap and rotation from the same trusted checkout, set a restrictive umask, and keep `.alchemy` private (`0700` directory permissions). Never commit or include `.alchemy/state` in release evidence.

### Credential Rotation Procedure

To rotate CI credentials:
1. Run `bun alchemy deploy -s github -c stacks/github.ts --profile admin`.
2. Alchemy will mint a new Cloudflare Account API Token and update the `CLOUDFLARE_API_TOKEN` secret in GitHub.
3. Once verified, delete the obsolete token from the Cloudflare Dashboard under **Manage Account** → **API Tokens**.
