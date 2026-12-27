import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { rateLimitCounters } from '../app/db/schema';
import {
  checkLoginRateLimit,
  checkPublicExportMutationRateLimit,
  checkRateLimit,
  checkShareRateLimit,
  cleanupExpiredRateLimits,
  resetLoginRateLimit
} from '../app/lib/services/rate-limiter';
import { createCountingTestDb, createTestDb } from './helpers/test-db';

describe('atomic rate limiter', () => {
  test('concurrent login attempts admit exactly the configured limit', async () => {
    const db = createTestDb();
    const results = await Promise.all(Array.from({ length: 25 }, () => checkLoginRateLimit(db as any, '198.51.100.7')));
    expect(results.filter((result) => result.allowed)).toHaveLength(10);
    expect(results.filter((result) => !result.allowed).every((result) => result.remainingAttempts === 0)).toBe(true);

    const row = await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, 'login:ip:198.51.100.7')).get();
    expect(row?.attempts).toBe(11);
  });

  test('isolated keys and namespaces keep independent counters and share result shape', async () => {
    const db = createTestDb();
    expect(await checkLoginRateLimit(db as any, '198.51.100.8')).toEqual({ allowed: true, remainingAttempts: 9 });
    expect((await checkShareRateLimit(db as any, '198.51.100.8')).allowed).toBe(true);
    expect((await checkLoginRateLimit(db as any, '198.51.100.9')).allowed).toBe(true);
    expect(await checkPublicExportMutationRateLimit(db as any, 'user-a')).toEqual({ allowed: true, remainingAttempts: 19 });
    expect(await checkPublicExportMutationRateLimit(db as any, 'user-a')).toEqual({ allowed: true, remainingAttempts: 18 });
    await resetLoginRateLimit(db as any, '198.51.100.8');
    expect(await checkLoginRateLimit(db as any, '198.51.100.8')).toEqual({ allowed: true, remainingAttempts: 9 });
  });

  test('expired windows reset atomically and allow a fresh attempt', async () => {
    const db = createTestDb();
    const key = 'login:ip:192.0.2.44';
    for (let attempt = 0; attempt < 11; attempt += 1) await checkRateLimit(db as any, key, { windowMs: 1000, maxAttempts: 2 });
    expect((await checkRateLimit(db as any, key, { windowMs: 1000, maxAttempts: 2 })).allowed).toBe(false);

    await db.update(rateLimitCounters).set({ windowStart: Date.now() - 5000 }).where(eq(rateLimitCounters.key, key));
    expect(await checkRateLimit(db as any, key, { windowMs: 1000, maxAttempts: 2 })).toEqual({ allowed: true, remainingAttempts: 1 });
    expect(await checkRateLimit(db as any, key, { windowMs: 1000, maxAttempts: 2 })).toEqual({ allowed: true, remainingAttempts: 0 });
    expect(await checkRateLimit(db as any, key, { windowMs: 1000, maxAttempts: 2 })).toEqual({ allowed: false, remainingAttempts: 0 });
  });

  test('window expiry resets at the exact boundary and concurrent resets share one fresh window', async () => {
    const db = createTestDb();
    const now = 10_000;
    const key = 'login:ip:192.0.2.53';
    await db.insert(rateLimitCounters).values({ key, attempts: 9, windowStart: now - 1_000 });
    const results = await Promise.all(Array.from({ length: 12 }, () =>
      checkRateLimit(db as any, key, { windowMs: 1_000, maxAttempts: 3 }, now)
    ));

    expect(results.filter((result) => result.allowed)).toHaveLength(3);
    expect(results.filter((result) => !result.allowed)).toHaveLength(9);
    expect(await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, key)).get())
      .toMatchObject({ attempts: 4, windowStart: now });
  });

  test('threshold boundaries distinguish the last allowed attempt from saturation', async () => {
    const db = createTestDb();
    const key = 'login:ip:192.0.2.51';
    const config = { windowMs: 60_000, maxAttempts: 1 };
    expect(await checkRateLimit(db as any, key, config)).toEqual({ allowed: true, remainingAttempts: 0 });
    expect(await checkRateLimit(db as any, key, config)).toEqual({ allowed: false, remainingAttempts: 0 });
    for (let attempt = 0; attempt < 50; attempt += 1) {
      expect(await checkRateLimit(db as any, key, config)).toEqual({ allowed: false, remainingAttempts: 0 });
    }
    const row = await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, key)).get();
    expect(row?.attempts).toBe(2);

    const zeroLimitKey = 'login:ip:192.0.2.52';
    expect(await checkRateLimit(db as any, zeroLimitKey, { windowMs: 60_000, maxAttempts: 0 })).toEqual({ allowed: false, remainingAttempts: 0 });
  });

  test('check uses one database round trip and cleanup removes only expired namespaces', async () => {
    const counted = createCountingTestDb();
    await checkLoginRateLimit(counted.db as any, '192.0.2.50');
    expect(counted.getQueryCount()).toBe(1);

    const db = createTestDb();
    let cleanupSql = '';
    const cleanupDb = createTestDb({
      logQuery: (query) => {
        cleanupSql = query;
      }
    });
    const now = Date.now();
    await db.insert(rateLimitCounters).values([
      { key: 'login:ip:expired', attempts: 1, windowStart: now - 16 * 60 * 1000 },
      { key: 'login:ip:boundary', attempts: 1, windowStart: now - 15 * 60 * 1000 },
      { key: 'login:ip:fresh', attempts: 1, windowStart: now },
      { key: 'share:ip:expired', attempts: 1, windowStart: now - 2 * 60 * 1000 },
      { key: 'share:ip:fresh', attempts: 1, windowStart: now - 30 * 1000 },
      { key: 'public-export:user:expired', attempts: 1, windowStart: now - 2 * 60 * 60 * 1000 },
      { key: 'public-export:user:fresh', attempts: 1, windowStart: now - 30 * 60 * 1000 },
      { key: 'unrelated:key', attempts: 1, windowStart: now - 10 * 60 * 60 * 1000 }
    ]);
    await cleanupExpiredRateLimits(db as any, now);
    const remaining = (await db.select().from(rateLimitCounters)).map((row) => row.key).sort();
    expect(remaining).toEqual(['login:ip:fresh', 'public-export:user:fresh', 'share:ip:fresh', 'unrelated:key']);

    await cleanupExpiredRateLimits(cleanupDb as any, now);
    expect((await db.select().from(rateLimitCounters)).map((row) => row.key).sort()).toEqual(remaining);

    const queryPlan = cleanupDb.$client.query<{ detail: string }, [string, number, string, number, string, number]>(
      `EXPLAIN QUERY PLAN ${cleanupSql}`
    ).all(
      'login:ip:*', now - 15 * 60 * 1000,
      'share:ip:*', now - 60 * 1000,
      'public-export:user:*', now - 60 * 60 * 1000
    );
    expect(queryPlan.some((row) => row.detail.includes('SCAN rate_limit_counters'))).toBe(false);
    expect(queryPlan.filter((row) => row.detail.includes('SEARCH rate_limit_counters')).length).toBe(3);
  });

  test('database errors propagate so rate-limited operations fail closed', async () => {
    const failure = new Error('synthetic database failure');
    const db = { get: async () => { throw failure; } };
    await expect(checkRateLimit(db as any, 'login:ip:192.0.2.54', { windowMs: 1000, maxAttempts: 1 }))
      .rejects.toBe(failure);
  });
});
