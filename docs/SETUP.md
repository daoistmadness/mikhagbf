# [SETUP.md]
# [Local development environment setup instructions]
# [Tech Stack: SvelteKit / Bun / Cloudflare D1]

# Local Setup Guide

## 1. Prerequisites
- **WSL2 (Debian/Ubuntu)**: Recommended for optimal compatibility.
- **Bun**: Fast runtime and package manager. [Install Bun](https://bun.sh/).
- **Wrangler**: Cloudflare developer tool (installed via Bun).

## 2. Installation

```bash
# Clone the repository
git clone https://github.com/daoistmadness/mikhagbf.git
cd mikhagbf

# Install dependencies
bun install
```

## 3. Cloudflare D1 Configuration

1. **Create Database**: `bunx wrangler d1 create gbf-account-db`
2. **Configure ID**: Update `database_id` in `wrangler.toml` with the generated ID.
3. **Initialize Schema**: 
   ```bash
   bun run db:generate
   bun run db:migrate:local
   ```
4. **Deterministic local state**: local Wrangler/D1 commands use `./wrangler-state` so the Pages Dev server and migrations point at the same database snapshot.

## 4. Development Workflow

The project uses a unified launcher script for WSL-to-Windows connectivity and service management.

```bash
# Start everything (Full-Stack)
./start-dev.sh up

# Reset local state and rebuild
./start-dev.sh reset

# Check status
./start-dev.sh status

# Stop services
./start-dev.sh down
```

## 5. Verification

Before pushing changes, ensure the project builds correctly:

```bash
bun run check
bun run build
bun run test:e2e
```

## 6. First-Time App Data Setup

After the local stack is running, create or log in to an app account:

1. Open `/welcome` to create an account with Token + PIN login. No email is required.
2. Save the generated 20-digit recovery token safely. It is shown once and cannot be recovered if lost.
3. Open `/sync-tool` and import the character, weapon, and summon registry data from GBF Wiki.
4. Mark owned characters and add weapon/summon copies. Registry re-syncs preserve user-managed ownership, copy state, and notes.
5. Use `/setup` only when intentionally clearing account data or creating the Rank 120 Wind Omega starter account.
6. Use `/export` for structured roster JSON intended for external AI analysis.
7. Use `/backup` before destructive restore, setup resets, starter-account creation, or major manual changes you may want to recover.

---
*Last Updated: 2026-06-07*
