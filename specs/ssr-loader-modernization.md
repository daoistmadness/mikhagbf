# P2 SSR Loader Modernization — TanStack Start Server Boundaries

## Status

Implementation specification for the authenticated application-loader migration.
This is a local architectural change only. It does not change production D1,
schema, migrations, Alchemy resources, Worker bindings, or public API contracts.

## Architecture contract

Authenticated application data needed by an SSR route follows this boundary:

```text
route loader
    ↓
createServerFn
    ↓
request/session authentication on the server
    ↓
existing shared domain service
    ↓
D1
```

TanStack Start documents route loaders as isomorphic: they run during SSR and
client navigation. Server-only database and request-context work therefore stays
inside `createServerFn`; the route loader only invokes the server function and
consumes its serializable application-data result.

The route loader must not import or call D1 bindings, server-only services,
request-only implementation details, or an authenticated internal HTTP API
loopback for its initial data.

## Authentication contract

Every migrated server function resolves the current request/session itself and
uses the resulting authoritative `user.id` and role. Route `beforeLoad` remains
the navigation/UX guard, not the data-security boundary.

The sync-tool server function preserves administrator authorization from the
database-backed `users.role` check. No `userId`, `ownerId`, or `role` supplied by
the client is trusted as authority.

Unauthenticated failures remain distinguishable from service failures. A
non-admin sync-tool caller receives the existing access-denied page state rather
than gaining access to preview/import controls.

## API-preservation contract

Existing `/api/*` routes remain available for browser and external consumers.
They continue to authenticate through `authenticateRequest` and call the same
shared services. This migration removes only initial SSR loader reads from the
internal HTTP path; it does not delete, deprecate, or route API handlers through
server functions.

Browser mutation and utility calls remain API calls where they are already
intentional:

```text
browser/external consumer → /api/* → authenticateRequest → service
application SSR loader    → createServerFn → auth → service
```

## Service and data contracts

The server functions preserve the current logical loader shapes and service
semantics:

| Route | Existing loader read | Service(s) | Server function | Returned data |
| --- | --- | --- | --- | --- |
| `/roster/weapons` | `GET /api/weapons?full=true` | `listAllWeaponsForRoster` | `loadWeaponsPageData` | `{ data, total, limit, offset }` |
| `/roster/summons` | `GET /api/summons?full=true` | `listAllSummonsForRoster` | `loadSummonsPageData` | `{ data, total, limit, offset }` |
| `/teams` | `GET /api/teams`, owned full characters, grids | `listTeams`, `listAllCharactersForRoster`, `listGrids` | `loadTeamsPageData` | `{ teams, characters, grids }` |
| `/readiness` | `GET /api/readiness` | `buildReadinessReport` | `loadReadinessPageData` | `{ data: report }` |
| `/recurring-tasks` | `GET /api/recurring-tasks?frequency=all&include_disabled=true` | `getRecurringTasks` | `loadRecurringTasksPageData` | `{ data: Task[] }` |
| `/sync-tool` | `GET /api/wiki` access probe | request auth + `isAdministrator` | `loadSyncToolPageData` | `{ accessDenied: boolean }` |

The teams loader remains intentionally broad: its current loader reads all
user-scoped teams, owned characters, and grids, while `element` and `team_id`
remain component/search concerns. No team slot or search behavior changes.

The sync-tool function does not move browser-first Cargo/MediaWiki fetching into
server execution. Existing registry reads used for preview and bounded import
batches remain browser/API operations.

## Error-semantics contract

Server-function and loader failures remain strict. No migrated loader may turn an
authentication, authorization, validation, or service failure into an empty
array or default success-shaped payload.

The following remain distinct:

```text
empty data
401 unauthenticated
403 forbidden
404 missing resource
validation error
500/service failure
```

The route error boundary may present a user-facing message, but the server
function must throw or return the appropriate access state rather than silently
masking the failure.

## Routing and input contract

Existing route params, `validateSearch`, `loaderDeps`, search semantics, and
navigation behavior are preserved. These six initial loads currently require no
client-provided input; where a future server function needs route/search data,
only validated serializable values may cross its boundary.

Cookies and request-like objects are never serialized as server-function input.

## Serialization contract

Server-function results contain application data only: plain objects, arrays,
scalars, and nullable values already used by the route. They must not return
`Request`, `Response`, `Headers`, D1 handles, database objects, functions, or
other runtime instances.

## No-self-fetch invariant

After this phase, none of the following route loaders may call authenticated
`apiFetch('/api/...')` for initial SSR data:

```text
/roster/weapons
/roster/summons
/teams
/readiness
/recurring-tasks
/sync-tool
```

`apiFetch` remains valid elsewhere, including legitimate public/share reads,
browser operations, and non-migrated follow-up candidates. The invariant is
scoped to the six migrated loader paths rather than being a global ban.

## Regression contract

Coverage must prove:

1. Each migrated route renders through authenticated direct `page.goto`.
2. Each migrated route survives authenticated `page.reload` with the same
   domain-relevant data.
3. SPA navigation, direct SSR, and reload preserve equivalent canonical data.
4. Lower-level server-function/service execution performs no HTTP self-fetch.
5. Authentication is enforced at the server boundary; sync-tool non-admin access
   remains forbidden/denied.
6. Failures are not converted into empty/default data.
7. Existing API endpoints and their current tests remain available.

## Official-vs-repository guidance

The implementation follows the current TanStack Start documentation for
isomorphic loaders, `createServerFn`, serializable inputs/outputs, server
request context, and server-function error propagation. Repository conventions
remain authoritative for session resolution (`resolveAuthenticatedSession`),
database-backed administrator roles, service return shapes, and API response
wrappers.

## Scope exclusions

This phase does not:

- convert browser mutations to server functions;
- delete or change `/api/weapons`, `/api/summons`, `/api/teams`, readiness,
  recurring-task, Wiki, or sync import endpoints;
- move Wiki/Cargo fetching server-side;
- change task recurrence calculations or team mutation semantics;
- modify `alchemy.run.ts`, migrations, `schema.ts`, `app/db/schema.ts`, Worker
  bindings, D1 resource identity, or authentication model;
- amend or rewrite the prior sparse-slot commit `93d6a156`.
