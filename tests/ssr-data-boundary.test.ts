import { describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import * as schema from '../app/db/schema';
import { getDashboardData } from '../app/lib/services/dashboard';
import { getAccountProfile } from '../app/lib/services/profile';
import { resolveLoaderRequest } from '../app/lib/api-fetch';

function createTestDb() {
  const sqlite = new Database(':memory:');
  sqlite.run('PRAGMA foreign_keys = ON');
  const migrationsDir = join(import.meta.dir, '../migrations');
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
    for (const statement of readFileSync(join(migrationsDir, file), 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) sqlite.run(statement);
    }
  }
  return drizzle(sqlite, { schema });
}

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
});
