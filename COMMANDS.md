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
- `./start-dev.sh up` is the preferred way to bring up the full local stack because it rebuilds and uses deterministic D1 state.
- For a fresh local migration audit, move aside `wrangler-state` and run `bun run db:migrate:local` from a clean tree, then verify the app with `bun run check`, `bun run build`, `bun run test`, and `bun run test:e2e`.
- After any manual production D1 repair, compare the remote `sqlite_master` schema and `d1_migrations` journal against `migrations/` and `migrations/meta/_journal.json` before shipping another deploy.
- Follow `docs/RELEASE_CHECKLIST.md` for release classification, production D1 backup/migration gates, Cloudflare Pages deployment verification, health checks, smoke tests, and rollback notes.
- Production deploys are currently handled manually with Wrangler Pages deploys or by the configured Cloudflare Pages Git integration; confirm the active deployment path before release.
- There is no dedicated formatting script in `package.json`.
