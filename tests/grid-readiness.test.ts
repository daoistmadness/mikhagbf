import { describe, test, expect, beforeEach } from 'bun:test';
import { createTestDb, seedTestUser, TEST_USER_ID } from './helpers/test-db';
import { buildGridChecklist } from '../src/lib/server/services/readiness-service';
import {
  grids,
  weapons,
  summons,
  gridWeapons,
  gridSummons
} from '../schema';

let db: ReturnType<typeof createTestDb>;

// Helper to seed registry items for testing
let cane: any, primalWep: any, opus: any, draconic: any, astral: any, ultima: any, seraphic: any, nwf: any, lightStaff: any;
let colossus: any, zephyrus: any, bahamut: any;

beforeEach(async () => {
  db = createTestDb();
  await seedTestUser(db, TEST_USER_ID);

  // Seed weapons
  const weaponRows: (typeof weapons.$inferInsert)[] = [
    { name: 'Colossus Cane Omega', element: 'Fire', type: 'Staff', series: 'Omega', isHighlanderEligible: true },
    { name: 'Gisen Al-Abad', element: 'Fire', type: 'Gun', series: 'Primal', isHighlanderEligible: true },
    { name: 'Scythe of Repudiation', element: 'Fire', type: 'Axe', series: 'Dark Opus', isHighlanderEligible: true },
    { name: 'Draconic Fire Axe', element: 'Fire', type: 'Axe', series: 'Draconic', isHighlanderEligible: true },
    { name: 'Solais Astral', element: 'Fire', type: 'Sword', series: 'Astral', isHighlanderEligible: true },
    { name: 'Ultima Sword', element: 'Fire', type: 'Sword', series: 'Ultima', isHighlanderEligible: true },
    { name: 'Seraphic Harp', element: 'Fire', type: 'Harp', series: 'Seraphic', isHighlanderEligible: true },
    { name: 'NWF Sword', element: 'Fire', type: 'Sword', series: 'NWF', isHighlanderEligible: true },
    { name: 'Altruism-Soul Staff', element: 'Light', type: 'Staff', series: 'Other', isHighlanderEligible: true }
  ];

  [cane, primalWep, opus, draconic, astral, ultima, seraphic, nwf, lightStaff] = await db
    .insert(weapons)
    .values(weaponRows)
    .returning();

  // Seed summons
  const summonRows: (typeof summons.$inferInsert)[] = [
    { name: 'Colossus Omega', element: 'Fire', series: 'Omega' },
    { name: 'Zephyrus Primal', element: 'Fire', series: 'Primal' },
    { name: 'Bahamut', element: 'Fire', series: 'Providence' }
  ];

  [colossus, zephyrus, bahamut] = await db
    .insert(summons)
    .values(summonRows)
    .returning();
});

describe('Grid Readiness Checks validation rules', () => {
  test('Empty grid reports missing mainhand/summons/slots', async () => {
    const [grid] = await db
      .insert(grids)
      .values({
        userId: TEST_USER_ID,
        name: 'Empty Grid',
        element: 'Fire',
        category: 'FA'
      })
      .returning();

    const weaponsById = new Map<number, any>([
      [cane.id, cane], [primalWep.id, primalWep], [opus.id, opus], [draconic.id, draconic], [astral.id, astral], [ultima.id, ultima], [seraphic.id, seraphic], [nwf.id, nwf]
    ]);
    const summonsById = new Map<number, any>([
      [colossus.id, colossus], [zephyrus.id, zephyrus], [bahamut.id, bahamut]
    ]);

    const checklist = buildGridChecklist(grid, [], [], weaponsById, summonsById);

    const mainhandCheck = checklist.find(c => c.check === 'Mainhand weapon selected');
    expect(mainhandCheck?.status).toBe('critical');

    const mainSummonCheck = checklist.find(c => c.check === 'Main summon selected');
    expect(mainSummonCheck?.status).toBe('critical');

    const friendSummonCheck = checklist.find(c => c.check === 'Friend summon selected');
    expect(friendSummonCheck?.status).toBe('critical');

    const slotCheck = checklist.find(c => c.check === 'Weapon slots filled');
    expect(slotCheck?.status).toBe('critical');
  });

  test('Grid with two Dark Opus weapons reports duplicate Opus warning', async () => {
    const [grid] = await db.insert(grids).values({ userId: TEST_USER_ID, name: 'Opus Grid', element: 'Fire' }).returning();

    // Equipping two Dark Opus weapons
    const wSlots = [
      { slotType: 'mainhand', weaponId: cane.id, stars: 3, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: opus.id, stars: 4, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: opus.id, stars: 5, transcendenceLevel: 0 } // Duplicate opus
    ] as any[];

    const weaponsById = new Map<number, any>([[cane.id, cane], [opus.id, opus]]);
    const checklist = buildGridChecklist(grid, wSlots, [], weaponsById, new Map());

    const opusCheck = checklist.find(c => c.check === 'Dark Opus weapon limit');
    expect(opusCheck?.status).toBe('warning');
    expect(opusCheck?.message).toContain('Multiple Dark Opus');
  });

  test('Grid with off-element basic weapon reports warning', async () => {
    const [grid] = await db.insert(grids).values({ userId: TEST_USER_ID, name: 'Off Element Grid', element: 'Fire' }).returning();
    const wSlots = [
      { slotType: 'mainhand', slotIndex: 0, weaponId: lightStaff.id, stars: 4, transcendenceLevel: 0 },
      { slotType: 'basic', slotIndex: 3, weaponId: lightStaff.id, stars: 4, transcendenceLevel: 0 },
      { slotType: 'extra', slotIndex: 1, weaponId: cane.id, stars: 5, transcendenceLevel: 0 }
    ] as any[];
    const weaponsById = new Map<number, any>([[cane.id, cane], [lightStaff.id, lightStaff]]);

    const checklist = buildGridChecklist(grid, wSlots, [], weaponsById, new Map());
    const offElementCheck = checklist.find(c => c.check === 'off_element_weapons');

    expect(offElementCheck?.status).toBe('warning');
    expect(offElementCheck?.message).toContain('Slot(s) 3');
    expect(offElementCheck?.message).toContain('Altruism-Soul Staff');
    expect(offElementCheck?.message).not.toContain('Slot(s) 0');
  });

  test('Grid with Opus + Draconic reports conflict warning', async () => {
    const [grid] = await db.insert(grids).values({ userId: TEST_USER_ID, name: 'Conflict Grid', element: 'Fire' }).returning();

    const wSlots = [
      { slotType: 'mainhand', weaponId: cane.id, stars: 3, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: opus.id, stars: 4, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: draconic.id, stars: 4, transcendenceLevel: 0 }
    ] as any[];

    const weaponsById = new Map<number, any>([[cane.id, cane], [opus.id, opus], [draconic.id, draconic]]);
    const checklist = buildGridChecklist(grid, wSlots, [], weaponsById, new Map());

    const conflictCheck = checklist.find(c => c.check === 'Dark Opus & Draconic exclusivity');
    expect(conflictCheck?.status).toBe('warning');
  });

  test('Grid with missing Seraphic reports warning unless 5-star Opus is present', async () => {
    const [grid] = await db.insert(grids).values({ userId: TEST_USER_ID, name: 'Seraphic check Grid', element: 'Fire' }).returning();

    const wSlots = [
      { slotType: 'mainhand', weaponId: cane.id, stars: 3, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: opus.id, stars: 4, transcendenceLevel: 0 } // Opus at 4 stars
    ] as any[];

    const weaponsById = new Map<number, any>([[cane.id, cane], [opus.id, opus]]);
    const checklist1 = buildGridChecklist(grid, wSlots, [], weaponsById, new Map());

    const seraphicCheck1 = checklist1.find(c => c.check === 'Seraphic or 5★ Dark Opus');
    expect(seraphicCheck1?.status).toBe('warning');

    // Update Opus to 5 stars
    const wSlots2 = [
      { slotType: 'mainhand', weaponId: cane.id, stars: 3, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: opus.id, stars: 5, transcendenceLevel: 0 } // Opus at 5 stars
    ] as any[];
    const checklist2 = buildGridChecklist(grid, wSlots2, [], weaponsById, new Map());

    const seraphicCheck2 = checklist2.find(c => c.check === 'Seraphic or 5★ Dark Opus');
    expect(seraphicCheck2?.status).toBe('ok');
  });

  test('Omega main summon with mostly Primal weapons reports mismatch', async () => {
    const [grid] = await db.insert(grids).values({ userId: TEST_USER_ID, name: 'Omega Summon Grid', element: 'Fire' }).returning();

    const wSlots = [
      { slotType: 'mainhand', weaponId: cane.id, stars: 3, transcendenceLevel: 0 }, // Omega
      { slotType: 'basic', weaponId: primalWep.id, stars: 4, transcendenceLevel: 0 }, // Primal
      { slotType: 'basic', weaponId: primalWep.id, stars: 4, transcendenceLevel: 0 }, // Primal
      { slotType: 'basic', weaponId: primalWep.id, stars: 4, transcendenceLevel: 0 }  // Primal
    ] as any[];

    const sSlots = [
      { slotType: 'main', summonId: colossus.id, stars: 5, transcendenceLevel: 0 } // Omega summon
    ] as any[];

    const weaponsById = new Map<number, any>([[cane.id, cane], [primalWep.id, primalWep]]);
    const summonsById = new Map<number, any>([[colossus.id, colossus]]);

    const checklist = buildGridChecklist(grid, wSlots, sSlots, weaponsById, summonsById);

    const alignmentCheck = checklist.find(c => c.check === 'Magna/Primal summon alignment');
    expect(alignmentCheck?.status).toBe('warning');
    expect(alignmentCheck?.message).toContain('Aura mismatch');
  });

  test('Primal main summon with mostly Omega weapons reports mismatch', async () => {
    const [grid] = await db.insert(grids).values({ userId: TEST_USER_ID, name: 'Primal Summon Grid', element: 'Fire' }).returning();

    const wSlots = [
      { slotType: 'mainhand', weaponId: primalWep.id, stars: 3, transcendenceLevel: 0 }, // Primal
      { slotType: 'basic', weaponId: cane.id, stars: 4, transcendenceLevel: 0 }, // Omega
      { slotType: 'basic', weaponId: cane.id, stars: 4, transcendenceLevel: 0 }, // Omega
      { slotType: 'basic', weaponId: cane.id, stars: 4, transcendenceLevel: 0 }  // Omega
    ] as any[];

    const sSlots = [
      { slotType: 'main', summonId: zephyrus.id, stars: 5, transcendenceLevel: 0 } // Primal summon
    ] as any[];

    const weaponsById = new Map<number, any>([[cane.id, cane], [primalWep.id, primalWep]]);
    const summonsById = new Map<number, any>([[zephyrus.id, zephyrus]]);

    const checklist = buildGridChecklist(grid, wSlots, sSlots, weaponsById, summonsById);

    const alignmentCheck = checklist.find(c => c.check === 'Magna/Primal summon alignment');
    expect(alignmentCheck?.status).toBe('warning');
    expect(alignmentCheck?.message).toContain('Aura mismatch');
  });

  test('Highlander duplicate detection still works', async () => {
    const [grid] = await db.insert(grids).values({ userId: TEST_USER_ID, name: 'Highlander Grid', element: 'Fire', highlanderEnabled: true }).returning();

    // Equipping duplicate weapon
    const wSlots = [
      { slotType: 'mainhand', weaponId: cane.id, stars: 3, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: primalWep.id, stars: 4, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: primalWep.id, stars: 4, transcendenceLevel: 0 } // Duplicate
    ] as any[];

    const weaponsById = new Map<number, any>([[cane.id, cane], [primalWep.id, primalWep]]);

    const checklist = buildGridChecklist(grid, wSlots, [], weaponsById, new Map());

    const hlCheck = checklist.find(c => c.check === 'Highlander grid validation');
    expect(hlCheck?.status).toBe('warning');
    expect(hlCheck?.message).toContain('duplicate Highlander weapons');
  });

  test('Valid-ish grid produces mostly ok/info checks', async () => {
    const [grid] = await db.insert(grids).values({ userId: TEST_USER_ID, name: 'Valid Grid', element: 'Fire' }).returning();

    const wSlots = [
      { slotType: 'mainhand', weaponId: cane.id, stars: 5, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: opus.id, stars: 4, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: astral.id, stars: 5, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: ultima.id, stars: 5, transcendenceLevel: 0 },
      { slotType: 'basic', weaponId: seraphic.id, stars: 4, transcendenceLevel: 0 }
    ] as any[];

    const sSlots = [
      { slotType: 'main', summonId: colossus.id, stars: 5, transcendenceLevel: 0 },
      { slotType: 'friend', summonId: colossus.id, stars: 5, transcendenceLevel: 0 }
    ] as any[];

    const weaponsById = new Map<number, any>([
      [cane.id, cane], [opus.id, opus], [astral.id, astral], [ultima.id, ultima], [seraphic.id, seraphic]
    ]);
    const summonsById = new Map<number, any>([[colossus.id, colossus]]);

    const checklist = buildGridChecklist(grid, wSlots, sSlots, weaponsById, summonsById);

    // Filter checks with non-ok status
    const issues = checklist.filter(c => c.status !== 'ok' && c.status !== 'info');
    expect(issues.length).toBe(0);
  });
});
