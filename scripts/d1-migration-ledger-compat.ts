import { Database } from 'bun:sqlite';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export interface MigrationDirectory {
  directory: string;
  slug: string;
  legacyFile: string;
  sqlPath: string;
}

export interface LedgerRename {
  id: string | number;
  from: string;
  to: string;
}

export interface LedgerPlan {
  status: 'absent' | 'noop' | 'planned' | 'conflict';
  table: string;
  changes: LedgerRename[];
  conflicts: string[];
}

export interface LedgerApplyResult extends LedgerPlan {
  applied: boolean;
  appliedCount: number;
}

const DEFAULT_TABLE = 'd1_migrations';

export function listMigrationDirectories(migrationsDir: string): MigrationDirectory[] {
  return readdirSync(migrationsDir)
    .filter((directory) => /^\d{14}_[a-z0-9_-]+$/.test(directory) && existsSync(join(migrationsDir, directory, 'migration.sql')))
    .sort()
    .map((directory, index) => {
      const slug = directory.replace(/^\d{14}_/, '');
      return {
        directory,
        slug,
        legacyFile: `${String(index).padStart(4, '0')}_${slug}.sql`,
        sqlPath: join(migrationsDir, directory, 'migration.sql')
      };
    });
}

function quoteIdentifier(identifier: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(identifier)) {
    throw new Error(`Unsupported ledger table name: ${identifier}`);
  }
  return `"${identifier}"`;
}

function ledgerTableExists(db: Database, table: string): boolean {
  const row = db
    .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { name: string } | undefined;
  return Boolean(row);
}

function assertSupportedLedgerShape(db: Database, table: string): void {
  const columns = (db.query(`PRAGMA table_info(${quoteIdentifier(table)})`).all() as Array<{ name: string }>).map((column) => column.name);
  const required = ['id', 'name', 'applied_at'];
  const missing = required.filter((column) => !columns.includes(column));
  if (missing.length > 0) {
    throw new Error(`Ledger table "${table}" has unsupported columns (missing ${missing.join(', ')}).`);
  }
}

function computeLedgerPlan(sqlite: Database, migrationsDir: string, table: string): LedgerPlan {
  if (!ledgerTableExists(sqlite, table)) {
    return { status: 'absent', table, changes: [], conflicts: [] };
  }
  assertSupportedLedgerShape(sqlite, table);

  const migrations = listMigrationDirectories(migrationsDir);
  const directories = new Set(migrations.map((entry) => entry.directory));
  const byLegacyFile = new Map(migrations.map((entry) => [entry.legacyFile, entry.directory]));
  const rows = sqlite
    .query(`SELECT id, name FROM ${quoteIdentifier(table)} ORDER BY id ASC`)
    .all() as Array<{ id: string | number; name: string | null }>;

  const changes: LedgerRename[] = [];
  const conflicts: string[] = [];
  const targets = new Set<string>();

  for (const row of rows) {
    const name = row.name ?? '';
    const aliasDirectory = name.endsWith('/migration.sql') ? name.slice(0, -'/migration.sql'.length) : null;
    const target = directories.has(name)
      ? name
      : aliasDirectory && directories.has(aliasDirectory)
        ? aliasDirectory
        : byLegacyFile.get(name);
    if (!target) {
      conflicts.push(name || `<null row ${String(row.id)}>`);
      continue;
    }
    if (targets.has(target)) {
      conflicts.push(`duplicate ledger target: ${target}`);
      continue;
    }
    targets.add(target);
    if (target !== name) changes.push({ id: row.id, from: name, to: target });
  }

  if (conflicts.length > 0) {
    return { status: 'conflict', table, changes, conflicts };
  }
  if (changes.length === 0) {
    return { status: 'noop', table, changes: [], conflicts: [] };
  }
  return { status: 'planned', table, changes, conflicts: [] };
}

/** Inspect one SQLite-consistent snapshot without copying database sidecars separately. */
export function planLedgerRename(dbPath: string, migrationsDir: string, table = DEFAULT_TABLE): LedgerPlan {
  if (!existsSync(dbPath)) throw new Error(`SQLite database does not exist: ${dbPath}`);
  const source = new Database(dbPath);
  try {
    const snapshot = Database.deserialize(source.serialize(), { readonly: true });
    try {
      return computeLedgerPlan(snapshot, migrationsDir, table);
    } finally {
      snapshot.close();
    }
  } finally {
    source.close();
  }
}

export function applyLedgerRename(
  dbPath: string,
  migrationsDir: string,
  options: { table?: string; apply?: boolean } = {}
): LedgerApplyResult {
  const table = options.table ?? DEFAULT_TABLE;
  if (!options.apply) {
    const plan = planLedgerRename(dbPath, migrationsDir, table);
    return { ...plan, applied: false, appliedCount: 0 };
  }
  if (!existsSync(dbPath)) throw new Error(`SQLite database does not exist: ${dbPath}`);
  if (existsSync(`${dbPath}-wal`) || existsSync(`${dbPath}-shm`)) {
    throw new Error('Refusing to rewrite a live SQLite database with WAL/SHM sidecars. Stop the local runtime and retry.');
  }
  const sqlite = new Database(dbPath);
  try {
    try {
      sqlite.exec('BEGIN EXCLUSIVE');
    } catch (error) {
      throw new Error('Refusing to rewrite an active SQLite database; stop the local runtime and retry.', { cause: error });
    }
    try {
      const plan = computeLedgerPlan(sqlite, migrationsDir, table);
      if (plan.status === 'conflict') {
        throw new Error(`Ledger compatibility check failed; unmatched rows: ${plan.conflicts.join(', ')}`);
      }
      if (plan.status !== 'planned') {
        sqlite.exec('COMMIT');
        return { ...plan, applied: false, appliedCount: 0 };
      }
      const update = sqlite.prepare(`UPDATE ${quoteIdentifier(table)} SET name = ? WHERE id = ?`);
      for (const change of plan.changes) update.run(change.to, change.id);
      const after = computeLedgerPlan(sqlite, migrationsDir, table);
      if (after.status !== 'noop') {
        throw new Error(`Ledger verification failed after update (status: ${after.status}).`);
      }
      sqlite.exec('COMMIT');
      return { ...plan, status: 'planned', applied: true, appliedCount: plan.changes.length };
    } catch (error) {
      if (sqlite.inTransaction) sqlite.exec('ROLLBACK');
      throw error;
    }
  } finally {
    sqlite.close();
  }
}

function parseArgs(argv: string[]) {
  const args: { dbPath?: string; migrationsDir: string; table: string; apply: boolean; json: boolean } = {
    migrationsDir: 'migrations',
    table: DEFAULT_TABLE,
    apply: false,
    json: false
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--apply') args.apply = true;
    else if (arg === '--json') args.json = true;
    else if (arg === '--db') args.dbPath = argv[++index];
    else if (arg === '--migrations-dir') args.migrationsDir = argv[++index] ?? 'migrations';
    else if (arg === '--table') args.table = argv[++index] ?? DEFAULT_TABLE;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!args.dbPath) {
    throw new Error('Usage: bun scripts/d1-migration-ledger-compat.ts --db <sqlite-path> [--migrations-dir migrations] [--table d1_migrations] [--apply] [--json]');
  }
  return args;
}

if (import.meta.main) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const result = applyLedgerRename(resolve(args.dbPath!), resolve(args.migrationsDir), {
      table: args.table,
      apply: args.apply
    });
    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`Ledger compatibility status: ${result.status}`);
      console.log(`Changes: ${result.changes.length}; conflicts: ${result.conflicts.length}; applied: ${result.applied}`);
      for (const change of result.changes) console.log(`  ${change.from} -> ${change.to}`);
      for (const conflict of result.conflicts) console.log(`  CONFLICT ${conflict}`);
    }
    if (result.status === 'conflict') process.exitCode = 1;
  } catch (error) {
    console.error(`Ledger compatibility error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
