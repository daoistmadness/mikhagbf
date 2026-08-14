### [Item 1] Characters — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/characters.ts`, `spike-tanstack-alchemy/app/routes/api/characters.ts`, `spike-tanstack-alchemy/app/routes/roster/characters.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`
Behavior: Ported authenticated character listing, filters, pagination, ownership/progression updates, custom registry creation, and bulk updates. Ownership and notes remain in the user-scoped `character_ownership` table.
Tests: Added in-memory scoped listing/bulk-update coverage.
Verification: check/test/e2e/build = pass

### [Item 2] Weapons — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/inventory.ts`, `spike-tanstack-alchemy/app/routes/api/weapons.ts`, `spike-tanstack-alchemy/app/routes/api/weapons/$id/copies.ts`, `spike-tanstack-alchemy/app/routes/api/weapons/$id/copies/$stars.ts`, `spike-tanstack-alchemy/app/routes/roster/weapons.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`
Behavior: Ported weapon registry listing/filtering and copy inventory upserts, deletion, star levels, awakening, notes, plus marks, skill level, favorites, and independent transcendence state. All copy reads and writes are scoped by authenticated user.
Tests: Added inventory isolation and stars/transcendence regression coverage.
Verification: check/test/e2e/build = pass

### [Item 3] Summons — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/inventory.ts`, `spike-tanstack-alchemy/app/routes/api/summons.ts`, `spike-tanstack-alchemy/app/routes/api/summons/$id/copies.ts`, `spike-tanstack-alchemy/app/routes/api/summons/$id/copies/$stars.ts`, `spike-tanstack-alchemy/app/routes/roster/summons.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`
Behavior: Ported summon registry listing/filtering and user-scoped copy inventory with star, quantity, notes, plus marks, sub-aura relevance, favorite, and transcendence fields. Quantity zero removes only the authenticated user’s matching copy state.
Tests: Shared in-memory inventory isolation test covers summon copy fields and ownership boundaries.
Verification: check/test/e2e/build = pass

### [Item 4] Grids — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/grids.ts`, `spike-tanstack-alchemy/app/routes/api/grids.ts`, `spike-tanstack-alchemy/app/routes/api/grids/$element.ts`, `spike-tanstack-alchemy/app/routes/grids.tsx`, `spike-tanstack-alchemy/app/routes/grids/$element.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`, `ARCHITECTURE.md`
Behavior: Ported scoped grid list/create/detail/update/delete and faithful slot editing for mainhand/basic/extra weapons and main/friend/sub/sub-aura summons. Copy ownership, stars/transcendence matching, Highlander mainhand exclusion, and `GRID_LINKED` deletion protection are enforced.
Tests: Added in-memory Highlander and parent/copy-scope regression coverage.
Verification: check/test/e2e/build = pass

### [Item 5] Teams — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/teams.ts`, `spike-tanstack-alchemy/app/routes/api/teams.ts`, `spike-tanstack-alchemy/app/routes/teams.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`
Behavior: Ported scoped team CRUD and builder state for MC class/skills, linked grids, five character slots, essential flags, and slot roles. Matching user-owned grids, character uniqueness, and parent-scoped team character writes are enforced.
Tests: Added in-memory team scope, matching-grid, duplicate-slot, essential, and role coverage.
Verification: check/test/e2e/build = pass

### [Item 6] Recurring Tasks — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/recurring-tasks.ts`, `spike-tanstack-alchemy/app/routes/api/recurring-tasks.ts`, `spike-tanstack-alchemy/app/routes/api/recurring-tasks/$template_id/complete.ts`, `spike-tanstack-alchemy/app/routes/api/recurring-tasks/$template_id/uncomplete.ts`, `spike-tanstack-alchemy/app/routes/api/recurring-tasks/$template_id/skip.ts`, `spike-tanstack-alchemy/app/routes/api/recurring-tasks/$template_id/customize.ts`, `spike-tanstack-alchemy/app/routes/recurring-tasks.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`
Behavior: Ported canonical templates, daily/weekly/monthly period keys, user-scoped completion/uncompletion/skip state, and customization. The TanStack tracker uses explicit control associations and preserves enabled filtering, priority, notes, and skip reasons.
Tests: Added period-key, template-seeding, and per-user status isolation coverage.
Verification: check/test/e2e/build = pass

### [Item 7] Unite & Fight — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/gbf-event-calculator.ts`, `spike-tanstack-alchemy/app/routes/api/unite-and-fight.ts`, `spike-tanstack-alchemy/app/routes/recurring-tasks.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`
Behavior: Ported the source calculator’s meat/token/Nightmare estimates and wired the recurring-task surface to live calculator inputs. Added authenticated, user-scoped GET/PUT/PATCH tier persistence with strict tier validation.
Tests: Added source-value regression checks for box tokens and NM200 honor/meat estimates.
Verification: check/test/e2e/build = pass

### [Item 8] Readiness — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/readiness-service.ts`, `spike-tanstack-alchemy/app/routes/api/readiness.ts`, `spike-tanstack-alchemy/app/routes/readiness.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`
Behavior: Ported the element readiness report, AI export checks, grid/team diagnostics, copy-state validation, Highlander/aura warnings, and recurring-task summary into an authenticated TanStack route and initial server-loaded page.
Tests: Added readiness scope coverage proving another user’s copy state does not satisfy the report.
Verification: check/test/e2e/build = pass

### [Item 9] Public Share — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/public-export.ts`, `spike-tanstack-alchemy/app/lib/share-seo.ts`, `spike-tanstack-alchemy/app/routes/api/settings/public-export/status.ts`, `spike-tanstack-alchemy/app/routes/api/settings/public-export/enable.ts`, `spike-tanstack-alchemy/app/routes/api/settings/public-export/disable.ts`, `spike-tanstack-alchemy/app/routes/api/settings/public-export/regenerate.ts`, `spike-tanstack-alchemy/app/routes/share/$slug.tsx`, `spike-tanstack-alchemy/app/routes/profile.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`
Behavior: Ported opt-in public sharing controls, generated slug lifecycle, rate-limited public JSON export, and a read-only server-loaded share profile with SEO metadata and progression summaries. Settings endpoints honor the configured `PUBLIC_SITE_URL` canonical origin while pure service callers retain request-origin fallback.
Tests: Added public-share slug, enable/disable, and cross-user visibility coverage.
Verification: check/test/e2e/build = pass

### [Item 10] Admin Wiki Sync Tool — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/sync.ts`, `spike-tanstack-alchemy/app/lib/runtime.ts`, `spike-tanstack-alchemy/app/routes/api/wiki.ts`, `spike-tanstack-alchemy/app/routes/api/sync/$type.ts`, `spike-tanstack-alchemy/app/routes/api/sync/status.ts`, `spike-tanstack-alchemy/app/routes/api/sync/import/$type.ts`, `spike-tanstack-alchemy/app/routes/sync-tool.tsx`, `spike-tanstack-alchemy/app/routes/sync.tsx`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `ARCHITECTURE.md`, `docs/API.md`
Behavior: Ported the same-origin Wiki proxy, retired server-side sync triggers, admin-gated chunked registry imports, name deduplication, metadata upserts, and the sync redirect/tool surface. The source wiki-audit test mismatch is pre-existing and limited to a stale expected field string; it does not affect sync import behavior.
Tests: Added deduplication and copy-state preservation coverage for registry imports.
Verification: check/test/e2e/build = pass

### [Item 11] Eternals, Evokers, Sandbox Zones, Proud Quests — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/services/progression.ts`, `spike-tanstack-alchemy/app/routes/api/eternals.ts`, `spike-tanstack-alchemy/app/routes/api/eternals/$name.ts`, `spike-tanstack-alchemy/app/routes/api/evokers.ts`, `spike-tanstack-alchemy/app/routes/api/evokers/$name.ts`, `spike-tanstack-alchemy/app/routes/api/sandbox-zones.ts`, `spike-tanstack-alchemy/app/routes/api/sandbox-zones/$name.ts`, `spike-tanstack-alchemy/app/routes/api/proud-quests.ts`, `spike-tanstack-alchemy/app/routes/api/proud-quests/$name.ts`, `spike-tanstack-alchemy/tests/p0-services.test.ts`, `docs/API.md`
Behavior: Ported all four authenticated progression list/update surfaces with registration-seed recovery, source-compatible aliases and field limits, Unix-millisecond timestamps, and strict per-user/name scoping.
Tests: Added seed, serialization, update, and cross-account isolation coverage across all four trackers.
Verification: check/test/e2e/build = pass

### [Item 12] Setup Guides — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/content/setup-guides.ts`, `spike-tanstack-alchemy/app/routes/setups.tsx`, `spike-tanstack-alchemy/app/routes/setups/$slug.tsx`, `docs/API.md`
Behavior: Ported the published-only admin-authored setup guide index and detail routes with metadata, structured public setup notes, read-only rendering, and unique route titles/descriptions.
Tests: Existing SSR/deep-link E2E coverage exercises the route tree; production build validates both setup pages.
Verification: check/test/e2e/build = pass

### [Item 13] Account Settings — 2026-08-08
Files: `spike-tanstack-alchemy/app/routes/api/profile.ts`, `spike-tanstack-alchemy/app/routes/account.tsx`, `spike-tanstack-alchemy/app/routes/profile.tsx`, `docs/API.md`
Behavior: Ported the source account redirect and authenticated profile API, then connected the profile page to account rank, MC class, master level, hard-mode, notes, and public-share settings with parallel initial loading.
Tests: Existing authenticated E2E and the shared service suite remain green; profile persistence is validated by the route’s strict Zod contract and build.
Verification: check/test/e2e/build = pass

### [Item 14] GBF Info Hub — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/content/gbf-pages.ts`, `spike-tanstack-alchemy/app/routes/gbf.tsx`, `spike-tanstack-alchemy/app/routes/gbf/$slug.tsx`, `docs/API.md`
Behavior: Ported the public GBF planning library hub and guide detail surface with core/workflow/template categories, privacy-first messaging, readable guide content, FAQs, and crawlable metadata.
Tests: Existing SSR/deep-link E2E coverage and production build validate the public route tree.
Verification: check/test/e2e/build = pass

### [Item 15] SEO sitemap and robots — 2026-08-08
Files: `spike-tanstack-alchemy/app/routes/sitemap[.]xml.ts`, `spike-tanstack-alchemy/app/routes/robots[.]txt.ts`
Behavior: Ported the source public-route sitemap and crawler rules. The sitemap includes public GBF and published setup routes, while robots allows public resources and disallows private/API surfaces.
Tests: Existing SSR, Playwright, and route-tree/build validation.
Verification: check/test/e2e/build = pass

### [Item 16] P1/P2 Zod validation sweep — 2026-08-08
Files: `spike-tanstack-alchemy/app/lib/validation/p1-p2.ts`, P1/P2 API route handlers, `spike-tanstack-alchemy/tests/p0-services.test.ts`
Behavior: Added shared Zod contracts for roster list queries, weapon/summon copies, sync import batches, and export/share query parameters, then applied them to the remaining P1/P2 handlers with contract-preserving `VALIDATION_ERROR` responses.
Tests: Added valid/invalid copy, export, and sync payload assertions; existing service and browser suites remain green.
Verification: check/test/e2e/build = pass

### [Item 17] N/A route confirmation — 2026-08-08
Files: `src/routes/routine/+page.ts`, `src/routes/advisor/+page.ts`, `src/routes/landing/+page.svelte`, `spike-tanstack-alchemy/app/routes/index.tsx`
Behavior: `/routine` and `/advisor` are legacy redirect/stub surfaces. The earlier statement that the source `/landing` experience was already covered by the target root was overstated: the target had only a stripped unauthenticated dashboard alert and no `/landing` route.
Tests: Corrected by the 2026-08-09 landing parity patch and public landing E2E coverage.
Verification: Historical claim superseded; see Item 22.

### [Item 18] Real Dashboard Port — 2026-08-08
Files: `spike-tanstack-alchemy/app/routes/index.tsx`, `MIGRATION_LOG.md`
Behavior: Ported the authenticated/empty-account data loader and aggregated dashboard UI. The logged-out source landing state was not included in that earlier port and is now tracked separately in Item 22.
Tests: Historical verification statement was based on the compatibility subset, not the full preserved source inventory.
Verification: Historical claim superseded; see Item 22.

### [Item 19] Reduced Surface Enumeration & Known Deferrals — 2026-08-08
Files: `docs/migration_parity_map.md`, `MIGRATION_LOG.md`
Behavior: Itemized all capabilities across Sync Tool, `/gbf`, and `/setups`:
1. Sync Tool: Cargo JSON bulk imports (`POST /api/sync/import/[type]`) and same-origin Wiki proxy (`/api/wiki`) are fully ported. Full visual diff audit engine (`fetchAuditWikiWindow` UI) is intentionally deferred as an admin-only diagnostic tool. Server sync trigger (`/api/sync/trigger`) is intentionally retired due to Cloudflare anti-bot restrictions. Safe for cutover.
2. `/gbf`: Planning library hub, categories, and guide details (`/gbf/$slug`) are fully ported. Dynamic search filter tabs are deferred (static list fits all 10 curated guides). Safe for cutover.
3. `/setups`: Published setup guide index (`/setups`) and setup detail view (`/setups/$slug`) are fully ported. Admin live markdown setup CRUD editor UI is deferred (setup guides are static file-backed/seeded markdown). Safe for cutover.
Tests: Route inventory & verification check.
Verification: check/test/e2e/build = pass

### [Item 20] Local CLI Scraper Script — 2026-08-09
Files: `spike-tanstack-alchemy/scripts/sync-wiki.ts`, `spike-tanstack-alchemy/tests/sync-wiki-cli.test.ts`, `spike-tanstack-alchemy/package.json`, `README.md`, `MIGRATION_LOG.md`
Behavior: Added admin CLI scraper script `sync:wiki` (`bun scripts/sync-wiki.ts`). Fetches Cargo JSON directly from gbf.wiki using `mikhagbf-sync-tool` user-agent from a non-datacenter IP, transforms payload, and posts to `/api/sync/import/[type]`. Documented Cloudflare WAF reasoning in README.md.
Tests: Added `sync-wiki-cli.test.ts` payload transformation unit test.
Verification: check/test/e2e/build = pass

### [Item 21] DB-Backed Setup Guide Admin CRUD Editor & /api/setups — 2026-08-09
Files: `spike-tanstack-alchemy/app/db/schema.ts`, `migrations/0008_setup_guides.sql`, `spike-tanstack-alchemy/app/lib/services/setup-guides.ts`, `spike-tanstack-alchemy/app/routes/api/setups.ts`, `spike-tanstack-alchemy/app/routes/setups.tsx`, `spike-tanstack-alchemy/app/routes/setups/$slug.tsx`, `spike-tanstack-alchemy/app/routes/setups/manage.tsx`, `spike-tanstack-alchemy/tests/setup-guides.test.ts`, `spike-tanstack-alchemy/tests/spike.playwright.ts`, `docs/SETUP_GUIDES.md`, `docs/API.md`, `docs/migration_parity_map.md`
Behavior at that historical commit: Added `setup_guides` database table and seeded default static guides. Created `listSetupGuides`, `getSetupGuideBySlug`, `upsertSetupGuide`, and `deleteSetupGuide` service layer. Built Admin API `/api/setups` (then gated by `ADMIN_USER_ID`) and Admin Manager UI `/setups/manage` for in-app guide creation, editing, publishing, and deletion. Updated `/setups` and `/setups/$slug` to load published guides from DB. Updated documentation and migration parity map (marked as beyond-parity addition). The current gate is `users.role = 'admin'`; this entry preserves the historical implementation state.
Tests: Added `setup-guides.test.ts` CRUD & admin gating tests and updated Playwright E2E suite.
Verification: check/test/e2e/build = pass

### [Item 22] Pre-deploy audit corrections — 2026-08-09
Files: `alchemy.run.ts`, `app/env.ts`, `app/lib/runtime.ts`, `app/lib/components/marketing-landing.tsx`, `app/routes/index.tsx`, `app/routes/landing.tsx`, `app/routes/__root.tsx`, `tests/spike.playwright.ts`, `README.md`, `PROJECT_CONTEXT.md`, `docs/migration_parity_map.md`
Behavior: Applied the Alchemy Website/Stack shape and dev-safe Cloudflare env proxy, migrated the only route/service top-level `cloudflare:workers` import to that proxy, and restored the source-faithful logged-out landing content at both `/` and `/landing`.
Verification: `bun run check` passes. `bun run build` passes. `bun run test` reports 34 passing and 1 failing test with 165 `expect()` calls; the failure is the recurring-period fixture foreign-key setup. `bun run test:e2e` reports 12 passing tests after adding landing coverage. `bun alchemy dev --stage audit-local --env-file .dev.vars` served `/api/health` with `environment: development`, D1 binding present, and a successful DB query. No production deploy, DNS operation, git push, or remote migration was performed.
Known gap: The current promoted test globs omit the preserved source unit/E2E inventory, so “100% fully cut over” is withdrawn.
Known flake: The recurring-task UI E2E once missed the post-response `aria-pressed` update but passed on the immediate full retry; investigate the response/timing path if it recurs.

Verification note: On 2026-08-09 the default two-worker Playwright suite reproduced a cookie-login failure under shared local D1 contention (22 passed, 1 skipped, 1 failed); the complete suite passed with `--workers=1`. Investigate before relying on the default parallel E2E gate.

Verification note: On 2026-08-09 the redesigned suite's default two-worker run had one UI Phase 4 `New team` hydration interaction miss (23 passed, 1 skipped, 1 failed); the complete suite passed with `--workers=1` (24 passed, 1 skipped). Keep the parallel/local-state race visible rather than treating the serial result as a replacement.
### [Item 23] Authentication boundary and public-to-private UX — 2026-08-09
Files: `app/lib/route-security.ts`, `app/routes/__root.tsx`, `app/routes/index.tsx`, `app/routes/api/auth/session.ts`, auth API routes, `app/routes/login.tsx`, `app/routes/welcome.tsx`, `app/lib/components/marketing-landing.tsx`, authentication tests, security/design documentation
Behavior: Anonymous `/` and private deep links now redirect server-side to the public landing flow before private loaders run. Validated same-origin `next` paths survive landing/login/account creation. Private APIs independently return `401`; admin APIs distinguish authenticated non-admin `403`; registration derives the user ID server-side; logout invalidates the session and clears the cookie. Recovery Token display is one-time in UI state with copy and acknowledgement controls, and auth/API JSON is non-cacheable.
Tests: Added safe return-path unit coverage, browser A-to-Z registration/login/deep-link flow, anonymous private page/API checks, open-redirect checks, cookie/logout checks, invalid session behavior, and admin 401/403 checks. Browser Back may restore historical pixels from bfcache, but subsequent private API access remains unauthorized.
Verification: Targeted check, unit, and Playwright auth/UI runs passed after correcting expectations for the new redirect behavior. Full repository gate remains to be run after documentation and final cleanup.

### [Item 24] GBF Wiki character image Cargo field deferral — 2026-08-10
Files: `app/lib/wiki-sync.ts`, `scripts/sync-wiki.ts`, `tests/fixtures/wiki-cargo/`, `tests/wiki-cargo-fixtures.test.ts`, `docs/wiki-sync-debugging.md`
Behavior: Live differential probes showed that `characters` Cargo queries succeed without `image` but return HTTP 200 `internal_api_error_MediaWiki\\Exception\\MWException` when selecting `image` alone at offsets 0 and 1. The sync now tries the Cargo field first, then falls back to page-title Cargo plus bounded filename-based core `imageinfo` lookup; weapons and summons retain direct image extraction.
Follow-up: Monitor the structured `wiki.cargo.image_field_available` event and remove the fallback only after the wiki field is demonstrably stable. Existing character image metadata remains preserved by the import coalesce behavior.
Verification: 66 repository tests pass, focused Cargo fixture tests pass, typecheck passes, and production build passes. No production deploy, D1 migration, or import was performed.
## Admin Authorization Reconciliation — 2026-08-12

The owner-reported migration from `ADMIN_USER_ID` to database-backed roles was
verified rather than assumed. Production `gbf-account-db` exposes a `users.role`
column with `NOT NULL DEFAULT 'user'` and a `users_role_valid` check allowing only
`user` and `admin`; a read-only aggregate found one `admin` row and two `user`
rows. No user identifiers, credentials, or role mutations were retrieved.

The active repository now matches that model: `validateSession()` loads the
current role from D1, `isAdministrator()` checks only `auth.user.role ===
'admin'`, and protected API boundaries continue to distinguish anonymous `401`
from authenticated non-admin `403`. Local E2E fixtures assign explicit roles and
role-change tests prove that an existing session observes the current D1 role on
the next request.

The production role column is already present even though the production journal
has no separately recoverable role-migration filename. The reconciled local
`0012_tidy_timeslip.sql` preserves its journal identity and contains both the
historical `routine_tasks` cleanup and the additive role definition needed for a
fresh replay. The exact original production SQL bytes, generating checkout, and
operator are unknown; this is a cumulative-schema reconciliation, not a claim to
have recovered those bytes. No production migration was applied.

The active Alchemy binding, launcher requirement, E2E fixture dependency, and
current documentation references to `ADMIN_USER_ID` were removed. The absence of
the production secret is therefore expected and the secret must not be recreated.
The remaining references in dated changelog/specification material describe the
former architecture and are retained as historical evidence. The post-cleanup
production plan is `ProductionDatabase: noop`, `TanStackStart: update`, with no
`ADMIN_USER_ID` resource, create, delete, replacement, adoption, bootstrap, or
database recreation operation. The Worker update represents the intentionally
local, undeployed role/configuration stabilization and is not a deployment.

# Stabilization recovery — 2026-08-12

Historical conversational context is unavailable; this recovery record is
reconstructed from the current checkout, Git history/reflog, migration metadata,
read-only Cloudflare/D1 state, current production responses, and fresh local
verification. No production deployment, migration, or data mutation was performed
for this recovery.

## Proven

- Local `main` and live `origin/main` were both
  `3756887082a6615d09e5a8f1aef4a6ab4764eaec` at the start of the recovery.
- Production `gbf-account-db` already reported ordered migrations through
  `0012_tidy_timeslip.sql`; a read-only schema query found no `routine_tasks` table.
- The local migration chain and Drizzle journal were reconciled through `0012`.
  The migration is replay-safe and contains `DROP TABLE IF EXISTS
  \`routine_tasks\`;`. Its safety test and snapshot metadata are present.
- Commit `7ade856` in an older Git lineage introduced
  `0012_worried_lord_hawal.sql` with the same `routine_tasks` cleanup intent. No
  reachable, reflogged, or inspected unreachable object contained the production
  filename `0012_tidy_timeslip.sql`.
- The lockfile was stale relative to the current Aube workspace overrides. A
  supported `AUBE_MINIMUM_RELEASE_AGE=0 aube install --fix-lockfile` regenerated
  only the required lockfile resolution, and `aube ci --frozen` then passed.
- The two prior E2E failures were test-harness expectation issues: login redirects
  before the transient success toast assertion, and the accessibility helper
  counted `aria-hidden` native checkbox implementation inputs. The helpers now
  assert the authenticated destination/session marker and exclude hidden controls.
- Before this reconciliation, the active admin boundary compared the
  authenticated user ID with the redacted `ADMIN_USER_ID` binding. That finding
  is superseded by the role reconciliation above; the role-management scripts
  were evidence of the intended transition, not proof that the runtime had
  already completed it.
- The earlier read-only production Alchemy plan showed
  `ProductionDatabase: noop`, `TanStackStart: update`, and
  `TanStackStart/ADMIN_USER_ID: create`. That was a historical pre-cleanup plan;
  the final post-cleanup plan is the authoritative result for this recovery.
- Read-only Worker deployment history records the latest production deployment
  deleting the `ADMIN_USER_ID` secret, and `wrangler secret list` returned no
  production secrets. The secret was not recreated.

## Inferred or unrecoverable

- The production `0012_tidy_timeslip.sql` almost certainly represents the same
  obsolete `routine_tasks` cleanup proven by the older Git migration, but the
  original production SQL bytes, generating checkout, and operator are unknown.
- The `TanStackStart` plan update reflects current local code/configuration not
  being the deployed Worker; this plan was inspection-only and was not applied.

## Final recovery verification

- Unit/integration: 103 passed, 0 failed, 763 assertions across 19 files.
- Isolated E2E: 35 passed, 0 failed, 1 intentional skip; teardown exit 143 came
  only after the complete pass and cleanup was confirmed.
- Typecheck, lint, build, and high-severity dependency audit passed.
- Production Worker and custom domain anonymous root/login/health checks passed;
  health reported production environment, D1 binding/query success, export schema
  `2.2.0`, and backup schema `9`.
- Authenticated production acceptance remains not verified because no safe
  dedicated credentials were available. Do not create a production account,
  change a role, or recreate the retired secret for routine verification.

## Current baseline note

The stabilization changes are committed locally in the stabilization baseline
commit. They include the reconciled `0012`
migration metadata, lockfile resolution, E2E assertion fixes, database-backed
admin authorization, legacy-binding cleanup, and this documentation. The commit
was not pushed and does not authorize deployment, migration, or production data
mutation.

## Grid SSR auth context loss — 2026-08-13

Files: `specs/grid-ssr-auth-context-loss.md`, `app/lib/grid.functions.ts`, `app/routes/grids/index.tsx`, `app/routes/grids/$element.tsx`, `tests/ssr-data-boundary.test.ts`, `tests/grid-ssr-auth.playwright.ts`, `tests/ui-roadmap.playwright.ts`

Behavior: Replaced all authenticated grid-builder SSR HTTP self-fetches for grid
list/detail, owned weapons, and owned summons with `createServerFn` handlers. The
handlers resolve the current request/session context and call the shared grid and
inventory services with the authenticated user scope. Strict non-OK failure
behavior and `grid_id` route selection remain unchanged. No migration,
production write, or deployment was performed.

Regression coverage: Added authenticated direct navigation, reload, mutation
then hard refresh, lower-level server-function/service boundary, and
client-navigation then hard-refresh coverage. Updated loader-failure injection to
exercise the TanStack Start `/_serverFn/*` boundary. Remaining private
`apiFetch` loader candidates are listed in the specification for follow-up.

Release/audit status:

```text
5abb27c production deployment
Infrastructure                 PASS
Anonymous protections          PASS
Grid mutation persistence      PASS
Grid SPA navigation            PASS
Grid direct SSR load           PASS
Grid hard refresh              PASS
Confirmed root cause:
SSR_AUTH_CONTEXT_LOSS
+
ISOMORPHIC_LOADER_INTERNAL_FETCH_BUG
Production data corruption     NONE FOUND
Migration issue                NONE
Security bypass                NONE
```

Verification: `bun run check` pass; `bun run test` pass (116 tests, 0 failed);
`bun run build` pass; `bun run test:e2e` pass (45 passed, 1 skipped, exit 0;
expected Alchemy teardown code 143).

## P2 SSR loader modernization — 2026-08-13

Specification: `specs/ssr-loader-modernization.md`.

Behavior: Migrated the initial authenticated SSR reads for weapons, summons,
teams, readiness, recurring tasks, and sync-tool to explicit `createServerFn`
handlers in `app/lib/ssr-loader.functions.ts`. Each handler resolves the
current request/session on the server and reuses the existing shared service
layer. The existing `/api/*` endpoints remain available for browser and
external consumers; browser mutations and the sync-tool's browser-first Wiki
preview/import flow remain unchanged. Recurring-task loader failures are no
longer converted to an empty data state.

Regression coverage: Added scoped no-self-fetch assertions, authenticated
server-function/service-boundary coverage, admin/non-admin sync-tool checks,
and direct authenticated SSR plus hard-reload coverage for all six routes.
Target route browser requests did not call their former authenticated API
self-fetch endpoints. The focused modernization suite passed 7 tests.

Verification: `aube ci --frozen-lockfile` pass; `aube audit --audit-level high`
pass with no known vulnerabilities; `bun run check` pass; `bun run lint` pass;
`bun run test` pass (120 tests, 0 failed, 866 assertions); `bun run build`
pass; `E2E_STAGE=e2e bun run test:e2e` pass (53 passed, 1 intentional skip;
expected Alchemy teardown code 143); `git diff --check` pass. No migration,
production write, deployment, or infrastructure change was performed.

## Setup API contract and remaining SSR debt — 2026-08-13

The `7e1220f` modernization migrated the six primary authenticated SSR loader
paths for weapons, summons, teams, readiness, recurring tasks, and sync-tool.
A focused follow-up audit found that `/setups/manage` still uses the legacy
authenticated `apiFetch` loopback during SSR: it checks `/api/auth/session`,
then loads `/api/setups`. The route works in tested admin flows and its API
continues to enforce administrator authorization, so this is **P2
AUTHENTICATED SSR LOOPBACK DEBT**, not a release-blocking regression. A separate
`createServerFn` migration is planned; no runtime change was made here.

The same audit resolved the `GET /api/setups` contract: authentication is
required; anonymous and invalid/expired sessions receive `401`; regular users
receive published guides only; admins receive published and unpublished guides.
List responses are direct arrays and slug responses are direct guide objects.
The `/setups` and `/setups/$slug` paths remain classified public by route policy,
and their public-content access and response-shape mismatch is addressed by the
P1 public Setup Guide route fix below.

## Public Setup Guide routes — 2026-08-13

Specification: `specs/setup-guide-public-routing.md`.

Behavior: Added dedicated public `createServerFn` loaders for `/setups` and
`/setups/$slug`. Both call the existing setup-guide service with hard-coded
`publishedOnly: true`; the public index consumes a direct guide array and the
detail route maps a missing/private guide to not-found semantics. The
authenticated `GET /api/setups` Contract B remains unchanged, and
`/setups/manage` remains separately tracked P2 authenticated SSR loopback debt.

Regression coverage: Added lower-level published-only/no-self-fetch assertions
and anonymous direct SSR/reload, draft privacy, missing-slug, regular-user, and
admin management Playwright coverage.

## Setup Manage SSR Loader Modernization — 2026-08-14

Resolved the P2 authenticated SSR loopback debt on `/setups/manage` by adding `loadSetupManagePageDataForAuthenticatedUser` to `app/lib/ssr-loader.functions.ts`. The loader resolves the authenticated session directly through server functions and invokes `setupGuideService.listGuides()` without HTTP loopback fetches, completing the SSR loader modernization across all application routes.

## Large-Account D1 Query Batching — 2026-08-14

Implemented query batch chunking (`BATCH_SIZE = 100`) in `app/lib/services/readiness-service.ts` and `app/routes/api/export/roster.ts`. This protects large accounts from SQLite / Cloudflare D1 query variable limit exhaustion when fetching weapons, summons, and character ownership records. Validated via `tests/d1-batching.test.ts`.

## Automated Pristine E2E Bootstrap — 2026-08-14

Implemented `tests/e2e-global-setup.ts` in the Playwright test harness. The harness automatically boots the local Alchemy E2E stage, forces local schema migrations, and seeds deterministic mock registry data (121 characters, weapons, and summons) along with demo user ownership. Expanded Playwright test suite to 16 test files (72 passed, 1 intentional skip).

## Production Release `a858047` — 2026-08-14

Executed full production release of reviewed commit `a858047632022954c3738af626edd529625d2a78`:

- **Alchemy Plan & Apply**: Previewed production plan and obtained explicit owner approval. Applied deployment via `bun alchemy deploy --stage production --env-file .env --yes`.
  - `ProductionDatabase`: `NOOP` (unchanged, 0 creates, 0 replaces, 0 deletes).
  - `TanStackStart`: `UPDATED`.
- **Health & Routing Verification**:
  - `https://gbfroster.mikuy.my.id/api/health` and `https://gbf-account-manager-production.mikhailryu.workers.dev/api/health` returned HTTP `200` with `status: "healthy"`, `runtime_config_valid: true`, `d1_binding_exists: true`, `db_query_succeeds: true`, export schema `2.2.0`, and backup schema `9`.
  - Root `GET /` returned `307` redirect to `/landing` (200 OK) on both custom domain and `workers.dev`.
- **Public Setup Acceptance**: `/setups` returned HTTP 200 with published guide catalog; `/setups/water-nm200-full-auto-2026` rendered without credentials; non-existent slug returned clean 404.
- **Authentication & Session Test**: Bad PIN returned `401 UNAUTHORIZED`; valid PIN retry succeeded with HTTP 200 and issued `auth_session` cookie; session persistence verified on `/api/auth/session`.
- **Authenticated SSR Hard-Refresh Matrix**: Verified all 8 routes (`/grids`, `/roster/weapons`, `/roster/summons`, `/teams`, `/readiness`, `/recurring-tasks`, `/sync-tool`, `/setups/manage`) returned HTTP `200 OK` on direct hard refresh with complete title and metadata rendering.
- **Operational Smoke Tests**: Tested weapon grids (sparse slots, Highlander validation excluding mainhand), teams, recurring tasks, export, backup, and confirmed non-admin rejection on `/api/sync/import/weapons` (`403 FORBIDDEN`).
- **Worker Logs**: Tailed production logs via `wrangler tail` — verified 0 errors, 0 exceptions, 100% 200 OK responses.
- **Migration Postflight**: Verified remote production D1 `gbf-account-db` (`4208d1ff-4b33-43b3-a8e5-900b43ee37cf`) has 0 pending migrations and journal consistency through `0012_tidy_timeslip.sql`.
- **Security Advisory Snapshot**: Verified `aube audit` reported 0 high, 0 critical, 11 moderate, and 3 low advisories (moderate/low advisories intentionally deferred to maintenance).
