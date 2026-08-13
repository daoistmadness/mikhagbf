# Admin-authored Setup Guides

This document explains how to write public setup guides for the `/setups`
section.

## What `/setups` Is

`/setups` is a public, admin-authored guide library for Granblue Fantasy setup
notes. It is meant for curated team, grid, substitution, failure-point, and
setup payload notes that are intentionally written for public reading.

`/setups` is separate from `/gbf`.

- Use `/setups` for authored setup notes, examples, and tested planning writeups.
- Use `/gbf` for evergreen pSEO planning resources and general reference pages.

## Current Access Contract

The route policy classifies `/setups` and `/setups/$slug` as public paths. Their
initial page data now comes from a dedicated published-only server-function
boundary, so public rendering does not depend on an authenticated API request.
The database-backed `GET /api/setups` API remains a separate authenticated
contract:

- anonymous or invalid/expired sessions: `401 UNAUTHORIZED`;
- authenticated regular users: published guides only;
- authenticated administrators: published and unpublished guides.

The public server functions return direct `SetupGuide[]` and
`SetupGuide | null` service values. They hard-code `publishedOnly: true`; a
missing or unpublished detail slug renders the route's not-found state. Service
or database failures remain route errors and are not converted into an empty
list.

`/setups/manage` remains an authenticated/admin surface and retains its legacy
SSR API loopback. It is tracked separately as P2 architectural debt; this
public-route fix does not change its authorization or mutation behavior.

The setup guide library is not:

- a blog engine
- a CMS
- a community publishing system
- a comment, like, vote, or moderation surface
- a place to expose private roster exports

## Where Setup Guides Live

Setup guide content is stored in the database (`setup_guides` table) and seeded initially from:

```text
app/lib/content/setup-guides.ts
```

> **Architecture Decision Note**: The original design used a read-only TypeScript registry file. In Pre-Cutover Fix Round 2, this decision was revisited to support in-app guide creation, editing, publishing, and deletion without requiring code commits or redeploys. Database-backed CRUD via `/setups/manage` and `/api/setups` is now the standard storage model.

## How to Add or Edit Guides

1. **Admin UI Manager (Recommended)**: Log in with an account whose database role is `admin` and navigate to `/setups/manage`. Use the interactive CRUD form to create, edit, unpublish, or delete guides.
2. **API Endpoint**: Perform authenticated `POST`, `PUT`, or `DELETE` requests to `/api/setups`.
3. **Database Seed**: Add new static default entries to `app/lib/content/setup-guides.ts` for fresh environment initialization.

7. Keep the guide as `published: false` until it is ready for public indexing.
8. Run the verification commands before merge.

Use plain text strings for guide bodies. The current renderer binds text safely
and supports readable line breaks; it does not render raw HTML.

## Required Fields

Each `SetupGuide` currently requires:

```ts
{
  slug: string;
  title: string;
  summary: string;
  element: 'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark' | 'Any';
  contentType: string;
  difficulty: string;
  teamType: string;
  tags: string[];
  published: boolean;
  publishedAt: string;
  updatedAt: string;
  sections: Array<{ title: string; body: string }>;
}
```

Optional fields:

```ts
{
  setup?: PublicSetupPayload;
  relatedGbfSlugs?: string[];
}
```

`publishedAt` and `updatedAt` are strings in the current registry. Use stable
`YYYY-MM-DD` dates for consistency.

The visibility rules below describe the enforced public content contract.

## Published vs. Draft Behavior

`published: true` means the guide:

- appears on `/setups`
- renders at `/setups/[slug]`
- is included in `/sitemap.xml`

`published: false` means the guide:

- is excluded from `/setups`
- is excluded from `/sitemap.xml`
- should return 404 at `/setups/[slug]`

Keep draft or work-in-progress guides unpublished until they are safe to expose
publicly.

## Scaling Model

Use the simplest content model until the guide library has enough volume to
justify more structure.

- 1-20 guides: keep the typed registry in `src/lib/content/setup-guides.ts`.
- 20-50 guides: split guides into per-guide modules and keep an index file.
- 50-100+ guides: consider a D1-backed `setup_guides` table with pagination,
  filtering, and draft management.

Do not move to D1 until there is an approved spec because schema changes
require migration, backup, API, and documentation updates.

## Privacy Rules

Only include intentionally public team, grid, and setup information.

Do not include:

- login token
- PIN
- session data
- full private roster exports
- private account profile data
- recurring task status
- backup payloads
- private user notes
- data copied from `/api/export/roster` unless it has been manually reviewed,
  reduced, and rewritten as public guide content

Setup guides are public pages. Treat every string in `setupGuides` as
indexable public content when `published: true`.

## Structured Setup Payload

The current structured payload type is:

```ts
export interface PublicSetupPayload {
  mcClass?: string;
  mcSkills?: string[];
  characters?: Array<{ slot: string; name: string; role?: string; notes?: string }>;
  weapons?: Array<{ slot: string; name: string; notes?: string }>;
  summons?: Array<{ slot: string; name: string; notes?: string }>;
  notes?: string[];
}
```

Example:

```ts
setup: {
  mcClass: 'Paladin',
  mcSkills: ['Mist', 'Dispel', 'Defensive Flex'],
  characters: [
    {
      slot: 'Front 1',
      name: 'Defensive Anchor',
      role: 'Mitigation',
      notes: 'Protects the party through late triggers.'
    }
  ],
  weapons: [
    {
      slot: 'Mainhand',
      name: 'Defensive mainhand',
      notes: 'Choose for class compatibility and ougi utility.'
    }
  ],
  summons: [
    {
      slot: 'Main',
      name: 'Grid-matching main summon',
      notes: 'Match the weapon grid assumption.'
    }
  ],
  notes: [
    'This public payload is manually authored and contains no private roster data.'
  ]
}
```

Do not add fields to the payload object unless you also update the TypeScript
type, renderer, tests, and docs in the same approved change.

## SEO Rules

- Use a clear `title`.
- Write a unique `summary`; this becomes the setup page description.
- Use a stable slug and avoid changing it after publication.
- Use `/setups` for authored setup notes and specific examples.
- Keep `/gbf` for evergreen pSEO resources, templates, and general planning
  references.
- Add `relatedGbfSlugs` only when an evergreen resource genuinely helps the
  reader understand the setup.

## Verification Before Merge

Run:

```bash
bun run check
bun run build
bun run test
git diff --check
```

If route behavior, sitemap output, or public page rendering changes, also run
the relevant Playwright coverage, such as:

```bash
bun run test:e2e
```
