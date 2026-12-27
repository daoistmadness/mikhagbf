import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { applyLedgerRename, listMigrationDirectories, planLedgerRename } from '../scripts/d1-migration-ledger-compat';

const repoMigrationsDir = join(import.meta.dir, '../migrations');

function createTempDir() {
  return mkdtempSync(join(tmpdir(), 'gbf-ledger-compat-'));
}

function createLegacyLedger(path: string, rows: Array<[string, string, string]>) {
  const db = new Database(path);
  db.run(`CREATE TABLE d1_migrations (id TEXT PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)`);
  const insert = db.prepare('INSERT INTO d1_migrations (id, name, applied_at) VALUES (?, ?, ?)');
  for (const row of rows) insert.run(...row);
  db.close();
}

function ledgerRows(path: string) {
  const db = new Database(path, { readonly: true });
  try {
    return db.query('SELECT id, name, applied_at FROM d1_migrations ORDER BY id ASC').all();
  } finally {
    db.close();
  }
}

describe('D1 migration ledger directory-layout compatibility', () => {
  test('maps every committed flat filename to its timestamped directory without losing metadata', () => {
    const dir = createTempDir();
    const dbPath = join(dir, 'legacy.sqlite');
    try {
      const entries = listMigrationDirectories(repoMigrationsDir);
      expect(entries.length).toBeGreaterThanOrEqual(13);
      const rows = entries.map((entry, index) => [
        String(index + 1).padStart(5, '0'),
        entry.legacyFile,
        `2026-08-${String(index + 1).padStart(2, '0')} 00:00:00`
      ] as [string, string, string]);
      createLegacyLedger(dbPath, rows);

      const dryRun = applyLedgerRename(dbPath, repoMigrationsDir, { apply: false });
      expect(dryRun.status).toBe('planned');
      expect(dryRun.applied).toBe(false);
      expect(dryRun.changes).toHaveLength(entries.length);
      expect(ledgerRows(dbPath)).toEqual(rows.map(([id, name, applied_at]) => ({ id, name, applied_at })));

      const applied = applyLedgerRename(dbPath, repoMigrationsDir, { apply: true });
      expect(applied.status).toBe('planned');
      expect(applied.applied).toBe(true);
      expect(applied.appliedCount).toBe(entries.length);
      const after = ledgerRows(dbPath) as Array<{ id: string; name: string; applied_at: string }>;
      expect(after.map((row) => row.name)).toEqual(entries.map((entry) => entry.directory));
      expect(after.map((row) => row.id)).toEqual(rows.map(([id]) => id));
      expect(after.map((row) => row.applied_at)).toEqual(rows.map(([, , appliedAt]) => appliedAt));

      const secondRun = applyLedgerRename(dbPath, repoMigrationsDir, { apply: true });
      expect(secondRun).toMatchObject({ status: 'noop', applied: false, appliedCount: 0 });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('rejects unmatched, alias-unknown, or duplicate ledger targets before mutating the database', () => {
    const dir = createTempDir();
    const dbPath = join(dir, 'conflict.sqlite');
    const duplicatePath = join(dir, 'duplicate.sqlite');
    const aliasPath = join(dir, 'alias.sqlite');
    const unknownAliasPath = join(dir, 'unknown-alias.sqlite');
    try {
      createLegacyLedger(dbPath, [
        ['00001', '0000_initial_schema.sql', '2026-08-01 00:00:00'],
        ['00002', '9999_unknown_migration.sql', '2026-08-02 00:00:00']
      ]);
      const plan = planLedgerRename(dbPath, repoMigrationsDir);
      expect(plan.status).toBe('conflict');
      expect(plan.conflicts).toEqual(['9999_unknown_migration.sql']);
      expect(() => applyLedgerRename(dbPath, repoMigrationsDir, { apply: true })).toThrow(/unmatched rows/);
      expect(ledgerRows(dbPath)).toHaveLength(2);
      expect((ledgerRows(dbPath)[0] as { name: string }).name).toBe('0000_initial_schema.sql');

      createLegacyLedger(duplicatePath, [
        ['00001', '0000_initial_schema.sql', '2026-08-01 00:00:00'],
        ['00002', '20260531172359_initial_schema/migration.sql', '2026-08-02 00:00:00']
      ]);
      const duplicatePlan = planLedgerRename(duplicatePath, repoMigrationsDir);
      expect(duplicatePlan.status).toBe('conflict');
      expect(duplicatePlan.conflicts).toEqual(['duplicate ledger target: 20260531172359_initial_schema']);
      expect(() => applyLedgerRename(duplicatePath, repoMigrationsDir, { apply: true })).toThrow(/unmatched rows/);
      expect(ledgerRows(duplicatePath)).toHaveLength(2);

      createLegacyLedger(aliasPath, [['00001', '20260531172359_initial_schema/migration.sql', '2026-08-01 00:00:00']]);
      expect(planLedgerRename(aliasPath, repoMigrationsDir)).toMatchObject({
        status: 'planned',
        changes: [{ from: '20260531172359_initial_schema/migration.sql', to: '20260531172359_initial_schema' }]
      });

      createLegacyLedger(unknownAliasPath, [['00001', 'unknown_dir/migration.sql', '2026-08-01 00:00:00']]);
      expect(planLedgerRename(unknownAliasPath, repoMigrationsDir)).toMatchObject({
        status: 'conflict',
        conflicts: ['unknown_dir/migration.sql']
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('returns absent for a database without the ledger and rejects unknown table shapes', () => {
    const dir = createTempDir();
    const absentPath = join(dir, 'empty.sqlite');
    const missingPath = join(dir, 'missing.sqlite');
    const badPath = join(dir, 'bad.sqlite');
    try {
      expect(() => applyLedgerRename(missingPath, repoMigrationsDir, { apply: true })).toThrow(/does not exist/);
      expect(existsSync(missingPath)).toBe(false);

      const empty = new Database(absentPath);
      empty.run('CREATE TABLE unrelated (id INTEGER PRIMARY KEY)');
      empty.close();
      expect(planLedgerRename(absentPath, repoMigrationsDir)).toMatchObject({ status: 'absent', changes: [] });

      const bad = new Database(badPath);
      bad.run('CREATE TABLE d1_migrations (id TEXT PRIMARY KEY, name TEXT NOT NULL)');
      bad.close();
      expect(() => planLedgerRename(badPath, repoMigrationsDir)).toThrow(/missing applied_at/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('dry-run uses a consistent WAL snapshot without changing source database bytes', () => {
    const dir = createTempDir();
    const dbPath = join(dir, 'wal.sqlite');
    try {
      createLegacyLedger(dbPath, [['00001', '0000_initial_schema.sql', '2026-08-01 00:00:00']]);
      const wal = new Database(dbPath);
      wal.run('PRAGMA journal_mode = WAL');
      wal.run('PRAGMA wal_autocheckpoint = 0');
      wal.run('UPDATE d1_migrations SET name = ? WHERE id = ?', ['20260531172359_initial_schema', '00001']);

      const before = readFileSync(dbPath);
      const plan = planLedgerRename(dbPath, repoMigrationsDir);
      expect(plan.status).toBe('noop');
      expect(readFileSync(dbPath)).toEqual(before);
      expect(existsSync(`${dbPath}-wal`)).toBe(true);
      expect(existsSync(`${dbPath}-shm`)).toBe(true);
      expect(wal.query<{ name: string }, [string]>('SELECT name FROM d1_migrations WHERE id = ?').get('00001')?.name)
        .toBe('20260531172359_initial_schema');
      wal.close();

      expect(planLedgerRename(dbPath, repoMigrationsDir)).toMatchObject({ status: 'noop', changes: [] });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('apply refuses an active rollback-journal transaction before changing the ledger', () => {
    const dir = createTempDir();
    const dbPath = join(dir, 'active-rollback.sqlite');
    try {
      const rows: Array<[string, string, string]> = [['00001', '0000_initial_schema.sql', '2026-08-01 00:00:00']];
      createLegacyLedger(dbPath, rows);
      const active = new Database(dbPath);
      active.exec('BEGIN');
      active.query('SELECT * FROM d1_migrations').all();

      expect(() => applyLedgerRename(dbPath, repoMigrationsDir, { apply: true }))
        .toThrow(/active SQLite database/);
      expect(active.query('SELECT id, name, applied_at FROM d1_migrations').all()).toEqual(
        rows.map(([id, name, applied_at]) => ({ id, name, applied_at }))
      );
      active.exec('ROLLBACK');
      active.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('apply refuses databases with live WAL or SHM sidecars without modifying the ledger', () => {
    const dir = createTempDir();
    const walDbPath = join(dir, 'active-wal.sqlite');
    const shmDbPath = join(dir, 'active-shm.sqlite');
    try {
      const originalRows: Array<[string, string, string]> = [['00001', '0000_initial_schema.sql', '2026-08-01 00:00:00']];
      createLegacyLedger(walDbPath, originalRows);
      createLegacyLedger(shmDbPath, originalRows);
      writeFileSync(`${walDbPath}-wal`, 'active wal');
      writeFileSync(`${shmDbPath}-shm`, 'active shm');

      expect(() => applyLedgerRename(walDbPath, repoMigrationsDir, { apply: true })).toThrow(/WAL\/SHM/);
      expect(() => applyLedgerRename(shmDbPath, repoMigrationsDir, { apply: true })).toThrow(/WAL\/SHM/);
      expect(ledgerRows(walDbPath)).toEqual([{ id: '00001', name: '0000_initial_schema.sql', applied_at: '2026-08-01 00:00:00' }]);
      expect(ledgerRows(shmDbPath)).toEqual([{ id: '00001', name: '0000_initial_schema.sql', applied_at: '2026-08-01 00:00:00' }]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('apply rolls back every rename when an update fails mid-transaction', () => {
    const dir = createTempDir();
    const dbPath = join(dir, 'rollback.sqlite');
    try {
      const rows: Array<[string, string, string]> = [
        ['00001', '0000_initial_schema.sql', '2026-08-01 00:00:00'],
        ['00002', '0001_lean_leader.sql', '2026-08-02 00:00:00']
      ];
      createLegacyLedger(dbPath, rows);
      const sqlite = new Database(dbPath);
      sqlite.run(`CREATE TRIGGER fail_second_ledger_rename BEFORE UPDATE OF name ON d1_migrations WHEN OLD.name = '0001_lean_leader.sql' BEGIN SELECT RAISE(ABORT, 'synthetic ledger update failure'); END`);
      sqlite.close();

      let failure: Error | undefined;
      try {
        applyLedgerRename(dbPath, repoMigrationsDir, { apply: true });
      } catch (error) {
        failure = error as Error;
      }
      expect(failure?.message).toContain('synthetic ledger update failure');
      expect(ledgerRows(dbPath)).toEqual(rows.map(([id, name, applied_at]) => ({ id, name, applied_at })));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('supports a small fixture directory without requiring repository-specific names', () => {
    const dir = createTempDir();
    const dbPath = join(dir, 'fixture.sqlite');
    const migrationsDir = join(dir, 'migrations');
    try {
      mkdirSync(join(migrationsDir, '20260101000000_create_widgets'), { recursive: true });
      writeFileSync(join(migrationsDir, '20260101000000_create_widgets', 'migration.sql'), 'CREATE TABLE widgets (id INTEGER PRIMARY KEY);');
      createLegacyLedger(dbPath, [['00001', '0000_create_widgets.sql', '2026-01-01 00:00:00']]);
      const result = applyLedgerRename(dbPath, migrationsDir, { apply: true });
      expect(result).toMatchObject({ status: 'planned', applied: true, appliedCount: 1 });
      expect((ledgerRows(dbPath)[0] as { name: string }).name).toBe('20260101000000_create_widgets');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
