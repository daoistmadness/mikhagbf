import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { existsSync } from 'node:fs';
import { migrationEntries, readMigrationSql } from './helpers/migration-layout';
import { inspectMigration0009, inspectMigration0009Path } from '../scripts/preflight-migration-0009';

const migrationsDir = `${import.meta.dir}/../migrations`;
const migrationFiles = migrationEntries(migrationsDir).map((entry) => entry.file);

function applyMigration(db: Database, file: string) {
  for (const statement of readMigrationSql(migrationsDir, file).split('--> statement-breakpoint')) {
    if (statement.trim()) db.run(statement);
  }
}

function createDatabase(through: number | null): Database {
  const db = new Database(':memory:');
  db.run('PRAGMA foreign_keys = ON');
  if (through !== null) {
    for (const file of migrationFiles.slice(0, through + 1)) applyMigration(db, file);
    db.run('CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    const insert = db.prepare('INSERT INTO d1_migrations (name) VALUES (?)');
    for (const entry of migrationEntries(migrationsDir).slice(0, through + 1)) insert.run(entry.directory);
  }
  return db;
}

function addReferences(db: Database, weapon: boolean, summon: boolean) {
  db.run("INSERT INTO users (id, token_hash, pin_hash) VALUES ('synthetic-user', 'synthetic-token', 'synthetic-pin')");
  db.run("INSERT INTO weapons (name, element, type, series) VALUES ('Synthetic Weapon', 'Fire', 'Sword', 'Omega')");
  db.run("INSERT INTO summons (name, element, series) VALUES ('Synthetic Summon', 'Water', 'Omega')");
  db.run("INSERT INTO weapon_copies (user_id, weapon_id, stars, quantity) SELECT 'synthetic-user', id, 5, 1 FROM weapons WHERE name = 'Synthetic Weapon'");
  db.run("INSERT INTO summon_copies (user_id, summon_id, stars, quantity) SELECT 'synthetic-user', id, 5, 1 FROM summons WHERE name = 'Synthetic Summon'");
  db.run("INSERT INTO grids (user_id, name, element, category) VALUES ('synthetic-user', 'Synthetic Grid', 'Fire', 'FA')");
  db.run(`INSERT INTO grid_weapons (grid_id, slot_type, slot_index, weapon_id, weapon_copy_id, stars)
    SELECT g.id, 'basic', 0, w.id, ${weapon ? 'c.id' : 'NULL'}, 5
    FROM grids g, weapons w, weapon_copies c WHERE g.name = 'Synthetic Grid' AND w.name = 'Synthetic Weapon' AND c.user_id = 'synthetic-user'`);
  db.run(`INSERT INTO grid_summons (grid_id, slot_type, slot_index, summon_id, summon_copy_id, stars)
    SELECT g.id, 'main', 0, s.id, ${summon ? 'c.id' : 'NULL'}, 5
    FROM grids g, summons s, summon_copies c WHERE g.name = 'Synthetic Grid' AND s.name = 'Synthetic Summon' AND c.user_id = 'synthetic-user'`);
}

describe('migration 0009 read-only data-loss preflight', () => {
  test('classifies a database with no schema or ledger as fresh', () => {
    const db = createDatabase(null);
    expect(inspectMigration0009(db, migrationsDir)).toMatchObject({
      status: 'fresh-database',
      weaponReferences: 0,
      summonReferences: 0
    });
    db.close();
  });

  test('classifies an initialized but empty migration ledger as fresh', () => {
    const db = createDatabase(null);
    db.run('CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    expect(inspectMigration0009(db, migrationsDir).status).toBe('fresh-database');
    db.close();
  });

  test('allows a pending migration when no grid-copy references exist', () => {
    const db = createDatabase(8);
    expect(inspectMigration0009(db, migrationsDir)).toMatchObject({
      status: 'pending-without-affected-data',
      weaponReferences: 0,
      summonReferences: 0
    });
    db.close();
  });

  test('counts weapon references without returning their values', () => {
    const db = createDatabase(8);
    addReferences(db, true, false);
    const result = inspectMigration0009(db, migrationsDir);
    expect(result).toMatchObject({ status: 'pending-with-affected-data', weaponReferences: 1, summonReferences: 0 });
    expect(JSON.stringify(result)).not.toContain('synthetic-user');
    expect(JSON.stringify(result)).not.toContain('Synthetic Weapon');
    db.close();
  });

  test('counts summon references without returning their values', () => {
    const db = createDatabase(8);
    addReferences(db, false, true);
    expect(inspectMigration0009(db, migrationsDir)).toMatchObject({
      status: 'pending-with-affected-data',
      weaponReferences: 0,
      summonReferences: 1
    });
    db.close();
  });

  test('counts mixed references and returns the same read-only result on repeated runs', () => {
    const db = createDatabase(8);
    addReferences(db, true, true);
    const before = db.query('SELECT weapon_copy_id FROM grid_weapons').all();
    const first = inspectMigration0009(db, migrationsDir);
    const second = inspectMigration0009(db, migrationsDir);
    expect(first).toMatchObject({ status: 'pending-with-affected-data', weaponReferences: 1, summonReferences: 1 });
    expect(second).toEqual(first);
    expect(db.query('SELECT weapon_copy_id FROM grid_weapons').all()).toEqual(before);
    db.close();
  });

  test('recognizes a fully applied migration and reports remaining references only as counts', () => {
    const db = createDatabase(migrationFiles.length - 1);
    addReferences(db, true, true);
    const result = inspectMigration0009(db, migrationsDir);
    expect(result).toMatchObject({ status: 'already-applied', weaponReferences: 1, summonReferences: 1 });
    expect(result.reason).toContain('cannot be inferred');
    db.close();
  });

  test('exact slot-to-copy pairs can be snapshotted and restored on a disposable SQLite migration transaction', () => {
    const db = createDatabase(8);
    addReferences(db, true, true);
    db.run("INSERT INTO grid_weapons (grid_id, slot_type, slot_index, weapon_id, weapon_copy_id, stars) SELECT g.id, 'basic', 1, w.id, NULL, 0 FROM grids g, weapons w WHERE g.name = 'Synthetic Grid' AND w.name = 'Synthetic Weapon'");
    db.run("INSERT INTO grid_summons (grid_id, slot_type, slot_index, summon_id, summon_copy_id, stars) SELECT g.id, 'sub', 0, s.id, NULL, 0 FROM grids g, summons s WHERE g.name = 'Synthetic Grid' AND s.name = 'Synthetic Summon'");
    const beforeWeapons = db.query('SELECT id, weapon_copy_id FROM grid_weapons ORDER BY id').all() as Array<{ id: number; weapon_copy_id: number | null }>;
    const beforeSummons = db.query('SELECT id, summon_copy_id FROM grid_summons ORDER BY id').all() as Array<{ id: number; summon_copy_id: number | null }>;
    const weaponLinks = beforeWeapons.filter((row) => row.weapon_copy_id !== null);
    const summonLinks = beforeSummons.filter((row) => row.summon_copy_id !== null);

    db.transaction(() => {
      applyMigration(db, migrationFiles[9]);
      const restoreWeapon = db.prepare('UPDATE grid_weapons SET weapon_copy_id = ? WHERE id = ?');
      const restoreSummon = db.prepare('UPDATE grid_summons SET summon_copy_id = ? WHERE id = ?');
      for (const row of weaponLinks) restoreWeapon.run(row.weapon_copy_id, row.id);
      for (const row of summonLinks) restoreSummon.run(row.summon_copy_id, row.id);
    })();

    expect(db.query('SELECT id, weapon_copy_id FROM grid_weapons ORDER BY id').all()).toEqual(beforeWeapons);
    expect(db.query('SELECT id, summon_copy_id FROM grid_summons ORDER BY id').all()).toEqual(beforeSummons);
    expect(db.query('PRAGMA foreign_key_check').all()).toEqual([]);
    db.close();
  });

  test('a failed 0009 constraint copy rolls back schema, copy rows, and grid references', () => {
    const db = createDatabase(8);
    addReferences(db, true, true);
    db.run("UPDATE weapon_copies SET plus_marks = -1 WHERE user_id = 'synthetic-user'");
    const beforeSchema = db.query("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name").all();
    const beforeWeapons = db.query('SELECT * FROM weapon_copies ORDER BY id').all();
    const beforeSummons = db.query('SELECT * FROM summon_copies ORDER BY id').all();
    const beforeWeaponLinks = db.query('SELECT id, weapon_copy_id FROM grid_weapons ORDER BY id').all();
    const beforeSummonLinks = db.query('SELECT id, summon_copy_id FROM grid_summons ORDER BY id').all();

    expect(() => db.transaction(() => applyMigration(db, migrationFiles[9]))()).toThrow();

    expect(db.query("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name").all()).toEqual(beforeSchema);
    expect(db.query('SELECT * FROM weapon_copies ORDER BY id').all()).toEqual(beforeWeapons);
    expect(db.query('SELECT * FROM summon_copies ORDER BY id').all()).toEqual(beforeSummons);
    expect(db.query('SELECT id, weapon_copy_id FROM grid_weapons ORDER BY id').all()).toEqual(beforeWeaponLinks);
    expect(db.query('SELECT id, summon_copy_id FROM grid_summons ORDER BY id').all()).toEqual(beforeSummonLinks);
    expect(db.query('PRAGMA foreign_key_check').all()).toEqual([]);
    db.close();
  });

  test('fails safely when the ledger skips or contradicts migration order', () => {
    const db = createDatabase(8);
    db.run("UPDATE d1_migrations SET name = '0010_tough_lord_tyger.sql' WHERE id = 9");
    expect(inspectMigration0009(db, migrationsDir).status).toBe('unknown-or-inconsistent');
    db.close();
  });

  test('fails safely when 0009 is ledgered but its schema effects are missing', () => {
    const db = createDatabase(8);
    const entry = migrationEntries(migrationsDir)[9];
    db.run('INSERT INTO d1_migrations (name) VALUES (?)', [entry.directory]);
    expect(inspectMigration0009(db, migrationsDir).status).toBe('unknown-or-inconsistent');
    db.close();
  });

  test('fails safely when 0009 is ledgered with a weakened named check', () => {
    const db = createDatabase(8);
    const entry = migrationEntries(migrationsDir)[9];
    const weakenedSql = readMigrationSql(migrationsDir, entry.file).replace(
      'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)',
      'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= -1)'
    );
    expect(weakenedSql).toContain('CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= -1)');
    for (const statement of weakenedSql.split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
    db.run('INSERT INTO d1_migrations (name) VALUES (?)', [entry.directory]);

    expect(inspectMigration0009(db, migrationsDir).status).toBe('unknown-or-inconsistent');
    db.close();
  });

  test('does not mistake an anonymous column check for the named migration check', () => {
    const db = createDatabase(8);
    const entry = migrationEntries(migrationsDir)[9];
    const weakenedSql = readMigrationSql(migrationsDir, entry.file)
      .replace(
        '`plus_marks` integer DEFAULT 0 NOT NULL,',
        '`plus_marks` integer DEFAULT 0 NOT NULL,\n  `constraintweapon_copies_plus_marks_min` CHECK (`plus_marks` >= 0),'
      )
      .replace(
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)',
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= -1)'
      );
    for (const statement of weakenedSql.split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
    db.run('INSERT INTO d1_migrations (name) VALUES (?)', [entry.directory]);

    expect(inspectMigration0009(db, migrationsDir).status).toBe('unknown-or-inconsistent');
    db.close();
  });

  test('does not treat column default text as a named migration check', () => {
    const db = createDatabase(8);
    const entry = migrationEntries(migrationsDir)[9];
    const weakenedSql = readMigrationSql(migrationsDir, entry.file)
      .replace(
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)',
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= -1)'
      )
      .replace(
        '  `plus_marks` integer DEFAULT 0 NOT NULL,',
        `  \`preflight_marker\` text DEFAULT 'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)',\n  \`plus_marks\` integer DEFAULT 0 NOT NULL,`
      );
    for (const statement of weakenedSql.split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
    db.run('INSERT INTO d1_migrations (name) VALUES (?)', [entry.directory]);

    expect(inspectMigration0009(db, migrationsDir).status).toBe('unknown-or-inconsistent');
    db.close();
  });

  test('does not treat text inside a quoted column name as a named migration check', () => {
    const db = createDatabase(8);
    const entry = migrationEntries(migrationsDir)[9];
    const weakenedSql = readMigrationSql(migrationsDir, entry.file)
      .replace(
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)',
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= -1)'
      )
      .replace(
        '  `plus_marks` integer DEFAULT 0 NOT NULL,',
        '  `marker, CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)` text,\n  `plus_marks` integer DEFAULT 0 NOT NULL,'
      );
    for (const statement of weakenedSql.split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
    db.run('INSERT INTO d1_migrations (name) VALUES (?)', [entry.directory]);

    expect(inspectMigration0009(db, migrationsDir).status).toBe('unknown-or-inconsistent');
    db.close();
  });

  test('does not treat a quoted numeric identifier as the expected numeric literal', () => {
    const db = createDatabase(8);
    const entry = migrationEntries(migrationsDir)[9];
    const weakenedSql = readMigrationSql(migrationsDir, entry.file)
      .replace(
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)',
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= "0")'
      )
      .replace(
        '  `plus_marks` integer DEFAULT 0 NOT NULL,',
        '  `0` integer,\n  `plus_marks` integer DEFAULT 0 NOT NULL,'
      );
    for (const statement of weakenedSql.split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
    db.run('INSERT INTO d1_migrations (name) VALUES (?)', [entry.directory]);
    db.run("INSERT INTO users (id, token_hash, pin_hash) VALUES ('synthetic-user', 'synthetic-token', 'synthetic-pin')");
    db.run("INSERT INTO weapons (name, element, type, series) VALUES ('Synthetic Weapon', 'Fire', 'Sword', 'Omega')");
    db.run("INSERT INTO weapon_copies (user_id, weapon_id, stars, quantity, plus_marks) VALUES ('synthetic-user', 1, 0, 1, -1)");

    expect((db.query('SELECT plus_marks FROM weapon_copies').get() as { plus_marks: number }).plus_marks).toBe(-1);
    expect(inspectMigration0009(db, migrationsDir).status).toBe('unknown-or-inconsistent');
    db.close();
  });

  test('compares quoted expression tokens without ambiguous string serialization', () => {
    const db = createDatabase(8);
    const entry = migrationEntries(migrationsDir)[9];
    const weakenedSql = readMigrationSql(migrationsDir, entry.file)
      .replace(
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)',
        'CONSTRAINT "weapon_copies_plus_marks_min" CHECK (`plus_marks|symbol:>=|number:0`)'
      )
      .replace(
        '  `plus_marks` integer DEFAULT 0 NOT NULL,',
        '  `plus_marks|symbol:>=|number:0` integer,\n  `plus_marks` integer DEFAULT 0 NOT NULL,'
      );
    for (const statement of weakenedSql.split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
    db.run('INSERT INTO d1_migrations (name) VALUES (?)', [entry.directory]);
    db.run("INSERT INTO users (id, token_hash, pin_hash) VALUES ('synthetic-user', 'synthetic-token', 'synthetic-pin')");
    db.run("INSERT INTO weapons (name, element, type, series) VALUES ('Synthetic Weapon', 'Fire', 'Sword', 'Omega')");
    db.run("INSERT INTO weapon_copies (user_id, weapon_id, stars, quantity, plus_marks) VALUES ('synthetic-user', 1, 0, 1, -1)");

    expect((db.query('SELECT plus_marks FROM weapon_copies').get() as { plus_marks: number }).plus_marks).toBe(-1);
    expect(inspectMigration0009(db, migrationsDir).status).toBe('unknown-or-inconsistent');
    db.close();
  });

  test('recognizes a named migration check with comments between its tokens', () => {
    const db = createDatabase(8);
    const entry = migrationEntries(migrationsDir)[9];
    const commentedSql = readMigrationSql(migrationsDir, entry.file).replace(
      'CONSTRAINT "weapon_copies_plus_marks_min" CHECK ("plus_marks" >= 0)',
      'CONSTRAINT /* name */ "weapon_copies_plus_marks_min" CHECK ("plus_marks" /* expression */ >= 0)'
    );
    for (const statement of commentedSql.split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
    db.run('INSERT INTO d1_migrations (name) VALUES (?)', [entry.directory]);

    expect(inspectMigration0009(db, migrationsDir).status).toBe('already-applied');
    db.close();
  });

  test('fails safely when a weakened named check exists before 0009 is ledgered', () => {
    const db = createDatabase(8);
    const entry = migrationEntries(migrationsDir)[9];
    const weakenedSql = readMigrationSql(migrationsDir, entry.file)
      .replaceAll('CHECK ("plus_marks" >= 0)', 'CHECK ("plus_marks" >= -1)')
      .replace('CHECK ("skill_level" >= 1)', 'CHECK ("skill_level" >= 0)');
    expect(weakenedSql).not.toContain('CHECK ("plus_marks" >= 0)');
    expect(weakenedSql).not.toContain('CHECK ("skill_level" >= 1)');
    for (const statement of weakenedSql.split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }

    expect(inspectMigration0009(db, migrationsDir).status).toBe('unknown-or-inconsistent');
    db.close();
  });

  test('does not create a missing database when the CLI path is inspected', () => {
    const missingPath = `${import.meta.dir}/missing-migration-0009-preflight.sqlite`;
    expect(inspectMigration0009Path(missingPath, migrationsDir).status).toBe('unknown-or-inconsistent');
    expect(existsSync(missingPath)).toBe(false);
  });
});
