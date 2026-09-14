import { and, eq, sql } from 'drizzle-orm';
import { characterOwnership, characters, summonCopies, summons, weaponCopies, weapons } from '../../db/schema';
import type { AppDb } from '../auth';
import { listGrids } from './grids';
import { listTeams } from './teams';
import { getRecurringTasks } from './recurring-tasks';
import { buildReadinessReport } from './readiness-service';

export type DashboardData = {
  charactersTotal: number;
  registryCharactersTotal: number;
  weaponsTotal: number;
  registryWeaponsTotal: number;
  summonsTotal: number;
  registrySummonsTotal: number;
  teams: Array<{ gridId: number | null; mcClass: string; mcSkills: string[]; characters: Array<{ slotIndex: number; characterId: number; isEssential: boolean; slotRole: string }> }>;
  grids: Array<{ weaponCount: number; summonCount: number; highlanderReady: boolean }>;
  tasks: Array<{ frequency: 'daily' | 'weekly' | 'monthly'; status: { is_completed: boolean } }>;
  readiness: { aiExportReady: boolean; nextFixes: Array<{ element: string; severity: string; message: string; fixHref?: string }> };
  authState: 'authenticated' | 'unauthenticated' | 'error';
  error?: string;
};

/** Dashboard SSR data path. It deliberately calls scoped services and index-backed count queries, never the app's HTTP API. */
export async function getDashboardData(db: AppDb, userId: string): Promise<DashboardData> {
  const [
    [charOwned],
    [charRegistry],
    [weaponOwned],
    [weaponRegistry],
    [summonOwned],
    [summonRegistry],
    teams,
    grids,
    tasks,
    readiness
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(characterOwnership).where(and(eq(characterOwnership.userId, userId), eq(characterOwnership.isOwned, true))),
    db.select({ count: sql<number>`count(*)` }).from(characters),
    db.select({ count: sql<number>`count(distinct ${weaponCopies.weaponId})` }).from(weaponCopies).where(eq(weaponCopies.userId, userId)),
    db.select({ count: sql<number>`count(*)` }).from(weapons),
    db.select({ count: sql<number>`count(distinct ${summonCopies.summonId})` }).from(summonCopies).where(eq(summonCopies.userId, userId)),
    db.select({ count: sql<number>`count(*)` }).from(summons),
    listTeams(db, userId),
    listGrids(db, userId),
    getRecurringTasks(db, { userId, frequency: 'all', includeDisabled: false }),
    buildReadinessReport(db, userId)
  ]);

  return {
    charactersTotal: Number(charOwned?.count ?? 0),
    registryCharactersTotal: Number(charRegistry?.count ?? 0),
    weaponsTotal: Number(weaponOwned?.count ?? 0),
    registryWeaponsTotal: Number(weaponRegistry?.count ?? 0),
    summonsTotal: Number(summonOwned?.count ?? 0),
    registrySummonsTotal: Number(summonRegistry?.count ?? 0),
    teams: teams.data,
    grids: grids.data.map((grid) => ({ ...grid, highlanderReady: Boolean(grid.highlanderReady) })),
    tasks,
    readiness: readiness.data,
    authState: 'authenticated'
  };
}
