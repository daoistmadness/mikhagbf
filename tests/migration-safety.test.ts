import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const migrationsDir = join(import.meta.dir, '../migrations');
const metadataDir = join(migrationsDir, 'meta');

function committedMigrations() {
  return readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort();
}

function applyMigration(db: Database, file: string) {
  for (const statement of readFileSync(join(migrationsDir, file), 'utf8').split('--> statement-breakpoint')) {
    if (statement.trim()) db.run(statement);
  }
}

describe('migration safety', () => {
  test('replays every committed migration and creates the authoritative tables', () => {
    const db = new Database(':memory:');
    db.run('PRAGMA foreign_keys = ON');
    const migrations = committedMigrations();

    for (const file of migrations) {
      applyMigration(db, file);
    }

    const tableNames = (db.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((row) => row.name);
    for (const table of ['users', 'sessions', 'characters', 'weapons', 'summons', 'grids', 'teams', 'setup_guides']) {
      expect(tableNames).toContain(table);
    }
    expect(db.query("SELECT name, dflt_value FROM pragma_table_info('users') WHERE name = 'role'").all()).toEqual([
      { name: 'role', dflt_value: "'user'" }
    ]);
    const usersTable = db.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get() as { sql: string } | undefined;
    expect(usersTable?.sql).toContain("CHECK (`role` IN ('user', 'admin'))");
    expect(migrations.at(-1)).toBe('0012_tidy_timeslip.sql');
    db.close();
  });

  test('Drizzle metadata covers every committed migration through 0012', () => {
    const journal = JSON.parse(readFileSync(join(metadataDir, '_journal.json'), 'utf8')) as {
      entries: Array<{ idx: number; tag: string; version: string; when: number; breakpoints: boolean }>;
    };
    const migrationNames = committedMigrations();

    expect(journal.entries.map((entry) => `${entry.tag}.sql`)).toEqual(migrationNames);
    expect(journal.entries.at(-1)).toEqual({
      idx: 12,
      version: '6',
      when: expect.any(Number),
      tag: '0012_tidy_timeslip',
      breakpoints: true
    });
    expect(existsSync(join(metadataDir, '0008_snapshot.json'))).toBe(true);
    expect(existsSync(join(metadataDir, '0009_snapshot.json'))).toBe(true);
    expect(existsSync(join(metadataDir, '0010_snapshot.json'))).toBe(true);
    expect(existsSync(join(metadataDir, '0011_snapshot.json'))).toBe(true);
    expect(existsSync(join(metadataDir, '0012_snapshot.json'))).toBe(true);

    const previous = JSON.parse(readFileSync(join(metadataDir, '0007_snapshot.json'), 'utf8')) as { id: string };
    const current = JSON.parse(readFileSync(join(metadataDir, '0008_snapshot.json'), 'utf8')) as {
      prevId: string;
      tables: { setup_guides: { columns: Record<string, { default?: unknown }> } };
    };
    expect(current.prevId).toBe(previous.id);
    expect(current.tables.setup_guides.columns.created_at.default).toBeUndefined();
    expect(current.tables.setup_guides.columns.updated_at.default).toBeUndefined();

    const snapshot0009 = JSON.parse(readFileSync(join(metadataDir, '0009_snapshot.json'), 'utf8')) as { prevId: string };
    expect(snapshot0009.prevId).toBe(currentId(join(metadataDir, '0008_snapshot.json')));
    const next = JSON.parse(readFileSync(join(metadataDir, '0010_snapshot.json'), 'utf8')) as { prevId: string };
    expect(next.prevId).toBe(currentId(join(metadataDir, '0009_snapshot.json')));
    const snapshot0011 = JSON.parse(readFileSync(join(metadataDir, '0011_snapshot.json'), 'utf8')) as { prevId: string };
    expect(snapshot0011.prevId).toBe(currentId(join(metadataDir, '0010_snapshot.json')));
    const snapshot0012 = JSON.parse(readFileSync(join(metadataDir, '0012_snapshot.json'), 'utf8')) as { prevId: string };
    expect(snapshot0012.prevId).toBe(currentId(join(metadataDir, '0011_snapshot.json')));
  });

  test('0010 adds only the focused grid listing index', () => {
    expect(readFileSync(join(migrationsDir, '0010_tough_lord_tyger.sql'), 'utf8')).toBe(
      'CREATE INDEX `grids_user_id_element_name_idx` ON `grids` (`user_id`,`element`,`name`);'
    );
  });

  test('0011 adds only the focused latest-grid ordering index', () => {
    expect(readFileSync(join(migrationsDir, '0011_worried_hiroim.sql'), 'utf8')).toBe(
      'CREATE INDEX `grids_user_id_element_id_idx` ON `grids` (`user_id`,`element`,`id`);'
    );
  });

  test('0012 removes the obsolete task table and reconciles the user role column', () => {
    expect(readFileSync(join(migrationsDir, '0012_tidy_timeslip.sql'), 'utf8')).toBe(
      'DROP TABLE IF EXISTS `routine_tasks`;\n--> statement-breakpoint\nALTER TABLE `users` ADD `role` text DEFAULT \'user\' NOT NULL CHECK (`role` IN (\'user\', \'admin\'));\n'
    );
  });

  test('0009 uses deferred foreign keys for D1 table rebuilds', () => {
    const sql = readFileSync(join(migrationsDir, '0009_registry_copy_constraints.sql'), 'utf8');
    expect(sql).toContain('PRAGMA defer_foreign_keys = true');
    expect(sql).not.toContain('PRAGMA foreign_keys = OFF');
  });

  test('0007 to 0008 preserves existing data and adds setup guides exactly once', () => {
    const db = new Database(':memory:');
    db.run('PRAGMA foreign_keys = ON');
    for (const file of committedMigrations().filter((file) => file <= '0007_pink_wallop.sql')) {
      applyMigration(db, file);
    }

    db.run("INSERT INTO users (id, token_hash, pin_hash) VALUES ('migration-test-user', 'token-hash', 'pin-hash')");
    expect(db.query('SELECT COUNT(*) AS count FROM users').get()).toEqual({ count: 1 });

    applyMigration(db, '0008_setup_guides.sql');
    applyMigration(db, '0008_setup_guides.sql');

    expect(db.query('SELECT COUNT(*) AS count FROM users').get()).toEqual({ count: 1 });
    expect(db.query("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'setup_guides'").get()).toEqual({ count: 1 });
    expect(db.query("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'index' AND name = 'setup_guides_slug_unique'").get()).toEqual({ count: 1 });
    expect(db.query("SELECT name, dflt_value FROM pragma_table_info('setup_guides') WHERE name IN ('created_at', 'updated_at') ORDER BY name").all()).toEqual([
      { name: 'created_at', dflt_value: null },
      { name: 'updated_at', dflt_value: null }
    ]);
    expect(db.query('PRAGMA foreign_key_check').all()).toEqual([]);
    db.close();
  });
});

function currentId(path: string) {
  return (JSON.parse(readFileSync(path, 'utf8')) as { id: string }).id;
}
