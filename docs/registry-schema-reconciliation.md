# Canonical Registry Schema Reconciliation

Status: historical `0009` staging reconciliation record; superseded by the
read-only current verification below. See [D1 migration ledger compatibility](d1-migration-ledger-compatibility.md).

## Current verification — 2026-08-12

The current checkout contains ordered migrations `0000` through
`0012_tidy_timeslip.sql`; `migrations/meta/_journal.json` ends at `0012`, and the
production `gbf-account-db` `d1_migrations` journal reports the same ordered names.
No production migration was applied during this verification. Production health
reported a successful D1 query, and a read-only schema query found no
`routine_tasks` table. The original production `0012` SQL bytes and generating
commit are not recoverable; Git only proves an older equivalent cleanup migration.

The environment table and dated snapshots below preserve their original historical
state and must not be used as current production status.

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

The orphan is canonical character ID `283`, `Michael`, with legacy `is_owned = 1`. It has zero `character_ownership` rows, zero non-sensitive team-character references, and no current user ID can be inferred from those relationships.

## Legacy ownership provenance

Confirmed repository history:

- The initial schema and initial SvelteKit character API treated `characters.is_owned` as a global registry field. The API filtered, inserted, and updated it directly and had no authenticated `user_id` scope.
- The multi-tenant Phase 2 change introduced `character_ownership` with `user_id`, then dropped both legacy character columns. The migration contains no transfer from `characters.is_owned` into a specific user row.
- The active application now reads and writes ownership only through `character_ownership`.

Production timestamps show the orphaned character was created on 2026-05-13, while all three currently retained user accounts were created on 2026-06-01. This is consistent with pre-multi-tenant global data, but it does not prove which historical account, if any, owned it. The database does not retain sufficient deleted-account history to establish that mapping. A local production backup artifact exists, but it was not opened because it may contain private roster data and no additional authorization was provided.

Disposition: `LEGACY OWNERSHIP REAL BUT USER UNKNOWN`.

Mapping decision: `LEGACY OWNERSHIP REAL BUT USER UNKNOWN`.

Character cleanup readiness: `CHARACTER CLEANUP REQUIRES HUMAN DATA-POLICY DECISION`.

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

The copy-table dependency inventory is identical in staging and production:

```text
grid_weapons.weapon_copy_id -> weapon_copies.id   ON DELETE SET NULL
grid_summons.summon_copy_id -> summon_copies.id   ON DELETE SET NULL
grid_weapons.weapon_id      -> weapons.id         ON DELETE RESTRICT
grid_summons.summon_id      -> summons.id         ON DELETE RESTRICT
```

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
| Staging D1 | `0009` | MATCH | MATCH | Ledger repaired with preserved `0000`–`0008` history; `0009` applied once through native Wrangler and verified. |
| Production D1 | `0008` | `characters` DRIFT; weapons/summons MATCH | `character_ownership` MATCH; copy checks DRIFT | Read-only inspection; `0009` was not applied. |

The full Playwright run remains an existing harness issue: 27 passed, 5 failed, and 1 skipped. The five failures are:

| Test | Failure | Pre-existing / 0009-related | Release impact |
| --- | --- | --- | --- |
| Authentication: invalid next values | `TypeError: "/api/auth/register" cannot be parsed as a URL` after a 201 response | Existing / No | Auth harness gate remains red |
| Authentication: registration validation | Same relative request-context URL error after 201 | Existing / No | Auth harness gate remains red |
| Authentication: admin APIs | Same relative request-context URL error after 201 | Existing / No | Auth harness gate remains red |
| Authentication: session/logout | Same relative request-context URL error after 201 | Existing / No | Auth harness gate remains red |
| UI roadmap: sync tool | Admin privilege message expectation not found | Existing / No | Sync-tool UI gate remains red |

The targeted post-`0009` D1/Drizzle, grid, roster, and export tests passed. Staging post-migration verification passed after the approved native execution; the historical production snapshot at that time remained at `0008`.

## Application reference audit

- ACTIVE READ/WRITE: `app/lib/services/characters.ts` uses `character_ownership` for `is_owned` and `notes`; `app/lib/services/inventory.ts` uses `weapon_copies` and `summon_copies` for all user-owned state.
- MIGRATION ONLY: `migrations/0000_initial_schema.sql` creates the old character columns and `migrations/0001_lean_leader.sql` removes them.
- API/EXPORT CONTRACT: `is_owned` and `notes` remain payload names for per-user state and are not references to legacy `characters` columns.
- TEST/DOCUMENTATION: historical tests and API documentation use those payload names; no active SQL query targets the legacy registry columns.
- FOLLOW-UP SECURITY FINDING: authenticated registry mutation endpoints (`/api/characters`, `/api/weapons`, `/api/summons`) are not admin-gated. This was recorded but intentionally not changed in this schema phase.

Weapons registry result: `MATCH`; no legacy user-state fields; no registry migration required.

Summons registry result: `MATCH`; no legacy user-state fields; no registry migration required.

## Migration decision

Migration `0009_registry_copy_constraints.sql` is authored for the independent, data-clean constraint gap. It rebuilds only `weapon_copies` and `summon_copies`, preserving all rows, indexes, foreign keys, grid references, and existing checks while adding the three declared checks. It uses D1-compatible deferred foreign-key enforcement during the rebuild. At that historical phase it was applied to local/E2E/staging; the historical production snapshot remained at `0008` pending separate approval.

Staging preflight passed with zero rows in both copy tables and zero invalid values. The first native apply intentionally exposed the migration-ledger mismatch and rolled back cleanly. The subsequent approved native Windows run obtained Time Travel protection, reconstructed the ledger to the Wrangler-compatible schema while preserving all nine historical names/timestamps, confirmed only `0009` pending, and applied `0009` once. Post-apply checks verified the new constraints, indexes, grid references, row counts, and foreign-key integrity. The complete ledger execution record is in [D1 migration ledger compatibility](d1-migration-ledger-compatibility.md).

### Remote migration transport finding

The project dependency is `wrangler: ^4.110.0`, resolved locally to `4.110.0`. A temporary supported Linux Node runtime (`v22.23.1`, npm/npx `10.9.8`) executed the project-local Wrangler without Bun and authenticated through the existing WSL Wrangler profile. Native Windows Node `v22.23.1` could not use the WSL checkout’s Linux-native `workerd` dependency, so it was not used for the remote experiment.

The Node path completed a remote `SELECT` and `d1 list` successfully, proving the staging identity as `gbf-account-db-staging` / `a7194219-a4cf-40b6-9e26-112c74a255f2`. However, `d1 migrations list` using a temporary staging config failed at the WSL transport boundary with `Bash/Service/0x8007274c`; a later read-only ledger query encountered the same transport failure. The earlier successful ledger read showed `0000` through `0008` only. No migration apply was attempted after this discovery failure.

Transport comparison for this phase:

| Operation | Bun/Wrangler | Node/npx Wrangler |
| --- | --- | --- |
| Version | PASS (`4.110.0`) | PASS (`4.110.0`) |
| Remote `SELECT` | PASS in prior baseline | PASS once, then transport failure after WSL degradation |
| Remote migration list | HANG/NO RESULT in prior baseline | FAIL/HANG at WSL transport boundary |
| Remote migration apply | HANG in prior baseline | NOT RUN |

Final classification remains `NODE/BUN RUNTIME INTERACTION and/or WSL NETWORKING / TRANSPORT`; WSL involvement is likely, but not proven exclusive. The approved native Windows path is now the working staging migration path. Manual SQL, direct ledger-row writes, and `d1 execute --file` were not used for `0009`.

### Native Windows runner and staging apply result

The exact `f2473f0` repository state was archived into a temporary native Windows runner. It used Node `v22.23.1`, npm/npx `10.9.8`, and a project-local Wrangler `4.110.0`; the migration SHA-256 matched the committed source. Wrangler authentication reused the existing controlled profile through XDG config lookup without copying or exposing credentials.

The native runner completed three consecutive remote reads and three consecutive migration-list calls. Every discovery call returned exactly one pending migration: `0009_registry_copy_constraints.sql`. The immediate staging preflight was clean: both copy tables and both grid tables had zero rows, invalid-value counts were zero, FK check returned zero rows, and no migration reconstruction tables existed.

The first authorized staging apply reached Cloudflare but failed with `NOT NULL constraint failed: d1_migrations.applied_at` (`SQLITE_CONSTRAINT`, code `7500`) and rolled back cleanly. The later separately approved recovery run repaired the ledger and applied `0009` exactly once; its results are recorded in [D1 migration ledger compatibility](d1-migration-ledger-compatibility.md).

The best-supported cause was a migration-ledger compatibility problem at the operator boundary: staging's existing `d1_migrations` table was `id TEXT PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL` with no `applied_at` default, while Wrangler's standard ledger initializer uses an `applied_at` default. This was evidence of ledger-shape incompatibility, not a `0009` SQL failure. The approved ledger reconstruction resolved it without changing historical migration meaning.

Character cleanup remains a separate future migration and is blocked until the legacy ownership mapping is approved. It must not be bundled into `0009`.

After policy approval, the smallest portable approach should be validated against the project’s D1/SQLite version. A direct column drop cannot safely be expressed as “drop if present” for both clean and drifted environments. A deterministic rebuild of only `characters`, preserving all canonical columns, the unique name index, row IDs, and referencing foreign keys, is the fallback if the exact D1 operation is not supported. Any data transfer must occur before the legacy columns are removed and must use an explicitly approved user mapping; it must never copy a shared legacy value to every user.

The execution plan is:

1. Approve the mapping/disposition for the one orphaned legacy ownership value.
2. Validate and apply `0009_registry_copy_constraints.sql` through local, E2E, and staging gates.
3. Create the next character-only migration with the approved transfer, then remove only the two legacy columns.
4. Test fresh replay, clean-environment upgrade, drifted-production fixture upgrade, row counts, ownership/copy state, indexes, and foreign-key integrity.
5. Apply only after local, E2E, and staging validation and a fresh production D1 backup.
6. Run an Alchemy production plan and require that `ProductionDatabase` continues to adopt `gbf-account-db` with ID `4208d1ff-4b33-43b3-a8e5-900b43ee37cf`; any database replacement or deletion proposal is a stop condition.

The historical read-only production Alchemy plan resolved the adopted `ProductionDatabase` as `gbf-account-db` with ID `4208d1ff-4b33-43b3-a8e5-900b43ee37cf`; no replacement or deletion was proposed. The pre-cleanup 2026-08-12 plan reported `ProductionDatabase: noop`, `TanStackStart: update`, and `TanStackStart/ADMIN_USER_ID: create`. That legacy resource was removed from the active configuration after D1-backed role authorization was verified; the post-cleanup plan is recorded in the recovery log. No production deploy was authorized or performed.

### Human policy decision required for Michael

The evidence supports `LEGACY OWNERSHIP REAL BUT USER UNKNOWN`, not a safe automatic transfer. Before any character cleanup migration is authored, choose exactly one disposition:

1. Preserve the unresolved legacy ownership temporarily (recommended safest default; do not assign or discard it yet).
2. Explicitly discard the legacy ownership value.
3. Assign it to a specifically identified current user.
4. Approve an archive/reconciliation record that preserves the historical fact without assigning it to a user.

No option was selected by this phase, and no character cleanup migration was created. Any future migration must encode the selected policy explicitly.

### Historical production preflight snapshot (pre-0012 reconciliation)

The pre-`0012` read-only production snapshot preserved here reported migration
`0008` with `0009` pending. It contained 21 weapon copies and 7 summon copies,
with zero invalid copy values. Existing grid references included 10
`grid_weapons.weapon_copy_id` references and 8 `grid_summons.summon_copy_id`
references. The referenced foreign keys used `ON DELETE SET NULL` and remained
intact. A fresh private D1 backup was not created in that phase.

The staging recovery phase performed only the approved ledger reconstruction and one normal `0009` migration apply. It performed no Worker deployment. Production received only the read-only refresh described above; no production migration, DDL, DML, ledger repair, or Alchemy deployment was performed.

Cloudflare references: [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/), [D1 SQL statements](https://developers.cloudflare.com/d1/sql-api/sql-statements/), and [D1 foreign keys](https://developers.cloudflare.com/d1/sql-api/foreign-keys/).
