import { describe, expect, test } from 'bun:test';
import * as schema from '../app/db/schema';
import { createGrid } from '../app/lib/services/grids';
import { createTeam, listTeams, updateTeam } from '../app/lib/services/teams';
import { createCountingTestDb, createD1BatchTestDb, createTestDb, seedUser } from './helpers/test-db';

describe('Teams Service', () => {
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
    state.batchCount = 0;
    state.batchSizes = [];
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
    state.batchCount = 0;
    state.batchSizes = [];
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

  test('team listings batch child reads without weakening user scoping', async () => {
    const counted = createCountingTestDb();
    const db = counted.db;
    const userId = 'p1-batched-team-list-user';
    const otherUserId = 'p1-other-batched-team-list-user';
    await seedUser(db, userId);
    await seedUser(db, otherUserId);
    const [character] = await db.insert(schema.characters).values({ name: 'P1 Batched Character', element: 'Fire', version: 'Standard' }).returning();
    const [userGrid, secondUserGrid, otherGrid] = await db.insert(schema.grids).values([
      { userId, name: 'Batched Fire', element: 'Fire', highlanderEnabled: true, updatedAt: Date.now() },
      { userId, name: 'Batched Water', element: 'Water', updatedAt: Date.now() },
      { userId: otherUserId, name: 'Other Fire', element: 'Fire', updatedAt: Date.now() }
    ]).returning();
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
    const teams = await listTeams(db as any, userId);
    expect(counted.getQueryCount()).toBe(2);
    expect(teams.data).toHaveLength(2);
    expect(teams.data.find((team) => team.id === userTeam.id)).toMatchObject({ grid: { id: userGrid.id }, characters: [{ slotIndex: 0, character: { id: character.id } }] });
    expect(teams.data.some((team) => team.id === otherTeam.id)).toBe(false);
  });

  test('Team character slot 0-4 uniqueness, isEssential, and slotRole validation', async () => {
    const db = createTestDb();
    const userId = 'team-validation-user';
    await seedUser(db, userId);

    const [charA] = await db.insert(schema.characters).values({ name: 'Char A', element: 'Water', version: 'Standard' }).returning();
    const [charB] = await db.insert(schema.characters).values({ name: 'Char B', element: 'Water', version: 'Standard' }).returning();
    const grid = (await createGrid(db as any, userId, { element: 'Water', name: 'Water Team Grid' })).data;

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

    await expect(createTeam(db as any, userId, {
      name: 'Bad Role Team',
      element: 'Water',
      type: 'FA',
      gridId: grid.id,
      characters: [
        { characterId: charA.id, slotIndex: 0, slotRole: 'Superstar' as any }
      ]
    })).rejects.toThrow('must be Standard, Sacrifice, or Swap Target');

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
});
