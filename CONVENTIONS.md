# CONVENTIONS.md

Repository conventions observed in the current codebase.

## Naming

- Treat character names as canonical and variant-aware.
- Use the existing route and table naming conventions from `app/routes/`, `schema.ts`, and `migrations/`.
- Keep public export payloads stable and explicit.
- Prefer descriptive names for service functions and page state.

## Imports and Module Boundaries

- Active application source lives under `app/`. The archived `.legacy-sveltekit-src/` and `.legacy-sveltekit-tests/` directories are historical reference material only; do not target them for new development.
- Keep API route handlers thin and move reusable server behavior into `app/lib/services/` or shared helpers.
- Use server functions in `app/lib/ssr-loader.functions.ts` or direct service calls for server-rendered page data loaders instead of self-fetching application REST routes during SSR.
- Keep shared UI component reuse in `app/lib/components/`.
- Access runtime bindings via `app/env.ts` or `app/lib/runtime.ts` rather than importing `cloudflare:workers` at the top level of route/service modules.

## Formatting and File Style

- Match the surrounding file style instead of reformatting unrelated code.
- Avoid broad whitespace-only changes.
- Preserve existing indentation style in the file being edited.
- Keep patches small and reviewable.

## Error Handling

- Use `apiOk` and `apiError` from `app/lib/api-response.ts` for API route handlers.
- Return documented `ErrorCode` values from `docs/API.md`.
- Keep validation failures explicit and descriptive.
- Use `console.error` only for unexpected server failures.

## Logging

- Avoid noisy logging in production paths.
- Prefer structured, short error messages when logging is necessary.
- Do not add debug logging unless it is needed to diagnose a concrete issue.

## UI Conventions

- Use React 19 with TanStack Start SSR loaders and route components.
- Prefer server-rendered loader data over client-side `useEffect` fetches for required initial content.
- Use shadcn/Base UI primitives, Tailwind CSS 4, and custom semantic tokens defined in `app/styles/app.css` (see `DESIGN.md`).
- Avoid hardcoded color utilities and arbitrary theme overrides. The active runtime theme is dark-only (`data-theme="dark"`).
- Keep form controls labeled and keyboard accessible.
- Add meaningful title and description metadata using TanStack Router's `head` route option.
- Use standard React event handlers (`onChange`, `onSubmit`, `onClick`).

## Testing Style

- Use Bun tests in `tests/*.test.ts` for domain and integration coverage.
- Use Playwright browser tests in `tests/*.playwright.ts` for E2E and UI verification.
- Use `tests/helpers/test-db.ts` for isolated in-memory SQLite / Drizzle test fixtures.
- Keep live HTTP tests gated behind `BASE_URL` or a running dev server.
- The E2E suite runs serially with automatic fixture bootstrap via `tests/e2e-global-setup.ts`.

## Database and Data Model

- Keep timestamps as Unix millisecond integers (`Date.now()`).
- Preserve the separation between registry tables (characters, weapons, summons) and user-owned copy/ownership tables.
- All user-owned data queries must be scoped by the authenticated user ID resolved from the request session.
- Highlander duplicate evaluation applies to `basic` and `extra` weapon slots, strictly excluding `mainhand`.

## Review Standard

- Favor the smallest safe change.
- Update docs when behavior, contracts, or workflows change.
- Add tests for behavior changes.
- Avoid touching generated files unless the task is explicitly about them.
