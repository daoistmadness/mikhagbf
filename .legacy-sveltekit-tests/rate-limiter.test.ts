import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { rateLimitCounters } from '../schema';
import {
	checkLoginRateLimit,
	checkShareRateLimit,
	resetLoginRateLimit,
	checkRateLimit
} from '../src/lib/server/rate-limiter';
import { createTestDb } from './helpers/test-db';

describe('rate-limiter service', () => {
	test('Case A: First login attempt from new IP is allowed', async () => {
		const db = createTestDb();
		const result = await checkLoginRateLimit(db as any, '1.1.1.1');
		expect(result.allowed).toBe(true);
		expect(result.remainingAttempts).toBe(9);

		const row = await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, 'login:ip:1.1.1.1')).get();
		expect(row).toBeDefined();
		expect(row?.attempts).toBe(1);
	});

	test('Case B: 10th attempt within window is allowed, but Case C: 11th is blocked', async () => {
		const db = createTestDb();
		const ip = '2.2.2.2';

		// Make 10 attempts
		for (let i = 1; i <= 10; i++) {
			const result = await checkLoginRateLimit(db as any, ip);
			expect(result.allowed).toBe(true);
			expect(result.remainingAttempts).toBe(10 - i);
		}

		// 11th attempt
		const result11 = await checkLoginRateLimit(db as any, ip);
		expect(result11.allowed).toBe(false);
		expect(result11.remainingAttempts).toBe(0);

		// Double check counter in DB is 10 (not incremented further or blocked)
		const row = await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, `login:ip:${ip}`)).get();
		expect(row?.attempts).toBe(10);
	});

	test('Case D: Attempt after window expiry is allowed, and counter is reset', async () => {
		const db = createTestDb();
		const ip = '3.3.3.3';

		// Make 10 attempts
		for (let i = 1; i <= 10; i++) {
			await checkLoginRateLimit(db as any, ip);
		}

		// Verify it's blocked
		const checkBlocked = await checkLoginRateLimit(db as any, ip);
		expect(checkBlocked.allowed).toBe(false);

		// Artificially modify the windowStart in DB to be 20 minutes ago
		const twentyMinsAgo = Date.now() - 20 * 60 * 1000;
		await db.update(rateLimitCounters)
			.set({ windowStart: twentyMinsAgo })
			.where(eq(rateLimitCounters.key, `login:ip:${ip}`));

		// Try again
		const checkAllowed = await checkLoginRateLimit(db as any, ip);
		expect(checkAllowed.allowed).toBe(true);
		expect(checkAllowed.remainingAttempts).toBe(9);

		const row = await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, `login:ip:${ip}`)).get();
		expect(row?.attempts).toBe(1);
	});

	test('Case E: Successful login resets counter', async () => {
		const db = createTestDb();
		const ip = '4.4.4.4';

		// Make some failed attempts
		await checkLoginRateLimit(db as any, ip);
		await checkLoginRateLimit(db as any, ip);

		// Successful login triggers reset
		await resetLoginRateLimit(db as any, ip);

		// Key should be gone
		const row = await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, `login:ip:${ip}`)).get();
		expect(row).toBeUndefined();

		// Next attempt is treated as first
		const result = await checkLoginRateLimit(db as any, ip);
		expect(result.allowed).toBe(true);
		expect(result.remainingAttempts).toBe(9);
	});

	test('Case F: Rate limit counters with expired windows are cleaned up', async () => {
		const db = createTestDb();
		const ipExpired = '5.5.5.5';
		const ipActive = '6.6.6.6';

		// Seed two counters
		await checkLoginRateLimit(db as any, ipExpired);
		await checkLoginRateLimit(db as any, ipActive);

		// Artificially set ipExpired to 20 minutes ago
		const twentyMinsAgo = Date.now() - 20 * 60 * 1000;
		await db.update(rateLimitCounters)
			.set({ windowStart: twentyMinsAgo })
			.where(eq(rateLimitCounters.key, `login:ip:${ipExpired}`));

		// Call checkLoginRateLimit on a completely new IP to trigger lazy cleanup
		await checkLoginRateLimit(db as any, '7.7.7.7');

		// ipExpired should be deleted from DB
		const expiredRow = await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, `login:ip:${ipExpired}`)).get();
		expect(expiredRow).toBeUndefined();

		// ipActive should still be in DB
		const activeRow = await db.select().from(rateLimitCounters).where(eq(rateLimitCounters.key, `login:ip:${ipActive}`)).get();
		expect(activeRow).toBeDefined();
	});

	test('Case G: Share rate limit — 10 requests allowed, 11th blocked', async () => {
		const db = createTestDb();
		const ip = '8.8.8.8';

		for (let i = 1; i <= 10; i++) {
			const result = await checkShareRateLimit(db as any, ip);
			expect(result.allowed).toBe(true);
		}

		const blockedResult = await checkShareRateLimit(db as any, ip);
		expect(blockedResult.allowed).toBe(false);
	});

	test('Case H: Share and login rate limits are independent (different prefixes)', async () => {
		const db = createTestDb();
		const ip = '9.9.9.9';

		// Block share rate limit for IP
		for (let i = 1; i <= 11; i++) {
			await checkShareRateLimit(db as any, ip);
		}
		const shareCheck = await checkShareRateLimit(db as any, ip);
		expect(shareCheck.allowed).toBe(false);

		// Login rate limit for the same IP should still be fully allowed and unaffected
		const loginCheck = await checkLoginRateLimit(db as any, ip);
		expect(loginCheck.allowed).toBe(true);
		expect(loginCheck.remainingAttempts).toBe(9);
	});

	test('Case I: Rate limit keys are IP-specific', async () => {
		const db = createTestDb();
		const ipA = '10.10.10.10';
		const ipB = '11.11.11.11';

		// Block IP A
		for (let i = 1; i <= 11; i++) {
			await checkLoginRateLimit(db as any, ipA);
		}
		expect((await checkLoginRateLimit(db as any, ipA)).allowed).toBe(false);

		// IP B should be allowed
		const checkB = await checkLoginRateLimit(db as any, ipB);
		expect(checkB.allowed).toBe(true);
		expect(checkB.remainingAttempts).toBe(9);
	});
});
