import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { createTestDb } from './helpers/test-db';
import { sql } from 'drizzle-orm';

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

mock.module('$env/dynamic/public', () => ({
	env: { PUBLIC_SITE_URL: 'https://gbfroster.mikuy.my.id' }
}));

mock.module('$app/environment', () => ({
	dev: false
}));

const healthHandlers = import('../src/routes/api/health/+server');

beforeEach(() => {
	activeDb = createTestDb();
});

describe('/api/health API endpoint', () => {
	test('returns healthy status when DB binding is present and query succeeds', async () => {
		const handler = await healthHandlers;
		const response = await handler.GET({
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(200);
		const body = await response.json() as any;
		expect(body.status).toBe('healthy');
		expect(body.d1_binding_exists).toBe(true);
		expect(body.db_query_succeeds).toBe(true);
		expect(body.db_error).toBeNull();
		expect(body.versions).toEqual({
			export_schema_version: '2.1.0',
			backup_schema_version: 8
		});
	});

	test('returns unhealthy status when DB binding is missing', async () => {
		const handler = await healthHandlers;
		const response = await handler.GET({
			platform: { env: {} }
		} as any);

		expect(response.status).toBe(500);
		const body = await response.json() as any;
		expect(body.status).toBe('unhealthy');
		expect(body.d1_binding_exists).toBe(false);
		expect(body.db_query_succeeds).toBe(false);
	});

	test('returns unhealthy status when DB query fails', async () => {
		// Mock the db run method to throw an error
		const dbMock = {
			run: () => {
				throw new Error('D1 Query Timeout');
			}
		};
		
		mock.module('$lib/db', () => ({
			getDb: () => dbMock
		}));

		// Reload handlers to pick up mocked db behavior
		const handler = await import('../src/routes/api/health/+server');
		const response = await handler.GET({
			platform: { env: { DB: {} } }
		} as any);

		expect(response.status).toBe(500);
		const body = await response.json() as any;
		expect(body.status).toBe('unhealthy');
		expect(body.d1_binding_exists).toBe(true);
		expect(body.db_query_succeeds).toBe(false);
		expect(body.db_error).toBe('D1 Query Timeout');
	});
});
