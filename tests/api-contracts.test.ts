import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { createTestDb, seedCoreRoster, TEST_USER_ID } from './helpers/test-db';

let activeDb: ReturnType<typeof createTestDb>;

function jsonRequest(body: unknown) {
	return new Request('http://localhost', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
}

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

const gridListHandlers = import('../src/routes/api/grids/+server');
const gridDetailHandlers = import('../src/routes/api/grids/[element]/+server');
const teamHandlers = import('../src/routes/api/teams/+server');
const exportHandlers = import('../src/routes/api/export/roster/+server');
const eventLocals = { user: { id: TEST_USER_ID } };

function expectStandardApiError(body: any) {
	expect(body).toEqual({
		error: expect.any(String),
		code: expect.any(String)
	});
}

beforeEach(() => {
	activeDb = createTestDb();
});

describe('grid API contracts', () => {
	test('creates, lists, details, updates slots, and deletes an unlinked Fire grid', async () => {
		await seedCoreRoster(activeDb);
		const gridList = await gridListHandlers;
		const gridDetail = await gridDetailHandlers;

		const createResponse = await gridList.POST({
			request: jsonRequest({
				element: 'Fire',
				name: '  API Fire Grid  ',
				category: '  Manual  ',
				highlanderEnabled: true,
				highlanderReason: '  Testing duplicates  '
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(createResponse.status).toBe(201);
		const created = (await createResponse.json()) as any;
		expect(created.data).toMatchObject({
			name: 'API Fire Grid',
			element: 'Fire',
			category: 'Manual',
			highlanderEnabled: true,
			highlanderReason: 'Testing duplicates'
		});

		const listResponse = await gridList.GET({
			url: new URL('http://localhost/api/grids?element=Fire'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		const listBody = (await listResponse.json()) as any;
		expect(listBody.data.map((grid: any) => grid.name)).toContain('API Fire Grid');

		const updateResponse = await gridDetail.PUT({
			params: { element: 'Fire' },
			request: jsonRequest({
				id: created.data.id,
				name: 'API Fire Grid Updated',
				category: 'FA',
				highlanderEnabled: false,
				highlanderReason: '   '
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(updateResponse.status).toBe(200);
		expect(await updateResponse.json()).toMatchObject({
			data: {
				name: 'API Fire Grid Updated',
				category: 'FA',
				highlanderEnabled: false,
				highlanderReason: null
			}
		});

		await gridDetail.POST({
			params: { element: 'Fire' },
			request: jsonRequest({
				gridId: created.data.id,
				slotType: 'mainhand',
				slotIndex: 0,
				weaponId: 1,
				stars: 5,
				transcendence_level: 3
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		await gridDetail.POST({
			params: { element: 'Fire' },
			request: jsonRequest({
				gridId: created.data.id,
				slotType: 'basic',
				slotIndex: 0,
				weaponId: 2,
				stars: 4,
				augmentation: 'Pendulum of Strength',
				keySkill2: 'Skill Cap',
				keySkill3: 'Stamina'
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		await gridDetail.POST({
			params: { element: 'Fire' },
			request: jsonRequest({
				gridId: created.data.id,
				slotType: 'extra',
				slotIndex: 0,
				weaponId: 3,
				stars: 4
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		await gridDetail.POST({
			params: { element: 'Fire' },
			request: jsonRequest({
				gridId: created.data.id,
				slotType: 'main',
				slotIndex: 0,
				summonId: 1,
				stars: 5,
				transcendence_level: 2
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		const detailResponse = await gridDetail.GET({
			params: { element: 'Fire' },
			url: new URL(`http://localhost/api/grids/Fire?grid_id=${created.data.id}`),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		const detail = (await detailResponse.json()) as any;
		expect(detail.data.weapons.mainhand[0]).toMatchObject({ slotIndex: 0, stars: 5, transcendenceLevel: 3, augmentation: null });
		expect(detail.data.weapons.basic[0]).toMatchObject({ slotIndex: 0, stars: 4, augmentation: 'Pendulum of Strength', weaponCopyId: null, keySkill2: 'Skill Cap', keySkill3: 'Stamina' });
		expect(detail.data.weapons.extra[0]).toMatchObject({ slotIndex: 0, stars: 4, augmentation: null });
		expect(detail.data.summons.main[0]).toMatchObject({ slotIndex: 0, stars: 5, transcendenceLevel: 2, summonCopyId: null });

		const deleteResponse = await gridDetail.DELETE({
			params: { element: 'Fire' },
			url: new URL('http://localhost/api/grids/Fire'),
			request: jsonRequest({ id: created.data.id }),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(deleteResponse.status).toBe(200);
	});

	test('rejects deleting a grid linked to a team', async () => {
		const seeded = await seedCoreRoster(activeDb);
		const gridDetail = await gridDetailHandlers;

		const deleteResponse = await gridDetail.DELETE({
			params: { element: 'Fire' },
			url: new URL('http://localhost/api/grids/Fire'),
			request: jsonRequest({ id: seeded.grids.fireGrid.id }),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(deleteResponse.status).toBe(409);
		expect((await deleteResponse.json()) as any).toEqual({
			error: 'Cannot delete a grid while it is linked to an active team.',
			code: 'GRID_LINKED'
		});
	});

	test('4xx responses from tested endpoints use the standard error shape', async () => {
		const seeded = await seedCoreRoster(activeDb);
		const gridDetail = await gridDetailHandlers;

		const deleteResponse = await gridDetail.DELETE({
			params: { element: 'Fire' },
			url: new URL('http://localhost/api/grids/Fire'),
			request: jsonRequest({ id: seeded.grids.fireGrid.id }),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(deleteResponse.status).toBe(409);
		expectStandardApiError(await deleteResponse.json());
	});

	test('rejects setting an invalid non-string augmentation', async () => {
		const seeded = await seedCoreRoster(activeDb);
		const gridDetail = await gridDetailHandlers;

		const response = await gridDetail.POST({
			params: { element: 'Fire' },
			request: jsonRequest({
				gridId: seeded.grids.fireGrid.id,
				slotType: 'basic',
				slotIndex: 0,
				weaponId: seeded.weapons.wilnasFinger.id,
				stars: 4,
				augmentation: 12345
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(400);
		expect((await response.json()) as any).toEqual({
			error: '"augmentation" must be a string or null.',
			code: 'VALIDATION_ERROR'
		});
	});
});

describe('team API contracts', () => {
	test('creates and updates a Fire team with trimmed MC setup and linked grid', async () => {
		const seeded = await seedCoreRoster(activeDb);
		const teams = await teamHandlers;

		const createResponse = await teams.POST({
			request: jsonRequest({
				name: '  API Fire Team  ',
				element: 'Fire',
				type: 'FA',
				grid_id: seeded.grids.fireGrid.id,
				mc_class: '  Kengo  ',
				mc_skills: ['  Mist  ', '', '  No More Doubt  '],
				mc_notes: '  use FA-safe skills  ',
				mainhand_note: '  Kaneshige  ',
				characters: [
					{ characterId: seeded.characters.percival.id, slotIndex: 0, isEssential: true },
					{ characterId: seeded.characters.zeta.id, slotIndex: 1, slotRole: 'Sacrifice' },
					{ characterId: seeded.characters.anila.id, slotIndex: 3, slotRole: 'Swap Target' }
				]
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(createResponse.status).toBe(201);
		const created = (await createResponse.json()) as any;
		expect(created.data).toMatchObject({
			name: 'API Fire Team',
			element: 'Fire',
			grid: { id: seeded.grids.fireGrid.id, name: 'QA Fire Grid' },
			mcClass: 'Kengo',
			mcSkills: ['Mist', '', 'No More Doubt'],
			mcNotes: 'use FA-safe skills',
			mainhandNote: 'Kaneshige'
		});
		expect(created.data.characters).toHaveLength(3);
		expect(created.data.characters).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ slotIndex: 1, slotRole: 'Sacrifice' }),
				expect.objectContaining({ slotIndex: 3, slotRole: 'Swap Target' })
			])
		);

		const updateResponse = await teams.PUT({
			request: jsonRequest({
				id: created.data.id,
				name: 'API Fire Team Updated',
				element: 'Fire',
				type: 'FA',
				grid_id: seeded.grids.fireGrid.id,
				mc_class: '  Relic Buster  ',
				mc_skills: ['  Tactical Shield  ', '  ', ' Limit Burst '],
				characters: [{ characterId: seeded.characters.percival.id, slotIndex: 0, isEssential: true }]
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(updateResponse.status).toBe(200);
		const updated = (await updateResponse.json()) as any;
		expect(updated.data).toMatchObject({
			name: 'API Fire Team Updated',
			mcClass: 'Relic Buster',
			mcSkills: ['Tactical Shield', '', 'Limit Burst']
		});
		expect(updated.data.characters).toHaveLength(1);
	});

	test('rejects missing or mismatched grid links', async () => {
		const seeded = await seedCoreRoster(activeDb);
		const teams = await teamHandlers;

		const missingGridResponse = await teams.POST({
			request: jsonRequest({
				name: 'No Grid Team',
				element: 'Fire',
				type: 'FA',
				grid_id: 999999
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(missingGridResponse.status).toBe(404);

		const mismatchedGridResponse = await teams.POST({
			request: jsonRequest({
				name: 'Wrong Element Team',
				element: 'Water',
				type: 'FA',
				grid_id: seeded.grids.fireGrid.id
			}),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(mismatchedGridResponse.status).toBe(400);
		expect((await mismatchedGridResponse.json()) as any).toEqual({
			error: 'Linked grid must match the team element.',
			code: 'VALIDATION_ERROR'
		});
	});
});

describe('export API contracts', () => {
	test('returns full export payload with account profile as second key', async () => {
		await seedCoreRoster(activeDb);
		const exportRoute = await exportHandlers;

		const response = await exportRoute.GET({
			url: new URL('http://localhost/api/export/roster'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.meta.schema_version).toBe('2.2.0');
		expect(body.profile).toBeDefined();
		expect(body.unite_and_fight).toBeDefined();

		// Verify key ordering for progression blocks before readiness_summary.
		const keys = Object.keys(body);
		expect(keys[0]).toBe('meta');
		expect(keys[1]).toBe('profile');
		expect(keys[2]).toBe('unite_and_fight');
		expect(keys[3]).toBe('eternals');
		expect(keys[4]).toBe('evokers');
		expect(keys[5]).toBe('sandbox_zones');
		expect(keys[6]).toBe('proud_quests');
		expect(keys[7]).toBe('readiness_summary');
	});
});
