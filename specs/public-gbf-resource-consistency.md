# Public GBF Resource Hub Consistency Polish

## Goal

Improve consistency across the public `/gbf` resource hub and `/gbf/*` pages now that sitemap/robots are hardened.

## Current State

The public GBF planning library is already implemented and public:

- `src/lib/pseo/gbf-pages.ts` is the source data for `/gbf/[slug]` detail pages.
- `src/routes/gbf/[slug]/+page.server.ts` resolves detail pages from `gbfPages`.
- `src/routes/gbf/[slug]/+page.svelte` renders consistent detail metadata, canonical URL, breadcrumbs back to `/gbf`, related manuals, FAQ, and account CTAs.
- `src/routes/sitemap.xml/+server.ts` derives `/gbf/*` sitemap URLs from `Object.keys(gbfPages)`.
- E2E public page coverage imports `gbfPages`, checks public `/gbf` pages, sitemap membership, private-route exclusion, `/api` exclusion, and `/share/[slug]` exclusion.

Gaps and drift risks:

- `src/routes/gbf/+page.svelte` manually duplicates hub card data instead of deriving cards from `gbfPages`, so a new `gbfPages` slug can be indexed in the sitemap but omitted from the visible hub.
- Hub cards use separate titles/descriptions/badges from `gbfPages`, which can be useful for short labels but also creates title/meta/content drift.
- `docs/SEO.md` still says "When adding a new public route, add it to `robots.txt` and `sitemap.xml`." That is partly stale for `/gbf/*`, because sitemap generation now derives those slugs from `gbfPages`.
- Detail page CTA currently points to dashboard for authenticated users and welcome/login for anonymous users, but it does not provide direct paths to setup/sync/export for authenticated users.
- Public pages correctly avoid promising an in-app AI chatbot in the AI export content, but copy should continue to preserve that boundary.

## Recommendation

Make a small UI/content/metadata polish pass. Do not change routing behavior or app contracts.

Recommended implementation:

1. Add lightweight category metadata to `gbfPages` if practical:
   - `category`: `core` | `workflow` | `template`
   - optional `badge`
   - optional `hubTitle` or `hubDescription` only if shorter hub copy is needed
2. Derive the `/gbf` hub card groups from `gbfPages` instead of hardcoded arrays:
   - Core Planning Guides
   - Workflows & Checklists
   - Manual Planning Templates
   - This keeps the visible hub aligned with sitemap-derived slugs.
3. Keep detail page metadata generated from `page.title`, `page.metaDescription`, and canonical URL.
4. Add or refine CTAs:
   - Anonymous users: `Create Private Account`, `Log in`
   - Authenticated users: `Open Dashboard`, plus compact links to `Sync Tool`, `Export`, and possibly `Setup`
   - Keep copy clear that `/export` is for external AI analysis, not in-app chat.
5. Ensure every detail page has a visible internal link back to `/gbf`:
   - Breadcrumb already does this.
   - Sidebar already includes "Back to Library Hub".
   - Implementation should preserve both.
6. Update `docs/SEO.md` maintenance rules:
   - For new `/gbf/*` resources, add the page to `src/lib/pseo/gbf-pages.ts`; sitemap picks it up from `gbfPages`.
   - Keep manually adding non-`/gbf` public routes to sitemap/robots as needed.
   - Do not list private app routes, `/api` routes, or user-specific `/share/[slug]` URLs in sitemap.
7. Add or adjust focused tests only if implementation changes hub derivation:
   - Assert every slug in `gbfPages` appears as a link on `/gbf`.
   - Existing sitemap tests already cover `gbfPages` membership.

## Acceptance Criteria

- `/gbf` remains publicly accessible without login.
- Every slug in `src/lib/pseo/gbf-pages.ts` appears as a visible/internal hub link on `/gbf`.
- `/gbf/[slug]` pages remain publicly accessible without login.
- Detail pages preserve canonical URL, title, meta description, Open Graph/Twitter metadata, and `index, follow`.
- Detail pages preserve visible navigation back to `/gbf`.
- Public pages keep clear CTAs to registration/login for anonymous users.
- Authenticated public library visitors have clear paths back to dashboard and/or setup/sync/export where useful.
- Copy does not promise in-app AI chat; external AI analysis/export language remains explicit.
- Sitemap still derives `/gbf/*` URLs from `gbfPages`.
- `docs/SEO.md` reflects the `gbfPages`-derived sitemap behavior for `/gbf/*` resources.
- No authenticated/private routes are made public.
- No schema changes are made.
- No API contract changes are made.
- No production action is taken.

## Files Likely Affected

Likely:

- `src/lib/pseo/gbf-pages.ts`
- `src/routes/gbf/+page.svelte`
- `docs/SEO.md`
- `tests/e2e/public-pages.playwright.ts` if hub derivation changes need stronger coverage

Possible:

- `src/routes/gbf/[slug]/+page.svelte` for small CTA/link copy consistency
- `src/routes/gbf/[slug]/+page.server.ts` if related-page grouping or metadata needs minor shape changes

Probably not needed:

- `src/routes/sitemap.xml/+server.ts`, because it already derives `/gbf/*` from `gbfPages`
- `src/routes/robots.txt/+server.ts`, unless SEO doc review finds a specific mismatch
- app schema, migrations, API routes, backup/export services

## Out Of Scope

- Adding new public GBF guide pages.
- Rewriting existing guide article content broadly.
- Adding a CMS or markdown parser.
- Changing route protection behavior.
- Changing sitemap or robots behavior unless a small docs/test mismatch is found and separately approved.
- Changing export/API/backup contracts.
- Schema changes or migrations.
- Production deploys or production smoke testing.
- Promoting an in-app AI chatbot or adding AI chat features.

## Risks

- Deriving hub cards from `gbfPages` could make hub card copy longer or less scannable if it uses full SEO titles/descriptions. Mitigation: add small `hubTitle`/`hubDescription`/`badge` metadata only where needed.
- Adding category metadata to `gbfPages` slightly expands the pSEO data model. Mitigation: keep fields simple, static, and optional only if needed.
- Internal link tests can become brittle if they assert exact copy. Mitigation: assert `href` coverage for every `gbfPages` slug, not exact card text.
- Updating `docs/SEO.md` incorrectly could imply all public routes are sitemap-derived. Mitigation: specify that only `/gbf/*` resource slugs are derived from `gbfPages`.
- CTA additions can clutter public pages. Mitigation: keep CTA blocks compact and preserve current visual language.

## Rollback Notes

- Revert hub derivation changes if grouping or card copy becomes less readable.
- Revert `gbfPages` metadata additions if they are not useful.
- Revert `docs/SEO.md` copy if it misstates sitemap behavior.
- No data rollback is required because this should be content/UI/docs/test-only.
- No production rollback is required because no production commands should be run.

## Suggested Verification Commands

For implementation:

```bash
bun run check
bun run test:e2e -- tests/e2e/public-pages.playwright.ts tests/e2e/security-boundary.playwright.ts
git diff --check
```

If only docs/content copy changes are made and no tests are touched, the minimum verification is:

```bash
bun run check
git diff --check
```

Optional inspection:

```bash
rg -n "gbfPages|/gbf|sitemap|robots|in-app chatbot|external AI|Create Private Account|Sync Tool|Export" src/lib/pseo src/routes/gbf src/routes/sitemap.xml docs/SEO.md tests/e2e/public-pages.playwright.ts
```
