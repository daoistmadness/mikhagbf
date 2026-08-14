# Contributing Guide (CONTRIBUTING.md)

Thank you for contributing to the GBF Roster Manager! Please follow these guidelines to ensure consistency and quality across the project.

## 1. Project Philosophy

- **Clean Separation**: The application is a **Database + Exporter**. AI agent logic and chat interfaces are intentionally excluded from the codebase.
- **Agent-First Design**: Changes to the database schema or API must prioritize the usefulness of the resulting JSON export for external AI models.

## 2. Code Conventions

### Styling & UI

- **Tailwind CSS + shared primitives**: The project uses **Tailwind CSS 4.x**, Base UI primitives, and the shared application token stylesheet. Do not add another component library.
- **Semantic Tokens**: Always use the application's semantic tokens (e.g., `base-100`, `base-content`, `primary`, `btn-sm`) instead of hardcoded colors like `bg-white` or `text-slate-900`. The active runtime theme is dark-only for the current design cycle; retained light/Skyfall source is not selectable.
- **Responsive-First**: Use `md:` and `lg:` modifiers to ensure the UI remains usable on mobile (e.g., card-based layouts for mobile roster vs. tables for desktop).
- **SSR by Default**: Keep TanStack Start SSR enabled. Use route loaders for initial page data. See `docs/UI_ENGINEERING_GUIDELINES.md` for full frontend rules.

### Interactions

- **Optimistic Updates**: When updating stars or ownership, update the local state immediately and provide a fallback/revert mechanism if the API call fails.
- **Stable Inputs**: Use `onChange` with debounced persistence for number inputs (like awakening levels) to prevent database thrashing during rapid value changes.
- **Centralized API Calls**: Use the `apiFetch` helper in `app/lib/api-fetch.ts` or server functions in `app/lib/ssr-loader.functions.ts` to ensure consistent error handling and typing.
- **Numeric Timestamps**: Never use `mode: 'timestamp_ms'` in schema definitions. Use raw `integer` types and pass `Date.now()` directly for `createdAt`/`updatedAt`.
- **Registry vs. Copies**: Maintain the separation between immutable metadata (Weapons/Summons tables) and mutable inventory (WeaponCopies/SummonCopies tables).

## 3. The Schema Change Process

If you need to add a new field or table:

1. **Modify `schema.ts`**: Define new columns using Drizzle's SQLite types (use `integer` for timestamps). Keep `app/db/schema.ts` synchronized.
2. **Generate Migration**: Run `bun run db:generate`.
3. **Apply Migration Locally**: Run `bun run db:migrate:local`.
4. **Update API & Services**: Update relevant route handlers in `app/routes/api/` and services in `app/lib/services/` using `Date.now()` for writes.
5. **Update Export**: Ensure the new field is included in the JSON payload in `app/routes/api/export/roster.ts`.

## 4. Adding New Sync Entities

To add a new entity from the GBF Wiki (e.g., Arcarum items):

1. **Create Import Endpoint**: Create the appropriate route under `app/routes/api/sync/import/`.
2. **Add Shared Logic**: Add required mapping functions under `app/lib/` or shared server sync helpers.
3. **Implement Batching**: Follow the current batch-import pattern: canonical normalize -> chunk -> SQL-level upsert.
4. **Update Sync Tool**: Add a new section to `app/routes/sync-tool.tsx` or its current route module.

## 5. PR Checklist

- [ ] Code is formatted and lint-free.
- [ ] No new dependencies added without prior discussion.
- [ ] All schema changes include a migration file.
- [ ] For releases, follow `docs/RELEASE_CHECKLIST.md`. If the change depends on a production D1 migration, production D1 must be backed up, migrated, and verified before code deploy when the runbook requires the schema gate.
- [ ] New UI elements are responsive and follow the Tailwind theme.
- [ ] The JSON export shape has been updated if necessary.
