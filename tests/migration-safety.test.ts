import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationEntries, migrationEntry, readMigrationSql } from './helpers/migration-layout';

const migrationsDir = join(import.meta.dir, '../migrations');

// Captured from the flat migration files before the directory-layout conversion.
const historicalMigrationHashes: Record<string, string> = {
  '0000_initial_schema.sql': 'b95af03227bc9eccb1aa52e6e41f098a1d536e36250611efbab1c188b7aee013',
  '0001_lean_leader.sql': 'c8fe07bbbd353d6c7fb41ceff3310ffd229392d4c12580670e8ae6c9cbe987d8',
  '0002_lucky_albert_cleary.sql': '5354de33095ac7892d485e11443018498aa1bce6e277aa13eb6911076ba33951',
  '0003_breezy_morgan_stark.sql': '1e4c75d1b8b8ec06071953112bffa13aab82756c61205c1da08de8077c687ea3',
  '0004_production_reconciliation.sql': 'b9564d8ae9552c6287449f8ce01da397b33e86fb3bd4fb96bef1b7b1338b1ac6',
  '0005_remarkable_demogoblin.sql': '580a715478f7dbba6e7bcab357f541c874585d5d4df259808cacc7ce20b81c45',
  '0006_watery_morlun.sql': '572cacece3a251f7a058f097a29ed413ca2f5650536e6b9024bbbc62ba0a8c1a',
  '0007_pink_wallop.sql': '2d641fd16413198c1b8528de5a99f3696a3632a3255c0c48aba194bbeadc9266',
  '0008_setup_guides.sql': '9139668e2ee0292f7f786d9a2c06ac109fa6c6e56cb5abac90d2d19f7610552e',
  '0009_registry_copy_constraints.sql': '4c0ad30e592786eaba835dfd7d047225f13e5f49c621d6a55284012c1ec28cf3',
  '0010_tough_lord_tyger.sql': '6d5aba04b9894cbcac7606858a6ddd200101507a6095d8538cdd67cba715ce06',
  '0011_worried_hiroim.sql': '12e9c13c50555f26442eaca90dc8f69863e1bf19f3efe6e0facf1249b37d8fbc',
  '0012_tidy_timeslip.sql': '3d6bdf7faa5474ea23ec00112881fcd47f9c412f2ce3e17afeea3474d2da3726'
};

function committedMigrations() {
  return migrationEntries(migrationsDir).map((entry) => entry.file);
}

function applyMigration(db: Database, file: string) {
  for (const statement of readMigrationSql(migrationsDir, file).split('--> statement-breakpoint')) {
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
    for (const table of ['users', 'sessions', 'characters', 'weapons', 'summons', 'grids', 'teams', 'setup_guides', 'registry_sync_heads', 'registry_sync_receipts']) {
      expect(tableNames).toContain(table);
    }
    expect(db.query("SELECT name, dflt_value FROM pragma_table_info('users') WHERE name = 'role'").all()).toEqual([
      { name: 'role', dflt_value: "'user'" }
    ]);
    const usersTable = db.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get() as { sql: string } | undefined;
    expect(usersTable?.sql).toContain("CHECK (`role` IN ('user', 'admin'))");
    expect(migrations.at(-1)).toBe('0013_registry_sync_publishing.sql');
    db.close();
  });

  test('Drizzle metadata covers every committed migration through 0013', () => {
    const migrations = migrationEntries(migrationsDir);
    expect(migrations.map((migration) => migration.file)).toEqual(committedMigrations());
    expect(migrations.at(-1)?.file).toBe('0013_registry_sync_publishing.sql');
    for (const migration of migrations) expect(existsSync(migration.snapshotPath)).toBe(true);

    const previous = readSnapshot(migrations[7].snapshotPath);
    const current = readSnapshot(migrations[8].snapshotPath);
    expect(current.prevIds).toContain(previous.id);
    for (const name of ['created_at', 'updated_at']) {
      const column = current.ddl.find((entry) => entry.entityType === 'columns' && entry.table === 'setup_guides' && entry.name === name);
      expect(column?.default).toBeNull();
    }

    for (let index = 9; index < migrations.length; index += 1) {
      expect(readSnapshot(migrations[index].snapshotPath).prevIds).toContain(readSnapshot(migrations[index - 1].snapshotPath).id);
    }

    const latest = readSnapshot(migrations.at(-1)!.snapshotPath);
    expect(latest.ddl.filter((entry) => entry.entityType === 'pks' && ['registry_sync_heads', 'registry_sync_receipts'].includes(entry.table ?? '')).map(({ table, columns }) => ({ table, columns }))).toEqual([
      { table: 'registry_sync_heads', columns: ['registry_type'] },
      { table: 'registry_sync_receipts', columns: ['registry_type', 'publication_id'] }
    ]);
    expect(latest.ddl.filter((entry) => entry.entityType === 'checks' && ['registry_sync_heads', 'registry_sync_receipts'].includes(entry.table ?? '')).map(({ table, name, value }) => ({ table, name, value }))).toEqual([
      { table: 'registry_sync_heads', name: 'registry_sync_heads_type_valid', value: "\"registry_sync_heads\".\"registry_type\" IN ('characters', 'weapons', 'summons')" },
      { table: 'registry_sync_receipts', name: 'registry_sync_receipts_type_valid', value: "\"registry_sync_receipts\".\"registry_type\" IN ('characters', 'weapons', 'summons')" }
    ]);
    expect(latest.ddl.filter((entry) => entry.entityType === 'indexes' && entry.table === 'registry_sync_receipts').map(({ name, columns, isUnique, where, origin }) => ({ name, columns, isUnique, where, origin }))).toContainEqual({
      name: 'registry_sync_receipts_registry_revision_idx',
      columns: [{ value: 'registry_type', isExpression: false }, { value: 'revision', isExpression: false }],
      isUnique: false,
      where: null,
      origin: 'manual'
    });
  });

  test('0010 adds only the focused grid listing index', () => {
    expect(readMigrationSql(migrationsDir, '0010_tough_lord_tyger.sql')).toBe(
      'CREATE INDEX `grids_user_id_element_name_idx` ON `grids` (`user_id`,`element`,`name`);'
    );
  });

  test('0011 adds only the focused latest-grid ordering index', () => {
    expect(readMigrationSql(migrationsDir, '0011_worried_hiroim.sql')).toBe(
      'CREATE INDEX `grids_user_id_element_id_idx` ON `grids` (`user_id`,`element`,`id`);'
    );
  });

  test('directory-layout migrations preserve the historical flat migration SQL byte-for-byte', () => {
    const entries = migrationEntries(migrationsDir);
    expect(entries.map((entry) => entry.file)).toEqual([
      '0000_initial_schema.sql',
      '0001_lean_leader.sql',
      '0002_lucky_albert_cleary.sql',
      '0003_breezy_morgan_stark.sql',
      '0004_production_reconciliation.sql',
      '0005_remarkable_demogoblin.sql',
      '0006_watery_morlun.sql',
      '0007_pink_wallop.sql',
      '0008_setup_guides.sql',
      '0009_registry_copy_constraints.sql',
      '0010_tough_lord_tyger.sql',
      '0011_worried_hiroim.sql',
      '0012_tidy_timeslip.sql',
      '0013_registry_sync_publishing.sql'
    ]);
    expect(entries.map((entry) => entry.directory)).toEqual([...entries.map((entry) => entry.directory)].sort());
    for (const entry of entries.slice(0, 13)) {
      const digest = createHash('sha256').update(readFileSync(entry.sqlPath)).digest('hex');
      expect(digest).toBe(historicalMigrationHashes[entry.file]);
    }
  });

  test('0013 adds the guarded registry synchronization tables', () => {
    const db = new Database(':memory:');
    for (const file of committedMigrations()) applyMigration(db, file);

    const heads = db.query("PRAGMA table_info('registry_sync_heads')").all() as Array<{ name: string; pk: number }>;
    const receipts = db.query("PRAGMA table_info('registry_sync_receipts')").all() as Array<{ name: string; pk: number }>;
    const indexes = db.query("PRAGMA index_info('registry_sync_receipts_registry_revision_idx')").all() as Array<{ name: string }>;
    expect(heads.filter((column) => column.name === 'registry_type')).toMatchObject([
      { pk: 1 }
    ]);
    expect(receipts.filter((column) => column.pk > 0).map(({ name, pk }) => ({ name, pk }))).toEqual([
      { name: 'registry_type', pk: 1 },
      { name: 'publication_id', pk: 2 }
    ]);
    expect(indexes.map((column) => column.name)).toEqual([
      'registry_type',
      'revision'
    ]);
    expect(() => db.run("INSERT INTO registry_sync_heads VALUES ('invalid', 1, 'sha256', 'pub-invalid', 'https://staging.example', 1)")).toThrow();

    expect(db.query("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name = 'registry_sync_receipts_guard'").get()).toEqual({
      name: 'registry_sync_receipts_guard'
    });
    expect(() => db.run("INSERT INTO registry_sync_receipts VALUES ('characters', 'pub-test', 1, 'sha256', 1, 1, 'https://staging.example', 1)"))
      .toThrow('registry_sync_guard_failed');
    db.run("INSERT INTO registry_sync_heads VALUES ('characters', 1, 'sha256', 'pub-test', 'https://staging.example', 1)");
    db.run("INSERT INTO registry_sync_receipts VALUES ('characters', 'pub-test', 1, 'sha256', 1, 1, 'https://staging.example', 1)");
    expect(db.query("SELECT publication_id, revision FROM registry_sync_receipts").all()).toEqual([{ publication_id: 'pub-test', revision: 1 }]);
    db.close();
  });

  test('fresh replay and upgraded 0007-to-0012 replay produce the same final schema and preserve synthetic data', () => {
    const fresh = new Database(':memory:');
    fresh.run('PRAGMA foreign_keys = ON');
    for (const file of committedMigrations()) applyMigration(fresh, file);

    const upgraded = new Database(':memory:');
    upgraded.run('PRAGMA foreign_keys = ON');
    for (const file of committedMigrations().filter((file) => file <= '0007_pink_wallop.sql')) applyMigration(upgraded, file);
    upgraded.run(`
      INSERT INTO users (id, token_hash, pin_hash) VALUES ('upgrade-user', 'upgrade-token', 'upgrade-pin');
      INSERT INTO account_profile (user_id, rank, default_mc_class, notes) VALUES ('upgrade-user', 200, 'Berserker', 'synthetic profile');
      INSERT INTO characters (name, element, version) VALUES ('Upgrade Character', 'Wind', 'Standard');
      INSERT INTO character_ownership (user_id, character_id, is_owned, notes, level)
        SELECT 'upgrade-user', id, 1, 'synthetic ownership', 80 FROM characters WHERE name = 'Upgrade Character';
      INSERT INTO weapons (name, element, type, series) VALUES ('Upgrade Weapon', 'Fire', 'Sword', 'Omega');
      INSERT INTO weapon_copies (user_id, weapon_id, stars, quantity, plus_marks, skill_level)
        SELECT 'upgrade-user', id, 5, 2, 3, 15 FROM weapons WHERE name = 'Upgrade Weapon';
      INSERT INTO summons (name, element, series) VALUES ('Upgrade Summon', 'Water', 'Omega');
      INSERT INTO summon_copies (user_id, summon_id, stars, quantity, plus_marks)
        SELECT 'upgrade-user', id, 3, 1, 1 FROM summons WHERE name = 'Upgrade Summon';
      INSERT INTO grids (user_id, name, element, category) VALUES ('upgrade-user', 'Upgrade Grid', 'Fire', 'FA');
      INSERT INTO grid_weapons (grid_id, slot_type, slot_index, weapon_id, weapon_copy_id)
        SELECT g.id, 'basic', 0, w.id, c.id FROM grids g, weapons w, weapon_copies c
        WHERE g.name = 'Upgrade Grid' AND w.name = 'Upgrade Weapon' AND c.user_id = 'upgrade-user';
      INSERT INTO grid_summons (grid_id, slot_type, slot_index, summon_id, summon_copy_id)
        SELECT g.id, 'main', 0, s.id, c.id FROM grids g, summons s, summon_copies c
        WHERE g.name = 'Upgrade Grid' AND s.name = 'Upgrade Summon' AND c.user_id = 'upgrade-user';
      INSERT INTO teams (user_id, name, element, type, grid_id) SELECT 'upgrade-user', 'Upgrade Team', 'Fire', 'FA', id FROM grids WHERE name = 'Upgrade Grid';
      INSERT INTO team_characters (team_id, character_id, slot_index, is_essential, slot_role)
        SELECT t.id, c.id, 0, 1, 'Standard' FROM teams t, characters c WHERE t.name = 'Upgrade Team' AND c.name = 'Upgrade Character';
    `);
    const syntheticTables = [
      'characters', 'character_ownership', 'weapons', 'weapon_copies',
      'summons', 'summon_copies', 'grids',
      'teams', 'team_characters', 'account_profile'
    ] as const;
    const preservedBefore = Object.fromEntries(syntheticTables.map((table) => [table, upgraded.query(`SELECT * FROM "${table}" ORDER BY rowid`).all()]));
    const gridWeaponColumnsBefore = upgraded.query('SELECT grid_id, slot_type, slot_index, weapon_id, stars, transcendence_level, augmentation, key_skill_2, key_skill_3 FROM grid_weapons ORDER BY rowid').all();
    const gridSummonColumnsBefore = upgraded.query('SELECT grid_id, slot_type, slot_index, summon_id, stars, transcendence_level FROM grid_summons ORDER BY rowid').all();

    for (const file of committedMigrations().filter((file) => file > '0007_pink_wallop.sql')) applyMigration(upgraded, file);

    expect(schemaSnapshot(upgraded)).toEqual(schemaSnapshot(fresh));
    for (const table of syntheticTables) {
      expect(upgraded.query(`SELECT * FROM "${table}" ORDER BY rowid`).all()).toEqual(preservedBefore[table]);
    }
    expect(upgraded.query('SELECT grid_id, slot_type, slot_index, weapon_id, stars, transcendence_level, augmentation, key_skill_2, key_skill_3 FROM grid_weapons ORDER BY rowid').all()).toEqual(gridWeaponColumnsBefore);
    expect(upgraded.query('SELECT grid_id, slot_type, slot_index, summon_id, stars, transcendence_level FROM grid_summons ORDER BY rowid').all()).toEqual(gridSummonColumnsBefore);
    // Historical 0009 rebuilds the copy tables with foreign_keys enforcement and
    // ON DELETE SET NULL on grid slot references; record that known behavior
    // instead of hiding it, since committed migration SQL must stay immutable.
    expect(upgraded.query('SELECT weapon_copy_id FROM grid_weapons ORDER BY rowid').all()).toEqual([{ weapon_copy_id: null }]);
    expect(upgraded.query('SELECT summon_copy_id FROM grid_summons ORDER BY rowid').all()).toEqual([{ summon_copy_id: null }]);
    expect(upgraded.query("SELECT id, role FROM users").all()).toEqual([{ id: 'upgrade-user', role: 'user' }]);
    expect(upgraded.query('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(() => upgraded.run("UPDATE weapon_copies SET plus_marks = -1")).toThrow();
    expect(() => upgraded.run("UPDATE summon_copies SET plus_marks = -1")).toThrow();
    expect(upgraded.query("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'setup_guides'").get()).toEqual({ count: 1 });
    fresh.close();
    upgraded.close();
  });

  test('DDL migration rollback restores the pre-migration schema and data', () => {
    const db = new Database(':memory:');
    db.run('PRAGMA foreign_keys = ON');
    for (const file of committedMigrations().filter((file) => file <= '0008_setup_guides.sql')) applyMigration(db, file);
    db.run("INSERT INTO users (id, token_hash, pin_hash) VALUES ('rollback-user', 'rollback-token', 'rollback-pin')");
    db.run("INSERT INTO weapons (name, element, type, series) VALUES ('Rollback Weapon', 'Fire', 'Sword', 'Omega')");
    db.run("INSERT INTO weapon_copies (user_id, weapon_id, stars) SELECT 'rollback-user', id, 5 FROM weapons WHERE name = 'Rollback Weapon'");
    db.run("INSERT INTO grids (user_id, name, element, category) VALUES ('rollback-user', 'Rollback Grid', 'Fire', 'FA')");
    db.run("INSERT INTO grid_weapons (grid_id, slot_type, slot_index, weapon_id, weapon_copy_id, stars) SELECT g.id, 'basic', 0, w.id, c.id, c.stars FROM grids g, weapons w, weapon_copies c WHERE g.name = 'Rollback Grid' AND w.name = 'Rollback Weapon' AND c.user_id = 'rollback-user'");
    const beforeSchema = schemaSnapshot(db);
    const beforeWeapons = db.query('SELECT * FROM weapons ORDER BY rowid').all();
    const beforeCopies = db.query('SELECT * FROM weapon_copies ORDER BY rowid').all();
    const beforeGridReferences = db.query('SELECT grid_id, weapon_id, weapon_copy_id FROM grid_weapons ORDER BY rowid').all();

    expect(() => db.transaction(() => {
      applyMigration(db, '0009_registry_copy_constraints.sql');
      throw new Error('synthetic migration rollback');
    })()).toThrow('synthetic migration rollback');

    expect(schemaSnapshot(db)).toEqual(beforeSchema);
    expect(db.query('SELECT * FROM weapons ORDER BY rowid').all()).toEqual(beforeWeapons);
    expect(db.query('SELECT * FROM weapon_copies ORDER BY rowid').all()).toEqual(beforeCopies);
    expect(db.query('SELECT grid_id, weapon_id, weapon_copy_id FROM grid_weapons ORDER BY rowid').all()).toEqual(beforeGridReferences);
    expect(db.query('PRAGMA foreign_key_check').all()).toEqual([]);
    db.close();
  });

  test('0012 removes the obsolete task table and reconciles the user role column', () => {
    expect(readMigrationSql(migrationsDir, '0012_tidy_timeslip.sql')).toBe(
      'DROP TABLE IF EXISTS `routine_tasks`;\n--> statement-breakpoint\nALTER TABLE `users` ADD `role` text DEFAULT \'user\' NOT NULL CHECK (`role` IN (\'user\', \'admin\'));\n'
    );
  });

  test('0009 uses deferred foreign keys for D1 table rebuilds', () => {
    const sql = readMigrationSql(migrationsDir, '0009_registry_copy_constraints.sql');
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

function schemaSnapshot(db: Database) {
  return db.query(
    "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name"
  ).all();
}

function readSnapshot(path: string) {
  return JSON.parse(readFileSync(path, 'utf8')) as {
    id: string;
    prevIds: string[];
    ddl: Array<{ entityType: string; table?: string; name?: string; columns?: (string | { value: string; isExpression: boolean })[]; value?: string; isUnique?: boolean; where?: string | null; origin?: string; default?: unknown }>;
  };
}
