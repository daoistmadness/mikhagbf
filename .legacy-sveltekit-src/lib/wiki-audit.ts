// wiki-audit.ts
// Registry Audit — tolerant MediaWiki fetch layer (extracted for testability)
// Tech Stack: SvelteKit / Bun / TypeScript

export type AuditEntity = 'characters' | 'weapons' | 'summons';
export type RegistryEntity = AuditEntity;

export type AuditWarning = {
	entity: AuditEntity;
	endpoint: string;
	titles: string[];
	message: string;
	status: number | null;
	contentType: string | null;
	apiError: string | null;
	bodyPreview: string;
};

export type WikiBatchResult<T> = {
	rows: T[];
	warnings: AuditWarning[];
};

export type CargoQueryResponse = {
	cargoquery?: unknown[];
	error?: { code?: string; info?: string };
};

export type WikiFailure = {
	status: number | null;
	contentType: string | null;
	apiError: string | null;
	bodyPreview: string;
	message: string;
};

export type WikiCargoQueryResult =
	| { ok: true; data: CargoQueryResponse }
	| { ok: false; failure: WikiFailure };

/**
 * Injectable options — all fields optional so callers only override what they need.
 * Tests pass `sleep: async () => {}` to skip backoff delays.
 */
export type WikiRequestOpts = {
	endpoint?: string;
	maxAttempts?: number;
	timeoutMs?: number;
	backoffMs?: number;
	retryableStatuses?: Set<number>;
	userAgent?: string;
	/** Overrides the cargo fields param for non-compact requests. */
	fields?: string;
	sleep?: (ms: number) => Promise<void>;
};

// ─── Production constants ────────────────────────────────────────────────────

export const WIKI_AUDIT_ENDPOINT = 'https://gbf.wiki/api.php';
export const WIKI_AUDIT_PROXY_ENDPOINT = '/api/wiki';
export const WIKI_AUDIT_BATCH_LIMIT = 100;
export const WIKI_AUDIT_MAX_ATTEMPTS = 4;
export const WIKI_AUDIT_TIMEOUT_MS = 20_000;
export const WIKI_AUDIT_BACKOFF_MS = 600;
export const WIKI_AUDIT_USER_AGENT =
	'mikhagbf-sync-tool/1.0 (+https://gbfroster.mikuy.my.id)';
export const WIKI_RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

export const WIKI_CARGO_CONFIG = {
	characters: {
		tables: 'characters',
		fields: 'id,_pageName=link,name,element,rarity,series,image',
		where: "rarity='SSR'"
	},
	weapons: {
		tables: 'weapons',
		fields: 'id,name,element,rarity,type,series,awakening,image',
		where: "rarity='SSR'"
	},
	summons: {
		tables: 'summons',
		fields: 'id,name,element,rarity,series,image',
		where: "rarity='SSR' OR rarity='SSR+'"
	}
} as const;

// ─── Pure helpers ────────────────────────────────────────────────────────────

export function looksLikeJson(text: string): boolean {
	const trimmed = text.trimStart();
	return trimmed.startsWith('{') || trimmed.startsWith('[');
}

export function parseJsonSafely(
	text: string
): { ok: true; value: unknown } | { ok: false; error: Error } {
	try {
		return { ok: true, value: JSON.parse(text) };
	} catch (error) {
		return {
			ok: false,
			error: error instanceof Error ? error : new Error('Failed to parse JSON response.')
		};
	}
}

export function previewResponseBody(body: string): string {
	const collapsed = body.replace(/\s+/g, ' ').trim();
	return collapsed.length > 240 ? `${collapsed.slice(0, 240)}\u2026` : collapsed;
}

export function createAuditWarning(
	entity: AuditEntity,
	endpoint: string,
	titles: string[],
	message: string,
	details: {
		status: number | null;
		contentType: string | null;
		apiError: string | null;
		bodyPreview: string;
	}
): AuditWarning {
	return {
		entity,
		endpoint,
		titles: titles.length > 0 ? titles : ['(unknown title)'],
		message,
		status: details.status,
		contentType: details.contentType,
		apiError: details.apiError,
		bodyPreview: details.bodyPreview
	};
}

export function wikiRowLabel(
	row: { name?: string; _pageName?: string; link?: string; id?: string } | undefined
): string {
	return (
		row?.name?.trim() ||
		row?._pageName?.trim() ||
		row?.link?.trim() ||
		row?.id?.trim() ||
		'unknown title'
	);
}

export function getCargoTitle<T>(row: { title?: T } | T): T {
	if (row && typeof row === 'object' && 'title' in row && (row as { title?: T }).title) {
		return (row as { title: T }).title;
	}
	return row as T;
}

/** Returns the default cargo fields string for a given entity and compact flag. */
export function defaultAuditFields(type: RegistryEntity, compact = false): string {
	if (compact) {
		return type === 'characters' ? 'id,_pageName=link,name,series' : 'id,name';
	}
	return WIKI_CARGO_CONFIG[type].fields;
}

// ─── Fetch layer ─────────────────────────────────────────────────────────────

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

function createWikiHeaders(userAgent: string): Record<string, string> {
	return {
		Accept: 'application/json, text/plain, */*',
		'Api-User-Agent': userAgent
	};
}

function resolveWikiEndpoint(endpoint: string) {
	if (/^https?:\/\//i.test(endpoint)) {
		return new URL(endpoint);
	}

	const baseUrl = typeof globalThis.location?.origin === 'string' ? globalThis.location.origin : 'http://127.0.0.1';
	return new URL(endpoint, baseUrl);
}

/**
 * Tolerant single-window MediaWiki cargoquery fetch.
 *
 * - Reads response as text, not `response.json()`, to catch non-JSON bodies.
 * - Retries on `retryableStatuses` (default: 429/500/502/503/504) with exponential backoff.
 * - Returns `{ ok: false, failure }` instead of throwing on all error paths.
 */
export async function requestWikiCargoQuery(
	fetchFn: FetchFn,
	type: RegistryEntity,
	offset: number,
	limit: number,
	compact = false,
	opts: WikiRequestOpts = {}
): Promise<WikiCargoQueryResult> {
	const endpoint = opts.endpoint ?? WIKI_AUDIT_ENDPOINT;
	const maxAttempts = opts.maxAttempts ?? WIKI_AUDIT_MAX_ATTEMPTS;
	const timeoutMs = opts.timeoutMs ?? WIKI_AUDIT_TIMEOUT_MS;
	const backoffMs = opts.backoffMs ?? WIKI_AUDIT_BACKOFF_MS;
	const retryableStatuses = opts.retryableStatuses ?? WIKI_RETRYABLE_STATUSES;
	const userAgent = opts.userAgent ?? WIKI_AUDIT_USER_AGENT;
	const sleepFn =
		opts.sleep ??
		((ms: number) => new Promise<void>((resolve) => globalThis.setTimeout(resolve, ms)));

	const fields = compact ? defaultAuditFields(type, true) : (opts.fields ?? defaultAuditFields(type, false));

	const url = resolveWikiEndpoint(endpoint);
	url.searchParams.set('action', 'cargoquery');
	url.searchParams.set('format', 'json');
	url.searchParams.set('origin', '*');
	url.searchParams.set('limit', String(limit));
	url.searchParams.set('offset', String(offset));
	url.searchParams.set('tables', WIKI_CARGO_CONFIG[type].tables);
	url.searchParams.set('fields', fields);
	url.searchParams.set('where', WIKI_CARGO_CONFIG[type].where);

	let lastFailure: WikiFailure | null = null;

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		const controller = new AbortController();
		let timeoutId: ReturnType<typeof globalThis.setTimeout> | null = null;

		try {
			// Create a timeout promise that rejects if the timer elapses. We also
			// abort the controller to signal cooperative fetch implementations.
			const timeoutPromise = new Promise<Response>((_res, rej) => {
				timeoutId = globalThis.setTimeout(() => {
					controller.abort();
					rej(new Error(`Wiki request timeout after ${timeoutMs}ms`));
				}, timeoutMs);
			});

			const fetchPromise = fetchFn(url.toString(), {
				headers: createWikiHeaders(userAgent),
				signal: controller.signal,
				cache: 'no-store'
			});

			// Race the actual fetch against the timeout promise so that even non-
			// cooperative/mocked fetch implementations cannot hang the test runner.
			const response = (await Promise.race([fetchPromise, timeoutPromise])) as Response;

			const contentType = response.headers.get('content-type');
			const apiError = response.headers.get('MediaWiki-API-Error');
			const bodyText = await response.text();
			const bodyPreview = previewResponseBody(bodyText);

			if (!response.ok) {
				lastFailure = {
					status: response.status,
					contentType,
					apiError,
					bodyPreview,
					message: `Wiki API returned error ${response.status}.`
				};

				if (!retryableStatuses.has(response.status) || attempt === maxAttempts) {
					return { ok: false, failure: lastFailure };
				}

				await sleepFn(backoffMs * 2 ** (attempt - 1));
				continue;
			}

			if (!contentType?.includes('json') && !looksLikeJson(bodyText)) {
				return {
					ok: false,
					failure: {
						status: response.status,
						contentType,
						apiError,
						bodyPreview,
						message: 'Wiki API returned a non-JSON response.'
					}
				};
			}

			const parsed = parseJsonSafely(bodyText);
			if (!parsed.ok) {
				return {
					ok: false,
					failure: {
						status: response.status,
						contentType,
						apiError,
						bodyPreview,
						message: `Wiki API returned invalid JSON: ${parsed.error.message}`
					}
				};
			}

			const data = parsed.value as CargoQueryResponse;
			if (data.error) {
				return {
					ok: false,
					failure: {
						status: response.status,
						contentType,
						apiError,
						bodyPreview,
						message: `Wiki API Error: ${data.error.info ?? JSON.stringify(data.error)}`
					}
				};
			}

			return { ok: true, data };
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Unknown wiki request failure.';
			const isTimeout = controller.signal.aborted || message.toLowerCase().includes('aborted');

			lastFailure = {
				status: null,
				contentType: null,
				apiError: null,
				bodyPreview: '',
				message: isTimeout ? `Wiki request timed out after ${timeoutMs}ms.` : message
			};

			if (!isTimeout || attempt === maxAttempts) {
				return { ok: false, failure: lastFailure };
			}

			await sleepFn(backoffMs * 2 ** (attempt - 1));
		} finally {
			globalThis.clearTimeout(timeoutId);
		}
	}

	return {
		ok: false,
		failure: lastFailure ?? {
			status: null,
			contentType: null,
			apiError: null,
			bodyPreview: '',
			message: 'Wiki request failed without a response.'
		}
	};
}

/**
 * Fetches one paginated window from the wiki.
 *
 * On failure, recursively splits into halves down to limit=1.
 * At limit=1, isolates the bad row into a warning and preserves all other results.
 */
export async function fetchAuditWikiWindow<T>(
	fetchFn: FetchFn,
	type: RegistryEntity,
	offset: number,
	limit: number,
	opts: WikiRequestOpts = {}
): Promise<WikiBatchResult<T>> {
	const response = await requestWikiCargoQuery(fetchFn, type, offset, limit, false, opts);

	if (response.ok) {
		const pageRows = (response.data.cargoquery ?? []).map((row) => getCargoTitle<T>(row as { title?: T } | T));
		return { rows: pageRows, warnings: [] };
	}

	if (limit === 1) {
		// Try a compact query to recover the title for the warning.
		const compactResponse = await requestWikiCargoQuery(fetchFn, type, offset, 1, true, opts);
		const titles = compactResponse.ok
			? (compactResponse.data.cargoquery ?? []).map((row) =>
					wikiRowLabel(getCargoTitle<{ name?: string; _pageName?: string; link?: string; id?: string }>(row as { title?: { name?: string; _pageName?: string; link?: string; id?: string } } | { name?: string; _pageName?: string; link?: string; id?: string }))
				)
			: [`offset ${offset} limit ${limit}`];

		return {
			rows: [],
			warnings: [
				createAuditWarning(type, 'cargoquery', titles, response.failure.message, response.failure)
			]
		};
	}

	const leftLimit = Math.max(1, Math.floor(limit / 2));
	const rightLimit = limit - leftLimit;

	const left = await fetchAuditWikiWindow<T>(fetchFn, type, offset, leftLimit, opts);
	const right =
		rightLimit > 0
			? await fetchAuditWikiWindow<T>(fetchFn, type, offset + leftLimit, rightLimit, opts)
			: ({ rows: [], warnings: [] } as WikiBatchResult<T>);

	return {
		rows: [...left.rows, ...right.rows],
		warnings: [...left.warnings, ...right.warnings]
	};
}
