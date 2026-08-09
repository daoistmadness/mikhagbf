import type { AppDb } from '../auth';
import { listCharacters } from './characters';
import { listWeapons, listSummons } from './inventory';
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
  teams: Array<{ gridId: number | null; mcClass: string; mcSkills: string[]; characters: Array<unknown> }>;
  grids: Array<{ weaponCount: number; summonCount: number; highlanderReady: boolean }>;
  tasks: Array<{ frequency: 'daily' | 'weekly' | 'monthly'; status: { is_completed: boolean } }>;
  readiness: { aiExportReady: boolean; nextFixes: Array<{ element: string; severity: string; message: string; fixHref?: string }> };
  authState: 'authenticated' | 'unauthenticated' | 'error';
  error?: string;
};

/** Dashboard SSR data path. It deliberately calls scoped services, never the app's HTTP API. */
export async function getDashboardData(db: AppDb, userId: string): Promise<DashboardData> {
  const [charOwned, charRegistry, weaponOwned, weaponRegistry, summonOwned, summonRegistry, teams, grids, tasks, readiness] = await Promise.all([
    listCharacters(db, userId, { limit: 1, offset: 0, ownedOnly: true }),
    listCharacters(db, userId, { limit: 1, offset: 0 }),
    listWeapons(db, userId, { limit: 1, offset: 0, ownedOnly: true }),
    listWeapons(db, userId, { limit: 1, offset: 0 }),
    listSummons(db, userId, { limit: 1, offset: 0, ownedOnly: true }),
    listSummons(db, userId, { limit: 1, offset: 0 }),
    listTeams(db, userId),
    listGrids(db, userId),
    getRecurringTasks(db, { userId, frequency: 'all', includeDisabled: false }),
    buildReadinessReport(db, userId)
  ]);

  return {
    charactersTotal: charOwned.total,
    registryCharactersTotal: charRegistry.total,
    weaponsTotal: weaponOwned.total,
    registryWeaponsTotal: weaponRegistry.total,
    summonsTotal: summonOwned.total,
    registrySummonsTotal: summonRegistry.total,
    teams: teams.data,
    grids: grids.data.map((grid) => ({ ...grid, highlanderReady: Boolean(grid.highlanderReady) })),
    tasks,
    readiness: readiness.data,
    authState: 'authenticated'
  };
}
