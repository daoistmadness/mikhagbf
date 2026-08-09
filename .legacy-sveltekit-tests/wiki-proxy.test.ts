import { afterEach, describe, expect, mock, test } from 'bun:test';
import { GET } from '../src/routes/api/wiki/+server';

const originalFetch = globalThis.fetch;

afterEach(() => {
	globalThis.fetch = originalFetch;
});

describe('wiki proxy route', () => {
	test('forwards wiki cargo requests to gbf.wiki and preserves the response body', async () => {
		const upstream = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
			expect(String(input)).toBe(
				'https://gbf.wiki/api.php?action=cargoquery&format=json&foo=bar'
			);

			const headers = new Headers(init?.headers);
			expect(headers.get('Api-User-Agent')).toContain('mikhagbf-sync-tool');
			expect(headers.get('Accept')).toBe('application/json, text/plain, */*');

			return new Response(JSON.stringify({ cargoquery: [{ title: { name: 'Anila' } }] }), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			});
		});

		globalThis.fetch = upstream as unknown as typeof fetch;

		const response = await GET({
			url: new URL('http://localhost/api/wiki?action=cargoquery&format=json&foo=bar')
		} as any);

		expect(upstream).toHaveBeenCalledTimes(1);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toContain('application/json');
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(JSON.parse(await response.text())).toEqual({
			cargoquery: [{ title: { name: 'Anila' } }]
		});
	});
});
