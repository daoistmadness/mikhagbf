import { and, eq, like, lt, or } from 'drizzle-orm';
import { rateLimitCounters } from '../../db/schema';
import type { AppDb } from '../auth';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const SHARE_WINDOW_MS = 60 * 1000;

export async function checkRateLimit(
  db: AppDb,
  key: string,
  config: { windowMs: number; maxAttempts: number }
) {
  const now = Date.now();

  await db.delete(rateLimitCounters).where(or(
    and(eq(rateLimitCounters.key, key), lt(rateLimitCounters.windowStart, now - config.windowMs)),
    and(like(rateLimitCounters.key, 'login:ip:%'), lt(rateLimitCounters.windowStart, now - LOGIN_WINDOW_MS)),
    and(like(rateLimitCounters.key, 'share:ip:%'), lt(rateLimitCounters.windowStart, now - SHARE_WINDOW_MS))
  ));

  const row = await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, key)).get();
  if (!row) {
    await db.insert(rateLimitCounters).values({ key, attempts: 1, windowStart: now });
    return { allowed: true, remainingAttempts: config.maxAttempts - 1 };
  }

  if (now - row.windowStart > config.windowMs) {
    await db.insert(rateLimitCounters).values({ key, attempts: 1, windowStart: now }).onConflictDoUpdate({
      target: rateLimitCounters.key,
      set: { attempts: 1, windowStart: now }
    });
    return { allowed: true, remainingAttempts: config.maxAttempts - 1 };
  }

  if (row.attempts >= config.maxAttempts) return { allowed: false, remainingAttempts: 0 };

  const attempts = row.attempts + 1;
  await db.update(rateLimitCounters).set({ attempts }).where(eq(rateLimitCounters.key, key));
  return { allowed: true, remainingAttempts: config.maxAttempts - attempts };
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
