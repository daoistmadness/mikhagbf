# D1 Migration Ledger Compatibility

Status: historical `STAGING LEDGER REPAIRED; 0009 APPLIED AND VERIFIED`; current
production verification is recorded below. Production remained read-only during
the current recovery.

The investigation and disposable proof below were followed by the separately
approved staging execution recorded near the end of this document. Production
remained read-only.

## Current recovery verification — 2026-08-12

The local project toolchain now uses Wrangler `4.121.0` and Alchemy
`2.0.0-beta.70`. The older Wrangler `4.110.0` references in this document are
historical evidence for the ledger-compatibility experiment. A fresh read-only
production query reports the ordered migration journal through
`0012_tidy_timeslip.sql`, matching the current repository SQL list and Drizzle
journal. No production migration, ledger repair, or deployment was performed.

The exact production `0012_tidy_timeslip.sql` source bytes and generating commit
could not be recovered. An older Git migration proves the same obsolete
`routine_tasks` cleanup intent, so the current local migration is documented as a
replay-safe reconciliation rather than claimed to be the original file.

The production schema also contains the database-backed `users.role` column with
the `user`/`admin` constraint and default. The local reconciled `0012` retains the
same journal identity while including that additive schema definition for fresh
replay; no production migration was applied during this verification.

## Local/e2e directory-layout compatibility (2026-12-27)

The repository now stores Drizzle migrations as timestamped directories
(`migrations/<timestamp>_<slug>/migration.sql`). Local and e2e Alchemy state
created before that conversion still pins `migrationsTable: d1_migrations` and
contains flat Wrangler-era names such as `0000_initial_schema.sql`. Alchemy
`2.0.0-beta.88` matches migration names against local directory names, so a
persisted local/e2e ledger fails with `MigrationHistoryConflictError` listing
the flat filenames as unmatched.

`scripts/d1-migration-ledger-compat.ts` provides an exact, dry-run-first
compatibility guard for stopped SQLite databases:

```bash
# Inspect only (default; no writes)
mise exec -- bun scripts/d1-migration-ledger-compat.ts \
  --db .alchemy/local/d1/cloudflare-runtime-D1DatabaseObject/<id>.sqlite

# Apply after stopping the local stack and reviewing the plan
mise exec -- bun scripts/d1-migration-ledger-compat.ts \
  --db .alchemy/local/d1/cloudflare-runtime-D1DatabaseObject/<id>.sqlite --apply
```

The guard rejects missing ledger columns, unmatched filenames, duplicate
canonical targets, and pre-existing WAL/SHM sidecars before mutation. It
normalizes both directory names and `<directory>/migration.sql` aliases to the
canonical directory name. Dry-run mode asks SQLite to serialize one consistent
snapshot, so it never copies a main database and WAL at different instants. It
does not update ledger rows; SQLite may perform ordinary WAL housekeeping when
the snapshot connection closes. Apply mode also acquires an exclusive SQLite
transaction before planning or updating, which refuses a concurrent
rollback-journal transaction even when there are no sidecars. Stop the local
runtime before applying. It updates only the `name` column, preserves row ids
and `applied_at` timestamps, and is idempotent (`status: noop` after success).
The historical flat migration SQL was compared byte-for-byte with the new
directory files; automated tests preserve those historical SHA-256 values.
Disposable proof on a copied local D1 database: renaming the 13 flat ledger
rows to their exact timestamped directory names allowed Alchemy beta.88
`applyAlchemyFormat` to complete its in-place ledger rebuild successfully. The
script is not a remote or production remediation tool; production/staging D1
ledgers remain untouched by this repository change.

## Existing migration data-retention limitation

The historical `0009_registry_copy_constraints.sql` rebuilds copy tables. On a
synthetic pre-0009 database with populated grid slots, SQLite's documented
`ON DELETE SET NULL` behavior clears `grid_weapons.weapon_copy_id` and
`grid_summons.summon_copy_id` while those copy rows are rebuilt. The current
layout conversion preserves 0009 byte-for-byte and does not cause this effect.
Do not describe an upgrade from a pre-0009 database as fully data-preserving
for those references. A repair cannot safely infer a specific owned copy when
multiple copies of the same registry item exist; any reconstruction needs an
explicit, data-aware plan and approval before it is used against a persistent
database.

## Exact root cause

The staging ledger is an Alchemy-shaped three-column table:

```sql
CREATE TABLE d1_migrations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
)
```

Wrangler 4.110.0 creates and records migrations using a different contract:

```sql
CREATE TABLE "d1_migrations"(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
)
```

After the migration SQL succeeds, Wrangler inserts only the migration name:

```sql
INSERT INTO d1_migrations (name) VALUES ('<migration filename>');
```

The staging table has no default for `applied_at`, so that name-only insert
fails with `NOT NULL constraint failed: d1_migrations.applied_at`. Its `id`
column also has no default, so fixing only `applied_at` would leave a second
contract mismatch. The failure is therefore:

```text
ALCHEMY/WRANGLER LEDGER CONTRACT MISMATCH
LEGACY LEDGER SCHEMA
```

It is not a failure in `0009_registry_copy_constraints.sql`, and the evidence
does not classify it as a Wrangler or Alchemy implementation bug.

## Wrangler 4.110.0 contract

The installed project-local package is `wrangler@4.110.0`. The relevant code is
in `node_modules/wrangler/wrangler-dist/cli.js`, corresponding to the D1
migration helper/apply implementation:

- `getCreateMigrationsTableQuery` creates integer autoincrement `id`, unique
  `name`, and `applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL`.
- `getListAppliedMigrationsQuery` reads `SELECT * FROM "d1_migrations" ORDER BY id`.
- `buildMigrationQuery` appends `INSERT INTO d1_migrations (name) values (...)`.
- The migration SQL and ledger insert are sent as one execution unit; a failed
  ledger insert rolls back the migration SQL.

Consequently, Wrangler relies on SQLite to generate both `id` and
`applied_at`. It does not supply either value in its record insert. The
disposable fresh Wrangler probe produced IDs `1`, `2` and non-null UTC-like
timestamps for two migrations, confirming the source behavior.

## Alchemy 2.0.0-beta.70 contract

The installed package is `alchemy@2.0.0-beta.70`. The implementation is
`node_modules/alchemy/src/Cloudflare/D1/ApplyMigrations.ts`.

When no table exists, `ensureMigrationsTable` creates:

```sql
CREATE TABLE d1_migrations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
)
```

For each pending migration, `applyMigrationsWith` supplies all three values in
one batch:

```sql
INSERT INTO d1_migrations (id, name, applied_at)
VALUES ('00010', '0009_probe.sql', datetime('now'));
```

The ID is the next numeric sequence, formatted as a five-character string;
pending migrations are recognized by `name`, and Alchemy reads IDs in order to
calculate the next sequence. Existing two-column legacy tables are rebuilt by
Alchemy into its three-column text schema. It does not upgrade an existing
three-column table merely because its types/defaults differ, which is why it
left the staging table incompatible with Wrangler.

Current Alchemy documentation describes the text schema as Wrangler-compatible,
but the installed beta.70 write paths are the authoritative behavior for this
repository. The documentation/source mismatch is material: beta.70 explicitly
supplies `id` and `applied_at`, while Wrangler 4.110.0 relies on defaults.

## Environment matrix

The matrix below is a preserved historical snapshot from the pre-`0012`
reconciliation investigation. It is not the current production migration state;
the current read-only result is recorded at the top of this document.

| Property | Local persisted D1 | E2E | Staging | Production | Fresh Wrangler probe |
| --- | --- | --- | --- | --- | --- |
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | No independently persisted ledger observed; tests replay migrations in `bun:sqlite` | `TEXT PRIMARY KEY` | `INTEGER PRIMARY KEY AUTOINCREMENT` | `INTEGER PRIMARY KEY AUTOINCREMENT` |
| `name` unique | Yes | N/A | No separate unique index observed | Yes | Yes |
| `applied_at` | `TIMESTAMP` | N/A | `TEXT NOT NULL` | `TIMESTAMP NOT NULL` | `TIMESTAMP NOT NULL` |
| `applied_at` default | `CURRENT_TIMESTAMP` | N/A | None | `CURRENT_TIMESTAMP` | `CURRENT_TIMESTAMP` |
| latest known migration | `0008` in persisted artifact | In-memory replay only; no ledger persisted by the E2E harness | `0008` | `0008` | Probe migrations `0000`, `0001` |

Staging rows `0000`–`0008` use text IDs `00001`–`00009` and non-null text
timestamps. Production and local rows use numeric IDs and the Wrangler
defaulted timestamp schema. The evidence supports staging being created or
initialized by Alchemy beta.70 and production/local by Wrangler-compatible
tooling; the exact historical first writer is not preserved in repository
history, so that origin label remains an evidence-backed inference rather than
an absolute historical fact.

## Compatibility result

```text
SHARED LEDGER FULLY COMPATIBLE AFTER SCHEMA REPAIR
```

One shared schema can satisfy both installed write contracts:

```sql
id         INTEGER PRIMARY KEY AUTOINCREMENT,
name       TEXT UNIQUE,
applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
```

Wrangler can omit `id` and `applied_at`, allowing SQLite defaults to populate
them. Alchemy beta.70 can explicitly insert its padded text ID and timestamp;
SQLite coerces the numeric-looking ID into the integer primary key. This was
verified in disposable `bun:sqlite` and Wrangler-local probes.

## Recovery options

| Rank | Option | Remote writes | History | Wrangler | Alchemy | Fresh DB | Existing DB | Risk / disposition |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **A. Repair existing shared ledger schema** | One controlled DDL/data-preserving repair per environment | Yes; preserve names/timestamps and sequence | Yes | Yes | Native Wrangler schema works; Alchemy explicit inserts work | Repaired staging-like replica accepts `0009` and a future migration | Lowest long-term complexity; requires separate approval and restore protection |
| 2 | **B. Alchemy as sole runner** | No ledger repair required for staging, but an Alchemy apply/deploy is remote | Yes | No longer an operator path | Yes | Yes | Yes | Not preferred: the normal Alchemy deploy plans the broader stack, and no general installed `--only` resource deployment capability was found |
| 3 | **D. Change tool version** | Not by itself | Yes | Unknown | Unknown | Unknown | Unknown | No exact version change or compatibility fix was identified; no dependency upgrade is justified |
| 4 | **C. Split ledgers** | Additional remote metadata/bootstrap risk | Requires an explicit history bridge | Separate authority | Separate authority | Possible | High risk | Reject: two authorities can replay or diverge on `0000`–`0008` |

The preferred recovery is exactly **A. REPAIR EXISTING SHARED LEDGER SCHEMA**.
The repair must be a separately reviewed operation that reconstructs only
`d1_migrations`, preserves every existing migration name and timestamp, maps
`00001`–`00009` to integer IDs `1`–`9`, and verifies the result before any
application migration is attempted. It must not be embedded in `0009` and it
must not be performed by editing the real databases in this phase.

## Disposable proof

All probes used harmless temporary migration files outside `migrations/` and
disposable local persistence databases.

| Check | Result | Evidence |
| --- | --- | --- |
| Fresh Wrangler ledger | PASS | Actual Wrangler 4.110.0 created the integer/default schema and recorded two rows with IDs 1 and 2 and populated timestamps |
| Staging-like failure reproduced | PASS | Exact text-PK/no-default schema plus synthetic `0000`–`0008`; Wrangler `0009_probe.sql` failed with the exact `NOT NULL constraint failed: d1_migrations.applied_at` error |
| Failure rollback | PASS | `probe_after` was absent and all nine synthetic ledger rows were unchanged |
| Recovery applied locally | PASS | Rebuilt staging-like ledger into the Wrangler-compatible schema while preserving names/timestamps |
| Wrangler list after recovery | PASS | Repeated discovery recognized `0000`–`0008` as applied and exposed only temporary `0009`/`0010` files |
| `0009` disposable apply | PASS | Temporary `0009_probe.sql` recorded as ID 10 and created its table |
| Second future migration | PASS | Temporary `0010_probe.sql` recorded as ID 11 and created its table |
| IDs/timestamps/order | PASS | IDs 1–11 were valid, ordered, unique, and timestamps were non-null |
| Alchemy existing text ledger | PASS | beta.70 source harness recognized `0000`–`0008` and appended `0009`/`0010` as `00010`/`00011` |
| Alchemy repaired ledger | PASS | beta.70 recognized the repaired integer ledger and appended future rows |
| Wrangler name-only insert on repaired ledger | PASS | A simulated name-only insert generated the next integer ID and timestamp |
| Fresh Alchemy path | PASS | beta.70 created its text ledger and recorded two migrations |
| Fresh application migration path | PASS | Existing repository local/E2E migration replay remains unchanged; no real `0010` was created |

The local probe proves both future migration paths, not merely the first insert.
It does not authorize a remote repair.

## Approved staging execution result

The native Windows runner used Node `22.23.1`, project-local Wrangler
`4.110.0`, and the exact staging identity
`gbf-account-db-staging` /
`a7194219-a4cf-40b6-9e26-112c74a255f2`.

Before mutation, three remote reads and three migration discoveries passed.
Time Travel returned a current staging recovery bookmark. The legacy ledger
contained exactly nine rows (`0000`–`0008`), and staging copy/grid tables were
empty with zero invalid values and zero FK violations.

The approved four-statement reconstruction created the canonical integer/default
ledger, copied all nine names and timestamps, dropped the incompatible table,
and renamed the replacement. Post-repair checks found IDs `1`–`9`, nine unique
names, no null timestamps, and no repair leftovers. Wrangler discovery passed
3/3 with only `0009_registry_copy_constraints.sql` pending.

Wrangler then applied `0009` exactly once. It recorded:

```text
id:         10
name:       0009_registry_copy_constraints.sql
applied_at: 2026-08-10 07:05:44
```

Three post-apply discovery calls returned `No migrations to apply`.
`weapon_copies` now has `plus_marks >= 0` and `skill_level >= 1` checks;
`summon_copies` has `plus_marks >= 0`. Existing indexes, grid-copy foreign
keys with `ON DELETE SET NULL`, row counts, reference counts, and FK integrity
were preserved. No temporary tables remain.

Production was refreshed read-only afterward. It still has the Wrangler ledger
schema, remains at `0008`, has `0009` pending, and retains 21 weapon copies,
7 summon copies, 10 weapon-copy references, 8 summon-copy references, zero
invalid values, and zero FK violations. No production mutation or deployment
was performed.

The existing staging Worker health endpoint returned HTTP 200 and a successful
D1 query. Its response reports `environment: production` and
`public_site_url: http://localhost:3000`, which is a separate deployment
configuration issue; no Worker deployment was attempted. Unauthenticated
roster/grid/sync routes correctly returned the existing 307 authentication
redirects.

## Remote mutation report for this phase

```text
Staging ledger repair:                   1 approved batch
Staging 0009 application:                1 successful Wrangler apply
Production writes:                       0
Production migration retries:            0
Manual production ledger changes:        0
Worker/application deployment:           0
```

## References

- [Cloudflare D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)
- [Cloudflare D1 Time Travel and backups](https://developers.cloudflare.com/d1/reference/time-travel/)
- [Alchemy D1 Database](https://alchemy.run/providers/cloudflare/d1/database/)
- [Alchemy migration runner](https://alchemy.run/sql/drizzle/migrations/)

## Migration identity contract — 2026-12-28

The production D1 migration command is Wrangler 4.177.0. Its installed source
records each migration using the file name relative to `migrations_dir`, and
its default inventory is `<migrations_dir>/*.sql`. The repository's 13
historical ledger names are the original flat names `0000_...sql` through
`0012_...sql`; the timestamped Drizzle directories contain the same SQL bytes
but are not the same Wrangler identities. Setting `migrations_pattern` to the
nested Drizzle files would therefore present 13 new names and replay history.

The timestamped Drizzle directories remain the canonical SQL source. The
explicit manifest in `scripts/d1-migration-contract.ts` maps each historical
ledger identity to one Drizzle directory and the SHA-256 of its SQL. The
checked-in `d1-migrations/` directory is a generated, byte-identical projection
used by both Wrangler and Alchemy. The guarded Wrangler wrapper, Alchemy stack
load, and regression tests verify its inventory and bytes against the canonical
sources. Alchemy discovers the checked-in projection directly only after the
stack-load check succeeds, so local and preview planning/deployment fail closed
on drift. CI runs the projection test before its preview deployment. This
projection is needed because both runners discover migration files directly.
It is not a second manually maintained migration
history. A missing file, changed historical SQL, duplicate identity, empty
inventory, or unexpected SQL file stops the guarded Wrangler command and tests.
New migrations require an explicit next legacy identity and source hash in the
manifest, plus the matching projected file, before a runner can discover them.

Production D1 migration ownership is Wrangler only: `ProductionDatabase` in
`alchemy.run.ts` has no `migrations` setting, and `db:migrate:prod` uses the
reviewed Wrangler wrapper. Alchemy beta.88 is configured with the same flat
projection for preview/stage resources, so existing flat Wrangler ledger names
remain recognizable there too. Production and preview/stage use separate D1
databases. This track makes no remote Alchemy or D1 changes.

The production wrapper requires an explicit target ID matching the sole
configured Wrangler D1 binding. Before invoking any migration command, it uses
only `wrangler d1 execute --remote` queries (`sqlite_master`, `PRAGMA`, and
`SELECT`) to require an existing standard Wrangler ledger, a contiguous exact
identity prefix, and all 13 historical migrations applied. When 0009 is not
ledgered, it counts grid-to-copy references and blocks on affected or unknown
counts; any pending historical identity remains blocked even with zero
references. It never uses `wrangler d1 migrations list` for the preflight:
Wrangler 4.177.0 calls its migration-table initializer before listing, so a
missing table could be created during what appears to be inspection.

The default `db:migrate:prod` invocation is preflight only. An apply requires
exactly one reviewed future migration, `--apply`, a matching `--target-id`, and
an interactive exact confirmation stating that the backup/recovery path was
verified. The wrapper does not make a backup or establish recovery on the
operator's behalf. Production migrations are not authorized by this code
change. Do not invoke raw `wrangler d1 migrations apply` for this repository;
it bypasses the repository preflight.

The original flat migration files were recovered from the parent of commit
`33bc2eb4d303fafdb80d1f912897a8e3ee7b2958`. All 13 SHA-256 values in the
manifest matched both that historical Git tree and the timestamped files at
the time of this change. Local Wrangler 4.177.0 qualification applies those
legacy names from a fresh disposable database and then reports no pending
migrations on repeat. It does not establish remote D1 behavior or resolve the
separate historical migration 0009 reference-loss finding.
