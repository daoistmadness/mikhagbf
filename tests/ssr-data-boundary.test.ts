import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createGrid } from '../app/lib/services/grids';
import { getDashboardData } from '../app/lib/services/dashboard';
import { getAccountProfile } from '../app/lib/services/profile';
import { resolveLoaderRequest } from '../app/lib/api-fetch';
import { loadGridBuilderDataForAuthenticatedUser, loadGridBuilderInventoryForAuthenticatedUser } from '../app/lib/grid.functions';
import {
  loadReadinessPageDataForAuthenticatedUser,
  loadRecurringTasksPageDataForAuthenticatedUser,
  loadSummonsPageDataForAuthenticatedUser,
  loadSyncToolPageDataForAuthenticatedUser,
  loadTeamsPageDataForAuthenticatedUser,
  loadWeaponsPageDataForAuthenticatedUser
} from '../app/lib/ssr-loader.functions';
import { createTestDb, seedUser } from './helpers/test-db';

describe('authenticated SSR data boundaries', () => {
  test('recognizes the request passed through the route loader context', () => {
    const request = new Request('https://gbfroster.mikuy.my.id/roster/characters');
    expect(resolveLoaderRequest({ request })).toBe(request);
    expect(resolveLoaderRequest({ context: { request } })).toBe(request);
  });

  test('dashboard services load scoped data without HTTP self-fetches', async () => {
    const db = createTestDb();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error('unexpected dashboard HTTP self-fetch'); }) as unknown as typeof fetch;
    try {
      const dashboard = await getDashboardData(db as any, 'ssr-dashboard-user');
      expect(dashboard.authState).toBe('authenticated');
      expect(dashboard.charactersTotal).toBe(0);
      expect(dashboard.registryCharactersTotal).toBe(0);
      expect(dashboard.readiness).toBeDefined();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('profile service reads the authenticated account directly', async () => {
    const db = createTestDb();
    const profile = await getAccountProfile(db as any, 'ssr-profile-user');
    expect(profile).toEqual({
      rank: null,
      default_mc_class: null,
      master_level: null,
      hard_mode_unlocked: false,
      notes: null,
      updated_at: null
    });
  });

  test('authenticated grid server-function data loads through the shared service without HTTP self-fetch', async () => {
    const db = createTestDb();
    const userId = 'ssr-grid-user';
    await seedUser(db, userId);
    const grid = (await createGrid(db as any, userId, { element: 'Fire', name: 'SSR grid boundary' })).data;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error('unexpected grid HTTP self-fetch'); }) as unknown as typeof fetch;
    try {
      const result = await loadGridBuilderDataForAuthenticatedUser(
        { db: db as any, user: { id: userId } as any },
        { element: 'Fire', gridId: grid.id }
      );
      expect(result.grids.data).toHaveLength(1);
      expect(result.grids.data[0]?.id).toBe(grid.id);
      expect(result.detail.data?.grid.id).toBe(grid.id);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('authenticated grid builder inventory loads through shared services without HTTP self-fetch', async () => {
    const db = createTestDb();
    const userId = 'ssr-grid-inventory-user';
    await seedUser(db, userId);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error('unexpected grid inventory HTTP self-fetch'); }) as unknown as typeof fetch;
    try {
      const result = await loadGridBuilderInventoryForAuthenticatedUser({ db: db as any, user: { id: userId } as any });
      expect(result.weapons.data).toEqual([]);
      expect(result.summons.data).toEqual([]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('all six migrated loader services execute without HTTP self-fetches', async () => {
    const db = createTestDb();
    const userId = 'ssr-p2-loader-user';
    await seedUser(db, userId);
    const auth = { db: db as any, user: { id: userId, role: 'user' } as any };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error('unexpected P2 SSR HTTP self-fetch'); }) as unknown as typeof fetch;
    try {
      const [weapons, summons, teams, readiness, recurringTasks, syncTool] = await Promise.all([
        loadWeaponsPageDataForAuthenticatedUser(auth),
        loadSummonsPageDataForAuthenticatedUser(auth),
        loadTeamsPageDataForAuthenticatedUser(auth),
        loadReadinessPageDataForAuthenticatedUser(auth),
        loadRecurringTasksPageDataForAuthenticatedUser(auth),
        loadSyncToolPageDataForAuthenticatedUser(auth)
      ]);
      expect(weapons.data).toEqual([]);
      expect(summons.data).toEqual([]);
      expect(teams.teams.data).toEqual([]);
      expect(teams.characters.data).toEqual([]);
      expect(teams.grids.data).toEqual([]);
      expect(readiness.data).toBeDefined();
      expect(recurringTasks.data.length).toBeGreaterThan(0);
      expect(syncTool).toEqual({ accessDenied: true });
      expect(loadSyncToolPageDataForAuthenticatedUser({ db: db as any, user: { id: userId, role: 'admin' } as any })).toEqual({ accessDenied: false });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('migrated route loaders call server functions instead of authenticated API self-fetches', () => {
    const routes = [
      ['app/routes/roster/weapons.tsx', 'loadWeaponsPageData', '/api/weapons'],
      ['app/routes/roster/summons.tsx', 'loadSummonsPageData', '/api/summons'],
      ['app/routes/teams.tsx', 'loadTeamsPageData', '/api/teams'],
      ['app/routes/readiness.tsx', 'loadReadinessPageData', '/api/readiness'],
      ['app/routes/recurring-tasks.tsx', 'loadRecurringTasksPageData', '/api/recurring-tasks'],
      ['app/routes/sync-tool.tsx', 'loadSyncToolPageData', '/api/wiki']
    ] as const;

    for (const [file, serverFunction, endpoint] of routes) {
      const source = readFileSync(file, 'utf8');
      expect(source).toContain(serverFunction);
      expect(source).not.toContain(`apiFetch('${endpoint}`);
      expect(source).not.toContain(`apiFetch("${endpoint}`);
    }

    expect(readFileSync('app/routes/recurring-tasks.tsx', 'utf8')).not.toContain('return { data: [] }');
  });
});
