# COMMANDS.md

Verified development, testing, and deployment commands for this repository.

## Install

```bash
bun install
```

## Development

```bash
./start-dev.sh up
./start-dev.sh down
./start-dev.sh status
./start-dev.sh reset
./start-dev.sh rebuild
bun run dev
bun run dev:ui
bun run preview
bun run start
```

## Build and Checks

```bash
bun run build
bun run build:analyze
bun run check
bun run lint
git diff --check
```

## Tests

```bash
bun run test
bun run test:periods
bun run test:e2e
bun run test:e2e:headed
bun run test:e2e:ui
bun run test:e2e:report
```

## Database

```bash
bun run db:generate
bun run db:migrate:local
bun run db:migrate:prod
```

## Notes

- `bun run build:analyze` generates a `stats.html` bundle report in `.svelte-kit/output/client/`.
- `bun run lint` is an alias for `bun run check`.
- `bun run start` delegates to `bash start-dev.sh`.
- `./start-dev.sh up` is the preferred binding-aware local workflow; it delegates to `bun alchemy dev --stage local --env-file .env` on port 3000.
- `./start-dev.sh reset` clears build caches and restarts Alchemy but deliberately preserves `.alchemy/` and local D1 state. Do not delete state before identifying a failure.
- After any manual production D1 repair, compare the remote `sqlite_master` schema and `d1_migrations` journal against `migrations/` and `migrations/meta/_journal.json` before shipping another deploy.
- Follow `docs/RELEASE_CHECKLIST.md` for release classification, production D1 backup/migration gates, Alchemy deployment verification, health checks, smoke tests, and rollback notes.
- Production deploys are handled through reviewed Alchemy plans and explicit deployment authorization; do not use the local wrapper or raw Wrangler as a production deployment path.
- There is no dedicated formatting script in `package.json`.
