# Application Validation Standardization

## Decision

Zod is the standard schema and runtime-validation library for active application
code. New route, service, import, export, and form contracts should use Zod
schemas unless a narrowly documented compatibility boundary requires another
format.

The direct `valibot` dependency was removed because the application has no
active Valibot imports. Alchemy and other development tooling may retain
Valibot transitively; those packages are not part of the application contract
and should not be removed through broad lockfile overrides.

## Boundaries

- Server-side parsing remains authoritative for API input, ownership, and
  authorization. Client validation is feedback only.
- Reuse the existing schemas in `app/lib/validation/` where a contract already
  exists. Keep route handlers thin and return the documented `apiError` codes.
- TanStack Form validators may call shared Zod schemas, but they must not be
  treated as a security boundary or a replacement for service validation.
- Simple local UI constraints may remain native HTML constraints when no
  cross-boundary contract is involved.

## Dependency rule

Use the repository's Bun workflow for dependency changes. Before adding a
validation library, document the compatibility boundary and confirm that the
active application actually imports it. `bun pm why valibot` may show a
transitive tooling dependency; that is expected and is not a reason to restore
Valibot as a direct dependency.

## Verification

Validation changes require focused contract tests plus the normal typecheck,
lint, unit/integration, build, and browser gates. Do not weaken authorization or
API assertions to accommodate client-side validation behavior.
