import { describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { sessions, users } from '../schema';
import {
	createSession,
	generateTokenLookup,
	loginWithTokenAndPin,
	registerUser,
	setUserPin,
	validateSession
} from '../src/lib/server/auth';
import { createTestDb } from './helpers/test-db';

describe('auth service', () => {
	test('registers with a one-time numeric token and no plaintext storage', async () => {
		const db = createTestDb();
		const result = await registerUser(db as any);

		expect(result.token).toMatch(/^\d{20}$/);

		const row = await db.select().from(users).where(eq(users.id, result.userId)).get();
		expect(row?.tokenHash).toBeString();
		expect(row?.tokenHash).not.toBe(result.token);
		expect(row?.tokenLookup).toBe(await generateTokenLookup(result.token));
		expect(row?.pinSet).toBe(false);
	});

	test('sets a PIN, creates a session, and accepts login with the token and PIN', async () => {
		const db = createTestDb();
		const registered = await registerUser(db as any);

		const firstSession = await setUserPin(db as any, registered.userId, '1234');
		expect(firstSession?.id).toBeString();

		const loginSession = await loginWithTokenAndPin(db as any, registered.token, '1234');
		expect(loginSession?.id).toBeString();

		const user = await validateSession(db as any, loginSession!.id);
		expect(user?.id).toBe(registered.userId);
		expect(user?.pinSet).toBe(true);
	});

	test('rejects incorrect token and incorrect PIN without creating sessions', async () => {
		const db = createTestDb();
		const registered = await registerUser(db as any);
		await setUserPin(db as any, registered.userId, '1234');

		expect(await loginWithTokenAndPin(db as any, '00000000000000000000', '1234')).toBeNull();
		expect(await loginWithTokenAndPin(db as any, registered.token, '9999')).toBeNull();

		const rows = await db.select().from(sessions).all();
		expect(rows).toHaveLength(1);
	});

	test('removes expired sessions during validation', async () => {
		const db = createTestDb();
		const registered = await registerUser(db as any);
		const session = await createSession(db as any, registered.userId);

		await db
			.update(sessions)
			.set({ expiresAt: Date.now() - 1 })
			.where(eq(sessions.id, session.id));

		expect(await validateSession(db as any, session.id)).toBeNull();
		expect(await db.select().from(sessions).where(eq(sessions.id, session.id)).get()).toBeUndefined();
	});
});
