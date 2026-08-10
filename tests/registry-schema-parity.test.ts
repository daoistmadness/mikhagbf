import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const migrationsDir = join(import.meta.dir, '../migrations');
const metadataPath = join(migrationsDir, 'meta/0008_snapshot.json');

const registryTables = ['characters', 'weapons', 'summons'] as const;
const ownershipTables = ['character_ownership', 'weapon_copies', 'summon_copies'] as const;
const allParityTables = [...registryTables, ...ownershipTables] as const;

function replayMigrations() {
  return replayThrough('0008_setup_guides.sql');
}

function replayThrough(lastMigration: string) {
  const db = new Database(':memory:');
  db.run('PRAGMA foreign_keys = ON');
  for (const file of readdirSync(migrationsDir).filter((entry) => entry.endsWith('.sql') && entry <= lastMigration).sort()) {
    for (const statement of readFileSync(join(migrationsDir, file), 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) db.run(statement);
    }
  }
  return db;
}

function applyMigration(db: Database, file: string) {
  for (const statement of readFileSync(join(migrationsDir, file), 'utf8').split('--> statement-breakpoint')) {
    if (statement.trim()) db.run(statement);
  }
}

function normalizeDefault(value: unknown) {
  if (value === undefined || value === null) return null;
  return String(value).replace(/[()\s]/g, '').toLowerCase();
}

describe('canonical registry schema parity', () => {
  test('migration-built registry and ownership tables match the 0008 snapshot', () => {
    const db = replayMigrations();
    const snapshot = JSON.parse(readFileSync(metadataPath, 'utf8')) as {
      tables: Record<string, {
        columns: Record<string, { type: string; notNull: boolean; default?: unknown }>;
        indexes: Record<string, { isUnique: boolean }>;
        foreignKeys: Record<string, { tableTo: string; columnsFrom: string[]; columnsTo: string[]; onDelete: string }>;
        checkConstraints: Record<string, unknown>;
      }>;
    };

    for (const table of allParityTables) {
      const expected = snapshot.tables[table];
      const actualColumns = db.query(`PRAGMA table_info("${table}")`).all() as Array<{
        name: string;
        type: string;
        notnull: number;
        dflt_value: string | null;
        pk: number;
      }>;
      const actualIndexes = db.query(`PRAGMA index_list("${table}")`).all() as Array<{ name: string; unique: number }>;
      const actualForeignKeys = db.query(`PRAGMA foreign_key_list("${table}")`).all() as Array<{
        table: string;
        from: string;
        to: string;
        on_delete: string;
      }>;
      const tableSql = (db.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) as { sql: string }).sql;

      expect(actualColumns.map((column) => column.name).sort()).toEqual(Object.keys(expected.columns).sort());
      for (const [name, column] of Object.entries(expected.columns)) {
        const actual = actualColumns.find((candidate) => candidate.name === name);
        expect(actual).toBeDefined();
        expect(actual?.type.toLowerCase()).toBe(column.type.toLowerCase());
        expect(actual?.notnull === 1).toBe(column.notNull);
        expect(normalizeDefault(actual?.dflt_value)).toBe(normalizeDefault(column.default));
      }

      expect(actualIndexes.map((index) => index.name).sort()).toEqual(Object.keys(expected.indexes).sort());
      for (const [name, index] of Object.entries(expected.indexes)) {
        expect(actualIndexes.find((candidate) => candidate.name === name)?.unique === 1).toBe(index.isUnique);
      }

      expect(actualForeignKeys.map((foreignKey) => `${foreignKey.from}->${foreignKey.table}.${foreignKey.to}:${foreignKey.on_delete.toLowerCase()}`).sort()).toEqual(
        Object.values(expected.foreignKeys).map((foreignKey) => `${foreignKey.columnsFrom[0]}->${foreignKey.tableTo}.${foreignKey.columnsTo[0]}:${foreignKey.onDelete.toLowerCase()}`).sort()
      );
      if (!['weapon_copies', 'summon_copies'].includes(table)) {
        for (const name of Object.keys(expected.checkConstraints)) expect(tableSql).toContain(name);
      }
    }

    expect(actualColumnNames(db, 'characters')).not.toContain('notes');
    expect(actualColumnNames(db, 'characters')).not.toContain('is_owned');
    expect(actualColumnNames(db, 'weapons')).not.toContain('quantity');
    expect(actualColumnNames(db, 'summons')).not.toContain('quantity');
    expect(db.query('PRAGMA foreign_key_check').all()).toEqual([]);
    db.close();
  });

  test('0008 leaves only the three known copy-table checks unmaterialized', () => {
    const db = replayMigrations();
    const snapshot = JSON.parse(readFileSync(metadataPath, 'utf8')) as {
      tables: Record<string, { checkConstraints: Record<string, unknown> }>;
    };
    const missing = ['weapon_copies', 'summon_copies'].flatMap((table) => {
      const sql = (db.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) as { sql: string }).sql;
      return Object.keys(snapshot.tables[table].checkConstraints).filter((name) => !sql.includes(name));
    });

    expect(missing).toEqual([
      'weapon_copies_plus_marks_min',
      'weapon_copies_skill_level_min',
      'summon_copies_plus_marks_min'
    ]);
    db.close();
  });

  test('0009 adds copy checks while preserving registry, ownership, copy, grid, and FK state', () => {
    const db = replayMigrations();
    db.run("INSERT INTO users (id, token_hash, pin_hash) VALUES ('constraint-user', 'constraint-token', 'constraint-pin')");
    db.run("INSERT INTO characters (name, element, version) VALUES ('Constraint Character', 'Fire', 'Standard')");
    db.run("INSERT INTO character_ownership (user_id, character_id, is_owned) SELECT 'constraint-user', id, 1 FROM characters WHERE name = 'Constraint Character'");
    db.run("INSERT INTO weapons (name, element, type, series) VALUES ('Constraint Weapon', 'Fire', 'Normal', 'Unknown')");
    db.run("INSERT INTO summons (name, element, series) VALUES ('Constraint Summon', 'Fire', 'Unknown')");
    db.run("INSERT INTO grids (user_id, name, element) VALUES ('constraint-user', 'Constraint Grid', 'Fire')");
    db.run("INSERT INTO weapon_copies (user_id, weapon_id, stars, plus_marks, skill_level) SELECT 'constraint-user', id, 0, 0, 1 FROM weapons WHERE name = 'Constraint Weapon'");
    db.run("INSERT INTO weapon_copies (user_id, weapon_id, stars, plus_marks, skill_level) SELECT 'constraint-user', id, 1, 1, 2 FROM weapons WHERE name = 'Constraint Weapon'");
    db.run("INSERT INTO weapon_copies (user_id, weapon_id, stars, plus_marks, skill_level) SELECT 'constraint-user', id, 5, 3, 15 FROM weapons WHERE name = 'Constraint Weapon'");
    db.run("INSERT INTO summon_copies (user_id, summon_id, stars, plus_marks) SELECT 'constraint-user', id, 0, 0 FROM summons WHERE name = 'Constraint Summon'");
    db.run("INSERT INTO summon_copies (user_id, summon_id, stars, plus_marks) SELECT 'constraint-user', id, 1, 1 FROM summons WHERE name = 'Constraint Summon'");
    db.run("INSERT INTO summon_copies (user_id, summon_id, stars, plus_marks) SELECT 'constraint-user', id, 5, 3 FROM summons WHERE name = 'Constraint Summon'");
    db.run("INSERT INTO grid_weapons (grid_id, slot_type, slot_index, weapon_id, weapon_copy_id) SELECT g.id, 'basic', 0, w.id, c.id FROM grids g, weapons w, weapon_copies c WHERE g.name = 'Constraint Grid' AND w.name = 'Constraint Weapon' AND c.weapon_id = w.id AND c.stars = 5");
    db.run("INSERT INTO grid_summons (grid_id, slot_type, slot_index, summon_id, summon_copy_id) SELECT g.id, 'main', 0, s.id, c.id FROM grids g, summons s, summon_copies c WHERE g.name = 'Constraint Grid' AND s.name = 'Constraint Summon' AND c.summon_id = s.id AND c.stars = 5");

    const before = countTables(db, ['characters', 'character_ownership', 'weapons', 'weapon_copies', 'summons', 'summon_copies']);
    db.transaction(() => applyMigration(db, '0009_registry_copy_constraints.sql'))();
    const after = countTables(db, ['characters', 'character_ownership', 'weapons', 'weapon_copies', 'summons', 'summon_copies']);

    expect(after).toEqual(before);
    expect(db.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'weapon_copies'").get()).toMatchObject({ sql: expect.stringContaining('weapon_copies_plus_marks_min') });
    expect(db.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'weapon_copies'").get()).toMatchObject({ sql: expect.stringContaining('weapon_copies_skill_level_min') });
    expect(db.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'summon_copies'").get()).toMatchObject({ sql: expect.stringContaining('summon_copies_plus_marks_min') });
    expect(db.query('SELECT COUNT(*) AS count FROM weapon_copies WHERE plus_marks = 0 AND skill_level = 1').get()).toEqual({ count: 1 });
    expect(db.query('SELECT COUNT(*) AS count FROM weapon_copies WHERE plus_marks > 0 AND skill_level > 1').get()).toEqual({ count: 2 });
    expect(db.query('SELECT COUNT(*) AS count FROM summon_copies WHERE plus_marks = 0').get()).toEqual({ count: 1 });
    expect(db.query('SELECT COUNT(*) AS count FROM summon_copies WHERE plus_marks > 0').get()).toEqual({ count: 2 });
    expect(() => db.run("UPDATE weapon_copies SET plus_marks = -1")).toThrow();
    expect(() => db.run("UPDATE weapon_copies SET skill_level = 0")).toThrow();
    expect(() => db.run("UPDATE weapon_copies SET skill_level = -1")).toThrow();
    expect(() => db.run("UPDATE summon_copies SET plus_marks = -1")).toThrow();
    expect(db.query('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(db.query("PRAGMA foreign_key_list('grid_weapons')").all()).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'weapon_copies', from: 'weapon_copy_id', to: 'id', on_delete: 'SET NULL' })
    ]));
    expect(db.query("PRAGMA foreign_key_list('grid_summons')").all()).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'summon_copies', from: 'summon_copy_id', to: 'id', on_delete: 'SET NULL' })
    ]));
    db.close();
  });

  test('disposable production-drift fixture exposes the ownership policy boundary without transferring data', () => {
    const db = replayMigrations();
    db.run('ALTER TABLE characters ADD `notes` text DEFAULT \'\' NOT NULL');
    db.run('ALTER TABLE characters ADD `is_owned` integer DEFAULT false NOT NULL');
    db.run("INSERT INTO users (id, token_hash, pin_hash) VALUES ('fixture-user', 'fixture-token', 'fixture-pin')");
    db.run("INSERT INTO characters (name, element, version) VALUES ('Fixture Owned', 'Fire', 'Standard')");
    db.run("INSERT INTO characters (name, element, version, notes) VALUES ('Fixture Note', 'Water', 'Standard', 'legacy note')");
    db.run("INSERT INTO characters (name, element, version, is_owned) VALUES ('Fixture Matched', 'Earth', 'Standard', 1)");
    db.run("UPDATE characters SET is_owned = 1 WHERE name = 'Fixture Owned'");
    db.run("INSERT INTO character_ownership (user_id, character_id, is_owned) SELECT 'fixture-user', id, 1 FROM characters WHERE name = 'Fixture Matched'");

    expect(db.query('SELECT COUNT(*) AS count FROM characters WHERE is_owned <> 0').get()).toEqual({ count: 2 });
    expect(db.query("SELECT COUNT(*) AS count FROM characters WHERE trim(notes) <> ''").get()).toEqual({ count: 1 });
    expect(db.query("SELECT COUNT(*) AS count FROM characters c WHERE c.is_owned <> 0 AND EXISTS (SELECT 1 FROM character_ownership o WHERE o.character_id = c.id)").get()).toEqual({ count: 1 });
    expect(db.query("SELECT COUNT(*) AS count FROM characters c WHERE c.is_owned <> 0 AND NOT EXISTS (SELECT 1 FROM character_ownership o WHERE o.character_id = c.id)").get()).toEqual({ count: 1 });
    expect(db.query('SELECT COUNT(*) AS count FROM character_ownership').get()).toEqual({ count: 1 });
    db.close();
  });
});

function actualColumnNames(db: Database, table: string) {
  return (db.query(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>).map((column) => column.name);
}

function countTables(db: Database, tables: readonly string[]) {
  return Object.fromEntries(tables.map((table) => [table, db.query(`SELECT COUNT(*) AS count FROM "${table}"`).get()]));
}
