import { request, type FullConfig } from '@playwright/test';
import { E2E_BASE_URL } from './e2e-url';
import {
	E2E_MIN_REGISTRY_ROWS,
	hasCompleteE2ERegistryFixture,
} from './e2e-registry-fixture';

const registryFixtures = [
	{
		api: '/api/characters?full=true',
		importPath: '/api/sync/import/characters',
		payload: (index: number) => ({ name: `E2E Full Registry Character ${index}`, element: index % 2 ? 'Fire' : 'Water', series: 'Standard' })
	},
	{
		api: '/api/weapons?full=true',
		importPath: '/api/sync/import/weapons',
		payload: (index: number) => ({ name: `E2E Full Registry Weapon ${index}`, element: index % 2 ? 'Fire' : 'Water', type: 'Sword', series: 'Omega' })
	},
	{
		api: '/api/summons?full=true',
		importPath: '/api/sync/import/summons',
		payload: (index: number) => ({ name: `E2E Full Registry Summon ${index}`, element: index % 2 ? 'Fire' : 'Water', series: 'Omega' })
	}
] as const;

export default async function globalSetup(_config: FullConfig) {
	if ((process.env.E2E_STAGE ?? 'e2e') !== 'e2e') return;
	const baseUrl = new URL(E2E_BASE_URL);
	if (!['127.0.0.1', 'localhost', '::1'].includes(baseUrl.hostname)) {
		throw new Error(`E2E fixture bootstrap requires a loopback BASE_URL, received ${baseUrl.hostname}.`);
	}

	const context = await request.newContext({ baseURL: E2E_BASE_URL });
	try {
		const login = await context.post('/api/login-test', { data: { username: 'e2e-admin', password: 'e2e-admin-pass' } });
		if (!login.ok()) throw new Error(`E2E admin fixture login failed with HTTP ${login.status()}.`);
		const session = (await context.storageState()).cookies.find((cookie) => cookie.name === 'spike_session')?.value;
		if (!session) throw new Error('E2E admin fixture login did not issue a session cookie.');
		const authHeaders = { Cookie: `auth_session=${session}` };

		const existing = await Promise.all(registryFixtures.map(async (fixture) => {
			const response = await context.get(fixture.api, { headers: authHeaders });
			if (!response.ok()) throw new Error(`E2E registry readiness probe failed for ${fixture.api} with HTTP ${response.status()}.`);
			return (await response.json() as { data?: unknown[] }).data?.length ?? 0;
		}));
		if (hasCompleteE2ERegistryFixture(existing)) {
			console.log(`[e2e bootstrap] reused registry fixture (${existing.join('/')} rows).`);
		} else {
			for (const fixture of registryFixtures) {
				const response = await context.post(fixture.importPath, {
					headers: authHeaders,
					data: { rows: Array.from({ length: E2E_MIN_REGISTRY_ROWS }, (_, index) => ({ title: fixture.payload(index) })) }
				});
				if (!response.ok()) throw new Error(`E2E registry fixture import failed for ${fixture.importPath} with HTTP ${response.status()}.`);
			}

			const seeded = await Promise.all(registryFixtures.map(async (fixture) => {
				const response = await context.get(fixture.api, { headers: authHeaders });
				if (!response.ok()) throw new Error(`E2E registry post-seed probe failed for ${fixture.api} with HTTP ${response.status()}.`);
				return (await response.json() as { data?: unknown[] }).data?.length ?? 0;
			}));
			if (!hasCompleteE2ERegistryFixture(seeded)) throw new Error(`E2E registry fixture is incomplete: ${seeded.join('/')} rows.`);
			console.log(`[e2e bootstrap] seeded registry fixture (${seeded.join('/')} rows).`);
		}

		const demoLogin = await context.post('/api/login-test', { data: { username: 'demo-user', password: 'spike123' } });
		if (!demoLogin.ok()) throw new Error(`E2E demo fixture login failed with HTTP ${demoLogin.status()}.`);
		const demoSession = (await context.storageState()).cookies.find((cookie) => cookie.name === 'spike_session')?.value;
		if (!demoSession) throw new Error('E2E demo fixture login did not issue a session cookie.');
		const demoHeaders = { Cookie: `auth_session=${demoSession}` };
		const charactersResponse = await context.get('/api/characters?full=true', { headers: demoHeaders });
		if (!charactersResponse.ok()) throw new Error(`E2E demo ownership probe failed with HTTP ${charactersResponse.status()}.`);
		const characters = (await charactersResponse.json() as { data?: Array<{ id: number }> }).data ?? [];
		if (characters.length < 2) throw new Error('E2E demo ownership fixture requires at least two characters.');
		for (const character of characters.slice(0, 2)) {
			const response = await context.put('/api/characters', { headers: demoHeaders, data: { id: character.id, is_owned: true } });
			if (!response.ok()) throw new Error(`E2E demo ownership fixture failed for character ${character.id} with HTTP ${response.status()}.`);
		}
		console.log(`[e2e bootstrap] demo ownership fixture ready (${characters.slice(0, 2).map((character) => character.id).join('/')}).`);
	} finally {
		await context.dispose();
	}
}
