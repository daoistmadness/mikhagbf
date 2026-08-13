import { describe, expect, test } from 'bun:test';
import { createGrid } from '../app/lib/services/grids';
import { getDashboardData } from '../app/lib/services/dashboard';
import { getAccountProfile } from '../app/lib/services/profile';
import { resolveLoaderRequest } from '../app/lib/api-fetch';
import { loadGridBuilderDataForAuthenticatedUser, loadGridBuilderInventoryForAuthenticatedUser } from '../app/lib/grid.functions';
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
});
