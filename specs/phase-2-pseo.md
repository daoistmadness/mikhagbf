# Spec: Phase 2 pSEO Content System Expansion

- Goal: Expand the public `/gbf` planning library with evergreen workflows, checklists, and templates to target practical account-organization search intent.

## Files to create or modify
- `specs/phase-2-pseo.md` [NEW]
- `src/lib/pseo/gbf-pages.ts` [MODIFY]
- `src/routes/gbf/+page.svelte` [MODIFY]
- `src/routes/sitemap.xml/+server.ts` [MODIFY]
- `docs/CHANGELOG.md` [MODIFY]
- `PROJECT_CONTEXT.md` [MODIFY]

## Acceptance Criteria
- Add 5 new pages under `/gbf/*`:
  - `/gbf/daily-weekly-checklist`
  - `/gbf/unite-and-fight-planner`
  - `/gbf/account-progression-tracker`
  - `/gbf/grid-notes-template`
  - `/gbf/team-notes-template`
- Extend static page data in `src/lib/pseo/gbf-pages.ts` with detailed, unique content blocks and FAQs for all 5 new routes.
- Update `/gbf/+page.svelte` (Hub Page) to display all 9 public guides grouped into distinct categories:
  - **Planning Guides**: `roster-planner`, `weapon-grid-planner`, `team-planner`
  - **Workflows & Checklists**: `daily-weekly-checklist`, `unite-and-fight-planner`, `account-progression-tracker`, `ai-roster-analysis-export`
  - **Manual Planning Templates**: `grid-notes-template`, `team-notes-template`
- The template pages (`grid-notes-template`, `team-notes-template`) should contain copyable planning structures/field lists.
- Update `sitemap.xml/+server.ts` to include the 5 new URLs. Ensure `/share/[slug]` remains excluded and private app routes are not added.
- Robots.txt remains crawlable for `/gbf/*` routes.
- Build (`bun run build`) and type check (`bun run check`) succeed with no errors.
- Unit/integration tests (`bun run test`) pass successfully.
- No meta claims, current Element rotations, boss details, meta grid/team recommendations, or in-app chatbot language are introduced.

## Out of Scope
- Element-specific optimization guides.
- Roster character, weapon, or summon recommendation pages.
- Dynamic interactive checklists or downloadable template files (pages provide copyable markdown templates instead).
- Changes to authentication, private routes, schemas, or exports.
