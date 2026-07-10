import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { createTestDb, seedCoreRoster } from './helpers/test-db';
import { characterOwnership, characters, summonCopies, summons, weaponCopies, weapons } from '../schema';
import { chunkArray, createImportFailureResponse } from '../src/lib/server/sync/import-utils';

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

const characterImportHandlers = import('../src/routes/api/sync/import/characters/+server');
const weaponImportHandlers = import('../src/routes/api/sync/import/weapons/+server');
const summonImportHandlers = import('../src/routes/api/sync/import/summons/+server');

beforeEach(() => {
	activeDb = createTestDb();
});

describe('sync import authorization gating', () => {
	test('character import fails with 403 for non-admin user', async () => {
		const { POST } = await characterImportHandlers;
		const response = await POST({
			request: jsonRequest({ rows: [] }),
			platform: { env: { DB: {}, ADMIN_USER_ID: 'admin-id' } },
			locals: { user: { id: 'user-id' } }
		} as any);

		expect(response.status).toBe(403);
		const data = await response.json();
		expect(data).toMatchObject({ code: 'FORBIDDEN' });
	});

	test('character import fails with 403 when unauthenticated', async () => {
		const { POST } = await characterImportHandlers;
		const response = await POST({
			request: jsonRequest({ rows: [] }),
			platform: { env: { DB: {}, ADMIN_USER_ID: 'admin-id' } }
		} as any);

		expect(response.status).toBe(403);
	});

	test('weapon import fails with 403 for non-admin user', async () => {
		const { POST } = await weaponImportHandlers;
		const response = await POST({
			request: jsonRequest({ rows: [] }),
			platform: { env: { DB: {}, ADMIN_USER_ID: 'admin-id' } },
			locals: { user: { id: 'user-id' } }
		} as any);

		expect(response.status).toBe(403);
	});

	test('summon import fails with 403 for non-admin user', async () => {
		const { POST } = await summonImportHandlers;
		const response = await POST({
			request: jsonRequest({ rows: [] }),
			platform: { env: { DB: {}, ADMIN_USER_ID: 'admin-id' } },
			locals: { user: { id: 'user-id' } }
		} as any);

		expect(response.status).toBe(403);
	});
});

describe('sync import preservation', () => {
	test('character import inserts new rows, updates metadata, preserves ownership and notes, and keeps variants separate', async () => {
		await seedCoreRoster(activeDb);
		const { POST } = await characterImportHandlers;

		const response = await POST({
			request: jsonRequest({
				rows: [
					{ title: { name: 'Percival', element: 'water', rarity: 'SSR', series: 'Premium' } },
					{ title: { name: 'Anila', element: 'fire', rarity: 'SSR', series: 'Summer', style_name: 'Summer' } },
					{ title: { name: 'Alexiel', element: 'earth', rarity: 'SSR', series: 'Grand', style_name: 'Grand' } },
					{ title: { name: 'Alexiel', element: 'earth', rarity: 'SSR', series: 'Summer', style_name: 'Summer' } }
				]
			}),
			platform: { env: { DB: {}, ADMIN_USER_ID: 'admin-id' } },
			locals: { user: { id: 'admin-id' } }
		} as any);

		expect(response.status).toBe(200);
		const rows = await activeDb
			.select({
				id: characters.id,
				name: characters.name,
				element: characters.element,
				version: characters.version,
				isOwned: characterOwnership.isOwned,
				notes: characterOwnership.notes
			})
			.from(characters)
			.leftJoin(characterOwnership, eq(characterOwnership.characterId, characters.id))
			.orderBy(characters.name);
		const percival = rows.find((row) => row.name === 'Percival');
		expect(percival).toMatchObject({ element: 'Water', isOwned: true, notes: 'owned attacker' });
		expect(rows.map((row) => row.name)).toEqual(
			expect.arrayContaining(['Anila (Summer)', 'Alexiel (Grand)', 'Alexiel (Summer)'])
		);
	});

	test('weapon import updates registry metadata without deleting copy state or creating duplicates', async () => {
		const seeded = await seedCoreRoster(activeDb);
		const { POST } = await weaponImportHandlers;

		for (let i = 0; i < 2; i++) {
			const response = await POST({
				request: jsonRequest({
					rows: [
						{ title: { name: 'Colossus Cane Omega', element: 'fire', type: 'sabre', series: 'Omega' } },
						{ title: { name: 'New Fire Axe', element: 'fire', type: 'axe', series: 'Premium' } },
						{ title: { name: 'New Fire Axe', element: 'fire', type: 'axe', series: 'Premium' } }
					]
				}),
				platform: { env: { DB: {}, ADMIN_USER_ID: 'admin-id' } },
				locals: { user: { id: 'admin-id' } }
			} as any);
			expect(response.status).toBe(200);
		}

		const cane = await activeDb
			.select()
			.from(weapons)
			.where(eq(weapons.id, seeded.weapons.cane.id))
			.then((rows) => rows[0]);
		expect(cane).toMatchObject({ name: 'Colossus Cane Omega', type: 'Sword', series: 'Omega' });

		const caneCopies = await activeDb.select().from(weaponCopies).where(eq(weaponCopies.weaponId, seeded.weapons.cane.id));
		expect(caneCopies).toHaveLength(1);
		expect(caneCopies[0]).toMatchObject({ stars: 5, quantity: 2, awakeningType: 'Attack' });

		const newAxes = await activeDb.select().from(weapons).where(eq(weapons.name, 'New Fire Axe'));
		expect(newAxes).toHaveLength(1);
	});

	test('summon import updates registry metadata without deleting copy state or creating duplicates', async () => {
		const seeded = await seedCoreRoster(activeDb);
		const { POST } = await summonImportHandlers;

		for (let i = 0; i < 2; i++) {
			const response = await POST({
				request: jsonRequest({
					rows: [
						{ title: { name: 'Colossus Omega', element: 'fire', series: 'Omega' } },
						{ title: { name: 'New Fire Summon', element: 'fire', series: 'Primarch' } },
						{ title: { name: 'New Fire Summon', element: 'fire', series: 'Primarch' } }
					]
				}),
				platform: { env: { DB: {}, ADMIN_USER_ID: 'admin-id' } },
				locals: { user: { id: 'admin-id' } }
			} as any);
			expect(response.status).toBe(200);
		}

		const colossus = await activeDb
			.select()
			.from(summons)
			.where(eq(summons.id, seeded.summons.colossus.id))
			.then((rows) => rows[0]);
		expect(colossus).toMatchObject({ name: 'Colossus Omega', element: 'Fire', series: 'Omega' });

		const colossusCopies = await activeDb.select().from(summonCopies).where(eq(summonCopies.summonId, seeded.summons.colossus.id));
		expect(colossusCopies).toHaveLength(1);
		expect(colossusCopies[0]).toMatchObject({ stars: 5, quantity: 1 });

		const newSummons = await activeDb.select().from(summons).where(eq(summons.name, 'New Fire Summon'));
		expect(newSummons).toHaveLength(1);
	});
});

describe('sync import chunking and failure payloads', () => {
	test('chunkArray creates deterministic chunk boundaries', () => {
		expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
	});

	test('failure response includes useful failed chunk diagnostics', () => {
		const failure = createImportFailureResponse({
			type: 'weapons',
			error: new Error('database locked'),
			failedChunk: 2,
			chunkSize: 3,
			sampleNames: ['Colossus Cane Omega', 'Wilnas Finger']
		});

		expect(failure).toEqual({
			success: false,
			type: 'weapons',
			error: 'Weapon import failed',
			failedChunk: 2,
			chunkSize: 3,
			sampleNames: ['Colossus Cane Omega', 'Wilnas Finger'],
			details: 'database locked'
		});
	});
});
