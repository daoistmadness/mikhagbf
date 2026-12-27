import { Database } from 'bun:sqlite';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { listMigrationDirectories } from './d1-migration-ledger-compat';

export type Migration0009PreflightStatus =
  | 'fresh-database'
  | 'already-applied'
  | 'pending-without-affected-data'
  | 'pending-with-affected-data'
  | 'unknown-or-inconsistent';

export interface Migration0009PreflightResult {
  status: Migration0009PreflightStatus;
  weaponReferences: number | null;
  summonReferences: number | null;
  reason: string;
}

const LEDGER_TABLE = 'd1_migrations';
const MIGRATION_0009_INDEX = 9;
const BASELINE_INDEX = MIGRATION_0009_INDEX - 1;

function unknown(reason: string): Migration0009PreflightResult {
  return {
    status: 'unknown-or-inconsistent',
    weaponReferences: null,
    summonReferences: null,
    reason
  };
}

function tableNames(db: Database): Set<string> {
  const rows = db.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as Array<{ name: string }>;
  return new Set(rows.map((row) => row.name));
}

function tableColumns(db: Database, table: string): Set<string> {
  const rows = db.query(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
  return new Set(rows.map((row) => row.name));
}

function hasForeignKey(db: Database, table: string, from: string, target: string): boolean {
  const rows = db.query(`PRAGMA foreign_key_list("${table}")`).all() as Array<{
    table: string;
    from: string;
    to: string;
    on_delete: string;
  }>;
  return rows.some((row) =>
    row.table === target && row.from === from && row.to === 'id' && row.on_delete.toUpperCase() === 'SET NULL'
  );
}

function hasUniqueIndex(db: Database, table: string, indexName: string, columns: string[]): boolean {
  const indexes = db.query(`PRAGMA index_list("${table}")`).all() as Array<{ name: string; unique: number }>;
  const index = indexes.find((candidate) => candidate.name === indexName && candidate.unique === 1);
  if (!index) return false;
  const indexColumns = db.query(`PRAGMA index_info("${indexName}")`).all() as Array<{ name: string }>;
  return indexColumns.map((column) => column.name).join(',') === columns.join(',');
}

function hasCheckConstraint(db: Database, table: string, constraintName: string): boolean {
  const row = db.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) as { sql: string } | undefined;
  return typeof row?.sql === 'string' && row.sql.includes(`CONSTRAINT "${constraintName}" CHECK`);
}

function validateReferenceSchema(db: Database, applied: boolean): string | null {
  const requiredTables = ['grid_weapons', 'grid_summons', 'grids', 'weapon_copies', 'summon_copies'];
  const existingTables = tableNames(db);
  const missingTables = requiredTables.filter((table) => !existingTables.has(table));
  if (missingTables.length > 0) return 'required grid or copy tables are missing';

  const requiredColumns: Record<string, string[]> = {
    grid_weapons: ['grid_id', 'weapon_copy_id'],
    grid_summons: ['grid_id', 'summon_copy_id'],
    grids: ['id', 'user_id'],
    weapon_copies: ['id', 'user_id', 'weapon_id', 'stars'],
    summon_copies: ['id', 'user_id', 'summon_id', 'stars']
  };
  for (const [table, columns] of Object.entries(requiredColumns)) {
    const present = tableColumns(db, table);
    if (columns.some((column) => !present.has(column))) return `required columns are missing from ${table}`;
  }

  if (!hasForeignKey(db, 'grid_weapons', 'weapon_copy_id', 'weapon_copies')) {
    return 'grid_weapons.weapon_copy_id foreign key does not match the expected schema';
  }
  if (!hasForeignKey(db, 'grid_summons', 'summon_copy_id', 'summon_copies')) {
    return 'grid_summons.summon_copy_id foreign key does not match the expected schema';
  }

  const violations = db.query('PRAGMA foreign_key_check').all();
  if (violations.length > 0) return 'foreign-key check reports inconsistent rows';

  const migrationIndexes = [
    ['weapon_copies', 'weapon_copies_user_id_weapon_id_stars_unique', ['user_id', 'weapon_id', 'stars']],
    ['summon_copies', 'summon_copies_user_id_summon_id_stars_unique', ['user_id', 'summon_id', 'stars']]
  ] as const;
  const migrationChecks = [
    ['weapon_copies', 'weapon_copies_plus_marks_min'],
    ['weapon_copies', 'weapon_copies_skill_level_min'],
    ['summon_copies', 'summon_copies_plus_marks_min']
  ] as const;

  if (applied) {
    for (const [table, indexName, columns] of migrationIndexes) {
      if (!hasUniqueIndex(db, table, indexName, [...columns])) return `migration 0009 index is missing from ${table}`;
    }
    for (const [table, constraintName] of migrationChecks) {
      if (!hasCheckConstraint(db, table, constraintName)) return `migration 0009 check is missing from ${table}`;
    }
  } else {
    for (const [table, constraintName] of migrationChecks) {
      if (hasCheckConstraint(db, table, constraintName)) return `migration 0009 check already exists on ${table}`;
    }
  }

  return null;
}

function migrationIndex(name: string, migrations: ReturnType<typeof listMigrationDirectories>): number | null {
  const normalized = name.endsWith('/migration.sql') ? name.slice(0, -'/migration.sql'.length) : name;
  const index = migrations.findIndex((migration) =>
    migration.directory === normalized || migration.legacyFile === name
  );
  return index >= 0 ? index : null;
}

function countReferences(db: Database, table: 'grid_weapons' | 'grid_summons', column: 'weapon_copy_id' | 'summon_copy_id'): number {
  const row = db.query(`SELECT COUNT(*) AS count FROM "${table}" WHERE "${column}" IS NOT NULL`).get() as { count: number };
  return row.count;
}

function inspectMigration0009Snapshot(db: Database, migrationsDir: string): Migration0009PreflightResult {
  try {
    const tables = tableNames(db);
    if (!tables.has(LEDGER_TABLE)) {
      if (tables.size === 0) {
        return {
          status: 'fresh-database',
          weaponReferences: 0,
          summonReferences: 0,
          reason: 'no application tables or migration ledger exist'
        };
      }
      return unknown('application tables exist without a migration ledger');
    }

    const ledgerColumns = tableColumns(db, LEDGER_TABLE);
    if (!['id', 'name', 'applied_at'].every((column) => ledgerColumns.has(column))) {
      return unknown('migration ledger has an unsupported shape');
    }

    const migrations = listMigrationDirectories(migrationsDir);
    if (migrations.length <= MIGRATION_0009_INDEX) return unknown('current migration inventory does not include migration 0009');
    const ledgerRows = db.query(`SELECT name FROM "${LEDGER_TABLE}" ORDER BY id ASC`).all() as Array<{ name: string | null }>;
    const applicationTables = [...tables].filter((table) => table !== LEDGER_TABLE);
    if (ledgerRows.length === 0 && applicationTables.length === 0) {
      return {
        status: 'fresh-database',
        weaponReferences: 0,
        summonReferences: 0,
        reason: 'migration ledger is initialized but no application migrations or tables exist'
      };
    }
    const appliedIndexes = ledgerRows.map((row) => row.name === null ? null : migrationIndex(row.name, migrations));
    if (appliedIndexes.some((index) => index === null)) return unknown('migration ledger contains an unrecognized migration name');
    if (appliedIndexes.some((index, position) => index !== position)) {
      return unknown('migration ledger is not a complete, ordered prefix of the current migration inventory');
    }

    const lastApplied = appliedIndexes.length - 1;
    if (lastApplied < BASELINE_INDEX) return unknown('migration 0009 is not the next migration in the ledger');
    const isApplied = lastApplied >= MIGRATION_0009_INDEX;
    const schemaProblem = validateReferenceSchema(db, isApplied);
    if (schemaProblem) return unknown(schemaProblem);

    const weaponReferences = countReferences(db, 'grid_weapons', 'weapon_copy_id');
    const summonReferences = countReferences(db, 'grid_summons', 'summon_copy_id');
    if (isApplied) {
      return {
        status: 'already-applied',
        weaponReferences,
        summonReferences,
        reason: 'migration 0009 is ledgered and its schema effects are present; previously cleared references cannot be inferred from current rows'
      };
    }
    if (weaponReferences > 0 || summonReferences > 0) {
      return {
        status: 'pending-with-affected-data',
        weaponReferences,
        summonReferences,
        reason: 'migration 0009 is pending and would clear these existing grid-copy references'
      };
    }
    return {
      status: 'pending-without-affected-data',
      weaponReferences,
      summonReferences,
      reason: 'migration 0009 is pending and no grid-copy references are present'
    };
  } catch {
    return unknown('database schema or migration state could not be inspected safely');
  }
}

export function inspectMigration0009(db: Database, migrationsDir: string): Migration0009PreflightResult {
  try {
    return db.transaction(() => inspectMigration0009Snapshot(db, migrationsDir))();
  } catch {
    return unknown('database schema or migration state could not be inspected safely');
  }
}

export function inspectMigration0009Path(dbPath: string, migrationsDir: string): Migration0009PreflightResult {
  if (!existsSync(dbPath)) return unknown('database file does not exist');
  try {
    const db = new Database(dbPath, { readonly: true, create: false });
    try {
      return inspectMigration0009(db, migrationsDir);
    } finally {
      db.close();
    }
  } catch {
    return unknown('database cannot be opened read-only');
  }
}

function parseArgs(args: string[]): { dbPath: string; migrationsDir: string; json: boolean } {
  let dbPath: string | undefined;
  let migrationsDir = 'migrations';
  let json = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--db') dbPath = args[++index];
    else if (arg === '--migrations-dir') migrationsDir = args[++index] ?? migrationsDir;
    else if (arg === '--json') json = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!dbPath) throw new Error('Usage: bun scripts/preflight-migration-0009.ts --db <local-sqlite-path> [--migrations-dir migrations] [--json]');
  return { dbPath, migrationsDir, json };
}

if (import.meta.main) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const result = inspectMigration0009Path(resolve(args.dbPath), resolve(args.migrationsDir));
    console.log(args.json ? JSON.stringify(result, null, 2) : [
      `Migration 0009 preflight: ${result.status}`,
      `Weapon-copy references: ${result.weaponReferences ?? 'unknown'}`,
      `Summon-copy references: ${result.summonReferences ?? 'unknown'}`,
      result.reason
    ].join('\n'));
    if (result.status === 'pending-with-affected-data' || result.status === 'unknown-or-inconsistent') process.exitCode = 2;
  } catch (error) {
    console.error(`Migration 0009 preflight error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  }
}
