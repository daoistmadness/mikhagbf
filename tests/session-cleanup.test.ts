import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { sessions } from '../schema';
import { createSession, registerUser } from '../src/lib/server/auth';
import { createTestDb } from './helpers/test-db';

describe('session lazy cleanup', () => {
	test('Case A: Expired sessions for a user are deleted, Case B: Active ones are preserved, and Case C: Other users are not affected', async () => {
		const db = createTestDb();

		// Register two users
		const userA = await registerUser(db as any);
		const userB = await registerUser(db as any);

		// Seed user A sessions: 1 active, 1 expired
		const sessionAActive = await createSession(db as any, userA.userId);
		const sessionAExpired = await createSession(db as any, userA.userId);

		// Seed user B sessions: 1 active, 1 expired
		const sessionBActive = await createSession(db as any, userB.userId);
		const sessionBExpired = await createSession(db as any, userB.userId);

		// Artificially expire the expired session rows in DB
		const longAgo = Date.now() - 10 * 24 * 60 * 60 * 1000;
		await db.update(sessions)
			.set({ expiresAt: longAgo })
			.where(eq(sessions.id, sessionAExpired.id));
		await db.update(sessions)
			.set({ expiresAt: longAgo })
			.where(eq(sessions.id, sessionBExpired.id));

		// Verify initially they are all in the database
		const initialCount = await db.select().from(sessions).all();
		expect(initialCount).toHaveLength(4);

		// Call createSession for User A (simulating a login session creation flow)
		const newSessionA = await createSession(db as any, userA.userId);

		// Check database contents
		const postSessionRows = await db.select().from(sessions).all();

		// User A expired session should be deleted!
		const aExpiredRow = postSessionRows.find((s) => s.id === sessionAExpired.id);
		expect(aExpiredRow).toBeUndefined();

		// User A active session should still be preserved!
		const aActiveRow = postSessionRows.find((s) => s.id === sessionAActive.id);
		expect(aActiveRow).toBeDefined();

		// User A new session should be in DB
		const aNewRow = postSessionRows.find((s) => s.id === newSessionA.id);
		expect(aNewRow).toBeDefined();

		// User B expired session should NOT be affected/deleted because cleanups are scoped to the logging-in user!
		const bExpiredRow = postSessionRows.find((s) => s.id === sessionBExpired.id);
		expect(bExpiredRow).toBeDefined();

		// User B active session should still be preserved
		const bActiveRow = postSessionRows.find((s) => s.id === sessionBActive.id);
		expect(bActiveRow).toBeDefined();
	});
});
