# Contributing Guide (CONTRIBUTING.md)

Thank you for contributing to the GBF Roster Manager! Please follow these guidelines to ensure consistency and quality across the project.

## 1. Project Philosophy

- **Clean Separation**: The application is a **Database + Exporter**. AI agent logic and chat interfaces are intentionally excluded from the codebase.
- **Agent-First Design**: Changes to the database schema or API must prioritize the usefulness of the resulting JSON export for external AI models.

## 2. Code Conventions

### Styling & UI

- **Tailwind CSS + DaisyUI**: The project uses **Tailwind CSS 4.x** with **DaisyUI 5.x**. Do not add other component libraries.
- **Semantic Tokens**: Always use DaisyUI semantic tokens (e.g., `base-100`, `base-content`, `primary`, `btn-sm`) instead of hardcoded colors like `bg-white` or `text-slate-900`. This ensures automatic compatibility with light and dark themes.
- **Responsive-First**: Use `md:` and `lg:` modifiers to ensure the UI remains usable on mobile (e.g., card-based layouts for mobile roster vs. tables for desktop).
- **SSR by Default**: Keep SvelteKit SSR enabled. Use server `load` functions for initial page data. See `docs/UI_ENGINEERING_GUIDELINES.md` for full frontend rules.

### Interactions

- **Optimistic Updates**: When updating stars or ownership, update the local state immediately and provide a fallback/revert mechanism if the API call fails.
- **Stable Inputs**: Use `on:change` instead of `on:input` for number inputs (like awakening levels) to prevent database thrashing during rapid value changes.
- **Centralized API Calls**: Always use the `apiFetch` helper in `src/lib/api.ts` to ensure consistent error handling and typing.
- **Numeric Timestamps**: Never use `mode: 'timestamp_ms'` in schema definitions. Use raw `integer` types and pass `Date.now()` directly for `createdAt`/`updatedAt`.
- **Registry vs. Copies**: Maintain the separation between immutable metadata (Weapons/Summons tables) and mutable inventory (WeaponCopies/SummonCopies tables).

## 3. The Schema Change Process

If you need to add a new field or table:

1. **Modify `schema.ts`**: Define new columns using Drizzle's SQLite types (use `integer` for timestamps).
2. **Generate Migration**: Run `bun run db:generate`.
3. **Apply Migration**: Run `bun run db:migrate:local`.
4. **Update API**: Update relevant `+server.ts` routes using `Date.now()` for writes.
5. **Update Export**: Ensure the new field is included in the JSON payload in `src/routes/api/export/roster/+server.ts`.

## 4. Adding New Sync Entities

To add a new entity from the GBF Wiki (e.g., Arcarum items):

1. **Create Import Endpoint**: Create `src/routes/api/sync/import/[entity]/+server.ts`.
2. **Add Shared Logic**: Add required mapping functions to `src/lib/utils.ts` or shared server sync helpers under `src/lib/server/sync/`.
3. **Implement Batching**: Follow the current batch-import pattern: canonical normalize -> chunk -> SQL-level upsert.
4. **Update Sync Tool**: Add a new section to `src/routes/sync-tool/+page.svelte`.

## 5. PR Checklist

- [ ] Code is formatted and lint-free.
- [ ] No new dependencies added without prior discussion.
- [ ] All schema changes include a migration file.
- [ ] For releases, follow `docs/RELEASE_CHECKLIST.md`. If the change depends on a production D1 migration, production D1 must be backed up, migrated, and verified before code deploy when the runbook requires the schema gate.
- [ ] New UI elements are responsive and follow the Tailwind theme.
- [ ] The JSON export shape has been updated if necessary.
