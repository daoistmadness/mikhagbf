import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';

const createCanonicalLedger = (db: Database) => {
  db.run(`
    CREATE TABLE d1_migrations(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
    )
  `);
};

describe('D1 migration ledger compatibility contract', () => {
  test('rejects a Wrangler name-only record on the staging-shaped ledger', () => {
    const db = new Database(':memory:');
    db.run(`
      CREATE TABLE d1_migrations(
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      )
    `);
    db.run("INSERT INTO d1_migrations VALUES ('00009', '0008_setup_guides.sql', '2026-08-09 17:29:13')");

    expect(() => db.run("INSERT INTO d1_migrations (name) VALUES ('0009_probe.sql')")).toThrow(/applied_at/);
    expect(db.query('SELECT COUNT(*) AS count FROM d1_migrations').get()).toEqual({ count: 1 });
    db.close();
  });

  test('supports both observed write contracts after canonical repair', () => {
    const db = new Database(':memory:');
    createCanonicalLedger(db);

    // Wrangler 4.110.0 supplies only name and relies on SQLite defaults.
    db.run("INSERT INTO d1_migrations (name) VALUES ('0000_initial_schema.sql')");

    // Alchemy 2.0.0-beta.70 supplies id, name, and applied_at explicitly.
    db.run("INSERT INTO d1_migrations (id, name, applied_at) VALUES ('00002', '0001_users.sql', datetime('now'))");

    expect(db.query('SELECT id, name, applied_at FROM d1_migrations ORDER BY id').all()).toHaveLength(2);
    expect(db.query("SELECT id FROM d1_migrations WHERE name = '0000_initial_schema.sql'").get()).toEqual({ id: 1 });
    expect(db.query("SELECT id FROM d1_migrations WHERE name = '0001_users.sql'").get()).toEqual({ id: 2 });
    expect(db.query('SELECT COUNT(*) AS count FROM d1_migrations WHERE applied_at IS NULL').get()).toEqual({ count: 0 });
    db.close();
  });

  test('preserves a staging-shaped history and continues through two future migrations', () => {
    const db = new Database(':memory:');
    db.run(`
      CREATE TABLE d1_migrations(
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      )
    `);
    for (let index = 0; index <= 8; index += 1) {
      const id = String(index + 1).padStart(5, '0');
      db.run('INSERT INTO d1_migrations VALUES (?, ?, ?)', [id, `${String(index).padStart(4, '0')}_probe.sql`, '2026-08-09 17:29:13']);
    }

    db.run(`
      CREATE TABLE d1_migrations_repaired(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
      )
    `);
    db.run(`
      INSERT INTO d1_migrations_repaired (id, name, applied_at)
      SELECT CAST(id AS INTEGER), name, applied_at
      FROM d1_migrations
      ORDER BY CAST(id AS INTEGER)
    `);
    db.run('DROP TABLE d1_migrations');
    db.run('ALTER TABLE d1_migrations_repaired RENAME TO d1_migrations');

    db.run("INSERT INTO d1_migrations (name) VALUES ('0009_probe.sql')");
    db.run("INSERT INTO d1_migrations (id, name, applied_at) VALUES ('00011', '0010_probe.sql', datetime('now'))");

    expect(db.query('SELECT id, name FROM d1_migrations ORDER BY id').all()).toHaveLength(11);
    expect(db.query("SELECT id, name FROM d1_migrations WHERE name IN ('0008_probe.sql', '0009_probe.sql', '0010_probe.sql') ORDER BY id").all()).toEqual([
      { id: 9, name: '0008_probe.sql' },
      { id: 10, name: '0009_probe.sql' },
      { id: 11, name: '0010_probe.sql' }
    ]);
    db.close();
  });
});
