import { expect, mock, test, describe } from 'bun:test';
import charactersFixture from './fixtures/cargo/characters.json';
import weaponsFixture from './fixtures/cargo/weapons.json';
import summonsFixture from './fixtures/cargo/summons.json';
import { characters, summons, weapons } from '../schema';
import {
	mapElement,
	mapSummonSeries,
	mapWeaponSeries,
	mapWeaponType,
	normalizeCharacterName,
	buildCharacterDisplayName
} from '../src/lib/utils';

type FakeRow = Record<string, any>;
type TableStore = {
	rows: FakeRow[];
	uniqueKey?: string;
};

function clone<T>(value: T): T {
	return JSON.parse(JSON.stringify(value));
}

function createFakeDb(initial: { characters?: FakeRow[]; weapons?: FakeRow[]; summons?: FakeRow[] } = {}) {
	const stores = new Map<any, TableStore>([
		[characters, { rows: clone(initial.characters ?? []), uniqueKey: 'name' }],
		[weapons, { rows: clone(initial.weapons ?? []), uniqueKey: 'name' }],
		[summons, { rows: clone(initial.summons ?? []), uniqueKey: 'name' }]
	]);

	return {
		stores,
		insert(table: any) {
			const store = stores.get(table);
			if (!store) throw new Error('Unknown table');

			return {
				values(values: FakeRow[]) {
					return {
						async onConflictDoUpdate(args: { target: any; set: Record<string, any> }) {
							for (const value of values) {
								const key = store.uniqueKey ? value[store.uniqueKey] : undefined;
								const index = key == null ? -1 : store.rows.findIndex((row) => row[store.uniqueKey as string] === key);

								if (index === -1) {
									store.rows.push(clone(value));
								} else {
									const next = { ...store.rows[index] };
									for (const [field, fieldValue] of Object.entries(args.set)) {
										next[field] = field in value ? value[field] : fieldValue;
									}
									store.rows[index] = next;
								}
							}
						}
					};
				}
			};
		}
	};
}

const sharedFakeDb = createFakeDb();

function createJsonResponse(body: any, status = 200) {
	return {
		status,
		async json() {
			return clone(body);
		}
	};
}

function resetFakeDb(initial: { characters?: FakeRow[]; weapons?: FakeRow[]; summons?: FakeRow[] } = {}) {
	const characterStore = sharedFakeDb.stores.get(characters);
	const weaponStore = sharedFakeDb.stores.get(weapons);
	const summonStore = sharedFakeDb.stores.get(summons);

	if (characterStore) characterStore.rows = clone(initial.characters ?? []);
	if (weaponStore) weaponStore.rows = clone(initial.weapons ?? []);
	if (summonStore) summonStore.rows = clone(initial.summons ?? []);
}

function createRequest(body: unknown) {
	return new Request('http://localhost', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body)
	});
}

mock.module('$lib/db', () => ({
	getDb: mock(() => sharedFakeDb)
}));

mock.module('$sveltejs/kit', () => ({
	json: mock((body: any, init?: ResponseInit) => createJsonResponse(body, init?.status))
}));

const handlersPromise = Promise.all([
	import('../src/routes/api/sync/import/characters/+server'),
	import('../src/routes/api/sync/import/weapons/+server'),
	import('../src/routes/api/sync/import/summons/+server')
]);

describe('GBF wiki mapping helpers', () => {
	test('buildCharacterDisplayName uses style name variants', () => {
		expect(buildCharacterDisplayName({ name: 'Anila', styleName: 'Summer' })).toBe('Anila (Summer)');
		expect(buildCharacterDisplayName({ name: 'Alexiel', styleName: 'Grand' })).toBe('Alexiel (Grand)');
	});

	test('normalizeCharacterName filters Default', () => {
		expect(normalizeCharacterName('Anila', 'Default')).toBe('Anila');
		expect(normalizeCharacterName('Anila', 'default')).toBe('Anila');
	});

	test('mapElement handles lowercase wiki values', () => {
		expect(mapElement('fire')).toBe('Fire');
		expect(mapElement('earth')).toBe('Earth');
	});

	test('mapWeaponSeries maps Class Champion to CCW', () => {
		expect(mapWeaponSeries('Class Champion')).toBe('CCW');
	});

	test('mapWeaponType maps sabre to Sword', () => {
		expect(mapWeaponType('sabre')).toBe('Sword');
	});

	test('mapSummonSeries maps Six Dragon to Six Dragons', () => {
		expect(mapSummonSeries('Six Dragon')).toBe('Six Dragons');
	});
});

describe('GBF wiki import handlers', () => {
	test('characters import processes spaced "style name" keys', async () => {
		resetFakeDb();
		const [{ POST }] = await handlersPromise;
		const fixture = clone(charactersFixture);

		const response = await POST({
			request: createRequest({ rows: fixture.cargoquery }),
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		expect(sharedFakeDb.stores.get(characters)?.rows).toHaveLength(2);
		expect(sharedFakeDb.stores.get(characters)?.rows?.[0]?.name).toBe('Anila (Summer)');
		expect(sharedFakeDb.stores.get(characters)?.rows?.[1]?.name).toBe('Alexiel (Grand)');
	});

	test('weapons import skips invalid weapon types', async () => {
		resetFakeDb();
		const [, { POST }] = await handlersPromise;
		const fixture = clone(weaponsFixture);

		const response = await POST({
			request: createRequest({ rows: fixture.cargoquery }),
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		expect(sharedFakeDb.stores.get(weapons)?.rows).toHaveLength(1);
		expect(sharedFakeDb.stores.get(weapons)?.rows?.[0]?.type).toBe('Sword');
		expect(sharedFakeDb.stores.get(weapons)?.rows?.[0]?.series).toBe('CCW');
	});

	test('characters import preserves is_owned on upsert', async () => {
		resetFakeDb({
			characters: [
				{
					name: 'Anila (Summer)',
					element: 'Fire',
					version: 'Standard',
					isOwned: true,
					notes: 'keep me'
				}
			]
		});
		const [{ POST }] = await handlersPromise;

		const response = await POST({
			request: createRequest({
				rows: [
					{
						title: {
							id: '101',
							name: 'Anila',
							element: 'earth',
							rarity: 'SSR',
							series: 'Summer',
							'style name': 'Summer'
						}
					}
				]
			}),
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const matchingRows = sharedFakeDb.stores.get(characters)?.rows.filter((row) => row.name === 'Anila (Summer)') ?? [];
		expect(matchingRows.some((row) => row.isOwned === true && row.element === 'Earth')).toBe(true);
	});
});
