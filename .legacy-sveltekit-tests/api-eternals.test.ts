import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { createTestDb, seedProgressionRows, TEST_USER_ID } from './helpers/test-db';
import { eternals } from '../schema';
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

const eternalsHandlers = import('../src/routes/api/eternals/+server');
const eternalsParamHandlers = import('../src/routes/api/eternals/[name]/+server');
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

describe('api-eternals endpoint contracts', () => {
	test('Case A: GET returns all 10 Eternals in canonical order', async () => {
		const handlers = await eternalsHandlers;
		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const list = (await response.json()) as any[];
		expect(list.length).toBe(10);

		// Anre should be first
		expect(list[0].name).toBe('Anre');
		// Tweyen second
		expect(list[1].name).toBe('Tweyen');
		// Niyon last
		expect(list[9].name).toBe('Niyon');
	});

	test('Case B: GET serializes booleans correctly', async () => {
		const handlers = await eternalsHandlers;

		// Modify Seox in database
		await activeDb.update(eternals).set({
			obtained: 1,
			revenantWeapon: 1,
			revenantWeaponFlb: 0
		}).where(eq(eternals.name, 'Seox'));

		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const list = (await response.json()) as any[];
		const seox = list.find((x) => x.name === 'Seox');

		expect(seox.obtained).toBe(true);
		expect(seox.revenant_weapon).toBe(true);
		expect(seox.revenant_weapon_flb).toBe(false);
		expect(seox.domain_weapon).toBe(true);
		expect(seox.domain_weapon_flb).toBe(false);
	});

	test('Case C: PUT valid update modifies fields and sets updated_at', async () => {
		const paramHandlers = await eternalsParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Seox' },
			request: jsonRequest({
				obtained: true,
				uncap_stage: 5,
				revenant_weapon: true,
				revenant_weapon_flb: true,
				transcendence_stage: 535
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		expect(body.name).toBe('Seox');
		expect(body.obtained).toBe(true);
		expect(body.uncap_stage).toBe(5);
		expect(body.revenant_weapon).toBe(true);
		expect(body.revenant_weapon_flb).toBe(true);
		expect(body.domain_weapon).toBe(true);
		expect(body.domain_weapon_flb).toBe(true);
		expect(body.transcendence_stage).toBe(535);
		expect(body.updated_at).toBeGreaterThan(0);

		// Database check
		const row = await activeDb.select().from(eternals).where(eq(eternals.name, 'Seox')).get();
		expect(row?.obtained).toBe(1);
		expect(row?.uncapStage).toBe(5);
		expect(row?.revenantWeapon).toBe(1);
		expect(row?.revenantWeaponFlb).toBe(1);
		expect(row?.transcendenceStage).toBe(535);
	});

	test('Case D: PUT partial update preserves unmentioned fields', async () => {
		const paramHandlers = await eternalsParamHandlers;

		// Set initial state
		await activeDb.update(eternals).set({
			obtained: 1,
			uncapStage: 4,
			revenantWeapon: 1,
			revenantWeaponFlb: 1,
			transcendenceStage: 0
		}).where(eq(eternals.name, 'Seox'));

		const response = await paramHandlers.PUT({
			params: { name: 'Seox' },
			request: jsonRequest({
				uncap_stage: 5,
				transcendence_stage: 515
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		// Checked fields updated
		expect(body.uncap_stage).toBe(5);
		expect(body.transcendence_stage).toBe(515);
		// Unmentioned fields preserved
		expect(body.obtained).toBe(true);
		expect(body.revenant_weapon).toBe(true);
		expect(body.revenant_weapon_flb).toBe(true);
		expect(body.domain_weapon).toBe(true);
		expect(body.domain_weapon_flb).toBe(true);
	});

	test('Case D2: PUT deprecated domain weapon aliases still update fields', async () => {
		const paramHandlers = await eternalsParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Seox' },
			request: jsonRequest({
				domain_weapon: true,
				domain_weapon_flb: true
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		expect(body.revenant_weapon).toBe(true);
		expect(body.revenant_weapon_flb).toBe(true);
		expect(body.domain_weapon).toBe(true);
		expect(body.domain_weapon_flb).toBe(true);

		const row = await activeDb.select().from(eternals).where(eq(eternals.name, 'Seox')).get();
		expect(row?.revenantWeapon).toBe(1);
		expect(row?.revenantWeaponFlb).toBe(1);
	});

	test('Case E: PUT invalid transcendence_stage returns 400 VALIDATION_ERROR', async () => {
		const paramHandlers = await eternalsParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Seox' },
			request: jsonRequest({
				transcendence_stage: 516 // invalid stage
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(400);
		const body = (await response.json()) as any;
		expect(body.code).toBe('VALIDATION_ERROR');
	});

	test('Case F: PUT invalid uncap_stage returns 400 VALIDATION_ERROR', async () => {
		const paramHandlers = await eternalsParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Seox' },
			request: jsonRequest({
				uncap_stage: 6 // invalid (max 5)
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(400);
		const body = (await response.json()) as any;
		expect(body.code).toBe('VALIDATION_ERROR');
	});

	test('Case G: PUT unknown name returns 404 NOT_FOUND', async () => {
		const paramHandlers = await eternalsParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Unknown Eternal' },
			request: jsonRequest({
				obtained: true
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(404);
		const body = (await response.json()) as any;
		expect(body.code).toBe('NOT_FOUND');
	});

	test('Case H: PUT transcendence_stage: 515 works', async () => {
		const paramHandlers = await eternalsParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Seox' },
			request: jsonRequest({
				transcendence_stage: 515
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		expect(body.transcendence_stage).toBe(515);
	});
});
