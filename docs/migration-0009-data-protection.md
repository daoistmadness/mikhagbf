# Migration 0009 data-protection preflight

Migration `0009_registry_copy_constraints.sql` rebuilds `weapon_copies` and
`summon_copies`. The `grid_weapons.weapon_copy_id` and
`grid_summons.summon_copy_id` foreign keys use `ON DELETE SET NULL`, so the
table drops clear those references when they exist. `PRAGMA defer_foreign_keys`
defers constraint checks; it does not suppress the delete action.

## Local read-only preflight

Run this against an existing local SQLite file, preferably after stopping the
local Worker so the state does not change during inspection:

```sh
bun run db:migration-0009:preflight -- --db /path/to/local-d1.sqlite --json
```

The command opens the file read-only and reads the migration ledger and schema
inside one SQLite snapshot. Its output contains only the migration status and
counts of non-null grid-copy references. It does not print row IDs, account
identifiers, or roster values. Exit code `2` means affected references or an
unknown/inconsistent database state; stop before applying the migration.

Statuses:

- `fresh-database`: no application schema or migration ledger exists.
- `already-applied`: the ledger contains 0009 and the expected constraints and
  indexes exist. This cannot establish which references were cleared earlier.
- `pending-without-affected-data`: 0009 is next and no grid-copy references
  exist in this database.
- `pending-with-affected-data`: 0009 is next and one or more grid-copy
  references are present; the historical migration would clear them.
- `unknown-or-inconsistent`: the ledger, schema, or foreign-key state does not
  match a supported case. Do not proceed.

This local-file command cannot inspect Cloudflare D1 remotely. A remote target
requires a separately authorized, read-only qualification run in its owning
environment.

## Preservation boundary

No safe automatic repair can infer a cleared reference after migration 0009
has committed. A grid slot may intentionally have no copy reference, and
matching a copy by user, item, star level, and transcendence level would guess
which slots were previously linked. That guess could silently change user
data.

For a pending database with non-zero counts, pause the migration. An owner must
approve and validate a preservation method on a disposable copy before any
target is changed. A viable method must preserve the exact grid-slot ID to
copy-ID pairs in a protected backup, keep that material out of logs and Git,
and prove restoration and recovery behavior against the actual D1 migration
runner. This repository has not yet validated that remote execution path.

If 0009 is already applied, recovery requires a pre-migration backup or a
Cloudflare Time Travel restore point that still contains the original
references. The database cannot reconstruct that history from current rows.
Do not edit the historical migration or run a remote repair as part of this
preflight.
