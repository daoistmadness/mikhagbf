# Spec: Phase 1 pSEO Content System

- Goal: Add a high-quality public GBF planning content section to support SEO without creating thin or volatile pages.

## Files to create or modify
- `specs/phase-1-pseo.md` [NEW]
- `src/lib/pseo/gbf-pages.ts` [NEW]
- `src/routes/gbf/+layout.svelte` [NEW]
- `src/routes/gbf/+page.svelte` [NEW]
- `src/routes/gbf/[slug]/+page.server.ts` [NEW]
- `src/routes/gbf/[slug]/+page.svelte` [NEW]
- `src/routes/robots.txt/+server.ts` [MODIFY]
- `src/routes/sitemap.xml/+server.ts` [MODIFY]
- `src/routes/landing/+page.svelte` [MODIFY]
- `src/routes/+layout.svelte` [MODIFY]
- `CHANGELOG.md` [MODIFY]
- `PROJECT_CONTEXT.md` [MODIFY]

## Acceptance Criteria
- SvelteKit routes `/gbf` (hub page) and `/gbf/[slug]` (for roster-planner, weapon-grid-planner, team-planner, and ai-roster-analysis-export) are added.
- The new pages are fully rendered on the server (SSR-friendly).
- The dynamic details template checks for valid slugs and throws a standard 404 for invalid ones.
- All new pages return `isAuthShell = true` in the root layout to avoid rendering within the logged-in user's app layout (sidebar/mobile nav).
- Each detail page has a unique title, meta description, canonical tag, Open Graph metadata, Twitter card metadata, one H1, 3–5 content sections, a 3–5 question FAQ section, a CTA linking to login/onboarding, and related internal links.
- The `/gbf` hub page has unique metadata, one H1, explanation of the library, cards for all detail pages, CTA, and clear privacy language.
- Robots.txt is updated to allow indexing of `/gbf` routes.
- Sitemap.xml is updated to include `/gbf` and the 4 detail routes. `/share/[slug]` remains excluded and `noindex,follow` is untouched.
- An internal link to `/gbf` is added in the footer of `/landing`.
- Build (`bun run build`) and type check (`bun run check`) succeed with no errors.
- Git diff check (`git diff --check`) has no issues.

## Out of Scope
- Creating recommendation pages for specific characters, weapons, summons, or "best grids/teams".
- In-app chatbot UI or AI querying features.
- Any changes to auth, api endpoints, schema, or export contracts.
