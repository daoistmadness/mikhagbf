import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

describe('migration safety', () => {
  test('replays every committed migration and creates the authoritative tables', () => {
    const db = new Database(':memory:');
    db.run('PRAGMA foreign_keys = ON');
    const migrationsDir = join(import.meta.dir, '../migrations');
    const migrations = readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort();

    for (const file of migrations) {
      for (const statement of readFileSync(join(migrationsDir, file), 'utf8').split('--> statement-breakpoint')) {
        if (statement.trim()) db.run(statement);
      }
    }

    const tableNames = (db.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((row) => row.name);
    for (const table of ['users', 'sessions', 'characters', 'weapons', 'summons', 'grids', 'teams', 'setup_guides']) {
      expect(tableNames).toContain(table);
    }
    expect(migrations.at(-1)).toBe('0008_setup_guides.sql');
    db.close();
  });
});
