import { describe, expect, test } from 'bun:test';
import { and, eq } from 'drizzle-orm';
import type { AppDb } from '../app/lib/auth';
import * as schema from '../app/db/schema';
import { AtomicBatchUnsupportedError, executeAtomicBatch } from '../app/lib/db-batch';
import { createSimpleAccountForUser, resetUserData } from '../app/lib/services/backup';
import { bulkUpdateCharacters, createCharacter, updateCharacter } from '../app/lib/services/characters';
import { ETERNAL_NAMES } from '../app/lib/progression-constants';
import { createGrid, getGrid, replaceGridSlots } from '../app/lib/services/grids';
import { seedNewUser } from '../app/lib/services/registration';
import { createTeam, updateTeam } from '../app/lib/services/teams';
import { createD1BatchTestDb, createTestDb, seedUser } from './helpers/test-db';

async function seedStarterRegistry(db: ReturnType<typeof createTestDb>) {
  const [yurius, narmaya] = await db.insert(schema.characters).values([
    { name: 'Yurius', element: 'Wind', version: 'Standard' },
    { name: 'Narmaya (Grand)', element: 'Wind', version: 'Grand' }
  ]).returning();
  const [joyeuse, repudiation] = await db.insert(schema.weapons).values([
    { name: 'Joyeuse', element: 'Wind', type: 'Sword', series: 'Other' },
    { name: 'Staff of Repudiation', element: 'Water', type: 'Staff', series: 'Dark Opus' }
  ]).returning();
  const [tiamat] = await db.insert(schema.summons).values([
    { name: 'Tiamat Omega', element: 'Wind', series: 'Omega' }
  ]).returning();
  return { yurius, narmaya, joyeuse, repudiation, tiamat };
}

async function createExistingStarterFixture(db: ReturnType<typeof createTestDb>, userId: string, characterId: number) {
  await db.insert(schema.accountProfile).values({ userId, rank: 300, defaultMcClass: 'Berserker', hardModeUnlocked: 1, notes: 'existing profile' });
  await db.insert(schema.characterOwnership).values({ userId, characterId, isOwned: true, notes: 'existing ownership' });
  const [grid] = await db.insert(schema.grids).values({ userId, name: 'Existing Grid', element: 'Fire', updatedAt: 1 }).returning();
  const [team] = await db.insert(schema.teams).values({ userId, name: 'Existing Team', element: 'Fire', type: 'FA', gridId: grid.id, updatedAt: 1 }).returning();
  await db.insert(schema.teamCharacters).values({ teamId: team.id, characterId, slotIndex: 0 });
  return { grid, team };
}

describe('atomic batch mutation boundary', () => {
  test('rolls back all statements on a SQLite transaction failure', async () => {
    const db = createTestDb();
    const userId = 'atomic-sqlite-user';
    await seedUser(db, userId);
    const statements = [
      db.insert(schema.accountProfile).values({ userId }),
      db.insert(schema.accountProfile).values({ userId })
    ];
    await expect(executeAtomicBatch(db as unknown as AppDb, statements)).rejects.toThrow();
    const rows = await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, userId));
    expect(rows).toHaveLength(0);
  });

  test('rejects adapters without atomic batch support before executing any statement', async () => {
    const db = createTestDb();
    delete (db as unknown as { $client?: unknown }).$client;
    await expect(seedNewUser(db as unknown as AppDb, 'atomic-unsupported-user')).rejects.toBeInstanceOf(AtomicBatchUnsupportedError);
    expect(await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, 'atomic-unsupported-user'))).toHaveLength(0);
    expect(await db.select().from(schema.eternals).where(eq(schema.eternals.userId, 'atomic-unsupported-user'))).toHaveLength(0);
  });

  test('service mutation batches commit together and roll back together with D1 batch failure', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'atomic-d1-user';
    await seedUser(db, userId);
    await seedNewUser(db as unknown as AppDb, userId);
    expect(await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, userId))).toHaveLength(1);
    expect(state.batchCount).toBe(1);

    const beforeProfile = await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, userId)).get();
    state.failAfterWrites = true;
    await expect(resetUserData(db as unknown as AppDb, userId)).rejects.toThrow('synthetic D1 batch failure');
    expect(await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, userId)).get()).toEqual(beforeProfile);
    expect(await db.select().from(schema.eternals).where(eq(schema.eternals.userId, userId))).toHaveLength(ETERNAL_NAMES.length);
    state.failAfterWrites = false;
  });

  test('team creation writes parent and membership in one atomic batch and rolls back cleanly', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'atomic-team-create-user';
    await seedUser(db, userId);
    const [character] = await db.insert(schema.characters).values({ name: 'Atomic Team Create Character', element: 'Wind', version: 'Standard' }).returning();
    const grid = (await createGrid(db as unknown as AppDb, userId, { element: 'Wind', name: 'Atomic team create grid' })).data;
    state.batchCount = 0;
    state.batchSizes = [];

    const created = await createTeam(db as unknown as AppDb, userId, {
      name: 'Atomic create team',
      element: 'Wind',
      type: 'FA',
      gridId: grid.id,
      characters: [{ characterId: character.id, slotIndex: 0, isEssential: true }]
    });
    expect(created.data.characters).toHaveLength(1);
    expect(state.batchCount).toBe(1);
    expect(state.batchSizes).toEqual([2]);

    state.failAfterWrites = true;
    await expect(createTeam(db as unknown as AppDb, userId, {
      name: 'Atomic failed create team',
      element: 'Wind',
      type: 'FA',
      gridId: grid.id,
      characters: [{ characterId: character.id, slotIndex: 0 }]
    })).rejects.toThrow('synthetic D1 batch failure');
    state.failAfterWrites = false;
    const teamsAfterFailure = await db.select().from(schema.teams).where(eq(schema.teams.userId, userId));
    expect(teamsAfterFailure.map((team) => team.name)).toEqual(['Atomic create team']);
    const failedTeam = teamsAfterFailure.find((team) => team.name === 'Atomic failed create team');
    expect(failedTeam).toBeUndefined();
    expect(await db.select().from(schema.teamCharacters)).toHaveLength(1);

    await expect(createTeam(db as unknown as AppDb, userId, {
      name: 'Atomic create team',
      element: 'Wind',
      type: 'FA',
      gridId: grid.id,
      characters: [{ characterId: character.id, slotIndex: 1 }]
    })).rejects.toThrow();
    expect(await db.select().from(schema.teams).where(eq(schema.teams.userId, userId))).toHaveLength(1);
    expect(await db.select().from(schema.teamCharacters)).toHaveLength(1);
  });

  test('simple account initialization is one atomic reset-and-seed batch', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'atomic-simple-account-user';
    await seedUser(db, userId);
    const registry = await seedStarterRegistry(db);
    await createExistingStarterFixture(db, userId, registry.yurius.id);
    state.batchCount = 0;
    state.batchSizes = [];

    await createSimpleAccountForUser(db as unknown as AppDb, userId);
    expect(state.batchCount).toBe(1);
    expect(state.batchSizes).toEqual([25]);

    const profile = await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, userId)).get();
    expect(profile).toMatchObject({ rank: 120, defaultMcClass: 'Relic Buster', hardModeUnlocked: 1 });
    const grids = await db.select().from(schema.grids).where(eq(schema.grids.userId, userId));
    expect(grids.map((grid) => grid.name)).toEqual(['Wind Omega Starter Grid']);
    const teams = await db.select().from(schema.teams).where(eq(schema.teams.userId, userId));
    expect(teams.map((team) => team.name)).toEqual(['Wind Starter Team']);
    expect(teams[0].gridId).toBe(grids[0].id);
    const ownership = await db.select().from(schema.characterOwnership).where(eq(schema.characterOwnership.userId, userId));
    expect(ownership.map((row) => row.characterId).sort()).toEqual([registry.yurius.id, registry.narmaya.id].sort());
    const weaponCopies = await db.select().from(schema.weaponCopies).where(eq(schema.weaponCopies.userId, userId));
    expect(weaponCopies).toHaveLength(2);
    const gridWeapons = await db.select().from(schema.gridWeapons).where(eq(schema.gridWeapons.gridId, grids[0].id));
    expect(gridWeapons).toHaveLength(2);
    expect(gridWeapons.map((row) => row.weaponCopyId).sort()).toEqual(weaponCopies.map((row) => row.id).sort());
    const summonCopies = await db.select().from(schema.summonCopies).where(eq(schema.summonCopies.userId, userId));
    expect(summonCopies).toHaveLength(1);
    const gridSummons = await db.select().from(schema.gridSummons).where(eq(schema.gridSummons.gridId, grids[0].id));
    expect(gridSummons).toHaveLength(2);
    expect(gridSummons.find((row) => row.slotType === 'main')?.summonCopyId).toBe(summonCopies[0].id);
    expect(gridSummons.find((row) => row.slotType === 'friend')?.summonCopyId).toBeNull();
    const teamCharacters = await db.select().from(schema.teamCharacters).where(eq(schema.teamCharacters.teamId, teams[0].id));
    expect(teamCharacters.map((row) => row.characterId).sort()).toEqual([registry.yurius.id, registry.narmaya.id].sort());
    expect(await db.select().from(schema.weaponCopies)).toHaveLength(2);
    expect(await db.select().from(schema.summonCopies)).toHaveLength(1);

    await createSimpleAccountForUser(db as unknown as AppDb, userId);
    expect(state.batchCount).toBe(2);
    expect(await db.select().from(schema.grids).where(eq(schema.grids.userId, userId))).toHaveLength(1);
    expect(await db.select().from(schema.teams).where(eq(schema.teams.userId, userId))).toHaveLength(1);
    expect(await db.select().from(schema.characterOwnership).where(eq(schema.characterOwnership.userId, userId))).toHaveLength(2);
    expect(await db.select().from(schema.teamCharacters)).toHaveLength(2);
  });

  test('simple account initialization rollback preserves prior data and registry preflight avoids destructive reset', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'atomic-simple-account-rollback-user';
    await seedUser(db, userId);
    const registry = await seedStarterRegistry(db);
    const existing = await createExistingStarterFixture(db, userId, registry.yurius.id);
    const before = {
      profile: await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, userId)).get(),
      grids: await db.select().from(schema.grids).where(eq(schema.grids.userId, userId)),
      teams: await db.select().from(schema.teams).where(eq(schema.teams.userId, userId)),
      ownership: await db.select().from(schema.characterOwnership).where(eq(schema.characterOwnership.userId, userId)),
      teamCharacters: await db.select().from(schema.teamCharacters)
    };
    state.batchCount = 0;
    state.batchSizes = [];
    state.failAfterWrites = true;
    await expect(createSimpleAccountForUser(db as unknown as AppDb, userId)).rejects.toThrow('synthetic D1 batch failure');
    state.failAfterWrites = false;
    expect(state.batchCount).toBe(1);
    expect(await db.select().from(schema.accountProfile).where(eq(schema.accountProfile.userId, userId)).get()).toEqual(before.profile);
    expect(await db.select().from(schema.grids).where(eq(schema.grids.userId, userId))).toEqual(before.grids);
    expect(await db.select().from(schema.teams).where(eq(schema.teams.userId, userId))).toEqual(before.teams);
    expect(await db.select().from(schema.characterOwnership).where(eq(schema.characterOwnership.userId, userId))).toEqual(before.ownership);
    expect(await db.select().from(schema.teamCharacters)).toEqual(before.teamCharacters);
    expect(await db.select().from(schema.weaponCopies)).toHaveLength(0);
    expect(await db.select().from(schema.summonCopies)).toHaveLength(0);

    await db.delete(schema.summons).where(eq(schema.summons.id, registry.tiamat.id));
    state.failAfterWrites = false;
    state.batchCount = 0;
    state.batchSizes = [];
    await expect(createSimpleAccountForUser(db as unknown as AppDb, userId)).rejects.toThrow('Summon not found in registry: Tiamat Omega');
    expect(state.batchCount).toBe(0);
    expect(await db.select().from(schema.grids).where(eq(schema.grids.userId, userId))).toEqual(before.grids);
    expect(await db.select().from(schema.teams).where(eq(schema.teams.userId, userId))).toEqual(before.teams);
    expect(existing.team.name).toBe('Existing Team');
  });

  test('character creates and updates keep registry and ownership writes atomic', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'atomic-character-user';
    await seedUser(db, userId);
    state.batchCount = 0;
    state.batchSizes = [];

    const created = await createCharacter(db as unknown as AppDb, userId, {
      name: 'Atomic Character Created',
      element: 'Wind',
      version: 'Standard',
      is_owned: true,
      notes: 'created note',
      level: 75
    });
    expect(created).toMatchObject({ name: 'Atomic Character Created', isOwned: true, notes: 'created note', level: 75 });
    expect(state.batchCount).toBe(1);
    expect(state.batchSizes).toEqual([3]);

    state.failAfterWrites = true;
    await expect(createCharacter(db as unknown as AppDb, userId, {
      name: 'Atomic Character Failed',
      element: 'Wind',
      version: 'Standard',
      is_owned: true,
      notes: 'must roll back'
    })).rejects.toThrow('synthetic D1 batch failure');
    state.failAfterWrites = false;
    expect(await db.select().from(schema.characters).where(eq(schema.characters.name, 'Atomic Character Failed'))).toHaveLength(0);
    expect(await db.select().from(schema.characterOwnership).where(eq(schema.characterOwnership.userId, userId))).toHaveLength(1);

    await expect(createCharacter(db as unknown as AppDb, userId, {
      name: 'Atomic Character Created',
      element: 'Wind',
      version: 'Standard',
      is_owned: true
    })).rejects.toThrow();
    expect(await db.select().from(schema.characterOwnership).where(eq(schema.characterOwnership.userId, userId))).toHaveLength(1);

    state.batchCount = 0;
    state.batchSizes = [];
    state.failAfterWrites = true;
    await expect(updateCharacter(db as unknown as AppDb, userId, {
      id: created.id,
      name: 'Atomic Character Renamed',
      notes: 'changed note'
    })).rejects.toThrow('synthetic D1 batch failure');
    state.failAfterWrites = false;
    const unchanged = await db.select().from(schema.characters).where(eq(schema.characters.id, created.id)).get();
    expect(unchanged?.name).toBe('Atomic Character Created');
    const ownership = await db.select().from(schema.characterOwnership).where(and(eq(schema.characterOwnership.userId, userId), eq(schema.characterOwnership.characterId, created.id))).get();
    expect(ownership?.notes).toBe('created note');

    const updated = await updateCharacter(db as unknown as AppDb, userId, { id: created.id, name: 'Atomic Character Renamed', notes: 'changed note' });
    expect(updated).toMatchObject({ name: 'Atomic Character Renamed', notes: 'changed note' });
    expect(state.batchCount).toBe(2);
    expect(state.batchSizes).toEqual([3, 3]);
  });

  test('bulk character updates preflight missing ids and roll back all rows on a later constraint failure', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'atomic-bulk-character-user';
    await seedUser(db, userId);
    const [first, second, third] = await db.insert(schema.characters).values([
      { name: 'Bulk Character A', element: 'Wind', version: 'Standard' },
      { name: 'Bulk Character B', element: 'Wind', version: 'Grand' },
      { name: 'Bulk Character C', element: 'Wind', version: 'Summer' }
    ]).returning();
    await db.insert(schema.characterOwnership).values([
      { userId, characterId: first.id, isOwned: true, notes: 'A' },
      { userId, characterId: second.id, isOwned: true, notes: 'B' }
    ]);

    state.batchCount = 0;
    await expect(bulkUpdateCharacters(db as unknown as AppDb, userId, [
      { id: first.id, name: 'Bulk Character Changed', notes: 'would change' },
      { id: 999999, notes: 'missing' }
    ])).rejects.toThrow('Character not found.');
    expect(state.batchCount).toBe(0);
    expect((await db.select().from(schema.characters).where(eq(schema.characters.id, first.id)).get())?.name).toBe('Bulk Character A');

    await expect(bulkUpdateCharacters(db as unknown as AppDb, userId, [
      { id: first.id, name: 'Bulk Character Changed', notes: 'would change' },
      { id: second.id, name: 'Bulk Character C', notes: 'duplicate name' }
    ])).rejects.toThrow();
    expect(state.batchCount).toBe(1);
    expect((await db.select().from(schema.characters).where(eq(schema.characters.id, first.id)).get())?.name).toBe('Bulk Character A');
    expect((await db.select().from(schema.characterOwnership).where(and(eq(schema.characterOwnership.userId, userId), eq(schema.characterOwnership.characterId, first.id))).get())?.notes).toBe('A');
    expect(third.name).toBe('Bulk Character C');
  });

  test('grid replacement and team update fail atomically when the batch adapter fails', async () => {
    const { db, state } = createD1BatchTestDb();
    const userId = 'atomic-service-user';
    await seedUser(db, userId);
    const [weapon] = await db.insert(schema.weapons).values({ name: 'Atomic Weapon', element: 'Fire', type: 'Sword', series: 'Omega' }).returning();
    const [character] = await db.insert(schema.characters).values({ name: 'Atomic Character', element: 'Fire', version: 'Standard' }).returning();
    const grid = (await createGrid(db as unknown as AppDb, userId, { element: 'Fire', name: 'Atomic grid' })).data;
    await replaceGridSlots(db as unknown as AppDb, userId, 'Fire', { gridId: grid.id, weaponSlots: [{ slotType: 'basic', slotIndex: 0, weaponId: weapon.id }] });
    const team = (await createTeam(db as unknown as AppDb, userId, { name: 'Atomic team', element: 'Fire', type: 'FA', gridId: grid.id })).data;
    const beforeGrid = await getGrid(db as unknown as AppDb, userId, 'Fire', grid.id);

    state.failAfterWrites = true;
    await expect(replaceGridSlots(db as unknown as AppDb, userId, 'Fire', { gridId: grid.id, weaponSlots: [] })).rejects.toThrow('synthetic D1 batch failure');
    await expect(updateTeam(db as unknown as AppDb, userId, { id: team.id, name: 'Changed team', element: 'Fire', type: 'FA', gridId: grid.id, characters: [{ characterId: character.id, slotIndex: 0 }] })).rejects.toThrow('synthetic D1 batch failure');
    state.failAfterWrites = false;
    expect(await getGrid(db as unknown as AppDb, userId, 'Fire', grid.id)).toEqual(beforeGrid);
    const [teamRow] = await db.select().from(schema.teams).where(eq(schema.teams.id, team.id));
    expect(teamRow.name).toBe('Atomic team');
  });
});
