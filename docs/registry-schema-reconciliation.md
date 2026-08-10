# Canonical Registry Schema Reconciliation

Status: blocked pending an explicit data policy for one legacy production ownership value.

## Scope

The audited canonical registries are `characters`, `weapons`, and `summons`. Their user-owned state is stored in `character_ownership`, `weapon_copies`, and `summon_copies` respectively.

The declared Drizzle schema, migration-built schema through `0008_setup_guides`, E2E Alchemy databases, and staging agree on the canonical registry model. Production also matches for weapons, summons, and all three state tables at the column/index/foreign-key level.

The only production-only columns are:

```text
characters.notes     text    NOT NULL DEFAULT ''
characters.is_owned  integer NOT NULL DEFAULT false
```

They are absent from the declared schema and from the migration-built schema. Historical migration `0001_lean_leader.sql` records their intended removal. The active application reads and writes ownership and notes through `character_ownership`; the active registry sync writes canonical metadata only.

There is one separate declared-constraint gap in the copy tables: `0000–0008` and production do not materialize `weapon_copies_plus_marks_min`, `weapon_copies_skill_level_min`, or `summon_copies_plus_marks_min`, although all three are declared in Drizzle. Current production data satisfies all three predicates.

## Production evidence

Read-only production aggregates on 2026-08-10:

```text
characters total:                         859
legacy is_owned non-default:                1
legacy notes non-empty:                     0
character_ownership rows:                 113
character_ownership users:                  1
legacy owned with any ownership row:       0
legacy owned without ownership row:         1
ownership rows with legacy is_owned=false: 113
legacy notes equal to an ownership note:    0
```

The one non-default legacy `is_owned` value is not represented by a `character_ownership` row. Removing the column without an explicit user mapping would discard unique ownership information. Empty legacy notes can be discarded, but that does not resolve the ownership policy.

The production copy-state aggregates are:

```text
weapon_copies:                    21
weapon plus_marks invalid:         0
weapon skill_level invalid:        0
summon_copies:                     7
summon plus_marks invalid:          0
foreign-key violations:             0
```

No private rows or note contents were exported.

## Desired schema

Canonical registry tables contain only shared game metadata:

```text
characters: id, name, element, version, wiki_details,
            image_file, image_url, image_synced_at, created_at, updated_at
weapons:    id, name, element, type, series, is_highlander_eligible,
            image_file, image_url, image_synced_at, created_at, updated_at
summons:    id, name, element, series,
            image_file, image_url, image_synced_at, created_at, updated_at
```

User-owned tables remain authoritative for account state:

```text
character_ownership: user_id, character_id, is_owned, notes, progression and preference fields
weapon_copies:      user_id, weapon_id, stars, quantity, upgrade and preference fields
summon_copies:      user_id, summon_id, stars, quantity, upgrade and preference fields
```

Each state table retains its user/registry foreign keys, cascade behavior, per-user identity unique index, and existing checks.

## Environment verification

| Environment | Ledger | Registry tables | State tables | Notes |
| --- | --- | --- | --- | --- |
| Local replay | `0009` | MATCH | MATCH | Fresh in-memory replay and upgrade tests pass. |
| E2E Alchemy | `0009` in the active database | MATCH | MATCH | Targeted D1/Drizzle proof passed after local `0009` update. |
| Staging D1 | `0008` | MATCH | DRIFT | Read-only inspection; `0009` was not applied. |
| Production D1 | `0008` | `characters` DRIFT; weapons/summons MATCH | `character_ownership` MATCH; copy checks DRIFT | Read-only inspection; `0009` was not applied. |

The full Playwright run remains an existing harness issue: 27 passed, 5 failed, and 1 skipped. The failures were request-context URL handling and an admin-page expectation, not schema or migration failures. The targeted post-`0009` D1/Drizzle test passed.

## Application reference audit

- ACTIVE READ/WRITE: `app/lib/services/characters.ts` uses `character_ownership` for `is_owned` and `notes`; `app/lib/services/inventory.ts` uses `weapon_copies` and `summon_copies` for all user-owned state.
- MIGRATION ONLY: `migrations/0000_initial_schema.sql` creates the old character columns and `migrations/0001_lean_leader.sql` removes them.
- API/EXPORT CONTRACT: `is_owned` and `notes` remain payload names for per-user state and are not references to legacy `characters` columns.
- TEST/DOCUMENTATION: historical tests and API documentation use those payload names; no active SQL query targets the legacy registry columns.
- FOLLOW-UP SECURITY FINDING: authenticated registry mutation endpoints (`/api/characters`, `/api/weapons`, `/api/summons`) are not admin-gated. This was recorded but intentionally not changed in this schema phase.

Weapons registry result: `MATCH`; no legacy user-state fields; no registry migration required.

Summons registry result: `MATCH`; no legacy user-state fields; no registry migration required.

## Migration decision

Migration `0009_registry_copy_constraints.sql` is authored for the independent, data-clean constraint gap. It rebuilds only `weapon_copies` and `summon_copies`, preserving all rows, indexes, foreign keys, grid references, and existing checks while adding the three declared checks. It is not applied to E2E, staging, or production in this phase.

Character cleanup remains a separate future migration and is blocked until the legacy ownership mapping is approved. It must not be bundled into `0009`.

After policy approval, the smallest portable approach should be validated against the project’s D1/SQLite version. A direct column drop cannot safely be expressed as “drop if present” for both clean and drifted environments. A deterministic rebuild of only `characters`, preserving all canonical columns, the unique name index, row IDs, and referencing foreign keys, is the fallback if the exact D1 operation is not supported. Any data transfer must occur before the legacy columns are removed and must use an explicitly approved user mapping; it must never copy a shared legacy value to every user.

The execution plan is:

1. Approve the mapping/disposition for the one orphaned legacy ownership value.
2. Validate and apply `0009_registry_copy_constraints.sql` through local, E2E, and staging gates.
3. Create the next character-only migration with the approved transfer, then remove only the two legacy columns.
4. Test fresh replay, clean-environment upgrade, drifted-production fixture upgrade, row counts, ownership/copy state, indexes, and foreign-key integrity.
5. Apply only after local, E2E, and staging validation and a fresh production D1 backup.
6. Run an Alchemy production plan and require that `ProductionDatabase` continues to adopt `gbf-account-db` with ID `4208d1ff-4b33-43b3-a8e5-900b43ee37cf`; any database replacement or deletion proposal is a stop condition.

This phase performed no production migration, deploy, DDL, or data mutation.

Cloudflare references: [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/), [D1 SQL statements](https://developers.cloudflare.com/d1/sql-api/sql-statements/), and [D1 foreign keys](https://developers.cloudflare.com/d1/sql-api/foreign-keys/).
