import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { and, eq } from 'drizzle-orm';
import * as schema from '../app/db/schema';
import { buildRosterExport } from '../app/lib/services/export';
import { bulkUpdateCharacters, listAllCharactersForRoster, listCharacters } from '../app/lib/services/characters';
import { deleteSummonCopy, deleteWeaponCopy, listAllSummonsForRoster, listAllWeaponsForRoster, listSummons, listWeapons, upsertSummonCopy, upsertWeaponCopy } from '../app/lib/services/inventory';
import { createGrid, deleteGrid, getGrid, listGrids, replaceGridSlots, upsertGridSlot } from '../app/lib/services/grids';
import { createTeam, listTeams, updateTeam } from '../app/lib/services/teams';
import { getDailyPeriodKey, getRecurringTasks, getWeeklyPeriodKey, upsertRecurringStatus } from '../app/lib/services/recurring-tasks';
import { calculateTokensForBoxes, calculateUnFRequirements } from '../app/lib/gbf-event-calculator';
import { buildReadinessReport } from '../app/lib/services/readiness-service';
import { checkLoginRateLimit, checkShareRateLimit } from '../app/lib/services/rate-limiter';
import { disablePublicExport, enablePublicExport, getPublicExportStatus, resolvePublicExportUserId } from '../app/lib/services/public-export';
import { seedNewUser } from '../app/lib/services/registration';
import { ETERNAL_NAMES, EVOKER_NAMES, PROUD_QUEST_NAMES, SANDBOX_ZONE_ROWS } from '../app/lib/progression-constants';
import { importRegistryRows } from '../app/lib/services/sync';
import { listProgression, updateProgression } from '../app/lib/services/progression';
import { copySchema, exportQuerySchema, syncImportSchema } from '../app/lib/validation/p1-p2';

function createTestDb(logger?: { logQuery: (query: string, params: unknown[]) => void }) {
  const sqlite = new Database(':memory:');
  sqlite.run('PRAGMA foreign_keys = ON');
  const migrationsDir = join(import.meta.dir, '../migrations');
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
    for (const statement of readFileSync(join(migrationsDir, file), 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) sqlite.run(statement);
    }
  }
  return drizzle(sqlite, { schema, logger });
}

function createCountingTestDb() {
  let queryCount = 0;
  const db = createTestDb({ logQuery: () => { queryCount += 1; } });
  return {
    db,
    getQueryCount: () => queryCount,
    resetQueryCount: () => { queryCount = 0; }
  };
}

function createD1BatchTestDb() {
  const db = createTestDb();
  const state = { batchCount: 0, batchSizes: [] as number[], failAfterWrites: false };
  (db as any).batch = (statements: any[]) => db.transaction(() => {
    state.batchCount += 1;
    state.batchSizes.push(statements.length);
    const results = statements.map((statement) => statement.run());
    if (state.failAfterWrites) throw new Error('synthetic D1 batch failure');
    return results;
  });
  return { db, state };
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
}

describe('TanStack Start P0 services', () => {
  test('character listing and bulk updates stay scoped to the requesting user', async () => {
    const db = createTestDb();
    const userId = 'p1-character-user';
    const otherUserId = 'p1-other-character-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [first] = await db.insert(schema.characters).values({ name: 'P1 Character A', element: 'Fire', version: 'Standard', imageFile: 'P1 Character A.png', imageUrl: 'https://gbf.wiki/Special:Redirect/file/P1_Character_A.png' }).returning();
    const [second] = await db.insert(schema.characters).values({ name: 'P1 Character B', element: 'Water', version: 'Grand' }).returning();
    await db.insert(schema.characterOwnership).values({ userId: otherUserId, characterId: first.id, isOwned: true, notes: 'Other account note' });

    await bulkUpdateCharacters(db as any, userId, [{ id: first.id, is_owned: true, notes: 'Scoped note', level: 120 }, { id: second.id, is_owned: true }]);
    const result = await listCharacters(db as any, userId, { limit: 50, offset: 0, ownedOnly: true });
    expect(result.total).toBe(2);
    expect(result.data.find((row: any) => row.id === first.id)?.notes).toBe('Scoped note');
    expect(result.data.find((row: any) => row.id === first.id)).toMatchObject({
      imageFile: 'P1 Character A.png',
      imageUrl: 'https://gbf.wiki/Special:Redirect/file/P1_Character_A.png'
    });
    expect((await listCharacters(db as any, otherUserId, { limit: 50, offset: 0, ownedOnly: true })).data.find((row: any) => row.id === first.id)?.notes).toBe('Other account note');
  });

  test('registration seeds every user-owned progression table', async () => {
    const db = createTestDb();
    const userId = 'p0-registration-user';
    await seedUser(db, userId);

    await seedNewUser(db as any, userId);

    expect((await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, userId))).length).toBe(1);
    expect((await db.select().from(schema.uniteAndFight).where(eq(schema.uniteAndFight.userId, userId))).length).toBe(1);
    expect((await db.select().from(schema.eternals).where(eq(schema.eternals.userId, userId))).length).toBe(ETERNAL_NAMES.length);
    expect((await db.select().from(schema.evokers).where(eq(schema.evokers.userId, userId))).length).toBe(EVOKER_NAMES.length);
    expect((await db.select().from(schema.sandboxZones).where(eq(schema.sandboxZones.userId, userId))).length).toBe(SANDBOX_ZONE_ROWS.length);
    expect((await db.select().from(schema.proudQuests).where(eq(schema.proudQuests.userId, userId))).length).toBe(PROUD_QUEST_NAMES.length);
  });

  test('login and share limits are independent and block the eleventh request', async () => {
    const db = createTestDb();
    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await checkLoginRateLimit(db as any, '203.0.113.10')).allowed).toBe(true);
      expect((await checkShareRateLimit(db as any, '203.0.113.10')).allowed).toBe(true);
    }
    expect((await checkLoginRateLimit(db as any, '203.0.113.10')).allowed).toBe(false);
    expect((await checkShareRateLimit(db as any, '203.0.113.10')).allowed).toBe(false);
    expect((await checkLoginRateLimit(db as any, '203.0.113.11')).allowed).toBe(true);
  });

  test('live roster export only includes the authenticated user copy state', async () => {
    const db = createTestDb();
    const userId = 'p0-export-user';
    const otherUserId = 'p0-other-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    await seedNewUser(db as any, userId);
    await seedNewUser(db as any, otherUserId);

    const [character] = await db.insert(schema.characters).values({ name: 'P0 Character', element: 'Fire', version: 'Standard' }).returning();
    const [weapon] = await db.insert(schema.weapons).values({ name: 'P0 Weapon', element: 'Fire', type: 'Sword', series: 'Other' }).returning();
    await db.insert(schema.characterOwnership).values({ userId, characterId: character.id, isOwned: true });
    await db.insert(schema.weaponCopies).values({ userId: otherUserId, weaponId: weapon.id, stars: 3, quantity: 1 });

    const payload = await buildRosterExport(db as any, userId);
    expect(payload.meta.schema_version).toBe('2.2.0');
    expect(payload.characters.some((row: { name: string; is_owned: boolean }) => row.name === 'P0 Character' && row.is_owned)).toBe(true);
    expect(payload.weapons.some((row: { name: string }) => row.name === 'P0 Weapon')).toBe(false);
  });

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

  test('full roster retrieval searches beyond 100 while preserving ownership and copy isolation', async () => {
    const db = createTestDb();
    const userId = 'full-roster-user';
    const otherUserId = 'full-roster-other-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);

    const [targetCharacter] = await db.insert(schema.characters).values({ name: 'Full Registry Character Target', element: 'Water', version: 'Grand', updatedAt: 1 }).returning();
    await db.insert(schema.characters).values(Array.from({ length: 150 }, (_, index) => ({ name: `Full Registry Character ${index}`, element: 'Fire' as const, version: 'Standard' as const, updatedAt: 1 })));
    await db.insert(schema.characterOwnership).values([
      { userId, characterId: targetCharacter.id, isOwned: true, notes: 'Private target note' },
      { userId: otherUserId, characterId: targetCharacter.id, isOwned: true, notes: 'Other private note' }
    ]);

    const [targetWeapon] = await db.insert(schema.weapons).values({ name: 'Full Registry Weapon Target', element: 'Water', type: 'Sword', series: 'Omega', updatedAt: 1 }).returning();
    await db.insert(schema.weapons).values(Array.from({ length: 150 }, (_, index) => ({ name: `Full Registry Weapon ${index}`, element: 'Fire' as const, type: 'Sword' as const, series: 'Omega' as const, updatedAt: 1 })));
    await upsertWeaponCopy(db as any, userId, targetWeapon.id, { stars: 5, quantity: 2 });
    await upsertWeaponCopy(db as any, otherUserId, targetWeapon.id, { stars: 4, quantity: 7 });

    const [targetSummon] = await db.insert(schema.summons).values({ name: 'Full Registry Summon Target', element: 'Water', series: 'Omega', updatedAt: 1 }).returning();
    await db.insert(schema.summons).values(Array.from({ length: 150 }, (_, index) => ({ name: `Full Registry Summon ${index}`, element: 'Fire' as const, series: 'Omega' as const, updatedAt: 1 })));
    await upsertSummonCopy(db as any, userId, targetSummon.id, { stars: 4, quantity: 3 });
    await upsertSummonCopy(db as any, otherUserId, targetSummon.id, { stars: 3, quantity: 9 });

    const boundedCharacters = await listCharacters(db as any, userId, { limit: 100, offset: 0 });
    const fullCharacters = await listAllCharactersForRoster(db as any, userId);
    const fullWaterCharacters = await listAllCharactersForRoster(db as any, userId, { element: 'Water' });
    expect(boundedCharacters.data.some((row: any) => row.id === targetCharacter.id)).toBe(false);
    expect(fullCharacters.data).toHaveLength(151);
    expect(fullCharacters.data.find((row: any) => row.id === targetCharacter.id)).toMatchObject({ isOwned: true, notes: 'Private target note' });
    expect(fullCharacters.data.some((row: any) => row.isOwned === false)).toBe(true);
    expect(fullWaterCharacters.data.map((row: any) => row.id)).toEqual([targetCharacter.id]);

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
    const { db, getQueryCount, resetQueryCount } = createCountingTestDb();
    const userId = 'full-roster-batch-user';
    await seedUser(db, userId);
    await db.insert(schema.weapons).values(Array.from({ length: 150 }, (_, index) => ({ name: `Full Batch Weapon ${index}`, element: 'Fire' as const, type: 'Sword' as const, series: 'Omega' as const, updatedAt: 1 })));
    resetQueryCount();

    const result = await listAllWeaponsForRoster(db as any, userId);

    expect(result.data).toHaveLength(150);
    expect(getQueryCount()).toBe(3);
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

  test('teams enforce scoped matching grids, unique slots, essential flags, and slot roles', async () => {
    const db = createTestDb();
    const userId = 'p1-team-user';
    const otherUserId = 'p1-other-team-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [first] = await db.insert(schema.characters).values({ name: 'P1 Team Character A', element: 'Fire', version: 'Standard' }).returning();
    const [second] = await db.insert(schema.characters).values({ name: 'P1 Team Character B', element: 'Fire', version: 'Grand' }).returning();
    const userGrid = await createGrid(db as any, userId, { element: 'Fire', name: 'Team grid' });
    const otherGrid = await createGrid(db as any, otherUserId, { element: 'Water', name: 'Other grid' });
    const team = await createTeam(db as any, userId, { name: 'Fire FA', element: 'Fire', type: 'FA', gridId: userGrid.data.id, mcClass: 'Manadiver', mcSkills: ['S1', 'S2'], characters: [{ characterId: first.id, slotIndex: 0, isEssential: true, slotRole: 'Standard' }, { characterId: second.id, slotIndex: 3, isEssential: false, slotRole: 'Swap Target' }] });
    const listed = (await listTeams(db as any, userId)).data[0];
    expect(listed.grid.id).toBe(userGrid.data.id);
    expect(listed.characters.find((slot: any) => slot.slotIndex === 0).isEssential).toBe(true);
    expect(listed.characters.find((slot: any) => slot.slotIndex === 3).slotRole).toBe('Swap Target');
    await expect(createTeam(db as any, userId, { name: 'Bad duplicate team', element: 'Fire', type: 'FA', gridId: userGrid.data.id, characters: [{ characterId: first.id, slotIndex: 0 }, { characterId: second.id, slotIndex: 0 }] })).rejects.toThrow('Each slot can only contain one character');
    await expect(createTeam(db as any, userId, { name: 'Wrong grid team', element: 'Fire', type: 'FA', gridId: otherGrid.data.id })).rejects.toThrow('Grid not found');
    expect(team.data.id).toBeGreaterThan(0);
  });

  test('team updates validate the full replacement before changing scoped parent or membership state', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'team-update-user';
    const otherUserId = 'team-update-other-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [first] = await db.insert(schema.characters).values({ name: 'Team Update Character A', element: 'Fire', version: 'Standard' }).returning();
    const [second] = await db.insert(schema.characters).values({ name: 'Team Update Character B', element: 'Fire', version: 'Grand' }).returning();
    const [third] = await db.insert(schema.characters).values({ name: 'Team Update Character C', element: 'Fire', version: 'Summer' }).returning();
    const userGrid = (await createGrid(db as any, userId, { element: 'Fire', name: 'User update grid' })).data;
    const otherGrid = (await createGrid(db as any, otherUserId, { element: 'Fire', name: 'Other update grid' })).data;
    const team = (await createTeam(db as any, userId, {
      name: 'Original update team',
      element: 'Fire',
      type: 'FA',
      gridId: userGrid.id,
      characters: [{ characterId: first.id, slotIndex: 0 }, { characterId: second.id, slotIndex: 1 }]
    })).data;
    const otherTeam = (await createTeam(db as any, otherUserId, { name: 'Other team', element: 'Fire', type: 'FA', gridId: otherGrid.id })).data;
    const before = await listTeams(db as any, userId);
    const updateInput = (overrides: Record<string, unknown> = {}) => ({
      id: team.id,
      name: 'Updated team',
      element: 'Fire' as const,
      type: 'Manual' as const,
      gridId: userGrid.id,
      mcClass: 'Manadiver',
      characters: [{ characterId: second.id, slotIndex: 1, isEssential: true, slotRole: 'Standard' }, { characterId: third.id, slotIndex: 4, slotRole: 'Swap Target' }],
      ...overrides
    });

    await expect(updateTeam(db as any, userId, updateInput({ gridId: otherGrid.id }) as any)).rejects.toThrow('Grid not found');
    expect(await listTeams(db as any, userId)).toEqual(before);

    await expect(updateTeam(db as any, userId, updateInput({ characters: [{ characterId: 999999, slotIndex: 0 }] }) as any)).rejects.toThrow('One or more characters were not found');
    expect(await listTeams(db as any, userId)).toEqual(before);

    await expect(updateTeam(db as any, userId, updateInput({ characters: [{ characterId: first.id, slotIndex: 0 }, { characterId: second.id, slotIndex: 0 }] }) as any)).rejects.toThrow('Each slot can only contain one character');
    expect(await listTeams(db as any, userId)).toEqual(before);

    await expect(updateTeam(db as any, userId, updateInput({ id: otherTeam.id, gridId: otherGrid.id }) as any)).rejects.toThrow('Team not found');
    expect(await listTeams(db as any, userId)).toEqual(before);

    const result = await updateTeam(db as any, userId, updateInput() as any);
    expect(result.data).toMatchObject({ id: team.id, name: 'Updated team', type: 'Manual', gridId: userGrid.id });
    expect(result.data.characters).toMatchObject([
      { slotIndex: 1, isEssential: true, slotRole: 'Standard', character: { id: second.id } },
      { slotIndex: 4, isEssential: false, slotRole: 'Swap Target', character: { id: third.id } }
    ]);
    expect(Object.keys(result.data).sort()).toEqual(Object.keys(before.data[0]).sort());
    expect(state.batchCount).toBe(1);
    expect(state.batchSizes).toEqual([3]);
  });

  test('team update batch failure rolls back parent and membership replacement together', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'team-update-rollback-user';
    await seedUser(db, userId);
    const [first] = await db.insert(schema.characters).values({ name: 'Rollback Character A', element: 'Water', version: 'Standard' }).returning();
    const [second] = await db.insert(schema.characters).values({ name: 'Rollback Character B', element: 'Water', version: 'Grand' }).returning();
    const [third] = await db.insert(schema.characters).values({ name: 'Rollback Character C', element: 'Water', version: 'Summer' }).returning();
    const grid = (await createGrid(db as any, userId, { element: 'Water', name: 'Rollback grid' })).data;
    const team = (await createTeam(db as any, userId, {
      name: 'Rollback original',
      element: 'Water',
      type: 'FA',
      gridId: grid.id,
      characters: [{ characterId: first.id, slotIndex: 0 }, { characterId: second.id, slotIndex: 1 }]
    })).data;
    const before = await listTeams(db as any, userId);
    state.failAfterWrites = true;

    await expect(updateTeam(db as any, userId, {
      id: team.id,
      name: 'Rollback attempted update',
      element: 'Water',
      type: 'Manual',
      gridId: grid.id,
      characters: [{ characterId: third.id, slotIndex: 4 }]
    })).rejects.toThrow('synthetic D1 batch failure');

    state.failAfterWrites = false;
    expect(await listTeams(db as any, userId)).toEqual(before);
    expect(state.batchCount).toBe(1);
    expect(state.batchSizes).toEqual([3]);
  });

  test('grid and team listings batch child reads without weakening user scoping', async () => {
    const counted = createCountingTestDb();
    const db = counted.db;
    const userId = 'p1-batched-list-user';
    const otherUserId = 'p1-other-batched-list-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [eligible] = await db.insert(schema.weapons).values({ name: 'P1 Batched Eligible', element: 'Fire', type: 'Sword', series: 'Omega', isHighlanderEligible: true }).returning();
    const [character] = await db.insert(schema.characters).values({ name: 'P1 Batched Character', element: 'Fire', version: 'Standard' }).returning();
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
    const [userTeam, secondUserTeam, otherTeam] = await db.insert(schema.teams).values([
      { userId, name: 'Batched Fire Team', element: 'Fire', type: 'FA', gridId: userGrid.id, updatedAt: Date.now() },
      { userId, name: 'Batched Water Team', element: 'Water', type: 'FA', gridId: secondUserGrid.id, updatedAt: Date.now() },
      { userId: otherUserId, name: 'Other Fire Team', element: 'Fire', type: 'FA', gridId: otherGrid.id, updatedAt: Date.now() }
    ]).returning();
    await db.insert(schema.teamCharacters).values([
      { teamId: userTeam.id, characterId: character.id, slotIndex: 0 },
      { teamId: secondUserTeam.id, characterId: character.id, slotIndex: 0 },
      { teamId: otherTeam.id, characterId: character.id, slotIndex: 0 }
    ]);

    counted.resetQueryCount();
    const grids = await listGrids(db as any, userId);
    expect(counted.getQueryCount()).toBe(4);
    expect(grids.data).toHaveLength(2);
    expect(grids.data.find((grid) => grid.id === userGrid.id)).toMatchObject({ weaponCount: 2, summonCount: 2, teamCount: 1, highlanderReady: false });
    expect(grids.data.find((grid) => grid.id === secondUserGrid.id)).toMatchObject({ weaponCount: 1, summonCount: 0, teamCount: 1 });
    expect(grids.data.some((grid) => grid.id === otherGrid.id)).toBe(false);

    counted.resetQueryCount();
    const teams = await listTeams(db as any, userId);
    expect(counted.getQueryCount()).toBe(2);
    expect(teams.data).toHaveLength(2);
    expect(teams.data.find((team) => team.id === userTeam.id)).toMatchObject({ grid: { id: userGrid.id, highlanderReady: false }, characters: [{ slotIndex: 0, character: { id: character.id } }] });
    expect(teams.data.some((team) => team.id === otherTeam.id)).toBe(false);
  });

  test('recurring tasks seed templates, use stable period keys, and isolate status by user', async () => {
    const db = createTestDb();
    const userId = 'p1-task-user';
    const otherUserId = 'p1-other-task-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    expect(getDailyPeriodKey(new Date(2026, 7, 8))).toBe('2026-08-08');
    expect(getWeeklyPeriodKey(new Date(2026, 7, 8))).toMatch(/^2026-W\d{2}$/);
    const userTasks = await getRecurringTasks(db as any, { userId, frequency: 'daily', includeDisabled: true, now: new Date(2026, 7, 8) });
    const otherTasks = await getRecurringTasks(db as any, { userId: otherUserId, frequency: 'daily', includeDisabled: true, now: new Date(2026, 7, 8) });
    expect(userTasks.length).toBeGreaterThan(0);
    await upsertRecurringStatus(db as any, userId, userTasks[0].id, userTasks[0].period_key, { isCompleted: true, completedAt: Date.now() });
    expect((await getRecurringTasks(db as any, { userId, frequency: 'daily', includeDisabled: true, now: new Date(2026, 7, 8) })).find((task: any) => task.id === userTasks[0].id)?.status.is_completed).toBe(true);
    expect((await getRecurringTasks(db as any, { userId: otherUserId, frequency: 'daily', includeDisabled: true, now: new Date(2026, 7, 8) })).find((task: any) => task.id === otherTasks[0].id)?.status.is_completed).toBe(false);
  });

  test('Unite & Fight calculator preserves source token and Nightmare estimates', () => {
    expect(calculateTokensForBoxes(45)).toBe(90_000);
    expect(calculateTokensForBoxes(46)).toBe(96_000);
    const result = calculateUnFRequirements({ targetHonor: 1_000_000_000, targetBoxes: 45, preferredNmTier: 'NM200' });
    expect(result.totalTokensRequired).toBe(90_000);
    expect(result.totalNmFightsRequired).toBe(Math.ceil(1_000_000_000 / 13_400_000));
    expect(result.estimatedMeatRequired).toBe(result.totalNmFightsRequired * 20);
  });

  test('readiness report scopes user-owned grids, teams, copies, and recurring state', async () => {
    const db = createTestDb();
    const userId = 'p2-readiness-user';
    const otherUserId = 'p2-other-readiness-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [weapon] = await db.insert(schema.weapons).values({ name: 'P2 Readiness Weapon', element: 'Fire', type: 'Sword', series: 'Omega' }).returning();
    await db.insert(schema.weaponCopies).values({ userId: otherUserId, weaponId: weapon.id, stars: 5, quantity: 1 });
    const report = await buildReadinessReport(db as any, userId);
    expect(report.data.elements).toHaveLength(6);
    expect(report.data.aiExportChecks.find((check: any) => check.key === 'weaponCopyStates')?.ready).toBe(false);
    expect(report.data.routineSummary.daily_total).toBeGreaterThan(0);
  });

  test('public sharing is opt-in, user-scoped, and regenerates its public slug', async () => {
    const db = createTestDb();
    const userId = 'p2-public-share-user';
    const otherUserId = 'p2-other-public-share-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);

    expect(await resolvePublicExportUserId(db as any, 'missing-slug')).toBeNull();
    const enabled = await enablePublicExport(db as any, userId, 'https://app.example');
    expect(enabled.enabled).toBe(true);
    expect(enabled.slug).toMatch(/^[a-z0-9]{16}$/);
    expect(enabled.url).toBe(`https://app.example/share/${enabled.slug}`);
    expect(await resolvePublicExportUserId(db as any, enabled.slug!)).toBe(userId);
    expect(await getPublicExportStatus(db as any, otherUserId, 'https://app.example')).toEqual({ enabled: false, slug: null, url: null });

    const disabled = await disablePublicExport(db as any, userId, 'https://app.example');
    expect(disabled.enabled).toBe(false);
    expect(await resolvePublicExportUserId(db as any, enabled.slug!)).toBeNull();
  });

  test('registry imports deduplicate rows and preserve existing copy state', async () => {
    const db = createTestDb();
    const userId = 'p2-sync-user';
    await seedUser(db, userId);
    const [existing] = await db.insert(schema.weapons).values({ name: 'Sync Weapon', element: 'Fire', type: 'Sword', series: 'Omega' }).returning();
    await db.insert(schema.weaponCopies).values({ userId, weaponId: existing.id, stars: 5, quantity: 2, transcendenceLevel: 4 });
    const result = await importRegistryRows(db as any, 'weapons', [
      { title: { name: 'Sync Weapon', element: 'Water', type: 'sabre', series: 'Primal' }, image_url: 'new.png' },
      { title: { name: 'Sync Weapon', element: 'Water', type: 'sabre', series: 'Primal' } },
      { title: { name: 'Second Sync Weapon', element: 'Light', type: 'staff', series: 'Dark Opus' } }
    ]);
    expect(result).toMatchObject({ success: true, received: 3, processed: 2 });
    expect((await db.select().from(schema.weaponCopies).where(eq(schema.weaponCopies.userId, userId))).map((row) => [row.stars, row.quantity, row.transcendenceLevel])).toEqual([[5, 2, 4]]);
    const rows = await db.select().from(schema.weapons);
    expect(rows.find((row) => row.name === 'Sync Weapon')).toMatchObject({ element: 'Water', series: 'Primal', imageUrl: 'new.png' });
    expect(rows.find((row) => row.name === 'Second Sync Weapon')?.type).toBe('Staff');
  });

  test('progression trackers seed, update, serialize, and isolate each account', async () => {
    const db = createTestDb();
    const userId = 'p2-progression-user';
    const otherUserId = 'p2-other-progression-user';
    await seedUser(db, userId); await seedUser(db, otherUserId);
    const eternals = await listProgression(db as any, userId, 'eternals');
    const evokers = await listProgression(db as any, userId, 'evokers');
    const zones = await listProgression(db as any, userId, 'sandbox-zones');
    const quests = await listProgression(db as any, userId, 'proud-quests');
    expect(eternals).toHaveLength(ETERNAL_NAMES.length); expect(evokers).toHaveLength(EVOKER_NAMES.length); expect(zones).toHaveLength(SANDBOX_ZONE_ROWS.length); expect(quests).toHaveLength(PROUD_QUEST_NAMES.length);
    await updateProgression(db as any, userId, 'eternals', eternals[0].name, { obtained: true, transcendence_stage: 525 });
    await updateProgression(db as any, userId, 'sandbox-zones', zones[0].name, { unlocked: true, boss_cleared: true });
    await updateProgression(db as any, userId, 'proud-quests', quests[0].name, { cleared: true });
    expect((await listProgression(db as any, userId, 'eternals'))[0]).toMatchObject({ obtained: true, transcendence_stage: 525 });
    expect((await listProgression(db as any, userId, 'sandbox-zones'))[0]).toMatchObject({ unlocked: true, boss_cleared: true });
    expect((await listProgression(db as any, userId, 'proud-quests'))[0]).toMatchObject({ cleared: true });
    expect((await listProgression(db as any, otherUserId, 'eternals'))[0].obtained).toBe(false);
  });

  test('P1/P2 request schemas reject invalid copy, export, and sync payloads', () => {
    expect(copySchema.safeParse({ stars: 6, transcendence_level: 0 }).success).toBe(false);
    expect(copySchema.safeParse({ stars: 5, quantity: 2, transcendence_level: 5 }).success).toBe(true);
    expect(exportQuerySchema.safeParse({ scope: 'characters' }).success).toBe(true);
    expect(exportQuerySchema.safeParse({ scope: 'invalid' }).success).toBe(false);
    expect(syncImportSchema.safeParse({ rows: [{ title: { name: 'Valid' } }] }).success).toBe(true);
    expect(syncImportSchema.safeParse({ rows: [] }).success).toBe(false);
  });

  test('Highlander enforcement allows duplicate mainhand but rejects duplicate basic/extra weapons', async () => {
    const db = createTestDb();
    const userId = 'highlander-test-user';
    await seedUser(db, userId);

    const [wepA] = await db.insert(schema.weapons).values({ name: 'Highlander Sword A', element: 'Fire', type: 'Sword', series: 'Omega', isHighlanderEligible: true }).returning();
    const [wepB] = await db.insert(schema.weapons).values({ name: 'Highlander Sword B', element: 'Fire', type: 'Katana', series: 'Primal', isHighlanderEligible: true }).returning();

    const grid = (await createGrid(db as any, userId, { element: 'Fire', name: 'Highlander Test Grid', highlanderEnabled: true })).data;

    // Slot same weapon as mainhand and basic -> allowed because mainhand is excluded from highlander duplicate check
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'mainhand', slotIndex: 0, weaponId: wepA.id, stars: 3 });
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 0, weaponId: wepA.id, stars: 3 });
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 1, weaponId: wepB.id, stars: 3 });

    let gridsList = await listGrids(db as any, userId, 'Fire');
    expect(gridsList.data.find((g) => g.id === grid.id)?.highlanderReady).toBe(true);

    // Slot same weapon in basic slot 2 as basic slot 0 -> highlander fails
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'basic', slotIndex: 2, weaponId: wepA.id, stars: 3 });
    gridsList = await listGrids(db as any, userId, 'Fire');
    expect(gridsList.data.find((g) => g.id === grid.id)?.highlanderReady).toBe(false);
  });

  test('RESTRICT delete enforcement returns appropriate error codes when items are linked in grids or teams', async () => {
    const db = createTestDb();
    const userId = 'restrict-test-user';
    await seedUser(db, userId);

    const [wep] = await db.insert(schema.weapons).values({ name: 'Restrict Sword', element: 'Fire', type: 'Sword', series: 'Omega' }).returning();
    await upsertWeaponCopy(db as any, userId, wep.id, { stars: 5, quantity: 1 });
    const copy = (await db.select().from(schema.weaponCopies).where(and(eq(schema.weaponCopies.userId, userId), eq(schema.weaponCopies.weaponId, wep.id)))).find((c) => c.stars === 5)!;

    const [sum] = await db.insert(schema.summons).values({ name: 'Restrict Summon', element: 'Fire', series: 'Omega' }).returning();
    await upsertSummonCopy(db as any, userId, sum.id, { stars: 4, quantity: 1 });
    const sumCopy = (await db.select().from(schema.summonCopies).where(and(eq(schema.summonCopies.userId, userId), eq(schema.summonCopies.summonId, sum.id)))).find((c) => c.stars === 4)!;

    const grid = (await createGrid(db as any, userId, { element: 'Fire', name: 'Restrict Test Grid' })).data;
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'mainhand', slotIndex: 0, weaponId: wep.id, weaponCopyId: copy.id, stars: 5 });
    await upsertGridSlot(db as any, userId, 'Fire', { gridId: grid.id, slotType: 'main', slotIndex: 0, summonId: sum.id, summonCopyId: sumCopy.id, stars: 4 });

    // 1. Weapon copy delete blocked while in grid slot
    await expect(deleteWeaponCopy(db as any, userId, wep.id, 5)).rejects.toMatchObject({ status: 409, code: 'WEAPON_IN_GRID' });

    // 2. Summon copy delete blocked while in grid slot
    await expect(deleteSummonCopy(db as any, userId, sum.id, 4)).rejects.toMatchObject({ status: 409, code: 'SUMMON_IN_GRID' });

    // 3. Grid delete blocked while linked to a team
    await createTeam(db as any, userId, { name: 'Restrict Team', element: 'Fire', type: 'FA', gridId: grid.id });
    await expect(deleteGrid(db as any, userId, 'Fire', grid.id)).rejects.toMatchObject({ status: 409, code: 'GRID_LINKED' });
  });

  test('Team character slot 0-4 uniqueness, isEssential, and slotRole validation', async () => {
    const db = createTestDb();
    const userId = 'team-validation-user';
    await seedUser(db, userId);

    const [charA] = await db.insert(schema.characters).values({ name: 'Char A', element: 'Water', version: 'Standard' }).returning();
    const [charB] = await db.insert(schema.characters).values({ name: 'Char B', element: 'Water', version: 'Standard' }).returning();
    const grid = (await createGrid(db as any, userId, { element: 'Water', name: 'Water Team Grid' })).data;

    // Reject duplicate slot index
    await expect(createTeam(db as any, userId, {
      name: 'Dup Slot Team',
      element: 'Water',
      type: 'FA',
      gridId: grid.id,
      characters: [
        { characterId: charA.id, slotIndex: 0 },
        { characterId: charB.id, slotIndex: 0 }
      ]
    })).rejects.toThrow('Each slot can only contain one character');

    // Reject invalid slotRole
    await expect(createTeam(db as any, userId, {
      name: 'Bad Role Team',
      element: 'Water',
      type: 'FA',
      gridId: grid.id,
      characters: [
        { characterId: charA.id, slotIndex: 0, slotRole: 'Superstar' as any }
      ]
    })).rejects.toThrow('must be Standard, Sacrifice, or Swap Target');

    // Accept valid slots with isEssential and slotRole
    const team = (await createTeam(db as any, userId, {
      name: 'Valid Role Team',
      element: 'Water',
      type: 'FA',
      gridId: grid.id,
      characters: [
        { characterId: charA.id, slotIndex: 0, isEssential: true, slotRole: 'Standard' },
        { characterId: charB.id, slotIndex: 1, isEssential: false, slotRole: 'Sacrifice' }
      ]
    })).data;

    expect(team.characters).toHaveLength(2);
    expect(team.characters[0].isEssential).toBe(true);
    expect(team.characters[1].slotRole).toBe('Sacrifice');
  });

  test('Recurring task period-key rollover marks completed task in prior period as incomplete in next period', async () => {
    const db = createTestDb();
    const userId = 'task-rollover-user';
    await seedUser(db, userId);

    const oldPeriodKey = '2026-08-01';
    const newPeriodKey = '2026-08-02';

    // Use the seeded template id rather than assuming an auto-increment value.
    const seededTasks = await getRecurringTasks(db as any, { userId, periodKey: oldPeriodKey });
    const rolloverTemplateId = seededTasks[0].id;
    await upsertRecurringStatus(db as any, userId, rolloverTemplateId, oldPeriodKey, { isCompleted: true });

    // Fetch tasks for old period key -> completed
    const oldTasks = await getRecurringTasks(db as any, { userId, periodKey: oldPeriodKey });
    expect(oldTasks.find((t: any) => t.id === rolloverTemplateId)?.status.is_completed).toBe(true);

    // Fetch tasks for new period key -> incomplete (rollover)
    const newTasks = await getRecurringTasks(db as any, { userId, periodKey: newPeriodKey });
    expect(newTasks.find((t: any) => t.id === rolloverTemplateId)?.status.is_completed).toBe(false);



  });
});
