# Grid and Team CRUD Reliability

## Confirmed defects

- Grid slot writes can succeed, followed by an unchecked detail refetch whose malformed or failed response is assigned as `detail.data`.
- Grid slot writes replace the complete slot collection, so concurrent requests built from the same stale detail snapshot can lose one another's changes.
- The grid route copies loader-owned detail into long-lived React state, allowing URL selection, loader data, and the rendered grid to diverge.
- Grid and team pickers request only the bounded first 100 owned records even though the services expose a full owned-data path.
- Team loader failures are converted into empty arrays, conflating load failure with an empty account.

## TanStack routing architecture

- `grid_id` is validated route search state for `/grids/$element`.
- The grid loader declares only `grid_id` through `loaderDeps` and reads the selected detail from `Route.useLoaderData()`.
- Router navigation owns grid selection; local state is limited to editable metadata drafts, mutation pending state, and recoverable errors.
- Successful grid mutations invalidate the active route synchronously so the loader returns canonical server state.
- Team `element` and `team_id` search parameters are validated because readiness links already use them for deep links. The team loader does not use them and therefore does not declare them as loader dependencies.
- Teams retain their existing successful mutation-response-authoritative local list model; invalidation is not added without a loader-staleness requirement.

## Mutation and error contracts

- A mutation must check HTTP success and the minimum `{ data: ... }` response shape before treating it as successful.
- Grid full-replacement mutations are serialized with one in-flight mutation guard. Controls that can issue replacements are disabled until synchronous invalidation completes.
- Loader failures throw into the existing TanStack route error boundary instead of returning false empty data.
- Legitimate `{ data: null }` grid detail remains distinct from loader failure.
- Recoverable mutation failures preserve the current valid UI, show an inline error, and always clear pending state.

## Picker strategy and safety invariants

- Grid weapon and summon pickers and the team character picker use the existing `full=true` owned-data contract.
- No arbitrary product-visible replacement limit is introduced.
- Canonical registry rows, authenticated ownership/copy scoping, and character variants remain unchanged.
- Internal D1 batching safeguards, including `COPY_QUERY_ID_BATCH_SIZE = 99` and `TEAM_GRID_ID_BATCH_SIZE = 99`, remain unchanged.
- Database schema, migrations, Alchemy, authorization, synchronization, and production data are out of scope.

## Regression requirements

- Grid `grid_id` navigation keeps URL, loader detail, rendered detail, refresh, and back/forward state aligned.
- A successful grid write followed by a malformed/failed reconciliation does not turn valid state into a false empty grid.
- Rapid full-replacement grid slot edits do not lose an earlier slot.
- More than 100 owned characters, weapons, and summons remain selectable and resolve after save/reload.
- Team create/update/delete remain response-authoritative, prevent overlapping mutations, and surface failures without clearing valid state.
- Loader failures are not returned as `{ data: [] }` account state.
- Existing service ownership, atomicity, foreign-key, and restricted-delete tests remain green.
