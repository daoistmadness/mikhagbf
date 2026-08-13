# Full-registry roster search

## Problem

The authenticated character, weapon, and summon roster loaders request the
general registry APIs with `limit=100`. The browser then searches and filters
only those first 100 rows, so canonical registry records outside that page are
not discoverable.

## Desired contract

Roster search and element filters operate on the complete synchronized
canonical registry. Client pagination is applied after filtering, so search
means search the complete registry rather than the currently visible page.

## Architecture

The roster surfaces use explicit full-registry service functions and an
authenticated `full=true` loader/API path. Those functions load every
canonical row in deterministic order, then compose the requesting user's
ownership or copy state. The existing bounded list functions remain unchanged
for general API callers such as the dashboard, grids, and sync tooling.

The browser receives the complete roster dataset and performs search, element
filtering, and 50-row client pagination locally. Characters continue to use
TanStack Table's filtered and paginated row models; weapon and summon inventory
surfaces use the same result-count and pagination contract over their existing
renderer.

## Safety invariants

- The canonical registry remains shared metadata.
- Character ownership and weapon/summon copies remain scoped to the authenticated user.
- Unowned canonical rows remain visible and searchable.
- No user-supplied user ID is accepted for ownership composition.
- No schema or migration change is required.
- D1 copy-query batching remains bounded by `COPY_QUERY_ID_BATCH_SIZE`.
- General paginated APIs retain their existing safety limits.
- Character variants remain distinct registry rows and searchable names.

## Test requirements

- Service fixtures contain more than 100 rows for characters, weapons, and summons.
- A deterministic target beyond the old first page is returned by every full-registry service.
- Browser search finds targets beyond row 100 for all three roster surfaces.
- An element filter still exposes a target beyond the old first page.
- Client pagination renders after filtering and clearing search restores the full result count.
- Ownership and copy state remains user-scoped, including unowned canonical rows.
- Mobile and tablet roster controls remain usable without page-level overflow.
