---
name: api-conventions
description: >
  Read for route handler work in `src/routes/api/` or public JSON handlers.
  Use it when adding endpoints, changing API error shapes, parsing JSON
  bodies, documenting response codes, or applying existing rate-limit
  patterns.
---

## Stack / Context
- SvelteKit request handlers
- `apiOk` / `apiError` from `src/lib/server/api-response.ts`
- `parseJsonBody` from `src/lib/server/http/json.ts`

## Patterns

### Standard Response Helpers
Rule: Use `apiOk` for success and `apiError` for standard errors.
```ts
return apiOk(data);
return apiError(404, 'NOT_FOUND', 'Not found');
```

### JSON Body Parsing
Rule: Prefer `parseJsonBody` for schema-validated JSON bodies.
```ts
const parsed = await parseJsonBody(request, schema, { emptyBody: {} });
if (!parsed.ok) return parsed.response;
```

## Pitfalls

- NEVER add a new error code without updating both `ErrorCode` and `docs/API.md`.
- NEVER wrap `parseJsonBody` failures in another error response because it already returns the project error shape.
- NEVER assume every endpoint uses the standard shape because `/api/sync/import/*`, `/api/backup/import`, and retired 410 tombstones are intentional exceptions.

## Constraints

- [ ] Error codes: `GRID_LINKED`, `NOT_FOUND`, `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `CONFLICT`, `INTERNAL_ERROR`, `RATE_LIMITED`
- [ ] Put the `env.DB` guard first in handlers that require D1
- [ ] Use login rate limiting on `/api/auth/login`; use share rate limiting on `/share/[slug]/json`

## Examples (optional)

```ts
if (!env?.DB) {
  return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
}
```

---
<!-- Token budget: keep this file under 400 tokens total -->
<!-- Last updated: 2026-06-04 -->
<!-- Applies to: mikhagbf -->
