import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { createTestDb, seedTestUser, TEST_USER_ID } from './helpers/test-db';
import { accountProfile } from '../schema';
import { count, eq } from 'drizzle-orm';

let activeDb: ReturnType<typeof createTestDb>;

mock.module('$lib/db', () => ({
	getDb: mock(() => activeDb)
}));

mock.module('$sveltejs/kit', () => ({
	json: mock((body: any, init?: ResponseInit) => {
		return new Response(JSON.stringify(body), {
			status: init?.status ?? 200,
			headers: { 'Content-Type': 'application/json' }
		});
	})
}));

const profileHandlers = import('../src/routes/api/profile/+server');

const eventLocals = { user: { id: TEST_USER_ID } };

function jsonRequest(body: unknown, method = 'PUT') {
	return new Request('http://localhost', {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
}

beforeEach(async () => {
	activeDb = createTestDb();
	await seedTestUser(activeDb);
});

describe('profile API endpoint contracts', () => {
	test('Case A: GET with no row returns default shape', async () => {
		const handlers = await profileHandlers;
		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body).toEqual({
			rank: null,
			default_mc_class: null,
			master_level: null,
			hard_mode_unlocked: false,
			notes: null,
			updated_at: null
		});
	});

	test('Case B: GET with existing row returns correct conversions', async () => {
		const handlers = await profileHandlers;
		const now = Date.now();

		await activeDb.insert(accountProfile).values({
			userId: TEST_USER_ID,
			rank: 250,
			defaultMcClass: 'Relic Buster',
			masterLevel: 20,
			hardModeUnlocked: 1,
			notes: 'My progress notes',
			updatedAt: now
		});

		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body).toEqual({
			rank: 250,
			default_mc_class: 'Relic Buster',
			master_level: 20,
			hard_mode_unlocked: true,
			notes: 'My progress notes',
			updated_at: now
		});
	});

	test('Case C: PUT creates a row (first write) with omitted fields defaulting to null/false', async () => {
		const handlers = await profileHandlers;
		const response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({
				rank: 300,
				default_mc_class: 'Lumberjack'
			}),
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.rank).toBe(300);
		expect(body.default_mc_class).toBe('Lumberjack');
		expect(body.master_level).toBeNull();
		expect(body.hard_mode_unlocked).toBe(false);
		expect(body.notes).toBeNull();
		expect(body.updated_at).toBeGreaterThan(0);

		// Subsequent GET returns the exact same shape
		const getResponse = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		const getBody = await getResponse.json() as any;
		expect(getBody).toEqual(body);
	});

	test('Case D: PUT performs a partial update on an existing row without overwriting unmentioned fields', async () => {
		const handlers = await profileHandlers;
		const initialNow = Date.now() - 5000;

		await activeDb.insert(accountProfile).values({
			userId: TEST_USER_ID,
			rank: 150,
			defaultMcClass: 'Kengo',
			masterLevel: 10,
			hardModeUnlocked: 0,
			notes: 'Some notes',
			updatedAt: initialNow
		});

		const response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({
				rank: 175,
				hard_mode_unlocked: true
			}),
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.rank).toBe(175);
		expect(body.default_mc_class).toBe('Kengo'); // Preserved!
		expect(body.master_level).toBe(10); // Preserved!
		expect(body.hard_mode_unlocked).toBe(true); // Updated!
		expect(body.notes).toBe('Some notes'); // Preserved!
		expect(body.updated_at).toBeGreaterThan(initialNow); // Updated!
	});

	test('Case E: PUT with invalid input returns 400 VALIDATION_ERROR', async () => {
		const handlers = await profileHandlers;

		// Inject mock/pre-existing data to confirm it remains unchanged
		await activeDb.insert(accountProfile).values({
			userId: TEST_USER_ID,
			rank: 200,
			defaultMcClass: 'Kengo',
			masterLevel: 5,
			hardModeUnlocked: 0,
			notes: 'initial'
		});

		// 1. Invalid rank type
		let response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ rank: 'invalid-type' }),
			platform: { env: { DB: {} } }
		} as any);
		expect(response.status).toBe(400);
		let body = await response.json() as any;
		expect(body.code).toBe('VALIDATION_ERROR');
		expect(body.issues).toBeDefined();

		// 2. Out of range master_level
		response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ master_level: 99 }),
			platform: { env: { DB: {} } }
		} as any);
		expect(response.status).toBe(400);
		body = await response.json() as any;
		expect(body.code).toBe('VALIDATION_ERROR');

		// 3. Invalid boolean
		response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ hard_mode_unlocked: 'yes' }),
			platform: { env: { DB: {} } }
		} as any);
		expect(response.status).toBe(400);

		// 4. Notes too long
		response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ notes: 'a'.repeat(501) }),
			platform: { env: { DB: {} } }
		} as any);
		expect(response.status).toBe(400);

		// Verify database row was completely untouched
		const row = await activeDb.select().from(accountProfile).where(eq(accountProfile.userId, TEST_USER_ID)).get();
		expect(row?.rank).toBe(200);
		expect(row?.masterLevel).toBe(5);
		expect(row?.notes).toBe('initial');
	});

	test('Case F: Singleton enforcement strictly limits table to 1 row', async () => {
		const handlers = await profileHandlers;

		// Issue N updates with different data
		await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ rank: 100 }),
			platform: { env: { DB: {} } }
		} as any);

		await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ rank: 200 }),
			platform: { env: { DB: {} } }
		} as any);

		await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ rank: 300 }),
			platform: { env: { DB: {} } }
		} as any);

		// Count rows in database
		const rowsCount = await activeDb.select({ count: count() }).from(accountProfile).get();
		expect(rowsCount?.count).toBe(1);

		// Verify GET returns the last successfully upserted values
		const getResponse = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		const getBody = await getResponse.json() as any;
		expect(getBody.rank).toBe(300);
	});
});
