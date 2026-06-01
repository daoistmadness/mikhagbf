import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { createTestDb, seedProgressionRows, TEST_USER_ID } from './helpers/test-db';
import { sandboxZones } from '../schema';
import { eq } from 'drizzle-orm';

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

const sandboxHandlers = import('../src/routes/api/sandbox-zones/+server');
const sandboxParamHandlers = import('../src/routes/api/sandbox-zones/[name]/+server');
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
	await seedProgressionRows(activeDb);
});

describe('api-sandbox-zones endpoint contracts', () => {
	test('Case A: GET returns all 6 zones in canonical order', async () => {
		const handlers = await sandboxHandlers;
		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		const list = body.data ?? body;
		expect(list.length).toBe(6);

		// Canonical seed order: Fire → Dark
		expect(list[0].name).toBe('Zone Mundus');
		expect(list[0].element).toBe('Fire');
		expect(list[1].name).toBe('Zone Replicard');
		expect(list[5].name).toBe('Zone Corruption');
		expect(list[5].element).toBe('Dark');
	});

	test('Case B: GET serializes booleans correctly', async () => {
		const handlers = await sandboxHandlers;

		await activeDb.update(sandboxZones).set({
			unlocked: 1,
			bossCleared: 1,
			hostMaterialsFarmed: 0
		}).where(eq(sandboxZones.name, 'Zone Mundus'));

		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		const list = body.data ?? body;
		const mundus = list.find((z: any) => z.name === 'Zone Mundus');

		expect(mundus.unlocked).toBe(true);
		expect(mundus.boss_cleared).toBe(true);
		expect(mundus.host_materials_farmed).toBe(false);
	});

	test('Case C: PUT valid update modifies all three fields and sets updated_at', async () => {
		const paramHandlers = await sandboxParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Zone Mundus' },
			request: jsonRequest({ unlocked: true, boss_cleared: true, host_materials_farmed: true }),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		const data = body.data ?? body;
		expect(data.name).toBe('Zone Mundus');
		expect(data.unlocked).toBe(true);
		expect(data.boss_cleared).toBe(true);
		expect(data.host_materials_farmed).toBe(true);
		expect(data.updated_at).toBeGreaterThan(0);

		// Database check
		const row = await activeDb.select().from(sandboxZones).where(eq(sandboxZones.name, 'Zone Mundus')).get();
		expect(row?.unlocked).toBe(1);
		expect(row?.bossCleared).toBe(1);
		expect(row?.hostMaterialsFarmed).toBe(1);
	});

	test('Case D: PUT partial update preserves unmentioned fields', async () => {
		const paramHandlers = await sandboxParamHandlers;

		// Set initial state
		await activeDb.update(sandboxZones).set({
			unlocked: 1,
			bossCleared: 1,
			hostMaterialsFarmed: 0
		}).where(eq(sandboxZones.name, 'Zone Mundus'));

		const response = await paramHandlers.PUT({
			params: { name: 'Zone Mundus' },
			request: jsonRequest({ host_materials_farmed: true }),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		const data = body.data ?? body;
		expect(data.host_materials_farmed).toBe(true);
		// Unmentioned fields preserved
		expect(data.unlocked).toBe(true);
		expect(data.boss_cleared).toBe(true);
	});

	test('Case E: PUT invalid field type returns 400 VALIDATION_ERROR', async () => {
		const paramHandlers = await sandboxParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Zone Mundus' },
			request: jsonRequest({ unlocked: 'yes' }), // string instead of boolean
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(400);
		const body = (await response.json()) as any;
		expect(body.code).toBe('VALIDATION_ERROR');
	});

	test('Case F: PUT unknown name returns 404 NOT_FOUND', async () => {
		const paramHandlers = await sandboxParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Zone Nonexistent' },
			request: jsonRequest({ unlocked: true }),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(404);
		const body = (await response.json()) as any;
		expect(body.code).toBe('NOT_FOUND');
	});
});
