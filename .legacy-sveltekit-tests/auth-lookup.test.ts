import { expect, test } from 'bun:test';
import { createTestDb } from './helpers/test-db';
import { generateSecureNumericToken, generateTokenLookup, loginWithTokenAndPin } from '$lib/server/auth';
import { users } from '../schema';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';

test('loginWithTokenAndPin uses fast lookup path', async () => {
	const db = createTestDb();
	const token = generateSecureNumericToken();
	const tokenHash = await bcrypt.hash(token, 8);
	const tokenLookup = await generateTokenLookup(token);
	const pin = '1234';
	const pinHash = await bcrypt.hash(pin, 8);
	const userId = crypto.randomUUID();
	const legacyUserId = crypto.randomUUID();
	let legacyScanUsed = false;

	const select = (db as any).select.bind(db);
	(db as any).select = (...args: any[]) => {
		const selection: any = select(...args);
		const from = selection.from.bind(selection);
		selection.from = (...fromArgs: any[]) => {
			const query: any = from(...fromArgs);
			const where = query.where?.bind(query);
			if (where) {
				query.where = (...whereArgs: any[]) => {
					const result: any = where(...whereArgs);
					if (result && typeof result.all === 'function') {
						const all = result.all.bind(result);
						result.all = async (...allArgs: any[]) => {
							legacyScanUsed = true;
							return all(...allArgs);
						};
					}
					return result;
				};
			}
			return query;
		};
		return selection;
	};

	await db.insert(users).values({
		id: userId,
		tokenHash,
		tokenLookup,
		pinHash,
		pinSet: true,
	});

	await db.insert(users).values({
		id: legacyUserId,
		tokenHash: await bcrypt.hash(generateSecureNumericToken(), 8),
		pinHash: await bcrypt.hash('9876', 8),
		pinSet: true
	});

	const session = await loginWithTokenAndPin(db as any, token, pin);
	expect(session).not.toBeNull();
	expect(session!.userId).toBe(userId);
	expect(legacyScanUsed).toBe(false);
});

test('loginWithTokenAndPin falls back to linear scan for legacy accounts and backfills lookup', async () => {
	const db = createTestDb();
	const token = generateSecureNumericToken();
	const tokenHash = await bcrypt.hash(token, 8);
	const pin = '4321';
	const pinHash = await bcrypt.hash(pin, 8);
	const userId = crypto.randomUUID();

	// Insert legacy account (NO tokenLookup)
	await db.insert(users).values({
		id: userId,
		tokenHash,
		pinHash,
		pinSet: true,
	});

	const session = await loginWithTokenAndPin(db as any, token, pin);
	expect(session).not.toBeNull();
	expect(session!.userId).toBe(userId);

	// Verify backfill occurred
	const updatedUser = await db.select().from(users).where(eq(users.id, userId)).get();
	expect(updatedUser!.tokenLookup).not.toBeNull();

	const expectedLookup = await generateTokenLookup(token);
	expect(updatedUser!.tokenLookup).toBe(expectedLookup);
});

test('loginWithTokenAndPin still rejects wrong PIN generically', async () => {
	const db = createTestDb();
	const token = generateSecureNumericToken();
	const tokenHash = await bcrypt.hash(token, 8);
	const tokenLookup = await generateTokenLookup(token);
	const pin = '1111';
	const pinHash = await bcrypt.hash(pin, 8);
	const userId = crypto.randomUUID();

	await db.insert(users).values({
		id: userId,
		tokenHash,
		tokenLookup,
		pinHash,
		pinSet: true,
	});

	const session = await loginWithTokenAndPin(db as any, token, '9999');
	expect(session).toBeNull();
});
