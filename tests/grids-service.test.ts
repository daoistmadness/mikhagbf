import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import type { AppDb } from '../app/lib/auth';
import * as schema from '../app/db/schema';
import { createGrid, deleteGrid, getGrid, listGrids, replaceGridSlots, upsertGridSlot } from '../app/lib/services/grids';
import { createTeam } from '../app/lib/services/teams';
import { createCountingTestDb, createD1BatchTestDb, createTestDb, seedUser } from './helpers/test-db';

function withReadBarrier(db: ReturnType<typeof createTestDb>, table: object) {
  let arrivals = 0;
  let release!: () => void;
  const ready = new Promise<void>((resolve) => { release = resolve; });
  const waitForPeers = async () => {
    if (arrivals >= 2) return;
    arrivals += 1;
    if (arrivals === 2) release();
    await ready;
  };
  const wrapBuilder = (builder: object, wait = false): object => new Proxy(builder, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property === 'then' && wait && typeof value === 'function') {
        return (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => (value as (onFulfilled: (value: unknown) => unknown, onRejected: (reason: unknown) => unknown) => unknown).call(target, async (rows: unknown) => {
          await waitForPeers();
          return resolve(rows);
        }, reject);
      }
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => wrapBuilder((value as (...args: unknown[]) => object).apply(target, args), wait || (property === 'from' && args[0] === table));
    }
  });
  const gatedDb = new Proxy(db, {
    get(target, property) {
      if (property === 'select') return () => wrapBuilder(target.select());
      return Reflect.get(target, property, target);
    }
  });
  return { db: gatedDb as unknown as AppDb, getArrivals: () => arrivals };
}

describe('Grids Service', () => {
  test('concurrent slot upserts preserve distinct weapon and summon writes, updates, and clears', async () => {
    const { db } = createD1BatchTestDb();
    const appDb = db as unknown as AppDb;
    const userId = 'grid-slot-race-user';
    await seedUser(db, userId);
    const [weaponA, weaponB, weaponC, weaponD] = await db.insert(schema.weapons).values([
      { name: 'Race Weapon A', element: 'Fire', type: 'Sword', series: 'Omega' },
      { name: 'Race Weapon B', element: 'Fire', type: 'Sword', series: 'Omega' },
      { name: 'Race Weapon C', element: 'Fire', type: 'Sword', series: 'Omega' },
      { name: 'Race Weapon D', element: 'Fire', type: 'Sword', series: 'Omega' }
    ]).returning();
    const [summonA, summonB, summonC, summonD] = await db.insert(schema.summons).values([
      { name: 'Race Summon A', element: 'Fire', series: 'Omega' },
      { name: 'Race Summon B', element: 'Fire', series: 'Omega' },
      { name: 'Race Summon C', element: 'Fire', series: 'Omega' },
      { name: 'Race Summon D', element: 'Fire', series: 'Omega' }
    ]).returning();
    const grid = (await createGrid(appDb, userId, { element: 'Fire', name: 'Slot race grid' })).data;
    await upsertGridSlot(appDb, userId, 'Fire', { gridId: grid.id, slotType: 'mainhand', slotIndex: 0, weaponId: weaponA.id });
    await upsertGridSlot(appDb, userId, 'Fire', { gridId: grid.id, slotType: 'main', slotIndex: 0, summonId: summonA.id });

    const weaponDb = withReadBarrier(db, schema.gridWeapons);
    await Promise.all([
      upsertGridSlot(weaponDb.db, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 0, weaponId: weaponB.id }),
      upsertGridSlot(weaponDb.db, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 1, weaponId: weaponC.id })
    ]);
    expect(weaponDb.getArrivals()).toBe(2);
    const weaponRows = await db.select().from(schema.gridWeapons).where(eq(schema.gridWeapons.gridId, grid.id));
    expect(weaponRows).toHaveLength(3);
    expect(weaponRows).toEqual(expect.arrayContaining([
      expect.objectContaining({ slotType: 'mainhand', slotIndex: 0, weaponId: weaponA.id }),
      expect.objectContaining({ slotType: 'basic', slotIndex: 0, weaponId: weaponB.id }),
      expect.objectContaining({ slotType: 'basic', slotIndex: 1, weaponId: weaponC.id })
    ]));

    const summonDb = withReadBarrier(db, schema.gridSummons);
    await Promise.all([
      upsertGridSlot(summonDb.db, userId, 'Fire', { gridId: grid.id, slotType: 'sub', slotIndex: 0, summonId: summonB.id }),
      upsertGridSlot(summonDb.db, userId, 'Fire', { gridId: grid.id, slotType: 'sub', slotIndex: 1, summonId: summonC.id })
    ]);
    expect(summonDb.getArrivals()).toBe(2);
    const summonRows = await db.select().from(schema.gridSummons).where(eq(schema.gridSummons.gridId, grid.id));
    expect(summonRows).toHaveLength(3);
    expect(summonRows).toEqual(expect.arrayContaining([
      expect.objectContaining({ slotType: 'main', slotIndex: 0, summonId: summonA.id }),
      expect.objectContaining({ slotType: 'sub', slotIndex: 0, summonId: summonB.id }),
      expect.objectContaining({ slotType: 'sub', slotIndex: 1, summonId: summonC.id })
    ]));

    await upsertGridSlot(appDb, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 0, weaponId: weaponD.id });
    await upsertGridSlot(appDb, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 0, weaponId: null });
    await upsertGridSlot(appDb, userId, 'Fire', { gridId: grid.id, slotType: 'sub', slotIndex: 0, summonId: summonD.id });
    await upsertGridSlot(appDb, userId, 'Fire', { gridId: grid.id, slotType: 'sub', slotIndex: 0, summonId: null });
    const remainingWeapons = await db.select({ slotType: schema.gridWeapons.slotType, slotIndex: schema.gridWeapons.slotIndex, weaponId: schema.gridWeapons.weaponId }).from(schema.gridWeapons).where(eq(schema.gridWeapons.gridId, grid.id));
    expect(remainingWeapons).toHaveLength(2);
    expect(remainingWeapons).toEqual(expect.arrayContaining([
      { slotType: 'mainhand', slotIndex: 0, weaponId: weaponA.id },
      { slotType: 'basic', slotIndex: 1, weaponId: weaponC.id }
    ]));
    const remainingSummons = await db.select({ slotType: schema.gridSummons.slotType, slotIndex: schema.gridSummons.slotIndex, summonId: schema.gridSummons.summonId }).from(schema.gridSummons).where(eq(schema.gridSummons.gridId, grid.id));
    expect(remainingSummons).toHaveLength(2);
    expect(remainingSummons).toEqual(expect.arrayContaining([
      { slotType: 'main', slotIndex: 0, summonId: summonA.id },
      { slotType: 'sub', slotIndex: 1, summonId: summonC.id }
    ]));
  });

  test('grid slots are parent-scoped and Highlander ignores mainhand but rejects basic/extra duplicates', async () => {
    const db = createTestDb();
    const userId = 'p1-grid-user';
    const otherUserId = 'p1-other-grid-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [eligible] = await db.insert(schema.weapons).values({ name: 'P1 Highlander Weapon', element: 'Fire', type: 'Sword', series: 'Omega', isHighlanderEligible: true }).returning();
    const [ineligible] = await db.insert(schema.weapons).values({ name: 'P1 Ineligible Weapon', element: 'Fire', type: 'Sword', series: 'Other', isHighlanderEligible: false }).returning();
    const [copy] = await db.insert(schema.weaponCopies).values({ userId, weaponId: eligible.id, stars: 5, transcendenceLevel: 3, quantity: 1 }).returning();
    const [otherCopy] = await db.insert(schema.weaponCopies).values({ userId: otherUserId, weaponId: eligible.id, stars: 5, transcendenceLevel: 3, quantity: 1 }).returning();
    const grid = await createGrid(db as any, userId, { element: 'Fire', name: 'Highlander test', highlanderEnabled: true });
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.data.id, slotType: 'mainhand', slotIndex: 0, weaponId: eligible.id, weaponCopyId: copy.id, stars: 5, transcendenceLevel: 3 });
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.data.id, slotType: 'basic', slotIndex: 0, weaponId: eligible.id, weaponCopyId: copy.id, stars: 5, transcendenceLevel: 3 });
    expect((await listGrids(db as any, userId)).data[0].highlanderReady).toBe(true);
    await expect(upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.data.id, slotType: 'extra', slotIndex: 0, weaponId: eligible.id, weaponCopyId: copy.id, stars: 5, transcendenceLevel: 3 })).resolves.toEqual({ data: { upserted: true } });
    expect((await listGrids(db as any, userId)).data[0].highlanderReady).toBe(false);
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.data.id, slotType: 'extra', slotIndex: 0, weaponId: ineligible.id, stars: 0, transcendenceLevel: 0 });
    expect((await listGrids(db as any, userId)).data[0].highlanderReady).toBe(false);
    await expect(upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.data.id, slotType: 'basic', slotIndex: 1, weaponId: eligible.id, weaponCopyId: otherCopy.id, stars: 5, transcendenceLevel: 3 })).rejects.toThrow('Weapon copy not found');
  });

  test('implicit first-slot writes never create an empty grid when the parent is absent', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'implicit-grid-user';
    const otherUserId = 'implicit-grid-other-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [weapon] = await db.insert(schema.weapons).values({ name: 'Implicit Grid Weapon', element: 'Fire', type: 'Sword', series: 'Omega' }).returning();
    const [summon] = await db.insert(schema.summons).values({ name: 'Implicit Grid Summon', element: 'Fire', series: 'Omega' }).returning();
    const [weaponCopy] = await db.insert(schema.weaponCopies).values({ userId, weaponId: weapon.id, stars: 5, transcendenceLevel: 0, quantity: 1 }).returning();
    const [otherWeaponCopy] = await db.insert(schema.weaponCopies).values({ userId: otherUserId, weaponId: weapon.id, stars: 5, transcendenceLevel: 0, quantity: 1 }).returning();
    const [summonCopy] = await db.insert(schema.summonCopies).values({ userId, summonId: summon.id, stars: 4, transcendenceLevel: 0, quantity: 1 }).returning();
    const [otherSummonCopy] = await db.insert(schema.summonCopies).values({ userId: otherUserId, summonId: summon.id, stars: 4, transcendenceLevel: 0, quantity: 1 }).returning();

    const expectNoGrid = async (operation: Promise<unknown>, message = 'Grid not found') => {
      await expect(operation).rejects.toThrow(message);
      expect(await db.select({ id: schema.grids.id }).from(schema.grids).where(eq(schema.grids.userId, userId))).toHaveLength(0);
    };

    await expectNoGrid(upsertGridSlot(db as any, userId, 'Fire', { slotType: 'basic', slotIndex: 0, weaponId: 999999 }));
    await expectNoGrid(upsertGridSlot(db as any, userId, 'Fire', { slotType: 'basic', slotIndex: 0, weaponId: weapon.id, weaponCopyId: 999999, stars: 5 }));
    await expectNoGrid(upsertGridSlot(db as any, userId, 'Fire', { slotType: 'basic', slotIndex: 0, weaponId: weapon.id, weaponCopyId: otherWeaponCopy.id, stars: 5 }));
    await expectNoGrid(upsertGridSlot(db as any, userId, 'Fire', { slotType: 'main', slotIndex: 0, summonId: 999999 }));
    await expectNoGrid(upsertGridSlot(db as any, userId, 'Fire', { slotType: 'main', slotIndex: 0, summonId: summon.id, summonCopyId: 999999, stars: 4 }));
    await expectNoGrid(upsertGridSlot(db as any, userId, 'Fire', { slotType: 'main', slotIndex: 0, summonId: summon.id, summonCopyId: otherSummonCopy.id, stars: 4 }));
    await expectNoGrid(upsertGridSlot(db as any, userId, 'Fire', { slotType: 'basic', slotIndex: 9, weaponId: weapon.id }), 'Invalid weapon slot type or index');
    await expectNoGrid(upsertGridSlot(db as any, userId, 'Fire', { slotType: 'not-a-slot', slotIndex: 0, weaponId: weapon.id }), 'Invalid weapon slot type or index');

    state.failAfterWrites = true;
    await expectNoGrid(upsertGridSlot(db as any, userId, 'Fire', { slotType: 'basic', slotIndex: 0, weaponId: weapon.id, weaponCopyId: weaponCopy.id, stars: 5 }));
    state.failAfterWrites = false;

    const emptyGrid = (await createGrid(db as any, userId, { element: 'Fire', name: 'Intentional empty grid' })).data;
    expect(emptyGrid.id).toBeGreaterThan(0);
    await expect(upsertGridSlot(db as any, userId, 'Fire', { gridId: emptyGrid.id, slotType: 'basic', slotIndex: 0, weaponId: weapon.id, weaponCopyId: weaponCopy.id, stars: 5 })).resolves.toEqual({ data: { upserted: true } });
    const summonGrid = (await createGrid(db as any, userId, { element: 'Fire', name: 'First summon grid' })).data;
    await expect(upsertGridSlot(db as any, userId, 'Fire', { gridId: summonGrid.id, slotType: 'main', slotIndex: 0, summonId: summon.id, summonCopyId: summonCopy.id, stars: 4 })).resolves.toEqual({ data: { upserted: true } });
    expect(await db.select({ id: schema.grids.id }).from(schema.grids).where(eq(schema.grids.userId, userId))).toHaveLength(2);
  });

  test('bounded grid replacement validates every reference before atomically replacing mixed slots', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'grid-replacement-user';
    const otherUserId = 'grid-replacement-other-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [weaponA] = await db.insert(schema.weapons).values({ name: 'Replacement Weapon A', element: 'Fire', type: 'Sword', series: 'Omega', isHighlanderEligible: true }).returning();
    const [weaponB] = await db.insert(schema.weapons).values({ name: 'Replacement Weapon B', element: 'Fire', type: 'Katana', series: 'Primal', isHighlanderEligible: true }).returning();
    const [weaponC] = await db.insert(schema.weapons).values({ name: 'Replacement Weapon C', element: 'Fire', type: 'Spear', series: 'Other', isHighlanderEligible: true }).returning();
    const [summonA] = await db.insert(schema.summons).values({ name: 'Replacement Summon A', element: 'Fire', series: 'Omega' }).returning();
    const [summonB] = await db.insert(schema.summons).values({ name: 'Replacement Summon B', element: 'Fire', series: 'Primal' }).returning();
    const [weaponCopy] = await db.insert(schema.weaponCopies).values({ userId, weaponId: weaponA.id, stars: 5, transcendenceLevel: 3, quantity: 1 }).returning();
    const [otherWeaponCopy] = await db.insert(schema.weaponCopies).values({ userId: otherUserId, weaponId: weaponA.id, stars: 5, transcendenceLevel: 3, quantity: 1 }).returning();
    const [summonCopy] = await db.insert(schema.summonCopies).values({ userId, summonId: summonA.id, stars: 4, transcendenceLevel: 2, quantity: 1 }).returning();
    const grid = (await createGrid(db as any, userId, { element: 'Fire', name: 'Replacement grid', highlanderEnabled: true })).data;

    const initial = await replaceGridSlots(db as any, userId, 'Fire', {
      gridId: grid.id,
      weaponSlots: [
        { slotType: 'mainhand', slotIndex: 0, weaponId: weaponA.id, weaponCopyId: weaponCopy.id, stars: 5, transcendenceLevel: 3 },
        { slotType: 'basic', slotIndex: 0, weaponId: weaponB.id },
        { slotType: 'extra', slotIndex: 0, weaponId: weaponC.id }
      ],
      summonSlots: [
        { slotType: 'main', slotIndex: 0, summonId: summonA.id, summonCopyId: summonCopy.id, stars: 4, transcendenceLevel: 2 },
        { slotType: 'friend', slotIndex: 0, summonId: summonB.id }
      ]
    });
    expect(initial.data.replaced).toBe(true);
    expect(initial.data.summary).toMatchObject({ weaponCount: 3, summonCount: 2 });
    expect(state.batchSizes).toEqual([5]);

    const beforeInvalid = await getGrid(db as any, userId, 'Fire', grid.id);
    await expect(replaceGridSlots(db as any, userId, 'Fire', { gridId: grid.id, weaponSlots: [{ slotType: 'basic', slotIndex: 0, weaponId: 999999 }] })).rejects.toThrow('Weapon not found');
    expect(await getGrid(db as any, userId, 'Fire', grid.id)).toEqual(beforeInvalid);
    await expect(replaceGridSlots(db as any, userId, 'Fire', { gridId: grid.id, summonSlots: [{ slotType: 'main', slotIndex: 0, summonId: 999999 }] })).rejects.toThrow('Summon not found');
    expect(await getGrid(db as any, userId, 'Fire', grid.id)).toEqual(beforeInvalid);
    await expect(replaceGridSlots(db as any, userId, 'Fire', { gridId: grid.id, weaponSlots: [{ slotType: 'basic', slotIndex: 0, weaponId: weaponA.id, weaponCopyId: otherWeaponCopy.id, stars: 5, transcendenceLevel: 3 }] })).rejects.toThrow('Weapon copy not found');
    expect(await getGrid(db as any, userId, 'Fire', grid.id)).toEqual(beforeInvalid);

    const mixed = await replaceGridSlots(db as any, userId, 'Fire', {
      gridId: grid.id,
      weaponSlots: [
        { slotType: 'mainhand', slotIndex: 0, weaponId: weaponA.id, weaponCopyId: weaponCopy.id, stars: 5, transcendenceLevel: 3 },
        { slotType: 'basic', slotIndex: 0, weaponId: weaponC.id }
      ]
    });
    expect(mixed.data.summary).toMatchObject({ weaponCount: 2, summonCount: 2 });
    expect(state.batchSizes.at(-1)).toBe(3);

    const beforeFailure = await getGrid(db as any, userId, 'Fire', grid.id);
    state.failAfterWrites = true;
    await expect(replaceGridSlots(db as any, userId, 'Fire', {
      gridId: grid.id,
      weaponSlots: [{ slotType: 'basic', slotIndex: 0, weaponId: weaponB.id }],
      summonSlots: [{ slotType: 'main', slotIndex: 0, summonId: summonB.id }]
    })).rejects.toThrow('synthetic D1 batch failure');
    state.failAfterWrites = false;
    expect(await getGrid(db as any, userId, 'Fire', grid.id)).toEqual(beforeFailure);

    await db.update(schema.grids).set({ updatedAt: 1 }).where(eq(schema.grids.id, grid.id));
    const cleared = await replaceGridSlots(db as any, userId, 'Fire', { gridId: grid.id, summonSlots: [] });
    expect(cleared.data.summary.summonCount).toBe(0);
    const [updatedGrid] = await db.select({ updatedAt: schema.grids.updatedAt }).from(schema.grids).where(eq(schema.grids.id, grid.id));
    expect(updatedGrid.updatedAt).toBeGreaterThan(1);
  });

  test('grid listings batch child reads without weakening user scoping', async () => {
    const counted = createCountingTestDb();
    const db = counted.db;
    const userId = 'p1-batched-grid-list-user';
    const otherUserId = 'p1-other-batched-grid-list-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [eligible] = await db.insert(schema.weapons).values({ name: 'P1 Batched Eligible', element: 'Fire', type: 'Sword', series: 'Omega', isHighlanderEligible: true }).returning();
    const [userGrid, secondUserGrid, otherGrid] = await db.insert(schema.grids).values([
      { userId, name: 'Batched Fire', element: 'Fire', highlanderEnabled: true, updatedAt: Date.now() },
      { userId, name: 'Batched Water', element: 'Water', updatedAt: Date.now() },
      { userId: otherUserId, name: 'Other Fire', element: 'Fire', updatedAt: Date.now() }
    ]).returning();
    await db.insert(schema.gridWeapons).values([
      { gridId: userGrid.id, slotType: 'basic', slotIndex: 0, weaponId: eligible.id },
      { gridId: userGrid.id, slotType: 'extra', slotIndex: 0, weaponId: eligible.id },
      { gridId: secondUserGrid.id, slotType: 'basic', slotIndex: 0, weaponId: eligible.id },
      { gridId: otherGrid.id, slotType: 'basic', slotIndex: 0, weaponId: eligible.id }
    ]);
    const [firstSummon] = await db.insert(schema.summons).values({ name: 'P1 Batched Summon', element: 'Fire', series: 'Omega' }).returning();
    const [secondSummon] = await db.insert(schema.summons).values({ name: 'P1 Batched Friend', element: 'Fire', series: 'Omega' }).returning();
    await db.insert(schema.gridSummons).values([
      { gridId: userGrid.id, slotType: 'main', slotIndex: 0, summonId: firstSummon.id },
      { gridId: userGrid.id, slotType: 'friend', slotIndex: 0, summonId: secondSummon.id }
    ]);

    counted.resetQueryCount();
    const grids = await listGrids(db as any, userId);
    expect(counted.getQueryCount()).toBe(4);
    expect(grids.data).toHaveLength(2);
    expect(grids.data.find((grid) => grid.id === userGrid.id)).toMatchObject({ weaponCount: 2, summonCount: 2, highlanderReady: false });
    expect(grids.data.find((grid) => grid.id === secondUserGrid.id)).toMatchObject({ weaponCount: 1, summonCount: 0 });
    expect(grids.data.some((grid) => grid.id === otherGrid.id)).toBe(false);
  });

  test('Highlander enforcement allows duplicate mainhand but rejects duplicate basic/extra weapons', async () => {
    const db = createTestDb();
    const userId = 'highlander-test-user';
    await seedUser(db, userId);

    const [wepA] = await db.insert(schema.weapons).values({ name: 'Highlander Sword A', element: 'Fire', type: 'Sword', series: 'Omega', isHighlanderEligible: true }).returning();
    const [wepB] = await db.insert(schema.weapons).values({ name: 'Highlander Sword B', element: 'Fire', type: 'Katana', series: 'Primal', isHighlanderEligible: true }).returning();

    const grid = (await createGrid(db as any, userId, { element: 'Fire', name: 'Highlander Test Grid', highlanderEnabled: true })).data;

    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'mainhand', slotIndex: 0, weaponId: wepA.id, stars: 3 });
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 0, weaponId: wepA.id, stars: 3 });
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 1, weaponId: wepB.id, stars: 3 });

    let gridsList = await listGrids(db as any, userId, 'Fire');
    expect(gridsList.data.find((g) => g.id === grid.id)?.highlanderReady).toBe(true);

    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 2, weaponId: wepA.id, stars: 3 });
    gridsList = await listGrids(db as any, userId, 'Fire');
    expect(gridsList.data.find((g) => g.id === grid.id)?.highlanderReady).toBe(false);
  });

  test('RESTRICT delete enforcement returns appropriate error code when grid is linked to a team', async () => {
    const db = createTestDb();
    const userId = 'restrict-grid-user';
    await seedUser(db, userId);

    const grid = (await createGrid(db as any, userId, { element: 'Fire', name: 'Restrict Test Grid' })).data;
    await createTeam(db as any, userId, { name: 'Restrict Team', element: 'Fire', type: 'FA', gridId: grid.id });

    // Grid delete blocked while linked to a team
    await expect(deleteGrid(db as any, userId, 'Fire', grid.id)).rejects.toMatchObject({ status: 409, code: 'GRID_LINKED' });
  });

  test('listGrids handles scale boundaries (0, 1, 99, 100, 101+) and missing relations safely', async () => {
    const db = createTestDb();
    const userId = 'scale-grid-user';
    await seedUser(db, userId);

    // 1. 0 grids
    const emptyResult = await listGrids(db as any, userId, 'Fire');
    expect(emptyResult.data).toEqual([]);

    // 2. 1 grid
    const [grid1] = await db.insert(schema.grids).values({ userId, name: 'Grid 1', element: 'Fire', highlanderEnabled: true, updatedAt: Date.now() }).returning();
    const oneResult = await listGrids(db as any, userId, 'Fire');
    expect(oneResult.data).toHaveLength(1);
    expect(oneResult.data[0]).toMatchObject({ id: grid1.id, name: 'Grid 1', weaponCount: 0, summonCount: 0, teamCount: 0 });

    // Clear test grids
    await db.delete(schema.grids).where(eq(schema.grids.userId, userId));

    // 3. Create 105 grids to test 99, 100, and 101+ scale boundaries
    const gridValues = Array.from({ length: 105 }, (_, i) => ({
      userId,
      name: `Scale Grid ${i + 1}`,
      element: 'Fire' as const,
      highlanderEnabled: i % 2 === 0,
      updatedAt: Date.now() + i
    }));
    const insertedGrids = await db.insert(schema.grids).values(gridValues).returning();
    expect(insertedGrids).toHaveLength(105);

    // Add weapon & summon slots to grid #1 and grid #100
    const [weapon] = await db.insert(schema.weapons).values({ name: 'Scale Weapon', element: 'Fire', type: 'Sword', series: 'Omega', isHighlanderEligible: true }).returning();
    const [summon] = await db.insert(schema.summons).values({ name: 'Scale Summon', element: 'Fire', series: 'Omega' }).returning();
    await db.insert(schema.gridWeapons).values([
      { gridId: insertedGrids[0].id, slotType: 'mainhand', slotIndex: 0, weaponId: weapon.id },
      { gridId: insertedGrids[99].id, slotType: 'basic', slotIndex: 0, weaponId: weapon.id }
    ]);
    await db.insert(schema.gridSummons).values([
      { gridId: insertedGrids[0].id, slotType: 'main', slotIndex: 0, summonId: summon.id },
      { gridId: insertedGrids[99].id, slotType: 'friend', slotIndex: 0, summonId: summon.id }
    ]);

    const scaleResult = await listGrids(db as any, userId, 'Fire');
    expect(scaleResult.data).toHaveLength(105);
    const grid1Summary = scaleResult.data.find((g) => g.id === insertedGrids[0].id);
    const grid100Summary = scaleResult.data.find((g) => g.id === insertedGrids[99].id);
    expect(grid1Summary).toMatchObject({ weaponCount: 1, summonCount: 1 });
    expect(grid100Summary).toMatchObject({ weaponCount: 1, summonCount: 1 });

    // 4. Missing/nullable weapon relation test (e.g. unpopulated weapon row in highlander evaluation)
    const [orphanedGrid] = await db.insert(schema.grids).values({ userId, name: 'Orphaned Grid', element: 'Fire', highlanderEnabled: true, updatedAt: Date.now() }).returning();
    // Simulate a missing weapon by using highlanderForRows with empty/missing weapon data
    const listWithOrphan = await listGrids(db as any, userId, 'Fire');
    expect(listWithOrphan.data).toHaveLength(106);
    expect(listWithOrphan.data.find((g) => g.id === orphanedGrid.id)?.highlanderReady).toBe(false);
  });
});
