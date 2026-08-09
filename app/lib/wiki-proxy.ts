import { WIKI_CARGO_CONFIG, WIKI_CARGO_FALLBACK_CONFIG, WIKI_ENDPOINT, WIKI_MAX_OFFSET, WIKI_MAX_PAGE_LIMIT, WIKI_USER_AGENT } from './wiki-sync';

export function isWikiAdmin(adminUserId: unknown, userId: unknown): boolean {
  return typeof adminUserId === 'string' && adminUserId.length > 0 && userId === adminUserId;
}

const commonKeys = new Set(['action', 'format', 'origin']);

function hasOnlyKeys(url: URL, allowed: Set<string>) {
  for (const key of url.searchParams.keys()) if (!allowed.has(key)) return false;
  for (const key of new Set(url.searchParams.keys())) if (url.searchParams.getAll(key).length !== 1) return false;
  return true;
}

function positiveInteger(value: string | null, max: number) {
  if (!value || !/^\d+$/.test(value)) return false;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= max;
}

export type WikiProxyValidation =
  | { ok: true; upstream: URL }
  | { ok: false; message: string };

export type WikiProxyFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export async function forwardWikiProxy(upstream: URL, fetchFn: WikiProxyFetch = globalThis.fetch): Promise<Response> {
  const response = await fetchFn(upstream, {
    headers: {
      Accept: 'application/json, text/plain, */*',
      'Api-User-Agent': WIKI_USER_AGENT
    },
    cf: { cacheTtl: 0 }
  } as RequestInit);
  const headers = new Headers();
  const contentType = response.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const apiError = response.headers.get('MediaWiki-API-Error');
  if (apiError) headers.set('MediaWiki-API-Error', apiError);
  headers.set('cache-control', 'no-store');
  return new Response(await response.text(), { status: response.status, headers });
}

export function validateWikiProxyQuery(requestUrl: URL): WikiProxyValidation {
  const action = requestUrl.searchParams.get('action');
  if (!action) return { ok: false, message: 'Missing wiki API action.' };
  if (requestUrl.searchParams.get('format') && requestUrl.searchParams.get('format') !== 'json') return { ok: false, message: 'Only JSON wiki responses are supported.' };

  const upstream = new URL(WIKI_ENDPOINT);
  upstream.searchParams.set('action', action);
  upstream.searchParams.set('format', 'json');
  upstream.searchParams.set('origin', '*');

  if (action === 'cargoquery') {
    const allowed = new Set([...commonKeys, 'tables', 'fields', 'where', 'limit', 'offset']);
    if (!hasOnlyKeys(requestUrl, allowed)) return { ok: false, message: 'Unsupported Cargo query parameter.' };
    const config = [...Object.values(WIKI_CARGO_CONFIG), ...Object.values(WIKI_CARGO_FALLBACK_CONFIG)].find((candidate) => candidate.tables === requestUrl.searchParams.get('tables') && candidate.fields === requestUrl.searchParams.get('fields') && candidate.where === requestUrl.searchParams.get('where'));
    if (!config) return { ok: false, message: 'Unsupported Cargo table, field list, or filter.' };
    const limit = requestUrl.searchParams.get('limit') ?? '100';
    const offset = requestUrl.searchParams.get('offset') ?? '0';
    if (!positiveInteger(limit, WIKI_MAX_PAGE_LIMIT) || Number(limit) < 1) return { ok: false, message: `Cargo limit must be between 1 and ${WIKI_MAX_PAGE_LIMIT}.` };
    if (!positiveInteger(offset, WIKI_MAX_OFFSET)) return { ok: false, message: `Cargo offset must be between 0 and ${WIKI_MAX_OFFSET}.` };
    upstream.searchParams.set('tables', config.tables);
    upstream.searchParams.set('fields', config.fields);
    upstream.searchParams.set('where', config.where);
    upstream.searchParams.set('limit', limit);
    upstream.searchParams.set('offset', offset);
    return { ok: true, upstream };
  }

  if (action === 'query') {
    const allowed = new Set([...commonKeys, 'prop', 'iiprop', 'titles']);
    if (!hasOnlyKeys(requestUrl, allowed)) return { ok: false, message: 'Unsupported image query parameter.' };
    if (requestUrl.searchParams.get('prop') !== 'imageinfo' || requestUrl.searchParams.get('iiprop') !== 'url') return { ok: false, message: 'Only image URL lookups are supported.' };
    const titles = requestUrl.searchParams.get('titles')?.split('|') ?? [];
    if (titles.length < 1 || titles.length > 50 || titles.some((title) => !/^File:.{1,200}$/i.test(title) || title.includes('\0'))) return { ok: false, message: 'Image lookup must contain 1–50 bounded File titles.' };
    upstream.searchParams.set('prop', 'imageinfo');
    upstream.searchParams.set('iiprop', 'url');
    upstream.searchParams.set('titles', titles.join('|'));
    return { ok: true, upstream };
  }

  if (action === 'parse') {
    const allowed = new Set([...commonKeys, 'prop', 'redirects', 'page']);
    if (!hasOnlyKeys(requestUrl, allowed)) return { ok: false, message: 'Unsupported page parse parameter.' };
    const page = requestUrl.searchParams.get('page')?.trim() ?? '';
    if (requestUrl.searchParams.get('prop') !== 'text' || requestUrl.searchParams.get('redirects') !== '1' || page.length < 1 || page.length > 200) return { ok: false, message: 'Only bounded character page HTML parsing is supported.' };
    upstream.searchParams.set('prop', 'text');
    upstream.searchParams.set('redirects', '1');
    upstream.searchParams.set('page', page);
    return { ok: true, upstream };
  }

  return { ok: false, message: 'Unsupported wiki API action.' };
}
