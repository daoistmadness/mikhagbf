import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { eq } from 'drizzle-orm';
import * as schema from '../app/db/schema';
import { seedNewUser } from '../app/lib/services/registration';
import { bulkUpdateCharacters } from '../app/lib/services/characters';
import { upsertSummonCopy, upsertWeaponCopy } from '../app/lib/services/inventory';
import { createGrid, upsertGridSlot } from '../app/lib/services/grids';
import { createTeam } from '../app/lib/services/teams';
import { getDailyPeriodKey, upsertRecurringStatus } from '../app/lib/services/recurring-tasks';
import { buildRosterExport } from '../app/lib/services/export';

function createTestDb() {
  const sqlite = new Database(':memory:');
  sqlite.run('PRAGMA foreign_keys = ON');
  const migrationsDir = join(import.meta.dir, '../../migrations');
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
    for (const statement of readFileSync(join(migrationsDir, file), 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) sqlite.run(statement);
    }
  }
  return drizzle(sqlite, { schema });
}

async function seedUser(db: ReturnType<typeof createTestDb>, id: string) {
  await db.insert(schema.users).values({
    id,
    tokenHash: `hash-${id}`,
    pinHash: `pin-${id}`,
    pinSet: true,
    createdAt: Date.now(),
    updatedAt: Date.now()
  });
  await seedNewUser(db as any, id);
}

describe('Item 3: Live-Write Export Diff Verification', () => {
  test('live mutation workflow generates canonical roster export with zero diffs', async () => {
    const db = createTestDb();
    const userId = 'live-write-export-user';
    await seedUser(db, userId);

    // 1. Seed registry rows for weapons, summons, characters
    const [wep1] = await db.insert(schema.weapons).values({ name: 'Ixaba', element: 'Fire', type: 'Katana', series: 'Primal', isHighlanderEligible: true }).returning();
    const [wep2] = await db.insert(schema.weapons).values({ name: 'Ray of Zhuque', element: 'Fire', type: 'Katana', series: 'Other', isHighlanderEligible: true }).returning();
    const [wep3] = await db.insert(schema.weapons).values({ name: 'Leviathan Scepter', element: 'Water', type: 'Staff', series: 'Omega', isHighlanderEligible: true }).returning();

    const [sum1] = await db.insert(schema.summons).values({ name: 'Agni', element: 'Fire', series: 'Primal' }).returning();
    const [sum2] = await db.insert(schema.summons).values({ name: 'Varuna', element: 'Water', series: 'Primal' }).returning();

    const [char1] = await db.insert(schema.characters).values({ name: 'Zeta', element: 'Fire', version: 'Standard' }).returning();
    const [char2] = await db.insert(schema.characters).values({ name: 'Beatrix', element: 'Fire', version: 'Standard' }).returning();

    // 2. Perform live user-level copy mutations (weapons & summons)
    await upsertWeaponCopy(db as any, userId, wep1.id, { stars: 4, quantity: 1, skill_level: 15, plus_marks: 300, awakening_type: 'Attack', awakening_level: 8 });
    await upsertWeaponCopy(db as any, userId, wep2.id, { stars: 5, quantity: 2, skill_level: 20 });
    await upsertWeaponCopy(db as any, userId, wep3.id, { stars: 3, quantity: 1 });

    await upsertSummonCopy(db as any, userId, sum1.id, { stars: 5, transcendence_level: 5, plus_marks: 99, sub_aura_relevance: true });
    await upsertSummonCopy(db as any, userId, sum2.id, { stars: 4, sub_aura_relevance: false });

    await bulkUpdateCharacters(db as any, userId, [
      { id: char1.id, is_owned: true, level: 100, awakening_level: 9, notes: 'Core Fire attacker' },
      { id: char2.id, is_owned: true, level: 80, notes: 'Support' }
    ]);

    // 3. Build 2 grids across elements via grid service (including Highlander duplicate test)
    const fireGrid = (await createGrid(db as any, userId, { element: 'Fire', name: 'Fire Primal Grid', highlanderEnabled: true })).data;
    const waterGrid = (await createGrid(db as any, userId, { element: 'Water', name: 'Water Magna Grid', highlanderEnabled: false })).data;

    // Slot weapons & summons into Fire Grid (Mainhand + basic duplicate to test highlander output)
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: fireGrid.id, slotType: 'mainhand', slotIndex: 0, weaponId: wep1.id, stars: 4 });
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: fireGrid.id, slotType: 'basic', slotIndex: 0, weaponId: wep1.id, stars: 4 }); // Duplicate basic -> invalidates highlander
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: fireGrid.id, slotType: 'basic', slotIndex: 1, weaponId: wep2.id, stars: 5 });
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: fireGrid.id, slotType: 'main', slotIndex: 0, summonId: sum1.id, stars: 5, transcendenceLevel: 5 });

    // Slot Water Grid
    await upsertGridSlot(db as any, userId, 'Water', { gridId: waterGrid.id, slotType: 'mainhand', slotIndex: 0, weaponId: wep3.id, stars: 3 });
    await upsertGridSlot(db as any, userId, 'Water', { gridId: waterGrid.id, slotType: 'main', slotIndex: 0, summonId: sum2.id, stars: 4 });


    // 4. Build team via team service
    const fireTeam = (await createTeam(db as any, userId, {
      name: 'Fire Burst Team',
      element: 'Fire',
      type: 'Burst',
      mcClass: 'Viking',
      mcSkills: ['Vinland', 'Freezing Blade', 'Job Skill 3'],
      gridId: fireGrid.id,
      characters: [
        { characterId: char1.id, slotIndex: 0, isEssential: true, slotRole: 'Standard' },
        { characterId: char2.id, slotIndex: 1, isEssential: false, slotRole: 'Sacrifice' }
      ]
    })).data;

    // 5. Complete and customize recurring task
    const periodKey = getDailyPeriodKey();
    await upsertRecurringStatus(db as any, userId, 1, periodKey, { isCompleted: true });

    // 6. Build export payload
    const exportResult = await buildRosterExport(db as any, userId);

    // 7. Verify Export Contract Assertions
    expect(exportResult.schema_version).toBe('1.0.0');
    expect(exportResult.summary.counts.characters).toBe(2);
    expect(exportResult.summary.counts.weapons).toBe(3);
    expect(exportResult.summary.counts.summons).toBe(2);
    expect(exportResult.summary.counts.teams).toBe(1);

    // Verify Grids in export
    expect(exportResult.grids.length).toBe(2);
    const exportedFireGrid = exportResult.grids.find((g: any) => g.id === fireGrid.id);
    expect(exportedFireGrid).toBeDefined();
    expect(exportedFireGrid.element).toBe('Fire');
    expect(exportedFireGrid.highlander_enabled).toBe(true);
    expect(exportedFireGrid.highlander_ready).toBe(false); // Because duplicate Ixaba in basic slot!
    expect(exportedFireGrid.weapons.length).toBe(3);
    expect(exportedFireGrid.summons.length).toBe(1);

    // Verify Teams in export
    expect(exportResult.teams.length).toBe(1);
    expect(exportResult.teams[0].id).toBe(fireTeam.id);
    expect(exportResult.teams[0].grid_id).toBe(fireGrid.id);
    expect(exportResult.teams[0].mc_class).toBe('Viking');
    expect(exportResult.teams[0].characters.length).toBe(2);
    expect(exportResult.teams[0].characters[0].is_essential).toBe(true);
    expect(exportResult.teams[0].characters[1].slot_role).toBe('Sacrifice');

    // Verify Weapon copies in export
    const exportedWeapon1 = exportResult.weapons.find((w: any) => w.id === wep1.id);
    expect(exportedWeapon1).toBeDefined();
    expect(exportedWeapon1.copies.length).toBe(1);
    expect(exportedWeapon1.copies[0].plus_marks).toBe(300);
    expect(exportedWeapon1.copies[0].awakening_type).toBe('Attack');

    // Verify Summon copies in export
    const exportedSummon1 = exportResult.summons.find((s: any) => s.id === sum1.id);
    expect(exportedSummon1).toBeDefined();
    expect(exportedSummon1.copies.length).toBe(1);
    expect(exportedSummon1.copies[0].transcendence_level).toBe(5);
    expect(exportedSummon1.copies[0].sub_aura_relevance).toBe(true);

    // Verify zero structure or field errors
    expect(exportResult.user_profile).toBeDefined();
    expect(exportResult.unite_and_fight).toBeDefined();
    expect(exportResult.eternals.length).toBe(12);
    expect(exportResult.evokers.length).toBe(10);
  });
});
