// rate-limiter.ts
// Rate limiting service for logins and public share links
// Tech Stack: SvelteKit / D1 / Drizzle

import { and, eq, lt, or, like } from 'drizzle-orm';
import { rateLimitCounters } from '../../../schema';
import type { AppDb } from '$lib/db';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const SHARE_WINDOW_MS = 60 * 1000;

export async function checkRateLimit(
	db: AppDb,
	key: string,
	config: { windowMs: number; maxAttempts: number }
): Promise<{ allowed: boolean; remainingAttempts: number }> {
	const now = Date.now();

	// Lazy cleanup: delete expired counters for all rate limits
	await db.delete(rateLimitCounters).where(
		or(
			and(
				eq(rateLimitCounters.key, key),
				lt(rateLimitCounters.windowStart, now - config.windowMs)
			),
			and(
				like(rateLimitCounters.key, 'login:ip:%'),
				lt(rateLimitCounters.windowStart, now - LOGIN_WINDOW_MS)
			),
			and(
				like(rateLimitCounters.key, 'share:ip:%'),
				lt(rateLimitCounters.windowStart, now - SHARE_WINDOW_MS)
			)
		)
	);

	const row = await db.select()
		.from(rateLimitCounters)
		.where(eq(rateLimitCounters.key, key))
		.get();

	if (!row) {
		await db.insert(rateLimitCounters)
			.values({ key, attempts: 1, windowStart: now });
		return { allowed: true, remainingAttempts: config.maxAttempts - 1 };
	}

	if (now - row.windowStart > config.windowMs) {
		await db.insert(rateLimitCounters)
			.values({ key, attempts: 1, windowStart: now })
			.onConflictDoUpdate({
				target: rateLimitCounters.key,
				set: { attempts: 1, windowStart: now }
			});
		return { allowed: true, remainingAttempts: config.maxAttempts - 1 };
	}

	if (row.attempts >= config.maxAttempts) {
		return { allowed: false, remainingAttempts: 0 };
	}

	const nextAttempts = row.attempts + 1;
	await db.update(rateLimitCounters)
		.set({ attempts: nextAttempts })
		.where(eq(rateLimitCounters.key, key));

	return {
		allowed: true,
		remainingAttempts: config.maxAttempts - nextAttempts
	};
}

export async function checkLoginRateLimit(
	db: AppDb,
	ip: string
): Promise<{ allowed: boolean; remainingAttempts: number }> {
	return checkRateLimit(db, `login:ip:${ip}`, {
		windowMs: LOGIN_WINDOW_MS,
		maxAttempts: 10
	});
}

export async function resetLoginRateLimit(db: AppDb, ip: string): Promise<void> {
	const key = `login:ip:${ip}`;
	await db.delete(rateLimitCounters).where(eq(rateLimitCounters.key, key));
}

export async function checkShareRateLimit(db: AppDb, ip: string): Promise<{ allowed: boolean }> {
	const result = await checkRateLimit(db, `share:ip:${ip}`, {
		windowMs: SHARE_WINDOW_MS,
		maxAttempts: 10
	});
	return { allowed: result.allowed };
}
