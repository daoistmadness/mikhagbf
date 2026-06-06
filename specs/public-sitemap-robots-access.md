# Public Sitemap and Robots Hardening

## Goal
Harden the existing public `/sitemap.xml` and `/robots.txt` support and prevent future sitemap drift.

Current implementation already makes `/sitemap.xml` and `/robots.txt` public via `src/hooks.server.ts`, with route handlers in `src/routes/sitemap.xml/+server.ts` and `src/routes/robots.txt/+server.ts`. This spec is not for initial implementation; it is for tightening route generation and tests around the existing behavior.

If practical, derive `/gbf/*` sitemap URLs from `src/lib/pseo/gbf-pages.ts` instead of maintaining a separate manual list in the sitemap route. This should reduce drift when new public planning pages are added.

`/login` and `/welcome` should intentionally remain in the sitemap if that continues to match `docs/SEO.md`, which currently lists them as public indexable pages.

Robots behavior should preserve the current distinction:
- `/share/` may remain allowed/discoverable through `robots.txt`.
- User-specific `/share/[slug]` URLs must not be listed in `sitemap.xml`.

## Files to create or modify
- `src/routes/sitemap.xml/+server.ts`
- `tests/e2e/public-pages.playwright.ts`
- `tests/e2e/security-boundary.playwright.ts`
- `src/routes/robots.txt/+server.ts` if the robots body needs adjustment
- `src/hooks.server.ts` only if the existing public allowlist is missing or regresses

## Acceptance criteria
- Anonymous requests to `/sitemap.xml` return `200` and valid XML.
- Anonymous requests to `/robots.txt` return `200` and plaintext robots rules.
- `/sitemap.xml` is not redirected to `/login`.
- `/robots.txt` is not redirected to `/login`.
- Sitemap contents include intended public URLs:
  - `/landing`
  - `/login`
  - `/welcome`
  - `/gbf`
  - every `/gbf/*` slug defined in `src/lib/pseo/gbf-pages.ts`
- Sitemap excludes private app routes such as `/`, `/account`, `/backup`, `/export`, `/grids`, `/profile`, `/readiness`, `/recurring-tasks`, `/roster`, `/setup`, `/sync-tool`, and `/teams`.
- Sitemap excludes `/api/*` routes.
- Sitemap excludes `/share/[slug]` and `/share/[slug]/json` URLs.
- Private authenticated routes still redirect or otherwise remain protected for anonymous users.
- Existing public `/gbf` pages still render for anonymous users.
- Tests fail if a `/gbf/*` page is added to `src/lib/pseo/gbf-pages.ts` but omitted from the sitemap.

## Out of scope
- New feature implementation before explicit approval
- Broad SEO rewrite
- Auth behavior changes for private routes beyond preserving current protection
- API contract changes
- Database/schema changes
- Production D1 or Cloudflare production actions
- Export/backup behavior changes
- `/share/[slug]` SEO behavior changes
- pSEO content copy changes

## Suggested verification
- `bun run check`
- `bun run build`
- `bun run test:e2e -- tests/e2e/public-pages.playwright.ts tests/e2e/security-boundary.playwright.ts`
- `git diff --check`
