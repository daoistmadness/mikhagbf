import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { createTestDb, seedTestUser, TEST_USER_ID } from './helpers/test-db';
import { uniteAndFight } from '../schema';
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

const uniteHandlers = import('../src/routes/api/unite-and-fight/+server');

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

describe('unite-and-fight API endpoint contracts', () => {
	test('Case A: GET with no row returns default shape', async () => {
		const handlers = await uniteHandlers;
		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body).toEqual({
			tier: null,
			updated_at: null
		});
	});

	test('Case B: GET with existing row returns stored values', async () => {
		const handlers = await uniteHandlers;
		const now = Date.now();

		await activeDb.insert(uniteAndFight).values({
			userId: TEST_USER_ID,
			tier: 'Nightmare',
			updatedAt: now
		});

		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body).toEqual({
			tier: 'Nightmare',
			updated_at: now
		});
	});

	test('Case C: PUT creates a row (first write) and populates updated_at', async () => {
		const handlers = await uniteHandlers;
		const response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({
				tier: 'Tier 1'
			}),
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.tier).toBe('Tier 1');
		expect(body.updated_at).toBeGreaterThan(0);

		// Subsequent GET returns the exact same shape
		const getResponse = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		const getBody = await getResponse.json() as any;
		expect(getBody).toEqual(body);
	});

	test('Case D: PUT clearing tier sets it to null while row persists', async () => {
		const handlers = await uniteHandlers;
		const initialNow = Date.now() - 5000;

		await activeDb.insert(uniteAndFight).values({
			userId: TEST_USER_ID,
			tier: 'Tier 3',
			updatedAt: initialNow
		});

		const response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({
				tier: null
			}),
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.tier).toBeNull();
		expect(body.updated_at).toBeGreaterThan(initialNow);
	});

	test('Case E: PUT with invalid tier returns 400 VALIDATION_ERROR and keeps DB untouched', async () => {
		const handlers = await uniteHandlers;

		await activeDb.insert(uniteAndFight).values({
			userId: TEST_USER_ID,
			tier: 'Nightmare',
			updatedAt: 12345
		});

		// 1. Invalid tier string
		let response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ tier: 'Tier 99' }),
			platform: { env: { DB: {} } }
		} as any);
		expect(response.status).toBe(400);
		let body = await response.json() as any;
		expect(body.code).toBe('VALIDATION_ERROR');
		expect(body.issues).toBeDefined();

		// 2. Invalid type
		response = await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ tier: 123 }),
			platform: { env: { DB: {} } }
		} as any);
		expect(response.status).toBe(400);

		// Verify database row was completely untouched
		const row = await activeDb.select().from(uniteAndFight).where(eq(uniteAndFight.userId, TEST_USER_ID)).get();
		expect(row?.tier).toBe('Nightmare');
		expect(row?.updatedAt).toBe(12345);
	});

	test('Case F: Singleton enforcement strictly limits table to 1 row', async () => {
		const handlers = await uniteHandlers;

		// Issue multiple updates with different tiers
		await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ tier: 'Tier 1' }),
			platform: { env: { DB: {} } }
		} as any);

		await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ tier: 'Tier 2' }),
			platform: { env: { DB: {} } }
		} as any);

		await handlers.PUT({
			locals: eventLocals,
			request: jsonRequest({ tier: 'Nightmare' }),
			platform: { env: { DB: {} } }
		} as any);

		// Count rows in database
		const rowsCount = await activeDb.select({ count: count() }).from(uniteAndFight).get();
		expect(rowsCount?.count).toBe(1);

		// Verify GET returns the last successfully upserted value
		const getResponse = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		const getBody = await getResponse.json() as any;
		expect(getBody.tier).toBe('Nightmare');
	});
});
