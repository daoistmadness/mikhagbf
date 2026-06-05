import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { createTestDb, seedProgressionRows, TEST_USER_ID } from './helpers/test-db';
import { evokers } from '../schema';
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

const evokersHandlers = import('../src/routes/api/evokers/+server');
const evokersParamHandlers = import('../src/routes/api/evokers/[name]/+server');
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

describe('api-evokers endpoint contracts', () => {
	test('Case A: GET returns all 10 Evokers in canonical order', async () => {
		const handlers = await evokersHandlers;
		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const list = (await response.json()) as any[];
		expect(list.length).toBe(10);

		// Maria Theresa should be first
		expect(list[0].name).toBe('Maria Theresa');
		// Caim second
		expect(list[1].name).toBe('Caim');
		// Katzelia last
		expect(list[9].name).toBe('Katzelia');
	});

	test('Case B: GET serializes booleans correctly', async () => {
		const handlers = await evokersHandlers;

		// Modify Caim in database
		await activeDb.update(evokers).set({
			obtained: 1,
			sephiraDomain: 1
		}).where(eq(evokers.name, 'Caim'));

		const response = await handlers.GET({
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const list = (await response.json()) as any[];
		const caim = list.find((x) => x.name === 'Caim');

		expect(caim.obtained).toBe(true);
		expect(caim.sephira_domain).toBe(true);
		expect(caim.domain_summon).toBe(true);
	});

	test('Case C: PUT valid update modifies fields and sets updated_at', async () => {
		const paramHandlers = await evokersParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Caim' },
			request: jsonRequest({
				obtained: true,
				uncap_stage: 5,
				sephira_domain: true,
				nwf_weapon_stage: 3
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		expect(body.name).toBe('Caim');
		expect(body.obtained).toBe(true);
		expect(body.uncap_stage).toBe(5);
		expect(body.sephira_domain).toBe(true);
		expect(body.nwf_weapon_stage).toBe(3);
		expect(body.domain_summon).toBe(true);
		expect(body.providence_key_stage).toBe(3);
		expect(body.updated_at).toBeGreaterThan(0);

		// Database check
		const row = await activeDb.select().from(evokers).where(eq(evokers.name, 'Caim')).get();
		expect(row?.obtained).toBe(1);
		expect(row?.uncapStage).toBe(5);
		expect(row?.sephiraDomain).toBe(1);
		expect(row?.nwfWeaponStage).toBe(3);
	});

	test('Case D: PUT partial update preserves unmentioned fields', async () => {
		const paramHandlers = await evokersParamHandlers;

		// Set initial state
		await activeDb.update(evokers).set({
			obtained: 1,
			uncapStage: 4,
			sephiraDomain: 1,
			nwfWeaponStage: 1
		}).where(eq(evokers.name, 'Caim'));

		const response = await paramHandlers.PUT({
			params: { name: 'Caim' },
			request: jsonRequest({
				uncap_stage: 5,
				nwf_weapon_stage: 3
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		// Checked fields updated
		expect(body.uncap_stage).toBe(5);
		expect(body.nwf_weapon_stage).toBe(3);
		expect(body.providence_key_stage).toBe(3);
		// Unmentioned fields preserved
		expect(body.obtained).toBe(true);
		expect(body.sephira_domain).toBe(true);
		expect(body.domain_summon).toBe(true);
	});

	test('Case D2: PUT deprecated Evoker aliases still update fields', async () => {
		const paramHandlers = await evokersParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Caim' },
			request: jsonRequest({
				domain_summon: true,
				providence_key_stage: 3
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		expect(body.sephira_domain).toBe(true);
		expect(body.nwf_weapon_stage).toBe(3);
		expect(body.domain_summon).toBe(true);
		expect(body.providence_key_stage).toBe(3);

		const row = await activeDb.select().from(evokers).where(eq(evokers.name, 'Caim')).get();
		expect(row?.sephiraDomain).toBe(1);
		expect(row?.nwfWeaponStage).toBe(3);
	});

	test('Case E: PUT invalid nwf_weapon_stage returns 400 VALIDATION_ERROR', async () => {
		const paramHandlers = await evokersParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Caim' },
			request: jsonRequest({
				nwf_weapon_stage: 4 // invalid (max 3)
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(400);
		const body = (await response.json()) as any;
		expect(body.code).toBe('VALIDATION_ERROR');
	});

	test('Case F: PUT unknown name returns 404 NOT_FOUND', async () => {
		const paramHandlers = await evokersParamHandlers;

		const response = await paramHandlers.PUT({
			params: { name: 'Unknown Evoker' },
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
});
