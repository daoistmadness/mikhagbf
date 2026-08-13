import { describe, expect, test } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import * as schema from '../app/db/schema';
import { deleteSummonCopy, deleteWeaponCopy, listAllSummonsForRoster, listAllWeaponsForRoster, listSummons, listWeapons, upsertSummonCopy, upsertWeaponCopy } from '../app/lib/services/inventory';
import { createCountingTestDb, createTestDb, seedUser } from './helpers/test-db';

describe('Inventory Service (Weapons & Summons)', () => {
  test('weapon and summon copy inventory is user-scoped and preserves transcendence separately from stars', async () => {
    const db = createTestDb();
    const userId = 'p1-inventory-user';
    const otherUserId = 'p1-other-inventory-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [weapon] = await db.insert(schema.weapons).values({ name: 'P1 Weapon', element: 'Fire', type: 'Sword', series: 'Omega' }).returning();
    const [summon] = await db.insert(schema.summons).values({ name: 'P1 Summon', element: 'Fire', series: 'Omega' }).returning();
    await upsertWeaponCopy(db as any, userId, weapon.id, { stars: 5, transcendence_level: 3, quantity: 2, notes: 'mainhand' });
    await upsertWeaponCopy(db as any, otherUserId, weapon.id, { stars: 4, transcendence_level: 1, quantity: 1 });
    await upsertSummonCopy(db as any, userId, summon.id, { stars: 4, transcendence_level: 2, quantity: 1 });
    const weaponsForUser = await listWeapons(db as any, userId, { limit: 50, offset: 0, ownedOnly: true });
    const summonsForUser = await listSummons(db as any, userId, { limit: 50, offset: 0, ownedOnly: true });
    expect(weaponsForUser.data[0].copies).toHaveLength(1);
    expect(weaponsForUser.data[0].copies[0].stars).toBe(5);
    expect(weaponsForUser.data[0].copies[0].transcendenceLevel).toBe(3);
    expect(summonsForUser.data[0].copies[0].stars).toBe(4);
    expect(summonsForUser.data[0].copies[0].transcendenceLevel).toBe(2);
  });

  test('inventory pages of 100 stay within D1 bind-variable limits', async () => {
    const db = createTestDb();
    const userId = 'p1-inventory-page-user';
    await seedUser(db, userId);
    const summonRows = Array.from({ length: 100 }, (_, index) => ({ name: `P1 Page Summon ${index}`, element: 'Fire' as const, series: 'Omega' as const }));
    const weaponRows = Array.from({ length: 100 }, (_, index) => ({ name: `P1 Page Weapon ${index}`, element: 'Fire' as const, type: 'Sword' as const, series: 'Omega' as const }));
    await db.insert(schema.summons).values(summonRows);
    await db.insert(schema.weapons).values(weaponRows);

    const summonsPage = await listSummons(db as any, userId, { limit: 100, offset: 0 });
    const weaponsPage = await listWeapons(db as any, userId, { limit: 100, offset: 0 });

    expect(summonsPage.data).toHaveLength(100);
    expect(weaponsPage.data).toHaveLength(100);
    expect(summonsPage.total).toBe(100);
    expect(weaponsPage.total).toBe(100);
  });

  test('full weapon and summon retrieval searches beyond 100 while preserving copy isolation', async () => {
    const db = createTestDb();
    const userId = 'full-roster-inventory-user';
    const otherUserId = 'full-roster-other-inventory-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);

    const [targetWeapon] = await db.insert(schema.weapons).values({ name: 'Full Registry Weapon Target', element: 'Water', type: 'Sword', series: 'Omega', updatedAt: 1 }).returning();
    await db.insert(schema.weapons).values(Array.from({ length: 150 }, (_, index) => ({ name: `Full Registry Weapon ${index}`, element: 'Fire' as const, type: 'Sword' as const, series: 'Omega' as const, updatedAt: 1 })));
    await upsertWeaponCopy(db as any, userId, targetWeapon.id, { stars: 5, quantity: 2 });
    await upsertWeaponCopy(db as any, otherUserId, targetWeapon.id, { stars: 4, quantity: 7 });

    const [targetSummon] = await db.insert(schema.summons).values({ name: 'Full Registry Summon Target', element: 'Water', series: 'Omega', updatedAt: 1 }).returning();
    await db.insert(schema.summons).values(Array.from({ length: 150 }, (_, index) => ({ name: `Full Registry Summon ${index}`, element: 'Fire' as const, series: 'Omega' as const, updatedAt: 1 })));
    await upsertSummonCopy(db as any, userId, targetSummon.id, { stars: 4, quantity: 3 });
    await upsertSummonCopy(db as any, otherUserId, targetSummon.id, { stars: 3, quantity: 9 });

    const boundedWeapons = await listWeapons(db as any, userId, { limit: 100, offset: 0 });
    const fullWeapons = await listAllWeaponsForRoster(db as any, userId);
    const fullWaterWeapons = await listAllWeaponsForRoster(db as any, userId, { element: 'Water' });
    expect(boundedWeapons.data.some((row: any) => row.id === targetWeapon.id)).toBe(false);
    expect(fullWeapons.data).toHaveLength(151);
    expect(fullWeapons.data.find((row: any) => row.id === targetWeapon.id)).toMatchObject({ isOwned: true, totalCopies: 2 });
    expect(fullWeapons.data.find((row: any) => row.id === targetWeapon.id)?.copies).toHaveLength(1);
    expect(fullWeapons.data.find((row: any) => row.id === targetWeapon.id)?.copies[0].stars).toBe(5);
    expect(fullWaterWeapons.data.map((row: any) => row.id)).toEqual([targetWeapon.id]);

    const boundedSummons = await listSummons(db as any, userId, { limit: 100, offset: 0 });
    const fullSummons = await listAllSummonsForRoster(db as any, userId);
    const fullWaterSummons = await listAllSummonsForRoster(db as any, userId, { element: 'Water' });
    expect(boundedSummons.data.some((row: any) => row.id === targetSummon.id)).toBe(false);
    expect(fullSummons.data).toHaveLength(151);
    expect(fullSummons.data.find((row: any) => row.id === targetSummon.id)).toMatchObject({ isOwned: true, totalCopies: 3 });
    expect(fullSummons.data.find((row: any) => row.id === targetSummon.id)?.copies).toHaveLength(1);
    expect(fullSummons.data.find((row: any) => row.id === targetSummon.id)?.copies[0].stars).toBe(4);
    expect(fullWaterSummons.data.map((row: any) => row.id)).toEqual([targetSummon.id]);
  });

  test('full weapon retrieval batches copy lookups instead of querying once per registry row', async () => {
    const counted = createCountingTestDb();
    const db = counted.db;
    const userId = 'full-roster-batch-user';
    await seedUser(db, userId);
    await db.insert(schema.weapons).values(Array.from({ length: 150 }, (_, index) => ({ name: `Full Batch Weapon ${index}`, element: 'Fire' as const, type: 'Sword' as const, series: 'Omega' as const, updatedAt: 1 })));
    counted.resetQueryCount();

    const result = await listAllWeaponsForRoster(db as any, userId);

    expect(result.data).toHaveLength(150);
    expect(counted.getQueryCount()).toBe(3);
  });

  test('RESTRICT delete enforcement returns appropriate error codes when weapon or summon copy is linked in grid slot', async () => {
    const db = createTestDb();
    const userId = 'restrict-inventory-user';
    await seedUser(db, userId);

    const [wep] = await db.insert(schema.weapons).values({ name: 'Restrict Sword', element: 'Fire', type: 'Sword', series: 'Omega' }).returning();
    await upsertWeaponCopy(db as any, userId, wep.id, { stars: 5, quantity: 1 });
    const copy = (await db.select().from(schema.weaponCopies).where(and(eq(schema.weaponCopies.userId, userId), eq(schema.weaponCopies.weaponId, wep.id)))).find((c) => c.stars === 5)!;

    const [sum] = await db.insert(schema.summons).values({ name: 'Restrict Summon', element: 'Fire', series: 'Omega' }).returning();
    await upsertSummonCopy(db as any, userId, sum.id, { stars: 4, quantity: 1 });
    const sumCopy = (await db.select().from(schema.summonCopies).where(and(eq(schema.summonCopies.userId, userId), eq(schema.summonCopies.summonId, sum.id)))).find((c) => c.stars === 4)!;

    const [grid] = await db.insert(schema.grids).values({ userId, element: 'Fire', name: 'Restrict Test Grid' }).returning();
    await db.insert(schema.gridWeapons).values({ gridId: grid.id, slotType: 'mainhand', slotIndex: 0, weaponId: wep.id, weaponCopyId: copy.id });
    await db.insert(schema.gridSummons).values({ gridId: grid.id, slotType: 'main', slotIndex: 0, summonId: sum.id, summonCopyId: sumCopy.id });

    // 1. Weapon copy delete blocked while in grid slot
    await expect(deleteWeaponCopy(db as any, userId, wep.id, 5)).rejects.toMatchObject({ status: 409, code: 'WEAPON_IN_GRID' });

    // 2. Summon copy delete blocked while in grid slot
    await expect(deleteSummonCopy(db as any, userId, sum.id, 4)).rejects.toMatchObject({ status: 409, code: 'SUMMON_IN_GRID' });
  });
});
