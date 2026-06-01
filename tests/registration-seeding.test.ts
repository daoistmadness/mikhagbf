import { describe, expect, it } from 'bun:test';
import { createTestDb, seedTestUser } from './helpers/test-db';
import { seedNewUser } from '../src/lib/server/services/registration-service';
import { accountProfile, uniteAndFight, eternals, evokers } from '../schema';
import { ETERNAL_NAMES, EVOKER_NAMES } from '../src/lib/server/progression-constants';
import { eq } from 'drizzle-orm';

describe('Registration Seeding (Phase 3)', () => {
	it('seeds initial data for a new user upon registration', async () => {
		const db = createTestDb();
		const userId = 'new-user-123';
		
		// Setup the bare user row
		await db.insert(require('../schema').users).values({
			id: userId,
			tokenHash: 'hash',
			pinHash: 'hash',
			pinSet: true,
			createdAt: Date.now(),
			updatedAt: Date.now()
		});

		// Execute seed
		await seedNewUser(db as any, userId);

		// Verify accountProfile
		const profile = await db.select().from(accountProfile).where(eq(accountProfile.userId, userId)).get();
		expect(profile).toBeDefined();
		expect(profile?.userId).toBe(userId);
		expect(profile?.rank).toBeNull(); // defaults to null

		// Verify uniteAndFight
		const uaf = await db.select().from(uniteAndFight).where(eq(uniteAndFight.userId, userId)).get();
		expect(uaf).toBeDefined();
		expect(uaf?.userId).toBe(userId);

		// Verify eternals
		const userEternals = await db.select().from(eternals).where(eq(eternals.userId, userId)).all();
		expect(userEternals.length).toBe(ETERNAL_NAMES.length);
		const eternalNamesInDb = userEternals.map(e => e.name);
		expect(eternalNamesInDb).toEqual(expect.arrayContaining(ETERNAL_NAMES));

		// Verify evokers
		const userEvokers = await db.select().from(evokers).where(eq(evokers.userId, userId)).all();
		expect(userEvokers.length).toBe(EVOKER_NAMES.length);
		const evokerNamesInDb = userEvokers.map(e => e.name);
		expect(evokerNamesInDb).toEqual(expect.arrayContaining(EVOKER_NAMES));
	});

	it('is idempotent and can be safely retried without errors or duplicates', async () => {
		const db = createTestDb();
		const userId = 'new-user-123';
		
		await db.insert(require('../schema').users).values({
			id: userId,
			tokenHash: 'hash',
			pinHash: 'hash',
			pinSet: true,
			createdAt: Date.now(),
			updatedAt: Date.now()
		});

		// Call it twice
		await seedNewUser(db as any, userId);
		await seedNewUser(db as any, userId);

		// Quantities should remain the same
		const userEternals = await db.select().from(eternals).where(eq(eternals.userId, userId)).all();
		expect(userEternals.length).toBe(ETERNAL_NAMES.length);

		const userEvokers = await db.select().from(evokers).where(eq(evokers.userId, userId)).all();
		expect(userEvokers.length).toBe(EVOKER_NAMES.length);

		// Profile and UaF still exist (1 row each via PK constraint ignoring conflicts)
		const profile = await db.select().from(accountProfile).where(eq(accountProfile.userId, userId)).all();
		expect(profile.length).toBe(1);
	});
});
