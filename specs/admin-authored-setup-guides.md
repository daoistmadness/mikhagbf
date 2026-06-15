# Spec: Admin-authored Setup Guides

## Goal
Add a public `/setups` section for curated admin-authored GBF setup guides, separate from the evergreen `/gbf` pSEO resource hub.

## Task Classification
- Primary: UI/mobile/accessibility change
- Secondary: Documentation-only change, public route/content behavior
- Loaded guidance: `SKILL.md`, `docs/UI_ENGINEERING_GUIDELINES.md`, and `skills/backup-export.md` for the public-share/export boundary.

This is a new feature, so implementation must wait for explicit confirmation.

## Purpose
Add a public setup-guide library where repo/admin-authored GBF notes can be published as read-only guide pages. These guides may include human-written context, team notes, grid notes, substitutions, failure points, changelog notes, and optional structured setup JSON.

The setup guide library must stay outside `/gbf` so `/gbf` remains a clean evergreen pSEO resource hub. This is not a community publishing feature, full blog engine, in-app CMS, or public user profile system.

## Current Repo Findings
- `/gbf` is driven by `src/lib/pseo/gbf-pages.ts` and rendered by `src/routes/gbf/*`.
- `/sitemap.xml` currently derives `/gbf/*` URLs from `gbfPages`.
- Public route access is controlled in `src/hooks.server.ts` by `PUBLIC_PAGE_PREFIXES`.
- Root shell bypass for public pages is controlled by `isAuthShell()` in `src/routes/+layout.svelte`.
- Indexability is controlled by `INDEXABLE_PREFIXES` in `src/routes/+layout.server.ts`.
- There is no existing mdsvex, markdown, frontmatter, `marked`, or `gray-matter` dependency.
- The safest v1 content pattern is a typed TypeScript registry, matching the existing pSEO approach, rather than adding a markdown toolchain.
- `schema.ts` has no setup-guide table, and v1 should not add one.
- `/share/[slug]` and `/share/[slug]/json` resolve public user exports through D1 and must remain untouched.
- `/api/export/roster` is private/authenticated and must remain untouched.

## Recommended v1 Architecture
Use a file-based typed content registry first:

```text
src/lib/content/setup-guides.ts
```

Recommended shape:

```ts
export interface SetupGuide {
  slug: string;
  title: string;
  summary: string;
  element: 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark' | 'Any';
  contentType: string;
  difficulty: string;
  teamType: 'FA' | 'Manual' | 'Burst' | 'OTK' | string;
  tags: string[];
  published: boolean;
  publishedAt: string;
  updatedAt: string;
  sections: Array<{ title: string; body: string }>;
  setup?: PublicSetupPayload;
  relatedGbfSlugs?: string[];
}
```

This mirrors the current `src/lib/pseo/gbf-pages.ts` pattern, keeps content bundled at build time for Cloudflare Pages compatibility, avoids runtime `fs`, and avoids adding markdown/frontmatter dependencies.

Future markdown support can be considered later if the repo adds a markdown pipeline deliberately. If that happens, frontmatter should map to the same typed `SetupGuide` shape.

## Guide Content Model
Each guide should represent frontmatter-equivalent metadata:

```yaml
title: Water NM200 Full Auto Setup
slug: water-nm200-full-auto-2026
summary: Stable FA notes for Water Unite and Fight NM200.
element: Water
content_type: Unite and Fight
difficulty: NM200
team_type: FA
tags:
  - Water
  - Full Auto
  - Unite and Fight
published: true
published_at: 2026-06-15
updated_at: 2026-06-15
```

Guide body sections should support wiki-style headings such as:

```text
Context
Setup
Characters
Weapon Grid
Summons
Why This Works
Substitutions
Failure Points
Changelog
Optional AI Payload
```

Use plain strings in the typed registry for v1. Render line breaks safely with Svelte text bindings and `whitespace-pre-line`; do not render raw HTML from guide content.

## Optional Structured Setup Payload
A guide may include public structured data only:

```ts
interface PublicSetupPayload {
  mcClass?: string;
  mcSkills?: string[];
  characters?: Array<{ slot: string; name: string; role?: string; notes?: string }>;
  weapons?: Array<{ slot: string; name: string; notes?: string }>;
  summons?: Array<{ slot: string; name: string; notes?: string }>;
  notes?: string[];
}
```

This data must be manually authored in the repo. It must not be derived from private roster exports, account profile data, recurring task state, backups, sessions, tokens, PINs, or user notes.

## Routes
Add public routes:

```text
GET /setups
GET /setups/[slug]
```

Optional follow-up only if still simple and explicitly approved during implementation:

```text
GET /setups/[slug]/json
```

Do not add setup-guide routes under `/gbf`.

## `/setups` Page
The index page should:
- Render server-side.
- List only `published: true` guides.
- Sort published guides by `updatedAt` descending, then title.
- Show title, summary, element badge, content type, difficulty, team type, tags, and updated date.
- Include unique `<title>` and `<meta name="description">`.
- Link each guide to `/setups/[slug]`.

Filters are optional for v1. If added, keep them server-rendered through query parameters or lightweight progressive enhancement:
- element
- content type
- team type
- tag

Avoid client-heavy filtering complexity in the first version.

## `/setups/[slug]` Page
The detail page should:
- Resolve the guide from the typed registry by slug.
- Return 404 for unknown slugs.
- Return 404 for unpublished guides.
- Render as a public, read-only article.

Required layout:
1. Header
   - title
   - summary
   - element badge
   - content type
   - difficulty
   - team type
   - tags
   - updated date
2. Main guide body
   - wiki-style sections
   - readable long-form notes
   - no private account data
3. Optional structured setup block
   - characters
   - weapons
   - summons
   - MC class
   - MC skills
   - notes
4. Footer links
   - back to `/setups`
   - related evergreen `/gbf/*` resource pages when `relatedGbfSlugs` is present

## SEO
Each setup detail page must include:

```svelte
<svelte:head>
  <title>{guide.title} | GBF Setup Guide</title>
  <meta name="description" content={guide.summary} />
</svelte:head>
```

`/setups` must also have a unique title and meta description.

Implementation should also update:
- `src/routes/sitemap.xml/+server.ts` to include `/setups` and published setup slugs only.
- `src/hooks.server.ts` to allow public access to `/setups`.
- `src/routes/+layout.server.ts` to mark `/setups` pages as `index, follow`.
- `src/routes/+layout.svelte` to render `/setups` outside the authenticated app shell.
- `docs/SEO.md` after implementation so public-surface documentation stays current.

For v1 file-based content, sitemap generation must not require D1.

If a future DB-backed setup guide system is approved, sitemap generation must degrade gracefully when `platform.env.DB` is missing.

## Design Requirements
Use DaisyUI/Tailwind semantic theme classes only:

```text
bg-base-100
bg-base-200
bg-base-300
text-base-content
border-base-300
btn
badge
badge-outline
card
alert
prose only if already available and theme-safe
```

Do not introduce hardcoded Tailwind color utilities such as:

```text
bg-red-500
text-slate-700
border-blue-400
dark:*
```

The pages must remain readable in both supported themes, keep mobile layouts single-column by default, and avoid page-level horizontal overflow.

## Privacy and Safety
Do not expose:
- token
- PIN
- session data
- private full roster export
- account profile
- recurring task status
- backup data
- private user notes
- unpublished guides

For v1, there is no public user-generated publishing. Only repo/admin-authored content exists.

If `/setups/[slug]/json` is approved and added:
- return only the guide's public structured setup payload and public metadata
- do not call `/api/export/roster`
- do not import or call `buildRosterExport`
- do not include private account data
- return `apiError(404, 'NOT_FOUND', 'Not found')` for unpublished or unknown slugs
- document the endpoint in `docs/API.md`
- add a focused contract test

## Admin Editing
Do not build an in-app admin CMS in v1.

Reason:
- current auth is Token + PIN, with no username/email/public identity
- admin roles are not currently part of the product model
- adding admin editing requires new permission design, schema, APIs, tests, and security review

For v1, "admin-authored" means committed content in a typed registry in the repo.

## Files to Create or Modify
Expected implementation files:
- `src/lib/content/setup-guides.ts` [NEW]
- `src/routes/setups/+page.server.ts` [NEW]
- `src/routes/setups/+page.svelte` [NEW]
- `src/routes/setups/[slug]/+page.server.ts` [NEW]
- `src/routes/setups/[slug]/+page.svelte` [NEW]
- `src/routes/sitemap.xml/+server.ts` [MODIFY]
- `src/hooks.server.ts` [MODIFY]
- `src/routes/+layout.server.ts` [MODIFY]
- `src/routes/+layout.svelte` [MODIFY]
- `docs/SEO.md` [MODIFY]
- Relevant tests, likely `tests/e2e/public-pages.playwright.ts` and/or a focused unit test for published/unpublished guide filtering [MODIFY or NEW]

Optional only if explicitly approved:
- `src/routes/setups/[slug]/json/+server.ts` [NEW]
- `docs/API.md` [MODIFY]
- `tests/api-contracts.test.ts` or focused setup-guide JSON test [MODIFY or NEW]

## Non-goals
Do not implement:
- community submissions
- comments
- likes/votes
- moderation
- user profile pages
- admin role system
- database CMS
- image uploads
- rich text editor
- markdown/frontmatter dependency setup
- schema changes or migrations
- changes to `/share/[slug]`
- changes to `/share/[slug]/json`
- changes to `/api/export/roster`
- changes to existing `/gbf` pSEO pages except contextual links if explicitly useful

## Acceptance Criteria
- `/gbf` remains the evergreen pSEO hub.
- `/setups` exists as a separate public setup guide index.
- `/setups/[slug]` renders a published setup guide.
- Unpublished setup content is not publicly listed or reachable.
- Each setup page has a unique SEO title and description.
- The sitemap includes `/setups` and published setup guides only.
- No private roster/account/export data is exposed.
- No new auth/admin role system is added in v1.
- No database schema change is made unless this spec is updated and approved first.
- UI uses DaisyUI semantic classes and remains readable in both themes.
- The implementation preserves Cloudflare Pages compatibility.
- Anonymous users can access `/setups` and published `/setups/[slug]` pages without being redirected to `/login`.
- Authenticated users do not see the private app shell around `/setups`.
- Verification passes.

## Suggested Sample Guide
Add at least one published guide:

```text
water-nm200-full-auto-2026
```

The sample content should be clearly admin-authored example material, avoid pretending to be a definitive meta guide, and contain no private roster/account data.

Optionally include one unpublished fixture guide in the registry to test filtering and 404 behavior.

## Verification
Run the most relevant checks after implementation:

```bash
bun run check
bun run build
bun run test
git diff --check
```

If adding or updating Playwright public route coverage:

```bash
bun run test:e2e -- tests/e2e/public-pages.playwright.ts
```

If a verification command is skipped, unavailable, or fails for unrelated reasons, report exactly what was and was not verified.

## Rollback
Because v1 is file-based and has no schema changes, rollback should be a code revert of:
- setup-guide registry
- `/setups` routes
- sitemap/public route allowlist changes
- docs/tests added for the feature

No data rollback should be required.
