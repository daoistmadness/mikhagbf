# [SETUP.md]
# [Local development environment setup instructions]
# [Tech Stack: TanStack Start / Bun / Cloudflare D1 / Alchemy]

# Local Setup Guide

## 1. Prerequisites
- **WSL2 (Debian/Ubuntu)**: Recommended for optimal compatibility.
- **Bun**: Fast runtime and package manager. [Install Bun](https://bun.sh/).
- **Alchemy**: Infrastructure and local Worker development CLI.
- **Wrangler**: Cloudflare tooling used by the project dependencies and optional
  direct local database commands.

## 2. Installation

```bash
# Clone the repository
git clone https://github.com/daoistmadness/mikhagbf.git
cd mikhagbf

# Install dependencies
bun install
```

## 3. Alchemy and D1 Configuration

1. Copy `.env.example` to `.env` and set the local `PUBLIC_SITE_URL` value. Keep
   `.env` uncommitted. Administrator authorization is database-backed through
   `users.role`; no local administrator ID binding is required. The supported launcher
   passes this single file to Alchemy; it does not merge `.dev.vars`.
2. Do not create, reset, or point local development at the production D1. The
   `local` and `e2e` Alchemy stages create disposable `StageDatabase` emulators;
   the supported launcher forces their local reconciliation so `migrationsDir`
   is applied before the Worker starts accepting requests. Staging and
   production are never part of this local bootstrap path.
3. The local Alchemy state is kept under `.alchemy/`, which is ignored. Do not
   delete it as a first troubleshooting step; use `./start-dev.sh clean` for
   build caches or `./start-dev.sh down` to stop processes.

## 4. Development Workflow

The project uses a unified launcher script for WSL-to-Windows connectivity and service management.

```bash
# Start everything (Full-Stack)
./start-dev.sh up

# Restart and clear build caches (reset and rebuild are aliases)
./start-dev.sh reset

# Check status
./start-dev.sh status

# Stop services
./start-dev.sh down
```

### Vite 8 / Rolldown React plugin

The project uses Vite 8's Rolldown pipeline with `@vitejs/plugin-react` 5.2.0.
The older resolved 4.7.0 release targeted Vite 7 and injected deprecated
Rolldown options (`esbuild` and `optimizeDeps.rollupOptions`), so it produced
startup warnings. Keep this dependency correction managed by Bun and
`bun.lock`; do not add the obsolete transitional `@vitejs/plugin-react-oxc`
package or replace Alchemy's Vite-owned development path.

## 5. Verification

Before pushing changes, ensure the project builds correctly:

```bash
bun run check
bun run build
bun run test
bun run test:e2e
```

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

Portless and agent-browser are optional workstation tools. They are not listed in `package.json`, do not change `bun.lock`, and are not required for install, build, test, local development, or deployment. The direct fallback remains:

```bash
./start-dev.sh up
# Open http://localhost:3000
./start-dev.sh down
```

### Separate Node.js 24 Toolchain

The reviewed Portless `0.14.0` and agent-browser `0.29.1` packages require Node.js 24. Select a user-owned Node 24 installation separately from the repository baseline. This machine uses NVM; verify the active executables before installing anything globally:

```bash
nvm use 24
node --version
npm --version
command -v node
command -v npm
```

Do not use `sudo npm install -g`. Global packages are scoped to the active Node installation, so install and uninstall them under the same Node 24 version-manager context. The global npm CLI does not need to be updated.

### Pinned Optional Installation

```bash
npm install -g portless@0.14.0
npm install -g agent-browser@0.29.1
agent-browser install
```

Portless is pre-1.0 and may create a local CA, request trust-store changes, or bind a privileged proxy port. Do not install its OS service, edit host resolution, enable LAN/tunnel sharing, or trust a CA without reviewing the prompt and cleanup impact.

agent-browser's package postinstall downloads a platform-specific native executable. `agent-browser install` can additionally download Chrome for Testing. These files are global/user-local tooling and must not be committed. Existing Chrome installations may be detected and reused.

### Named Host

Keep `start-dev.sh` in control of the Alchemy dev process and port 3000. In a second terminal:

```bash
./start-dev.sh up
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
