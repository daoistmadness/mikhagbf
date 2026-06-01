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
- Production deploys run through GitHub Actions in [`.github/workflows/cloudflare-pages-deploy.yml`](./.github/workflows/cloudflare-pages-deploy.yml) and require `CLOUDFLARE_API_TOKEN` plus `CLOUDFLARE_ACCOUNT_ID` repository secrets.
- The workflow publishes `.svelte-kit/cloudflare` to Cloudflare Pages after `bun run check` and `bun run build` succeed on `main`.
- There is no dedicated formatting script in `package.json`.
