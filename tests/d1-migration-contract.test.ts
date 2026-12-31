import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  HISTORICAL_MIGRATION_COUNT,
  inspectSqliteLocalMigrationLedger,
  inspectSqliteMigrationLedger,
  materializeLegacyProjection,
  MIGRATION_IDENTITIES,
  readLegacyProjectionSources,
  verifyLegacyProjection,
} from '../scripts/d1-migration-contract';
import {
  assertProductionTargetConfig,
  parseMigrationCommandArgs,
  parseWranglerJsonRows,
} from '../scripts/run-d1-migrations';

const migrationsRoot = join(import.meta.dir, '../migrations');

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'gbf-migration-contract-'));
}

function copyMigrationSqlFiles(destination: string): void {
  for (const identity of MIGRATION_IDENTITIES) {
    const targetDir = join(destination, identity.directory);
    mkdirSync(targetDir, { recursive: true });
    cpSync(
      join(migrationsRoot, identity.directory, 'migration.sql'),
      join(targetDir, 'migration.sql'),
    );
  }
}

function createLedger(count: number, addReferenceTables = false, firstId = 1): Database {
  const db = new Database(':memory:');
  db.exec(`CREATE TABLE d1_migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
  )`);
  if (addReferenceTables) {
    db.exec('CREATE TABLE grid_weapons (weapon_copy_id INTEGER)');
    db.exec('CREATE TABLE grid_summons (summon_copy_id INTEGER)');
  }
  const insert = db.prepare('INSERT INTO d1_migrations (id, name) VALUES (?, ?)');
  for (const [index, identity] of MIGRATION_IDENTITIES.slice(0, count).entries())
    insert.run(firstId + index, identity.legacyFile);
  return db;
}

describe('legacy D1 migration identity contract', () => {
  test('checked-in runner projection is an exact copy of canonical Drizzle SQL', () => {
    const projected = verifyLegacyProjection(
      migrationsRoot,
      join(import.meta.dir, '../d1-migrations'),
    );
    expect(projected.map((item) => item.legacyFile)).toEqual(
      MIGRATION_IDENTITIES.map((item) => item.legacyFile),
    );
  });

  test('Alchemy verifies the projection before declaring migration-capable resources', () => {
    const stack = readFileSync(join(import.meta.dir, '../alchemy.run.ts'), 'utf8');
    const guard = stack.indexOf('verifyLegacyProjection(');
    const firstDatabase = stack.indexOf('const ProductionDatabase = Cloudflare.D1.Database(');

    expect(guard).toBeGreaterThanOrEqual(0);
    expect(firstDatabase).toBeGreaterThan(guard);
  });

  test('projects all 14 migrations while preserving the 13 historical SQL identities', () => {
    const dir = tempDir();
    const sourceCopy = join(dir, 'source');
    const projection = join(dir, 'projection');
    try {
      mkdirSync(sourceCopy);
      copyMigrationSqlFiles(sourceCopy);
      const sources = readLegacyProjectionSources(sourceCopy);
      expect(sources).toHaveLength(MIGRATION_IDENTITIES.length);
      expect(sources.slice(0, HISTORICAL_MIGRATION_COUNT).map((item) => item.legacyFile)).toEqual(
        MIGRATION_IDENTITIES.slice(0, HISTORICAL_MIGRATION_COUNT).map((item) => item.legacyFile),
      );

      const projected = materializeLegacyProjection(sourceCopy, projection);
      expect(projected.map((item) => item.legacyFile)).toEqual(
        MIGRATION_IDENTITIES.map((item) => item.legacyFile),
      );
      for (const item of projected) {
        expect(readFileSync(join(projection, item.legacyFile))).toEqual(
          readFileSync(join(sourceCopy, item.directory, 'migration.sql')),
        );
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('rejects duplicate mappings and modified checked-in projection bytes', () => {
    const duplicate = [...MIGRATION_IDENTITIES];
    duplicate[1] = { ...duplicate[0], legacyFile: '0001_duplicate_identity.sql' };
    expect(() => readLegacyProjectionSources(migrationsRoot, duplicate)).toThrow(
      /Duplicate migration identity/,
    );

    const dir = tempDir();
    const sourceCopy = join(dir, 'source');
    const projection = join(dir, 'projection');
    try {
      mkdirSync(sourceCopy);
      copyMigrationSqlFiles(sourceCopy);
      materializeLegacyProjection(sourceCopy, projection);
      writeFileSync(join(projection, MIGRATION_IDENTITIES[0].legacyFile), 'SELECT 1;\n');
      expect(() => verifyLegacyProjection(sourceCopy, projection)).toThrow(
        /projection bytes differ/,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('rejects missing, changed, or unexpected SQL inventory before projection', () => {
    const dir = tempDir();
    const missing = join(dir, 'missing');
    const changed = join(dir, 'changed');
    const unexpected = join(dir, 'unexpected');
    try {
      for (const target of [missing, changed, unexpected]) {
        mkdirSync(target);
        copyMigrationSqlFiles(target);
      }
      rmSync(join(missing, MIGRATION_IDENTITIES[0].directory, 'migration.sql'));
      expect(() => readLegacyProjectionSources(missing)).toThrow(/inventory differs/);

      writeFileSync(
        join(changed, MIGRATION_IDENTITIES[0].directory, 'migration.sql'),
        'SELECT 1;\n',
      );
      expect(() => readLegacyProjectionSources(changed)).toThrow(
        /Historical migration SQL changed/,
      );

      writeFileSync(join(unexpected, '0013_unreviewed.sql'), 'SELECT 1;\n');
      expect(() => readLegacyProjectionSources(unexpected)).toThrow(/inventory differs/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('production preflight accepts the historical ledger and reports only 0013 pending', () => {
    const db = createLedger(13);
    try {
      expect(inspectSqliteMigrationLedger(db)).toMatchObject({
        status: 'ready',
        migration0009: 'applied',
        appliedMigrations: 13,
        pendingMigrations: ['0013_registry_sync_publishing.sql'],
        reasons: [],
      });
    } finally {
      db.close();
    }
  });

  test('production preflight accepts historical names with an AUTOINCREMENT offset and reports 0013 pending', () => {
    const db = createLedger(13, false, 14);
    try {
      expect(inspectSqliteMigrationLedger(db)).toMatchObject({
        status: 'ready',
        migration0009: 'applied',
        appliedMigrations: 13,
        pendingMigrations: ['0013_registry_sync_publishing.sql'],
        reasons: [],
      });
    } finally {
      db.close();
    }
  });

  test('blocks an empty ledger instead of treating all historical migrations as pending', () => {
    const db = createLedger(0);
    try {
      const result = inspectSqliteMigrationLedger(db);
      expect(result.status).toBe('blocked');
      expect(result.migration0009).toBe('unknown');
      expect(result.reasons.join(' ')).toMatch(/empty/);
    } finally {
      db.close();
    }
  });

  test('blocks pending migration 0009 when synthetic grid references exist', () => {
    const db = createLedger(9, true);
    try {
      db.exec('INSERT INTO grid_weapons (weapon_copy_id) VALUES (41), (42)');
      db.exec('INSERT INTO grid_summons (summon_copy_id) VALUES (9)');
      const result = inspectSqliteMigrationLedger(db);
      expect(result).toMatchObject({
        status: 'blocked',
        migration0009: 'pending-with-references',
        appliedMigrations: 9,
        weaponReferences: 2,
        summonReferences: 1,
      });
      expect(result.reasons.join(' ')).toMatch(/historical migration identities|migration 0009/i);
    } finally {
      db.close();
    }
  });

  test('local preflight permits a genuinely fresh database and safe post-0009 updates only', () => {
    const fresh = new Database(':memory:');
    const afterNine = createLedger(9, true);
    const afterTen = createLedger(10);
    try {
      expect(inspectSqliteLocalMigrationLedger(fresh)).toMatchObject({
        status: 'ready',
        state: 'fresh',
        migration0009: 'pending-without-references',
        appliedMigrations: 0,
        pendingMigrations: MIGRATION_IDENTITIES.map((item) => item.legacyFile),
      });
      expect(inspectSqliteLocalMigrationLedger(afterNine)).toMatchObject({
        status: 'ready',
        state: 'existing',
        migration0009: 'pending-without-references',
        pendingMigrations: MIGRATION_IDENTITIES.slice(9).map((item) => item.legacyFile),
      });
      expect(inspectSqliteLocalMigrationLedger(afterTen)).toMatchObject({
        status: 'ready',
        state: 'existing',
        migration0009: 'applied',
        pendingMigrations: MIGRATION_IDENTITIES.slice(10).map((item) => item.legacyFile),
      });
    } finally {
      fresh.close();
      afterNine.close();
      afterTen.close();
    }
  });

  test('local preflight blocks partially initialized or non-Wrangler ledgers', () => {
    const partial = createLedger(8);
    const alchemy = new Database(':memory:');
    try {
      expect(inspectSqliteLocalMigrationLedger(partial)).toMatchObject({
        status: 'blocked',
        state: 'unknown',
        migration0009: 'unknown',
      });
      alchemy.exec(
        'CREATE TABLE d1_migrations (id TEXT PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)',
      );
      alchemy.run('INSERT INTO d1_migrations VALUES (?, ?, ?)', [
        '00001',
        MIGRATION_IDENTITIES[0].legacyFile,
        '2026-01-01',
      ]);
      expect(inspectSqliteLocalMigrationLedger(alchemy).status).toBe('blocked');
    } finally {
      partial.close();
      alchemy.close();
    }
  });

  test('blocks historical replay even when a pending 0009 has no affected references', () => {
    const db = createLedger(9, true);
    try {
      const result = inspectSqliteMigrationLedger(db);
      expect(result.status).toBe('blocked');
      expect(result.migration0009).toBe('pending-without-references');
      expect(result.weaponReferences).toBe(0);
      expect(result.summonReferences).toBe(0);
    } finally {
      db.close();
    }
  });

  test('blocks unknown names, reordered history, and Alchemy-shaped ledgers', () => {
    const unknown = createLedger(13);
    const alchemy = new Database(':memory:');
    try {
      unknown.run("UPDATE d1_migrations SET name = '0009_unrecognized.sql' WHERE id = 10");
      expect(inspectSqliteMigrationLedger(unknown).status).toBe('blocked');

      const reordered = createLedger(13);
      try {
        reordered.run("UPDATE d1_migrations SET name = 'temporary_name.sql' WHERE id = 1");
        reordered.run('UPDATE d1_migrations SET name = ? WHERE id = 2', [
          MIGRATION_IDENTITIES[0].legacyFile,
        ]);
        reordered.run('UPDATE d1_migrations SET name = ? WHERE id = 1', [
          MIGRATION_IDENTITIES[1].legacyFile,
        ]);
        expect(inspectSqliteMigrationLedger(reordered).status).toBe('blocked');
      } finally {
        reordered.close();
      }

      alchemy.exec(
        'CREATE TABLE d1_migrations (id TEXT PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)',
      );
      alchemy.run('INSERT INTO d1_migrations VALUES (?, ?, ?)', [
        '00001',
        MIGRATION_IDENTITIES[0].legacyFile,
        '2026-01-01',
      ]);
      expect(inspectSqliteMigrationLedger(alchemy).status).toBe('blocked');
    } finally {
      unknown.close();
      alchemy.close();
    }
  });

  test('allows only a single newly manifested migration after the current identities', () => {
    const future = {
      legacyFile: '0014_future_probe.sql',
      directory: '20261228000000_future_probe',
      sha256: 'a'.repeat(64),
    } as const;
    const identities = [...MIGRATION_IDENTITIES, future];
    const db = createLedger(14);
    try {
      expect(inspectSqliteMigrationLedger(db, identities)).toMatchObject({
        status: 'ready',
        migration0009: 'applied',
        pendingMigrations: ['0014_future_probe.sql'],
        appliedMigrations: 14,
        reasons: [],
      });
      const twoPending = [
        ...identities,
        {
          legacyFile: '0015_future_probe_two.sql',
          directory: '20261228000001_future_probe_two',
          sha256: 'b'.repeat(64),
        },
      ];
      expect(inspectSqliteMigrationLedger(db, twoPending).status).toBe('blocked');
    } finally {
      db.close();
    }
  });
});

describe('production migration command arguments and target contract', () => {
  test('requires an explicit remote target and rejects conflicting modes', () => {
    expect(() => parseMigrationCommandArgs(['--remote'])).toThrow(/explicit --target-id/);
    expect(() => parseMigrationCommandArgs(['--local', '--remote'])).toThrow(
      /exactly one migration target/,
    );
    expect(
      parseMigrationCommandArgs([
        '--remote',
        '--target-id',
        '4208d1ff-4b33-43b3-a8e5-900b43ee37cf',
      ]),
    ).toMatchObject({
      mode: 'remote',
      apply: false,
    });
    expect(() =>
      parseMigrationCommandArgs([
        '--remote',
        '--target-id',
        'x',
        '--apply',
        '--persist-to',
        '/tmp/db',
      ]),
    ).toThrow(/only valid with --local/);
  });

  test('rejects target or Wrangler configuration drift', () => {
    const config = readFileSync(join(import.meta.dir, '../wrangler.toml'), 'utf8');
    expect(() => assertProductionTargetConfig(config, 'other-database')).toThrow(/does not match/);
    expect(() =>
      assertProductionTargetConfig(
        config.replace(
          'database_id = "4208d1ff-4b33-43b3-a8e5-900b43ee37cf"',
          'database_id = "other"',
        ),
        '4208d1ff-4b33-43b3-a8e5-900b43ee37cf',
      ),
    ).toThrow(/do not match/);
  });

  test('accepts only successful Wrangler JSON result sets', () => {
    expect(parseWranglerJsonRows('[{"success":true,"results":[{"ok":1}]}]')).toEqual([{ ok: 1 }]);
    expect(() => parseWranglerJsonRows('not json')).toThrow(/valid JSON/);
    expect(() => parseWranglerJsonRows('[{"success":false,"results":[]}]')).toThrow(
      /reported failure/,
    );
  });
});
