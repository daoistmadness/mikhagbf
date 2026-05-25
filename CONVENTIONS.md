# CONVENTIONS.md

Repository conventions observed in the current codebase.

## Naming

- Treat character names as canonical and variant-aware.
- Use the existing route and table naming conventions from `src/routes`, `schema.ts`, and `migrations/`.
- Keep public export payloads stable and explicit.
- Prefer descriptive names for service functions and page state.

## Imports and Module Boundaries

- Use `$lib/*` aliases for app imports.
- Keep API route handlers thin and move reusable logic into `src/lib/server/services/` or nearby helpers.
- Keep server-only code under `src/lib/server/`.
- Keep component reuse in `src/lib/components/`.

## Formatting and File Style

- Match the surrounding file style instead of reformatting unrelated code.
- Avoid broad whitespace-only changes.
- Preserve existing indentation style in the file being edited.
- Keep patches small and reviewable.

## Error Handling

- Use `apiOk` and `apiError` for new API endpoints.
- Return documented `ErrorCode` values.
- Keep validation failures explicit and descriptive.
- Use `console.error` only for unexpected server failures.

## Logging

- Avoid noisy logging in production paths.
- Prefer structured, short error messages when logging is necessary.
- Do not add debug logging unless it is needed to diagnose a concrete issue.

## UI Conventions

- Prefer SSR and server `load` for initial page data.
- Avoid `onMount` fetches for required content.
- Use DaisyUI semantic tokens and Tailwind layout utilities.
- Avoid hardcoded color utilities and unnecessary `dark:` classes.
- Keep form controls labeled and keyboard accessible.
- Add meaningful `<title>` and, where appropriate, `<meta name="description">` via `<svelte:head>`.

## Testing Style

- Use Bun tests in `tests/*.test.ts` for unit and integration coverage.
- Use Playwright smoke tests in `tests/smoke.playwright.ts` for navigation and UI flows.
- Use `tests/helpers/test-db.ts` for isolated SQLite test setup.
- Keep live HTTP tests gated behind `BASE_URL` or a running dev server.

## Database and Data Model

- Keep timestamps as Unix millisecond integers.
- Preserve the separation between registry rows and user-owned copy rows.
- Treat copy state as authoritative.
- Keep Highlander evaluation opt-in and mainhand-excluded.

## Review Standard

- Favor the smallest safe change.
- Update docs when behavior, contracts, or workflows change.
- Add tests for behavior changes.
- Avoid touching generated files unless the task is explicitly about them.
