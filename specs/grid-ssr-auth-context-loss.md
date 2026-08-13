# Grid SSR Auth Context Loss

## 0. Pre-Flight Verification

The fix is based on the current checkout as-is. No older commit was checked out
and no history was rewritten.

- Branch: `main`
- Current `main`/`origin/main` HEAD: `b85e7f1b29dc49932c68cb14b9a2ea8e1e4b0bab`
  (`fix: make grid highlander summary evaluation null-safe`)
- Relevant ancestry: `b85e7f1` -> `c89f87b` -> `5abb27c`.
- `5abb27c476e47ea2cf61941172beb962452ccf61` is an ancestor of current `main`.
- The repository does not keep a separate audit ref. The latest repository-local
  pre-fix snapshot after `5abb27c` is `c89f87b02103cfe0f48d7429e2c7495268bf2729`,
  the direct parent of the current HEAD; current `main` is later than both
  recorded comparison commits.
- The worktree already contains an unrelated staged modification to
  `PROJECT_CONTEXT.md`; it is preserved and is not part of this fix.

`PROJECT_CONTEXT.md` section 10 records the established env-proxy lesson:
Worker binding context is not always available while TanStack route modules are
evaluated by Vite/dev tooling. This fix follows the same boundary principle for
request/session context: server-only authenticated data access stays behind an
explicit server boundary rather than being reconstructed by an isomorphic loader
through an HTTP loopback.

## 1-2. Root Cause and Chosen Architecture

The authenticated browser path works because the browser supplies the
`gbf_session`/current application session cookie. During SSR, the grid route
loader self-fetches `/api/grids?element=Fire` and that internal HTTP request does
not reliably carry the authenticated request/session context. The API returns
`401`; strict loader response handling correctly turns the failed load into the
visible route error rather than silently rendering an empty account.

The confirmed findings are:

- `SSR_AUTH_CONTEXT_LOSS`: the SSR self-fetch loses session authentication.
- `ISOMORPHIC_LOADER_INTERNAL_FETCH_BUG`: the structural problem is using an HTTP
  self-fetch from an isomorphic loader for private data, not merely a missing
  header.

`5abb27c` did not create this weakness. The prior loader swallowed failed fetches
into empty data; `5abb27c` changed that behavior to strict non-OK handling and
made the pre-existing SSR auth gap visible. Strict error handling is correct and
remains in place.

The route loader remains isomorphic and calls a typed `createServerFn`:

```text
isomorphic grid route loader
        -> createServerFn
        -> current server Request/session context
        -> authenticate the session and resolve user/db
        -> shared grid/inventory services
        -> D1
```

The server function handlers read the current request inside server execution,
authenticate it with the existing session resolver, and call the existing grid
and inventory service layers with the authenticated user ID. They do not import
D1 or server-only services into the route loader, and they do not add a second
HTTP hop or manually forward a `Cookie` header.

`apiFetch` is currently a broadly used general-purpose loader helper (31 call
sites across the application) and already contains cookie-forwarding behavior.
It remains unchanged for unrelated loaders in this pass. That broad usage is a
follow-up audit surface, not a reason to preserve the grid loader's private-data
self-fetch shape; the grid route is migrated to the explicit server-function
boundary required by this fix.

The React `#422` hydration error remains out of scope unless it reproduces after
the server-side grid loader succeeds. It is treated as downstream of the failed
SSR data load.

## 3. Implementation

1. Add a server-function-backed grid loader helper with validated element and
   optional `grid_id` input.
2. Enforce authentication inside the server-function handler and call
   `listGrids()` and `getGrid()` from `app/lib/services/grids.ts`; do not duplicate
   D1 query logic.
3. Add an authenticated server-function-backed grid-builder inventory helper
   that calls `listAllWeaponsForRoster()` and `listAllSummonsForRoster()` with
   `{ ownedOnly: true }`, preserving the prior `owned=true&full=true` behavior.
4. Replace the `/api/grids`, `/api/weapons`, and `/api/summons` SSR self-fetches in
   `app/routes/grids/index.tsx` and `app/routes/grids/$element.tsx`.
5. Preserve the current `loaderDeps`/`grid_id` routing behavior, strict error
   semantics, mutation invalidation, and canonical grid response shapes.
6. Audit other route loaders for the same internal-self-fetch pattern. Do not
   broaden this fix to every route; record any remaining candidates for follow-up.

The remaining candidates are the private/data-bearing loaders in
`app/routes/index.tsx`, `app/routes/teams.tsx`, `app/routes/readiness.tsx`,
`app/routes/profile.tsx`, `app/routes/roster/characters.tsx`,
`app/routes/roster/weapons.tsx`, `app/routes/roster/summons.tsx`,
`app/routes/recurring-tasks.tsx`, `app/routes/share/$slug.tsx`,
`app/routes/setups/index.tsx`, `app/routes/setups/$slug.tsx`,
`app/routes/setups/manage.tsx`, and `app/routes/sync-tool.tsx`. They are not
changed here; each should be evaluated separately for the same direct-service
server-function migration.

No database migration, production D1 mutation, deployment, or history operation is
part of this code fix.

## 4. Regression Test Suite

The regression coverage must include all five cases:

1. An authenticated direct `page.goto` to a grid route succeeds and renders the
   selected grid data.
2. An authenticated `page.reload` on that route succeeds with the same data.
3. A grid mutation followed by a hard refresh reflects the persisted write,
   rather than stale or empty data.
4. A lower-level authenticated loader/server-function test proves normal
   execution resolves the session and does not degrade into a `401` or an HTTP
   self-fetch.
5. Client-side navigation to a grid followed by a hard refresh resolves the same
   selected `grid_id` and the same canonical grid data.

Existing Team/Roster SSR paths remain regression targets in the full suite. No
change to their behavior is intended.

## 5. Release Status

This table records the pre-fix audit state and the status to verify after the
implementation. It is also copied into the project release/audit log after the
verification gate.

```text
5abb27c production deployment
Infrastructure                 PASS
Anonymous protections          PASS
Grid mutation persistence      PASS
Grid SPA navigation            PASS
Grid direct SSR load           PASS (verified locally)
Grid hard refresh              PASS (verified locally)
Confirmed root cause:
SSR_AUTH_CONTEXT_LOSS
+
ISOMORPHIC_LOADER_INTERNAL_FETCH_BUG
Production data corruption     NONE FOUND
Migration issue                NONE
Security bypass                NONE
```
