import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createGrid } from '../app/lib/services/grids';
import { getDashboardData } from '../app/lib/services/dashboard';
import { getAccountProfile } from '../app/lib/services/profile';
import { resolveLoaderRequest } from '../app/lib/api-fetch';
import { loadGridBuilderDataForAuthenticatedUser, loadGridBuilderInventoryForAuthenticatedUser } from '../app/lib/grid-loader-data.server';
import { loadPublicSetupGuideForDb, loadPublicSetupGuidesForDb } from '../app/lib/setup-guide-data.server';
import {
  loadCharactersPageDataForAuthenticatedUser,
  loadDashboardPageDataForAuthenticatedUser,
  loadReadinessPageDataForAuthenticatedUser,
  loadRecurringTasksPageDataForAuthenticatedUser,
  loadSummonsPageDataForAuthenticatedUser,
  loadSyncToolPageDataForAuthenticatedUser,
  loadTeamsPageDataForAuthenticatedUser,
  loadWeaponsPageDataForAuthenticatedUser
} from '../app/lib/ssr-loader-data.server';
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

  test('all migrated loader services execute without HTTP self-fetches', async () => {
    const db = createTestDb();
    const userId = 'ssr-p2-loader-user';
    await seedUser(db, userId);
    const auth = { db: db as any, user: { id: userId, role: 'user' } as any };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error('unexpected P2 SSR HTTP self-fetch'); }) as unknown as typeof fetch;
    try {
      const [characters, dashboard, weapons, summons, teams, readiness, recurringTasks, syncTool] = await Promise.all([
        loadCharactersPageDataForAuthenticatedUser(auth),
        loadDashboardPageDataForAuthenticatedUser(auth),
        loadWeaponsPageDataForAuthenticatedUser(auth),
        loadSummonsPageDataForAuthenticatedUser(auth),
        loadTeamsPageDataForAuthenticatedUser(auth),
        loadReadinessPageDataForAuthenticatedUser(auth),
        loadRecurringTasksPageDataForAuthenticatedUser(auth),
        loadSyncToolPageDataForAuthenticatedUser(auth)
      ]);
      expect(characters.data).toEqual([]);
      expect(dashboard.charactersTotal).toBe(0);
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
      ['app/routes/dashboard.tsx', 'loadDashboardPageData', '/api/readiness'],
      ['app/routes/roster/characters.tsx', 'loadCharactersPageData', '/api/characters'],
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

  test('public setup server functions use published-only service reads without HTTP self-fetches', async () => {
    const db = createTestDb();
    const draft = await (await import('../app/lib/services/setup-guides')).upsertSetupGuide(db as any, {
      slug: 'ssr-public-draft',
      title: 'SSR Public Draft',
      summary: 'Must remain private',
      element: 'Fire',
      published: false
    });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error('unexpected public setup HTTP self-fetch'); }) as unknown as typeof fetch;
    try {
      const guides = await loadPublicSetupGuidesForDb(db as any);
      expect(guides.some((guide) => guide.slug === 'ssr-public-draft')).toBe(false);
      expect(guides.some((guide) => guide.slug === 'water-nm200-full-auto-2026')).toBe(true);
      expect(await loadPublicSetupGuideForDb(db as any, draft.slug)).toBeNull();
      expect((await loadPublicSetupGuideForDb(db as any, 'water-nm200-full-auto-2026'))?.published).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('public setup route loaders call server functions and do not mask failures as empty data', () => {
    const indexSource = readFileSync('app/routes/setups/index.tsx', 'utf8');
    const detailSource = readFileSync('app/routes/setups/$slug.tsx', 'utf8');
    expect(indexSource).toContain('loadPublicSetupGuides');
    expect(detailSource).toContain('loadPublicSetupGuide');
    expect(indexSource).not.toContain("apiFetch('/api/setups");
    expect(detailSource).not.toContain("apiFetch('/api/setups");
    expect(indexSource).not.toContain('catch');
    expect(detailSource).toContain('notFound');
    expect(readFileSync('app/lib/setup-guide-data.server.ts', 'utf8')).toContain('publishedOnly: true');
  });

  test('setup management server function enforces admin authorization and loads draft guides without HTTP self-fetch', async () => {
    const db = createTestDb();
    const userId = 'setup-manage-user';
    await seedUser(db, userId);

    const draft = await (await import('../app/lib/services/setup-guides')).upsertSetupGuide(db as any, {
      slug: 'manage-draft-guide',
      title: 'Manage Draft Guide',
      summary: 'Draft summary',
      element: 'Earth',
      published: false
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => { throw new Error('unexpected setup manage HTTP self-fetch'); }) as unknown as typeof fetch;

    try {
      const anonResult = await (await import('../app/lib/ssr-loader-data.server')).loadSetupManagePageDataForAuthenticatedUser(null);
      expect(anonResult).toEqual({ isAdmin: false, guides: [], error: 'Sign in to manage setup guides.' });

      const userResult = await (await import('../app/lib/ssr-loader-data.server')).loadSetupManagePageDataForAuthenticatedUser({ db: db as any, user: { id: userId, role: 'user' } as any });
      expect(userResult).toEqual({ isAdmin: false, guides: [], error: 'Administrator privileges are required.' });

      const adminResult = await (await import('../app/lib/ssr-loader-data.server')).loadSetupManagePageDataForAuthenticatedUser({ db: db as any, user: { id: userId, role: 'admin' } as any });
      expect(adminResult.isAdmin).toBe(true);
      expect(adminResult.guides.some((g) => g.slug === draft.slug)).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }

    const manageSource = readFileSync('app/routes/setups/manage.tsx', 'utf8');
    expect(manageSource).toContain('loadSetupManagePageData');
    expect(manageSource).not.toContain("apiFetch('/api/auth/session'");
    expect(manageSource).not.toContain("apiFetch('/api/setups'");
  });
});
