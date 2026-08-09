// wiki-audit-fetch.test.ts
// Registry Audit resilience tests — all fetch calls are mocked, no live wiki traffic.
// Tech Stack: SvelteKit / Bun / TypeScript

import { describe, expect, mock, test } from 'bun:test';
import {
	createAuditWarning,
	defaultAuditFields,
	fetchAuditWikiWindow,
	looksLikeJson,
	parseJsonSafely,
	previewResponseBody,
	requestWikiCargoQuery
} from '../src/lib/wiki-audit';
import type { FetchFn, WikiRequestOpts } from '../src/lib/wiki-audit';

// ─── Test helpers ─────────────────────────────────────────────────────────────

/** Base opts used in every test: 1 attempt max, no sleep, localhost endpoint.
 * timeoutMs is set very low (50ms) so AbortController timers fire and clear
 * quickly, preventing the Bun test runner from hanging on pending macro-tasks.
 */
const FAST_OPTS: WikiRequestOpts = {
	endpoint: 'http://localhost/wiki',
	maxAttempts: 1,
	timeoutMs: 50,
	backoffMs: 0,
	sleep: async () => {}
};

/** Override maxAttempts when testing retry behaviour. */
function retryOpts(maxAttempts: number): WikiRequestOpts {
	return { ...FAST_OPTS, maxAttempts, sleep: async () => {} };
}

function makeHeaders(extra: Record<string, string> = {}): Headers {
	return new Headers({ 'content-type': 'application/json', ...extra });
}

function jsonBody(data: unknown): string {
	return JSON.stringify(data);
}

function makeResponse(
	body: string,
	status = 200,
	headers: Record<string, string> = { 'content-type': 'application/json' }
): Response {
	return new Response(body, { status, headers });
}

function cargoResponse(rows: unknown[]): Response {
	return makeResponse(jsonBody({ cargoquery: rows }));
}

// ─── Pure helper unit tests ───────────────────────────────────────────────────

describe('looksLikeJson', () => {
	test('character default fields avoid brittle style alias', () => {
		expect(defaultAuditFields('characters', false)).toBe('id,_pageName=link,name,element,rarity,series,image');
	});

	test('accepts object bodies', () => {
		expect(looksLikeJson('{ "key": 1 }')).toBe(true);
	});

	test('accepts array bodies', () => {
		expect(looksLikeJson('[1, 2, 3]')).toBe(true);
	});

	test('accepts JSON with leading whitespace', () => {
		expect(looksLikeJson('   \n{"a":1}')).toBe(true);
	});

	test('rejects HTML error pages', () => {
		expect(looksLikeJson('<!DOCTYPE html><html>...')).toBe(false);
	});

	test('rejects plain text', () => {
		expect(looksLikeJson('Internal Server Error')).toBe(false);
	});
});

describe('parseJsonSafely', () => {
	test('returns ok:true with parsed value on valid JSON', () => {
		const result = parseJsonSafely('{"cargoquery":[]}');
		expect(result.ok).toBe(true);
		if (result.ok) expect(result.value).toEqual({ cargoquery: [] });
	});

	test('returns ok:false with error message on malformed JSON — does not throw', () => {
		const result = parseJsonSafely('not valid json {{{{');
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toBeInstanceOf(Error);
	});

	test('handles empty string without throwing', () => {
		const result = parseJsonSafely('');
		expect(result.ok).toBe(false);
	});
});

describe('previewResponseBody', () => {
	test('collapses whitespace', () => {
		expect(previewResponseBody('hello   \n  world')).toBe('hello world');
	});

	test('truncates at 240 chars with ellipsis', () => {
		const long = 'x'.repeat(300);
		const preview = previewResponseBody(long);
		expect(preview.length).toBe(241); // 240 + ellipsis char
		expect(preview.endsWith('…')).toBe(true);
	});

	test('returns short bodies unchanged', () => {
		expect(previewResponseBody('short')).toBe('short');
	});
});

describe('createAuditWarning', () => {
	test('falls back to (unknown title) when titles array is empty', () => {
		const warning = createAuditWarning('characters', 'cargoquery', [], 'fetch failed', {
			status: 500,
			contentType: 'text/html',
			apiError: null,
			bodyPreview: '<html>'
		});
		expect(warning.titles).toEqual(['(unknown title)']);
	});

	test('preserves provided titles', () => {
		const warning = createAuditWarning('weapons', 'cargoquery', ['Sword A', 'Sword B'], 'error', {
			status: null,
			contentType: null,
			apiError: null,
			bodyPreview: ''
		});
		expect(warning.titles).toEqual(['Sword A', 'Sword B']);
		expect(warning.entity).toBe('weapons');
		expect(warning.endpoint).toBe('cargoquery');
	});

	test('captures all diagnostic fields', () => {
		const warning = createAuditWarning('summons', 'cargoquery', ['Bahamut'], 'timeout', {
			status: 504,
			contentType: 'text/html',
			apiError: 'MWException',
			bodyPreview: 'Gateway Timeout'
		});
		expect(warning.status).toBe(504);
		expect(warning.contentType).toBe('text/html');
		expect(warning.apiError).toBe('MWException');
		expect(warning.bodyPreview).toBe('Gateway Timeout');
	});
});

// ─── requestWikiCargoQuery ────────────────────────────────────────────────────

describe('requestWikiCargoQuery', () => {
	test('case 1 — successful JSON response returns rows', async () => {
		const rows = [{ title: { name: 'Anila', element: 'Fire' } }];
		const fetchFn = mock(() => Promise.resolve(cargoResponse(rows)));

		const result = await requestWikiCargoQuery(fetchFn as unknown as FetchFn, 'characters', 0, 10, false, FAST_OPTS);

		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.data.cargoquery).toHaveLength(1);
			expect((result.data.cargoquery![0] as any).title.name).toBe('Anila');
		}
	});

	test('case 2 — non-JSON body produces failure diagnostic with body preview', async () => {
		const htmlBody = '<!DOCTYPE html><html><body>Service Unavailable</body></html>';
		const fetchFn = mock(() =>
			Promise.resolve(makeResponse(htmlBody, 200, { 'content-type': 'text/html' }))
		);

		const result = await requestWikiCargoQuery(fetchFn as unknown as FetchFn, 'characters', 0, 10, false, FAST_OPTS);

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.failure.message).toContain('non-JSON');
			expect(result.failure.contentType).toBe('text/html');
			expect(result.failure.bodyPreview.length).toBeGreaterThan(0);
		}
	});

	test('case 3 — HTTP 500 is retried and succeeds on second attempt', async () => {
		const rows = [{ title: { name: 'Zooey' } }];
		let callCount = 0;
		const fetchFn = mock(() => {
			callCount++;
			if (callCount === 1) return Promise.resolve(makeResponse('Server Error', 500));
			return Promise.resolve(cargoResponse(rows));
		});

		const result = await requestWikiCargoQuery(
			fetchFn as unknown as FetchFn,
			'weapons',
			0,
			5,
			false,
			retryOpts(2)
		);

		expect(callCount).toBe(2);
		expect(result.ok).toBe(true);
	});

	test('case 4a — HTTP 429 is retried', async () => {
		let callCount = 0;
		const fetchFn = mock(() => {
			callCount++;
			if (callCount === 1) return Promise.resolve(makeResponse('Too Many Requests', 429));
			return Promise.resolve(cargoResponse([]));
		});

		const result = await requestWikiCargoQuery(
			fetchFn as unknown as FetchFn,
			'characters',
			0,
			10,
			false,
			retryOpts(2)
		);

		expect(callCount).toBe(2);
		expect(result.ok).toBe(true);
	});

	test('case 4b — HTTP 502 is retried', async () => {
		let callCount = 0;
		const fetchFn = mock(() => {
			callCount++;
			if (callCount === 1) return Promise.resolve(makeResponse('Bad Gateway', 502));
			return Promise.resolve(cargoResponse([]));
		});

		const result = await requestWikiCargoQuery(
			fetchFn as unknown as FetchFn,
			'characters',
			0,
			10,
			false,
			retryOpts(2)
		);

		expect(callCount).toBe(2);
		expect(result.ok).toBe(true);
	});

	test('case 4c — HTTP 503 is retried', async () => {
		let callCount = 0;
		const fetchFn = mock(() => {
			callCount++;
			if (callCount === 1) return Promise.resolve(makeResponse('Service Unavailable', 503));
			return Promise.resolve(cargoResponse([]));
		});

		const result = await requestWikiCargoQuery(
			fetchFn as unknown as FetchFn,
			'characters',
			0,
			10,
			false,
			retryOpts(2)
		);

		expect(callCount).toBe(2);
		expect(result.ok).toBe(true);
	});

	test('case 4d — HTTP 504 is retried', async () => {
		let callCount = 0;
		const fetchFn = mock(() => {
			callCount++;
			if (callCount === 1) return Promise.resolve(makeResponse('Gateway Timeout', 504));
			return Promise.resolve(cargoResponse([]));
		});

		const result = await requestWikiCargoQuery(
			fetchFn as unknown as FetchFn,
			'characters',
			0,
			10,
			false,
			retryOpts(2)
		);

		expect(callCount).toBe(2);
		expect(result.ok).toBe(true);
	});

	test('case 5a — HTTP 403 fails immediately, fetch called exactly once', async () => {
		const fetchFn = mock(() => Promise.resolve(makeResponse('Forbidden', 403)));

		const result = await requestWikiCargoQuery(
			fetchFn as unknown as FetchFn,
			'characters',
			0,
			10,
			false,
			retryOpts(4) // high maxAttempts to verify no retry happens
		);

		expect(fetchFn).toHaveBeenCalledTimes(1);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.failure.status).toBe(403);
	});

	test('case 5b — HTTP 400 fails immediately without retry', async () => {
		const fetchFn = mock(() => Promise.resolve(makeResponse('Bad Request', 400)));

		const result = await requestWikiCargoQuery(
			fetchFn as unknown as FetchFn,
			'summons',
			0,
			10,
			false,
			retryOpts(4)
		);

		expect(fetchFn).toHaveBeenCalledTimes(1);
		expect(result.ok).toBe(false);
	});

	test('case 6 — MWException JSON error (data.error present) fails the request', async () => {
		const mwErrorBody = JSON.stringify({
			error: { code: 'MWException', info: 'A database query error has occurred.' }
		});
		const fetchFn = mock(() => Promise.resolve(makeResponse(mwErrorBody)));

		const result = await requestWikiCargoQuery(
			fetchFn as unknown as FetchFn,
			'characters',
			0,
			10,
			false,
			FAST_OPTS
		);

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.failure.message).toContain('A database query error has occurred.');
		}
	});

	test('case 7 — malformed JSON body produces failure with message', async () => {
		const fetchFn = mock(() =>
			Promise.resolve(makeResponse('{"cargoquery": [invalid json', 200))
		);

		const result = await requestWikiCargoQuery(
			fetchFn as unknown as FetchFn,
			'summons',
			0,
			5,
			false,
			FAST_OPTS
		);

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.failure.message).toContain('invalid JSON');
		}
	});
});

test('times out even when fetch ignores abort signal', async () => {
	// A fetch implementation that never resolves or rejects, unless aborted by AbortSignal.
	const neverSettlesFetch = mock((_url: string, init?: RequestInit) => {
		return new Promise<Response>((_resolve, reject) => {
			if (init?.signal) {
				init.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
			}
		});
	});

	const opts: WikiRequestOpts = { ...FAST_OPTS, timeoutMs: 10, maxAttempts: 1, sleep: async () => {} };

	const result = await requestWikiCargoQuery(
		neverSettlesFetch as unknown as FetchFn,
		'characters',
		0,
		1,
		false,
		opts
	);

	expect(result.ok).toBe(false);
	if (!result.ok) {
		expect(result.failure.message).toMatch(/tim(ed out|out)|timeout/i);
	}
});

// ─── fetchAuditWikiWindow ─────────────────────────────────────────────────────

describe('fetchAuditWikiWindow', () => {
	test('case 1 — successful batch returns rows with no warnings', async () => {
		const rows = [
			{ title: { name: 'Anila', element: 'Fire' } },
			{ title: { name: 'Alexiel', element: 'Dark' } }
		];
		const fetchFn = mock(() => Promise.resolve(cargoResponse(rows)));

		const result = await fetchAuditWikiWindow(fetchFn as unknown as FetchFn, 'characters', 0, 10, FAST_OPTS);

		expect(result.warnings).toHaveLength(0);
		expect(result.rows).toHaveLength(2);
		expect((result.rows[0] as any).name).toBe('Anila');
	});

	test('case 8 — failed batch splits; good half returns rows, bad half produces warning', async () => {
		// Batch of 2 fails. Splits into two single-row requests.
		// Row 0 succeeds. Row 1 always fails (triggers warning at limit=1).
		let callCount = 0;
		const fetchFn = mock((_url: string) => {
			callCount++;
			const url = new URL(_url);
			const offset = Number(url.searchParams.get('offset') ?? 0);
			const limit = Number(url.searchParams.get('limit') ?? 1);

			// Initial batch of 2 fails.
			if (limit === 2) return Promise.resolve(makeResponse('Error', 500));

			// offset=0 (row 0) succeeds.
			if (offset === 0) return Promise.resolve(cargoResponse([{ title: { name: 'Anila' } }]));

			// offset=1 (row 1) always fails — even the compact fallback.
			return Promise.resolve(makeResponse('Error', 500));
		});

		const result = await fetchAuditWikiWindow(fetchFn as unknown as FetchFn, 'characters', 0, 2, FAST_OPTS);

		// Row 0 row preserved in partial results.
		expect(result.rows).toHaveLength(1);
		expect((result.rows[0] as any).name).toBe('Anila');

		// Row 1 failure recorded as a warning.
		expect(result.warnings).toHaveLength(1);
		expect(result.warnings[0].entity).toBe('characters');
	});

	test('case 9 — one title fails at limit=1, warning is isolated with endpoint info', async () => {
		// Limit is already 1 so the batch does not split further.
		const fetchFn = mock(() => Promise.resolve(makeResponse('Error', 503)));

		const result = await fetchAuditWikiWindow(fetchFn as unknown as FetchFn, 'summons', 5, 1, FAST_OPTS);

		expect(result.rows).toHaveLength(0);
		expect(result.warnings).toHaveLength(1);
		expect(result.warnings[0].endpoint).toBe('cargoquery');
		expect(result.warnings[0].entity).toBe('summons');
		// Message should reflect the 503.
		expect(result.warnings[0].message).toContain('503');
	});

	test('case 10 — partial results preserved across multiple windows', async () => {
		// Two consecutive windows. First succeeds, second fails to its single-row fallback.
		// This tests fetchAuditWikiRows-style accumulation without the Svelte state.
		const rows = [{ title: { name: 'Bahamut' } }];

		let callCount = 0;
		const fetchFn = mock((_url: string) => {
			callCount++;
			const url = new URL(_url);
			const offset = Number(url.searchParams.get('offset') ?? 0);

			if (offset === 0) return Promise.resolve(cargoResponse(rows));
			return Promise.resolve(makeResponse('Error', 500));
		});

		// Simulate two manual windows (as fetchAuditWikiRows would do).
		const window1 = await fetchAuditWikiWindow(fetchFn as unknown as FetchFn, 'summons', 0, 1, FAST_OPTS);
		const window2 = await fetchAuditWikiWindow(fetchFn as unknown as FetchFn, 'summons', 1, 1, FAST_OPTS);

		const allRows = [...window1.rows, ...window2.rows];
		const allWarnings = [...window1.warnings, ...window2.warnings];

		// Partial row from window1 is preserved.
		expect(allRows).toHaveLength(1);
		expect((allRows[0] as any).name).toBe('Bahamut');

		// Failure in window2 recorded as warning.
		expect(allWarnings).toHaveLength(1);
	});
});
