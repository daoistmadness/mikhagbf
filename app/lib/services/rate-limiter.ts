import { and, eq, lte, or, sql } from 'drizzle-orm';
import { rateLimitCounters } from '../../db/schema';
import type { AppDb } from '../auth';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const SHARE_WINDOW_MS = 60 * 1000;
const PUBLIC_EXPORT_WINDOW_MS = 60 * 60 * 1000;

type RateLimitAttemptRow = { attempts: number };

export async function checkRateLimit(
  db: AppDb,
  key: string,
  config: { windowMs: number; maxAttempts: number },
  now = Date.now()
) {
  const expiredBefore = now - config.windowMs;

  // One atomic upsert handles insert, expired-window reset, and conditional
  // increment. Concurrent requests cannot both observe a stale counter and
  // overwrite each other's increment. Attempts are clamped at maxAttempts + 1
  // so the returned value still distinguishes the last allowed attempt
  // (attempts === maxAttempts) from over-limit requests (attempts > maxAttempts).
  const row = await db.get<RateLimitAttemptRow>(sql`
    INSERT INTO rate_limit_counters (key, attempts, window_start)
    VALUES (${key}, 1, ${now})
    ON CONFLICT(key) DO UPDATE SET
      attempts = CASE
        WHEN rate_limit_counters.window_start <= ${expiredBefore} THEN 1
        WHEN rate_limit_counters.attempts >= ${config.maxAttempts} THEN ${config.maxAttempts + 1}
        ELSE rate_limit_counters.attempts + 1
      END,
      window_start = CASE
        WHEN rate_limit_counters.window_start <= ${expiredBefore} THEN ${now}
        ELSE rate_limit_counters.window_start
      END
    RETURNING attempts
  `);

  const attempts = row?.attempts ?? config.maxAttempts + 1;
  const allowed = attempts <= config.maxAttempts;
  return { allowed, remainingAttempts: allowed ? config.maxAttempts - attempts : 0 };
}

/**
 * Remove expired counters for the known rate-limit namespaces. This is a
 * maintenance operation and is intentionally kept off the request hot path.
 */
export async function cleanupExpiredRateLimits(db: AppDb, now = Date.now()) {
  return db.delete(rateLimitCounters).where(or(
    and(sql`${rateLimitCounters.key} GLOB ${'login:ip:*'}`, lte(rateLimitCounters.windowStart, now - LOGIN_WINDOW_MS)),
    and(sql`${rateLimitCounters.key} GLOB ${'share:ip:*'}`, lte(rateLimitCounters.windowStart, now - SHARE_WINDOW_MS)),
    and(sql`${rateLimitCounters.key} GLOB ${'public-export:user:*'}`, lte(rateLimitCounters.windowStart, now - PUBLIC_EXPORT_WINDOW_MS))
  ));
}

export function checkLoginRateLimit(db: AppDb, ip: string) {
  return checkRateLimit(db, `login:ip:${ip}`, { windowMs: LOGIN_WINDOW_MS, maxAttempts: 10 });
}

export async function resetLoginRateLimit(db: AppDb, ip: string) {
  await db.delete(rateLimitCounters).where(eq(rateLimitCounters.key, `login:ip:${ip}`));
}

export async function checkShareRateLimit(db: AppDb, ip: string) {
  return { allowed: (await checkRateLimit(db, `share:ip:${ip}`, { windowMs: SHARE_WINDOW_MS, maxAttempts: 10 })).allowed };
}

export function checkPublicExportMutationRateLimit(db: AppDb, userId: string) {
  return checkRateLimit(db, `public-export:user:${userId}`, { windowMs: PUBLIC_EXPORT_WINDOW_MS, maxAttempts: 20 });
}
