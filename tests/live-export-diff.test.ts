import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { eq } from 'drizzle-orm';
import * as schema from '../app/db/schema';
import { migrationEntries } from './helpers/migration-layout';
import { seedNewUser } from '../app/lib/services/registration';
import { bulkUpdateCharacters } from '../app/lib/services/characters';
import { upsertWeaponCopy } from '../app/lib/services/inventory';
import { createGrid, upsertGridSlot } from '../app/lib/services/grids';
import { buildRosterExport } from '../app/lib/services/export';

function createTestDb() {
  const sqlite = new Database(':memory:');
  sqlite.run('PRAGMA foreign_keys = ON');
  const migrationsDir = join(import.meta.dir, '../migrations');
  for (const migration of migrationEntries(migrationsDir)) {
    for (const statement of readFileSync(migration.sqlPath, 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) sqlite.run(statement);
    }
  }
  return drizzle({ client: sqlite });
}

describe('canonical export mutation parity', () => {
  test('serializes current live mutations into the promoted export contract', async () => {
    const db = createTestDb();
    const userId = 'live-export-user';
    await db.insert(schema.users).values({ id: userId, tokenHash: `hash-${userId}`, pinHash: `pin-${userId}`, pinSet: true, createdAt: Date.now(), updatedAt: Date.now() });
    await seedNewUser(db as any, userId);

    await db.insert(schema.weapons).values({ name: 'Ixaba', element: 'Fire', type: 'Katana', series: 'Primal', isHighlanderEligible: true });
    await db.insert(schema.characters).values({ name: 'Zeta', element: 'Fire', version: 'Standard' });
    const weapon = await db.select().from(schema.weapons).where(eq(schema.weapons.name, 'Ixaba')).get();
    const character = await db.select().from(schema.characters).where(eq(schema.characters.name, 'Zeta')).get();
    const grid = (await createGrid(db as any, userId, { element: 'Fire', name: 'Fire export grid', highlanderEnabled: true })).data as any;
    expect(weapon?.id).toBeDefined();
    expect(character?.id).toBeDefined();

    await upsertWeaponCopy(db as any, userId, weapon!.id, { stars: 5, quantity: 1, skill_level: 15, plus_marks: 3 });
    await bulkUpdateCharacters(db as any, userId, [{ id: character!.id, is_owned: true, level: 100 }]);
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 0, weaponId: weapon!.id, stars: 5 });

    const payload = await buildRosterExport(db as any, userId);
    expect(payload.meta.schema_version).toBe('2.2.0');
    expect(payload.summary.payload_stats).toMatchObject({ characters: 1, owned_characters: 1, weapons_exported: 1 });
    expect(payload.characters[0]).toMatchObject({ id: character!.id, is_owned: true, level: 100 });
    expect(payload.weapons.find((row: any) => row.id === weapon!.id)?.copies[0]).toMatchObject({ plus_marks: 3, skill_level: 15 });
    expect(payload.grids.Fire.find((row: any) => row.id === grid.id)?.weapons.basic[0]).toMatchObject({ weapon: { id: weapon!.id } });
  });
});
