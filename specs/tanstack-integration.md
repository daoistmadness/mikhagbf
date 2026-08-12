# TanStack Integration

Status: implemented locally on 2026-08-12; owner review and a separate deployment decision remain.

## Scope

- Use `@tanstack/react-table` v9 for typed headless table state and rendering.
- Use `@tanstack/react-form` for typed client form state and UX validation while keeping server validation and service contracts authoritative.
- Keep TanStack CLI project-local and use it for documentation/tooling discovery and safe existing-project evaluation. It must not scaffold or replace this application.
- Keep TanStack Intent project-local with an explicit `@tanstack/*` skill allowlist.
- Keep `users.role` as the only administrator authority and keep the runtime theme dark-only until a later theme redesign.

## Adopted surfaces

- The character roster uses typed columns, client-side filtering, sorting, accessible sort controls, and the shared `DataTable` renderer.
- The setup-guide admin inventory uses typed columns, filtering, sorting, and the shared renderer.
- The profile and setup-guide editor forms use TanStack Form with client validation, shared error presentation, and the existing server/API contracts.

## Intentional exclusions

- Login, registration, PIN, backup, sync, and other security-sensitive flows remain on their existing focused form implementations unless their contracts require a future migration.
- Weapon, summon, grid, and team screens retain their existing specialized/card or builder UI; they do not currently benefit from a generic data table without a separate UX decision.
- `@tanstack/react-form-start` is not installed because these routes submit to existing API handlers rather than TanStack Start server functions.
- No schema, migration, D1 identity, authorization infrastructure, or production resource changes are part of this integration.

## Verification

The implementation is expected to pass the repository frozen install, typecheck, lint, unit/integration tests, build, high-severity dependency audit, Playwright E2E suite, and `git diff --check` before review. Local Alchemy E2E uses a non-production stage only.
