# [SETUP.md]
# [Local development environment setup instructions]
# [Tech Stack: TanStack Start / Bun / Cloudflare D1 / Alchemy]

# Local Setup Guide

## 1. Prerequisites
- **oprserver**: Connect from Windows through SSH/Tailscale. WSL is retired from
  the active development workflow.
- **mise 2026.9.6**: Project-local runtime and tool authority.
- **Bun 1.5.0**, **Node 24.19.0**, and **Aube 2.2.12**: resolved by mise.
- **TypeScript 7.1.2** and **Prettier 3.10.3**: exact development dependencies installed by Aube.
- **Alchemy**: Infrastructure and local Worker development CLI.
- **Wrangler**: Cloudflare tooling used by the project dependencies and optional
  direct local database commands.

## 2. Installation

```bash
# Clone the repository
git clone https://github.com/daoistmadness/mikhagbf.git
cd mikhagbf

# Install exact runtimes and dependencies
mise install
aube install --frozen-lockfile
```

Aube 2.2.12 and `bun.lock` are the dependency installation authority, as pinned
by `packageManager` in `package.json`. Bun 1.5.0 remains the script and test
runtime.

## 3. Alchemy and D1 Configuration

1. Copy `.env.example` to `.env` and set the local `PUBLIC_SITE_URL` value. Keep
   `.env` uncommitted. Administrator authorization is database-backed through
   `users.role`; no local administrator ID binding is required. The supported launcher
   passes this single file to Alchemy; it does not merge `.dev.vars`.
2. Do not create, reset, or point local development at the production D1. The
   `local` and `e2e` Alchemy stages create disposable `StageDatabase` emulators;
   the supported launcher forces their local reconciliation so migrations are
   applied before the Worker starts accepting requests. Staging and
   production are never part of this local bootstrap path.
3. The local Alchemy state is kept under `.alchemy/`, which is ignored. Do not
   delete it as a first troubleshooting step. Normal operation uses `mise run
   dev`; `Ctrl-C` stops the foreground session.

## 4. Development Workflow

The project uses a unified local launcher on `oprserver`. The operator-facing
entrypoint is `mise run dev`; the launcher owns the local Alchemy/D1 process
lifecycle.

```bash
# Start everything (full-stack, foreground)
mise run dev
```

Stop the foreground development session with `Ctrl-C`. Use the underlying
`start-dev.sh` commands only for project-specific troubleshooting.

### Vite 8 / Rolldown React plugin

The project uses Vite 8's Rolldown pipeline with `@vitejs/plugin-react` 5.2.0.
The older resolved 4.7.0 release targeted Vite 7 and injected deprecated
Rolldown options (`esbuild` and `optimizeDeps.rollupOptions`), so it produced
startup warnings. Keep this dependency correction managed by Bun and
`bun.lock`; do not add the obsolete transitional `@vitejs/plugin-react-oxc`
package or replace Alchemy's Vite-owned development path.

## 5. Verification

Before proposing a repository change, run the project quality contract:

```bash
bun run lint:baseline
bun run format:check:scope
mise run check
mise run test
mise run build
```

The canonical checker is TypeScript 7.1.2 `tsc --noEmit`. Bun 1.5.0
`bun check --no-script` remains an optional comparison command. `bun run lint`
is the native linter; `lint:baseline` is the read-only gate that checks for
new diagnostics without requiring a repository-wide lint cleanup.

Browser E2E remains a specialized workflow and is not part of the generic
quality gate: `E2E_STAGE=e2e bun run test:e2e`.

The documented `E2E_STAGE=e2e bun run test:e2e` command starts an isolated
Alchemy/D1 stage, waits for its health endpoint after local migrations are
reconciled, and then Playwright global setup creates the deterministic registry
fixture before browser tests begin. A first run from an empty `.alchemy/` state
therefore has no manual migration or seed prerequisite; the fixture is
idempotent when the disposable stage is reused.

### TanStack repository tooling

The project keeps TanStack tooling local and reproducible:

```bash
# Inspect the installed CLI without changing the application
bun run tanstack -- --help
bun run tanstack:search-docs -- table

# Discover the explicitly allowed local Intent catalog
bun run intent:list
```

TanStack CLI is for documentation and carefully reviewed existing-project
composition. Do not run `tanstack create` in this repository and do not accept
starter/demo routes from an add-on. Intent uses the `@tanstack/*` package
allowlist; load only the relevant local Table or Start skill before editing
those areas. `@tanstack/react-form` currently has no packaged Intent skill, so
use its installed API declarations and official documentation.

Formatting uses Prettier 3.10.3. CI checks only the explicitly qualified
toolchain files; use `bun run format:check` to inspect the full supported
repository scope. `bun run format` writes files, so run it only with a reviewed
file scope. See [TypeScript and Engineering Toolchain](./typescript-toolchain.md)
for the lint baseline and formatter exclusions.

The active application theme is dark-only for this implementation cycle. A
stored light/Skyfall preference is normalized back to dark; the CSS definitions
remain available for a future redesign.

## 6. First-Time App Data Setup

After the local stack is running, create or log in to an app account:

1. Open `/welcome` to create an account with Token + PIN login. No email is required.
2. Save the generated 20-digit recovery token safely. It is shown once and cannot be recovered if lost.
3. Open `/sync-tool` and import the character, weapon, and summon registry data from GBF Wiki.
4. Mark owned characters and add weapon/summon copies. Registry re-syncs preserve user-managed ownership, copy state, and notes.
5. Use `/setup` only when intentionally clearing account data or creating the Rank 120 Wind Omega starter account.
6. Use `/export` for structured roster JSON intended for external AI analysis.
7. Use `/backup` before destructive restore, setup resets, starter-account creation, or major manual changes you may want to recover.

## 7. Optional Portless and agent-browser

Portless and agent-browser are optional workstation tools. They are not listed in `package.json`, do not change `bun.lock`, and are not required for install, build, test, local development, or deployment. The direct operator path remains:

```bash
mise run dev
# Open http://localhost:3000
# Press Ctrl-C to stop
```

### Separate Node.js 24 Toolchain

The reviewed Portless `0.14.0` and agent-browser `0.29.1` packages use the
project-selected Node.js 24 toolchain. Verify the mise-resolved executables
before installing anything globally:

```bash
mise current
node --version
npm --version
command -v node
command -v npm
```

Do not use `sudo npm install -g`. Any optional global packages are scoped to the
active user toolchain; the global npm CLI does not need to be updated.

### Pinned Optional Installation

```bash
npm install -g portless@0.14.0
npm install -g agent-browser@0.29.1
agent-browser install
```

Portless is pre-1.0 and may create a local CA, request trust-store changes, or bind a privileged proxy port. Do not install its OS service, edit host resolution, enable LAN/tunnel sharing, or trust a CA without reviewing the prompt and cleanup impact.

agent-browser's package postinstall downloads a platform-specific native executable. `agent-browser install` can additionally download Chrome for Testing. These files are global/user-local tooling and must not be committed. Existing Chrome installations may be detected and reused.

### Named Host

Keep `mise run dev` in control of the Alchemy dev process and port 3000. In a second terminal:

```bash
mise run dev
portless alias gbf-account-manager 3000
portless list
```

The expected named URL is `https://gbf-account-manager.localhost`. If Portless setup or certificate trust is unavailable, continue with `http://localhost:3000`; no project command depends on the alias.

### Optional Browser Verification

Use disposable sessions and write screenshots to an ignored temporary location:

```bash
agent-browser open https://gbf-account-manager.localhost
agent-browser snapshot -i
agent-browser screenshot /tmp/gbf-account-manager-agent-browser.png
agent-browser close
```

Do not save authentication profiles, tokens, PINs, cookies, roster exports, or private screenshots. Re-run `snapshot -i` after navigation before using element references. Always close the session after verification.

### Cleanup

```bash
agent-browser close
portless alias --remove gbf-account-manager
portless proxy stop
npm uninstall -g agent-browser
npm uninstall -g portless
```

`portless clean` can remove Portless state, CA trust, host entries, and services, but review those effects before running it. Reselecting or reinstalling the intended Node 24 release restores its bundled npm if the global npm CLI is changed accidentally.

---
*Last Updated: 2026-06-22*
