import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { createTestDb, seedCoreRoster, TEST_USER_ID } from './helpers/test-db';
import { users } from '../schema';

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

mock.module('$env/dynamic/public', () => ({
	env: {}
}));

const gridListHandlers = import('../src/routes/api/grids/+server');
const gridDetailHandlers = import('../src/routes/api/grids/[element]/+server');
const teamHandlers = import('../src/routes/api/teams/+server');
const exportHandlers = import('../src/routes/api/export/roster/+server');
const shareJsonHandlers = import('../src/routes/share/[slug]/json/+server');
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

	test('supports include query mode and preserves meta plus summary', async () => {
		await seedCoreRoster(activeDb);
		await activeDb
			.update(users)
			.set({ publicExport: true, publicSlug: 'share-include-contract' })
			.where(eq(users.id, TEST_USER_ID));

		const exportRoute = await exportHandlers;
		const shareRoute = await shareJsonHandlers;

		const exportResponse = await exportRoute.GET({
			url: new URL('http://localhost/api/export/roster?include=grids,teams'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(exportResponse.status).toBe(200);
		let body = (await exportResponse.json()) as any;
		expect(Object.keys(body)).toEqual(['meta', 'summary', 'grids', 'teams']);
		expect(body.grids).toBeDefined();
		expect(body.teams).toBeDefined();

		const invalidResponse = await exportRoute.GET({
			url: new URL('http://localhost/api/export/roster?include=invalid_key'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(invalidResponse.status).toBe(200);
		body = (await invalidResponse.json()) as any;
		expect(Object.keys(body)).toEqual(['meta', 'summary']);
		expect(body.meta).toBeDefined();
		expect(body.summary).toBeDefined();

		const shareResponse = await shareRoute.GET({
			params: { slug: 'share-include-contract' },
			url: new URL('http://localhost/share/share-include-contract/json?include=grids,teams'),
			locals: eventLocals,
			getClientAddress: () => '127.0.0.1',
			platform: { env: { DB: {} } }
		} as any);
		expect(shareResponse.status).toBe(200);
		body = (await shareResponse.json()) as any;
		expect(Object.keys(body)).toEqual(['meta', 'summary', 'grids', 'teams']);

		const shareInvalidResponse = await shareRoute.GET({
			params: { slug: 'share-include-contract' },
			url: new URL('http://localhost/share/share-include-contract/json?include=invalid_key'),
			locals: eventLocals,
			getClientAddress: () => '127.0.0.1',
			platform: { env: { DB: {} } }
		} as any);
		expect(shareInvalidResponse.status).toBe(200);
		body = (await shareInvalidResponse.json()) as any;
		expect(Object.keys(body)).toEqual(['meta', 'summary']);
	});

	test('supports characters query mode and legacy include_unowned_characters override', async () => {
		await seedCoreRoster(activeDb);
		const exportRoute = await exportHandlers;

		let response = await exportRoute.GET({
			url: new URL('http://localhost/api/export/roster?characters=owned'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(response.status).toBe(200);
		let body = (await response.json()) as any;
		expect(body.summary.payload_stats.unowned_characters_excluded).toBe(true);
		expect(body.characters).toHaveLength(3);
		expect(body.characters.every((character: any) => character.is_owned)).toBe(true);

		response = await exportRoute.GET({
			url: new URL('http://localhost/api/export/roster?characters=owned&include_unowned_characters=true'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(response.status).toBe(200);
		body = (await response.json()) as any;
		expect(body.summary.payload_stats.unowned_characters_excluded).toBe(false);
		expect(body.characters).toHaveLength(5);
		expect(body.characters.some((character: any) => !character.is_owned)).toBe(true);
	});

	test('share json export supports characters query mode', async () => {
		await seedCoreRoster(activeDb);
		await activeDb
			.update(users)
			.set({ publicExport: true, publicSlug: 'share-json-contract' })
			.where(eq(users.id, TEST_USER_ID));
		const shareRoute = await shareJsonHandlers;

		const response = await shareRoute.GET({
			params: { slug: 'share-json-contract' },
			url: new URL('http://localhost/share/share-json-contract/json?characters=owned'),
			locals: eventLocals,
			getClientAddress: () => '127.0.0.1',
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = (await response.json()) as any;
		expect(body.summary.payload_stats.unowned_characters_excluded).toBe(true);
		expect(body.characters).toHaveLength(3);
		expect(body.characters.every((character: any) => character.is_owned)).toBe(true);
	});

	test('share json export supports scope and element selectors', async () => {
		await seedCoreRoster(activeDb);
		await activeDb
			.update(users)
			.set({ publicExport: true, publicSlug: 'share-scope-contract' })
			.where(eq(users.id, TEST_USER_ID));
		const shareRoute = await shareJsonHandlers;

		const ownedCharactersResponse = await shareRoute.GET({
			params: { slug: 'share-scope-contract' },
			url: new URL('http://localhost/share/share-scope-contract/json?scope=owned-characters'),
			locals: eventLocals,
			getClientAddress: () => '127.0.0.1',
			platform: { env: { DB: {} } }
		} as any);
		expect(ownedCharactersResponse.status).toBe(200);
		let body = (await ownedCharactersResponse.json()) as any;
		expect(body.meta.scope).toBe('owned-characters');
		expect(body.summary.total_owned_characters).toBe(3);
		expect(body.characters.Fire).toBeDefined();

		const teamResponse = await shareRoute.GET({
			params: { slug: 'share-scope-contract' },
			url: new URL('http://localhost/share/share-scope-contract/json?scope=team&element=Fire'),
			locals: eventLocals,
			getClientAddress: () => '127.0.0.1',
			platform: { env: { DB: {} } }
		} as any);
		expect(teamResponse.status).toBe(200);
		body = (await teamResponse.json()) as any;
		expect(body.meta.scope).toBe('team');
		expect(body.meta.element).toBe('Fire');
		expect(body.team.element).toBe('Fire');

		const missingElementResponse = await shareRoute.GET({
			params: { slug: 'share-scope-contract' },
			url: new URL('http://localhost/share/share-scope-contract/json?scope=team'),
			locals: eventLocals,
			getClientAddress: () => '127.0.0.1',
			platform: { env: { DB: {} } }
		} as any);
		expect(missingElementResponse.status).toBe(400);
		expect((await missingElementResponse.json()) as any).toEqual({
			error: 'Valid element is required for this export scope.',
			code: 'VALIDATION_ERROR'
		});
	});

	test('recurring_tasks query mode controls recurring task payload shape', async () => {
		await seedCoreRoster(activeDb);
		const exportRoute = await exportHandlers;
		const shareRoute = await shareJsonHandlers;
		const { getDailyPeriodKey, getRecurringTasks, upsertRecurringStatus } = await import('../src/lib/server/recurring-tasks');

		const now = Date.now();
		const periodKey = getDailyPeriodKey(new Date(now));
		const seededRecurringTasks = await getRecurringTasks(activeDb as any, {
			userId: TEST_USER_ID,
			frequency: 'all',
			includeDisabled: true
		});
		const completedTask = seededRecurringTasks.find((task: any) => task.slug === 'check-home-login-news');
		const skippedTask = seededRecurringTasks.find((task: any) => task.slug === 'event-daily-missions');
		await upsertRecurringStatus(activeDb as any, TEST_USER_ID, completedTask!.id, periodKey, {
			isCompleted: true,
			completedAt: now,
			skipped: false,
			skipReason: null
		});
		await upsertRecurringStatus(activeDb as any, TEST_USER_ID, skippedTask!.id, periodKey, {
			isCompleted: false,
			completedAt: null,
			skipped: true,
			skipReason: 'Skipped for test'
		});

		const defaultResponse = await exportRoute.GET({
			url: new URL('http://localhost/api/export/roster'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(defaultResponse.status).toBe(200);
		const defaultBody = (await defaultResponse.json()) as any;
		expect(defaultBody.recurring_tasks).toHaveProperty('daily');
		expect(defaultBody.recurring_tasks).toHaveProperty('weekly');
		expect(defaultBody.recurring_tasks).toHaveProperty('monthly');
		expect(defaultBody.recurring_tasks).toHaveProperty('summary');
		expect(defaultBody.recurring_tasks.daily.map((task: any) => task.slug)).toContain('check-home-login-news');
		expect(defaultBody.recurring_tasks.daily.map((task: any) => task.slug)).toContain('event-daily-missions');

		const summaryResponse = await exportRoute.GET({
			url: new URL('http://localhost/api/export/roster?recurring_tasks=summary'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(summaryResponse.status).toBe(200);
		const summaryBody = (await summaryResponse.json()) as any;
		expect(summaryBody.recurring_tasks).toMatchObject({
			summary: {
				daily_completed: expect.any(Number),
				weekly_completed: expect.any(Number),
				monthly_completed: expect.any(Number)
			}
		});
		expect(Object.keys(summaryBody.recurring_tasks)).toEqual(['summary']);

		const pendingResponse = await exportRoute.GET({
			url: new URL('http://localhost/api/export/roster?recurring_tasks=pending'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(pendingResponse.status).toBe(200);
		const pendingBody = (await pendingResponse.json()) as any;
		expect(pendingBody.recurring_tasks.summary.daily_completed).toBeGreaterThanOrEqual(0);
		expect(pendingBody.recurring_tasks.daily.map((task: any) => task.slug)).not.toContain('check-home-login-news');
		expect(pendingBody.recurring_tasks.daily.map((task: any) => task.slug)).not.toContain('event-daily-missions');

		const noneResponse = await exportRoute.GET({
			url: new URL('http://localhost/api/export/roster?recurring_tasks=none'),
			locals: eventLocals,
			platform: { env: { DB: {} } }
		} as any);
		expect(noneResponse.status).toBe(200);
		const noneBody = (await noneResponse.json()) as any;
		expect(noneBody).not.toHaveProperty('recurring_tasks');

		await activeDb
			.update(users)
			.set({ publicExport: true, publicSlug: 'share-recurring-contract' })
			.where(eq(users.id, TEST_USER_ID));
		const sharePendingResponse = await shareRoute.GET({
			params: { slug: 'share-recurring-contract' },
			url: new URL('http://localhost/share/share-recurring-contract/json?recurring_tasks=pending'),
			locals: eventLocals,
			getClientAddress: () => '127.0.0.1',
			platform: { env: { DB: {} } }
		} as any);
		expect(sharePendingResponse.status).toBe(200);
		const sharePendingBody = (await sharePendingResponse.json()) as any;
		expect(sharePendingBody.recurring_tasks.daily.map((task: any) => task.slug)).not.toContain('check-home-login-news');
		expect(sharePendingBody.recurring_tasks.daily.map((task: any) => task.slug)).not.toContain('event-daily-missions');
	});
});
