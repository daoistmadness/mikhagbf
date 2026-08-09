import { describe, it, expect } from 'bun:test';
import { Database } from 'bun:sqlite';
import fs from 'node:fs';
import path from 'node:path';

describe('Migration Safety Audit', () => {
  it('replays all 8 database migrations cleanly on in-memory SQLite', () => {
    const db = new Database(':memory:');
    const migrationsDir = path.resolve(__dirname, '../../migrations');

    const files = [
      '0000_initial_schema.sql',
      '0001_lean_leader.sql',
      '0002_lucky_albert_cleary.sql',
      '0003_breezy_morgan_stark.sql',
      '0004_production_reconciliation.sql',
      '0005_remarkable_demogoblin.sql',
      '0006_watery_morlun.sql',
      '0007_pink_wallop.sql'
    ];

    for (const file of files) {
      const sqlContent = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
      db.run(sqlContent);
    }

    const tables = db.query("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>;
    const tableNames = tables.map((t) => t.name);

    expect(tableNames).toContain('users');
    expect(tableNames).toContain('sessions');
    expect(tableNames).toContain('characters');
    expect(tableNames).toContain('weapons');
    expect(tableNames).toContain('summons');
    expect(tableNames).toContain('grids');
    expect(tableNames).toContain('teams');

    db.close();
  });
});
