import { describe, expect, test } from 'bun:test';
import { inArray } from 'drizzle-orm';
import * as schema from '../app/db/schema';
import { D1_IN_QUERY_BATCH_SIZE } from '../app/lib/db-utils';
import { buildRosterExport } from '../app/lib/services/export';
import { buildReadinessReport } from '../app/lib/services/readiness-service';
import { createTestDb, seedUser } from './helpers/test-db';

const D1_MAX_BIND_PARAMETERS = 100;
const SCALE_COUNTS = [0, 1, 99, 100, 101, 198, 201];

type LoggedQuery = { query: string; parameterCount: number };

function createD1CompatibleTestDb() {
  const queries: LoggedQuery[] = [];
  let enforceLimit = false;
  const db = createTestDb({
    logQuery(query, params) {
      if (!enforceLimit) return;
      const parameterCount = params.length;
      queries.push({ query, parameterCount });
      if (parameterCount > D1_MAX_BIND_PARAMETERS) {
        throw new Error(`D1 bind-variable limit exceeded: ${parameterCount} > ${D1_MAX_BIND_PARAMETERS}`);
      }
    }
  });

  return {
    db,
    startLimitChecks: () => {
      queries.length = 0;
      enforceLimit = true;
    },
    queries
  };
}

function parameterCountsForTable(queries: LoggedQuery[], tableName: string) {
  return queries
    .filter(({ query }) => query.includes(`from "${tableName}"`))
    .map(({ parameterCount }) => parameterCount);
}

function expectedBatchSizes(count: number) {
  const sizes: number[] = [];
  for (let start = 0; start < count; start += D1_IN_QUERY_BATCH_SIZE) {
    sizes.push(Math.min(D1_IN_QUERY_BATCH_SIZE, count - start));
  }
  return sizes;
}

async function seedScaleFixture(db: ReturnType<typeof createTestDb>, userId: string, count: number) {
  await seedUser(db, userId);
  await seedUser(db, `other-${userId}`);

  const [weapon] = await db.insert(schema.weapons).values({
    name: `Scale Weapon ${userId}`,
    element: 'Fire',
    type: 'Sword',
    series: 'Omega'
  }).returning();
  const [summon] = await db.insert(schema.summons).values({
    name: `Scale Summon ${userId}`,
    element: 'Fire',
    series: 'Omega'
  }).returning();
  const [character] = await db.insert(schema.characters).values({
    name: `Scale Character ${userId}`,
    element: 'Fire',
    version: 'Standard'
  }).returning();

  const grids = count === 0
    ? []
    : await db.insert(schema.grids).values(Array.from({ length: count }, (_, index) => ({
      userId,
      name: `Scale Grid ${String(index).padStart(3, '0')}`,
      element: 'Fire' as const,
      updatedAt: index + 1
    }))).returning();
  if (grids.length > 0) {
    await db.insert(schema.gridWeapons).values(grids.map((grid) => ({
      gridId: grid.id,
      slotType: 'mainhand' as const,
      slotIndex: 0,
      weaponId: weapon.id
    })));
    await db.insert(schema.gridSummons).values(grids.map((grid) => ({
      gridId: grid.id,
      slotType: 'main' as const,
      slotIndex: 0,
      summonId: summon.id
    })));
  }

  const teams = count === 0
    ? []
    : await db.insert(schema.teams).values(grids.map((grid, index) => ({
      userId,
      name: `Scale Team ${String(index).padStart(3, '0')}`,
      element: 'Fire' as const,
      type: 'FA' as const,
      gridId: grid.id,
      updatedAt: index + 1
    }))).returning();
  if (teams.length > 0) {
    await db.insert(schema.teamCharacters).values(teams.map((team) => ({
      teamId: team.id,
      characterId: character.id,
      slotIndex: 0
    })));
  }

  const [otherGrid] = await db.insert(schema.grids).values({
    userId: `other-${userId}`,
    name: 'Other user grid',
    element: 'Fire',
    updatedAt: 1
  }).returning();
  await db.insert(schema.gridWeapons).values({ gridId: otherGrid.id, slotType: 'mainhand', slotIndex: 0, weaponId: weapon.id });
  await db.insert(schema.gridSummons).values({ gridId: otherGrid.id, slotType: 'main', slotIndex: 0, summonId: summon.id });
  const [otherTeam] = await db.insert(schema.teams).values({
    userId: `other-${userId}`,
    name: 'Other user team',
    element: 'Fire',
    type: 'FA',
    gridId: otherGrid.id,
    updatedAt: 1
  }).returning();
  await db.insert(schema.teamCharacters).values({ teamId: otherTeam.id, characterId: character.id, slotIndex: 0 });
}

describe('D1 large-account query batching', () => {
  test('reproduces the D1 bind-variable failure at 101 IDs while 100 remains valid', async () => {
    const { db, startLimitChecks } = createD1CompatibleTestDb();
    startLimitChecks();

    await db.select().from(schema.gridWeapons).where(inArray(schema.gridWeapons.gridId, Array.from({ length: 100 }, (_, index) => index + 1))).all();
    await expect(
      Promise.resolve().then(() => db.select().from(schema.gridWeapons).where(inArray(schema.gridWeapons.gridId, Array.from({ length: 101 }, (_, index) => index + 1))).all())
    ).rejects.toThrow('D1 bind-variable limit exceeded: 101 > 100');
  });

  for (const count of SCALE_COUNTS) {
    test(`export preserves all ${count} grid relations within the bind limit`, async () => {
      const { db, startLimitChecks, queries } = createD1CompatibleTestDb();
      await seedScaleFixture(db, `export-scale-${count}`, count);
      startLimitChecks();

      const payload = await buildRosterExport(db as any, `export-scale-${count}`);

      expect(payload.meta.schema_version).toBe('2.2.0');
      expect(payload.grids.Fire).toHaveLength(count);
      expect(payload.grids.Fire.every((grid: any) => grid.weapons.mainhand.length === 1)).toBe(true);
      expect(parameterCountsForTable(queries, 'grid_weapons')).toEqual(expectedBatchSizes(count));
      expect(parameterCountsForTable(queries, 'grid_summons')).toEqual(expectedBatchSizes(count));
      expect(queries.every(({ parameterCount }) => parameterCount <= D1_MAX_BIND_PARAMETERS)).toBe(true);
    });

    test(`readiness preserves all ${count} grid and team relations within the bind limit`, async () => {
      const { db, startLimitChecks, queries } = createD1CompatibleTestDb();
      await seedScaleFixture(db, `readiness-scale-${count}`, count);
      startLimitChecks();

      const report = await buildReadinessReport(db as any, `readiness-scale-${count}`);
      const fire = report.data.elements.find((element: any) => element.element === 'Fire');

      expect(fire).toMatchObject({ gridCount: count, teamCount: count });
      expect(fire?.grids).toHaveLength(count);
      expect(fire?.teams).toHaveLength(count);
      expect(fire?.grids.every((grid: any) => grid.weaponCount === 1 && grid.summonCount === 1)).toBe(true);
      expect(fire?.teams.every((team: any) => team.characterCount === 1)).toBe(true);
      expect(parameterCountsForTable(queries, 'grid_weapons')).toEqual(expectedBatchSizes(count));
      expect(parameterCountsForTable(queries, 'grid_summons')).toEqual(expectedBatchSizes(count));
      expect(parameterCountsForTable(queries, 'team_characters')).toEqual(expectedBatchSizes(count));
      expect(queries.every(({ parameterCount }) => parameterCount <= D1_MAX_BIND_PARAMETERS)).toBe(true);
    });
  }
});
