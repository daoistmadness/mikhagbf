import { logStructuredEvent } from './observability';

export type WikiRegistryType = 'characters' | 'weapons' | 'summons';

export const WIKI_ENDPOINT = 'https://gbf.wiki/api.php';
export const WIKI_PROXY_ENDPOINT = '/api/wiki';
export const WIKI_USER_AGENT = 'mikhagbf-sync-tool/1.0 (+https://gbfroster.mikuy.my.id)';
export const WIKI_PAGE_LIMIT = 500;
export const WIKI_MAX_PAGE_LIMIT = 500;
export const WIKI_MAX_OFFSET = 100_000;
export const WIKI_MAX_ATTEMPTS = 4;
export const WIKI_TIMEOUT_MS = 20_000;
export const WIKI_BACKOFF_MS = 600;
export const WIKI_INTER_PAGE_DELAY_MS = 1000;
export const WIKI_IMAGE_BATCH_SIZE = 50;
export const WIKI_IMAGE_CONCURRENCY = 2;
export const WIKI_IMAGE_INTER_BATCH_DELAY_MS = 250;
export const WIKI_IMAGE_MAX_FAILURES = 5;
export const WIKI_IMAGE_FRESHNESS_MS = 180 * 24 * 60 * 60 * 1000;
export const WIKI_IMPORT_BATCH_SIZE = 250;

export const WIKI_RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

export const WIKI_CARGO_CONFIG = {
  characters: {
    tables: 'characters',
    fields: 'id,name,element,rarity,series,_pageName=link',
    where: "rarity='SSR'"
  },
  weapons: {
    tables: 'weapons',
    fields: 'id,name,element,rarity,type,series,awakening',
    where: "rarity='SSR'"
  },
  summons: {
    tables: 'summons',
    fields: 'id,name,element,rarity,series',
    where: "rarity='SSR' OR rarity='SSR+'"
  }
} as const;

export const WIKI_CARGO_FALLBACK_CONFIG = {
  characters: {
    tables: 'characters',
    fields: 'id,name,element,rarity,series',
    where: "rarity='SSR'"
  },
  weapons: {
    tables: 'weapons',
    fields: 'id,name,element,type,series',
    where: "rarity='SSR'"
  },
  summons: {
    tables: 'summons',
    fields: 'id,name,element,series',
    where: "rarity='SSR' OR rarity='SSR+'"
  }
} as const;

export type CargoRow = { title?: Record<string, unknown> } & Record<string, unknown>;

export type WikiFailure = {
  status: number | null;
  contentType: string | null;
  apiError: string | null;
  bodyPreview: string;
  message: string;
};

export type WikiRequestOptions = {
  maxAttempts?: number;
  timeoutMs?: number;
  backoffMs?: number;
  retryableStatuses?: Set<number>;
  sleep?: (ms: number) => Promise<void>;
};

export type WikiFetchOptions = WikiRequestOptions & {
  directEndpoint?: string;
  proxyEndpoint?: string;
  fetchFn?: FetchFn;
  interPageDelayMs?: number;
  imageBatchDelayMs?: number;
  cargoFields?: string;
};

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export type CargoProgress = {
  offset: number;
  rows: number;
};

export function chunkWikiImportRows<T>(rows: T[], size = WIKI_IMPORT_BATCH_SIZE) {
  if (!Number.isInteger(size) || size <= 0) throw new Error(`Invalid import batch size: ${size}`);
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) chunks.push(rows.slice(index, index + size));
  return chunks;
}

export type WikiImageProgress = {
  reused: number;
  synced: number;
  preserved: number;
  missing: number;
  failed: number;
  total: number;
};

export type ExistingImageRow = {
  name?: string | null;
  imageFile?: string | null;
  imageUrl?: string | null;
  imageSyncedAt?: number | null;
  image_file?: string | null;
  image_url?: string | null;
  image_synced_at?: number | null;
};

export class WikiSyncError extends Error {
  constructor(message: string, public readonly failure?: WikiFailure) {
    super(message);
    this.name = 'WikiSyncError';
  }
}

export function looksLikeJson(text: string) {
  const trimmed = text.trimStart();
  return trimmed.startsWith('{') || trimmed.startsWith('[');
}

export function previewResponseBody(body: string) {
  const collapsed = body.replace(/\s+/g, ' ').trim();
  return collapsed.length > 240 ? `${collapsed.slice(0, 240)}…` : collapsed;
}

export function parseJsonSafely(text: string): { ok: true; value: unknown } | { ok: false; error: Error } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : new Error('Invalid JSON.') };
  }
}

function defaultSleep(ms: number) {
  return new Promise<void>((resolve) => globalThis.setTimeout(resolve, ms));
}

function resolveUrl(endpoint: string) {
  if (/^https?:\/\//i.test(endpoint)) return new URL(endpoint);
  const origin = typeof globalThis.location?.origin === 'string' ? globalThis.location.origin : 'http://localhost';
  return new URL(endpoint, origin);
}

function queryUrl(endpoint: string, params: URLSearchParams) {
  const url = resolveUrl(endpoint);
  url.search = params.toString();
  return /^https?:\/\//i.test(endpoint) || typeof globalThis.location?.origin === 'string' ? url.toString() : `${url.pathname}${url.search}`;
}

function requestHeaders() {
  return {
    Accept: 'application/json, text/plain, */*',
    'Api-User-Agent': WIKI_USER_AGENT
  };
}

function failureMessage(failure: WikiFailure) {
  const status = failure.status === null ? '' : ` (HTTP ${failure.status})`;
  if (failure.status === 403 || failure.contentType?.toLowerCase().includes('text/html') || /<\s*\/?(?:!doctype|html|head|body)\b/i.test(failure.bodyPreview)) {
    return `${failure.message}${status}. Open the GBF Wiki Cargo query in a browser, then use Manual JSON Fallback.`;
  }
  const body = failure.bodyPreview ? ` Response: ${failure.bodyPreview}` : '';
  return `${failure.message}${status}.${body}`;
}

export async function requestWikiJson(
  fetchFn: FetchFn,
  url: string,
  options: WikiRequestOptions = {}
): Promise<{ ok: true; data: Record<string, unknown>; source: string } | { ok: false; failure: WikiFailure; source: string }> {
  const maxAttempts = options.maxAttempts ?? WIKI_MAX_ATTEMPTS;
  const timeoutMs = options.timeoutMs ?? WIKI_TIMEOUT_MS;
  const backoffMs = options.backoffMs ?? WIKI_BACKOFF_MS;
  const retryableStatuses = options.retryableStatuses ?? WIKI_RETRYABLE_STATUSES;
  const sleep = options.sleep ?? defaultSleep;
  let lastFailure: WikiFailure | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    let timeoutId: ReturnType<typeof globalThis.setTimeout> | null = null;

    try {
      const timeoutPromise = new Promise<Response>((_resolve, reject) => {
        timeoutId = globalThis.setTimeout(() => {
          controller.abort();
          reject(new Error(`Wiki request timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      });
      const response = await Promise.race([
        fetchFn(url, { headers: requestHeaders(), signal: controller.signal, cache: 'no-store' }),
        timeoutPromise
      ]);
      const contentType = response.headers.get('content-type');
      const apiError = response.headers.get('MediaWiki-API-Error');
      const body = await response.text();
      const bodyPreview = previewResponseBody(body);

      if (!response.ok) {
        lastFailure = {
          status: response.status,
          contentType,
          apiError,
          bodyPreview,
          message: response.status === 403 ? 'GBF Wiki rejected the request or presented a security challenge' : 'GBF Wiki returned an HTTP error'
        };
        if (!retryableStatuses.has(response.status) || attempt === maxAttempts) return { ok: false, failure: lastFailure, source: url };
        await sleep(backoffMs * 2 ** (attempt - 1));
        continue;
      }

      if (!contentType?.includes('json') && !looksLikeJson(body)) {
        return {
          ok: false,
          source: url,
          failure: { status: response.status, contentType, apiError, bodyPreview, message: 'GBF Wiki returned a non-JSON response' }
        };
      }

      const parsed = parseJsonSafely(body);
      if (!parsed.ok || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
        return {
          ok: false,
          source: url,
          failure: { status: response.status, contentType, apiError, bodyPreview, message: parsed.ok ? 'GBF Wiki returned an invalid JSON object' : `GBF Wiki returned invalid JSON: ${parsed.error.message}` }
        };
      }

      const data = parsed.value as Record<string, unknown>;
      if (data.error && typeof data.error === 'object') {
        const error = data.error as Record<string, unknown>;
        return {
          ok: false,
          source: url,
          failure: { status: response.status, contentType, apiError, bodyPreview, message: `MediaWiki API error: ${String(error.info ?? error.code ?? 'unknown error')}` }
        };
      }

      return { ok: true, data, source: url };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown wiki request failure';
      const timedOut = controller.signal.aborted || message.toLowerCase().includes('timed out');
      lastFailure = { status: null, contentType: null, apiError: null, bodyPreview: '', message: timedOut ? `GBF Wiki request timed out after ${timeoutMs}ms` : `GBF Wiki request failed: ${message}` };
      if (attempt === maxAttempts) return { ok: false, failure: lastFailure, source: url };
      await sleep(backoffMs * 2 ** (attempt - 1));
    } finally {
      if (timeoutId) globalThis.clearTimeout(timeoutId);
    }
  }

  return { ok: false, source: url, failure: lastFailure ?? { status: null, contentType: null, apiError: null, bodyPreview: '', message: 'GBF Wiki request failed' } };
}

function shouldFallbackToProxy(failure: WikiFailure) {
  return failure.status === null || failure.status === 403 || failure.contentType?.includes('text/html');
}

async function requestWithFallback(fetchFn: FetchFn, params: URLSearchParams, options: WikiFetchOptions) {
  const endpoints = [options.directEndpoint ?? WIKI_ENDPOINT, options.proxyEndpoint ?? WIKI_PROXY_ENDPOINT]
    .filter((endpoint, index, all) => Boolean(endpoint) && all.indexOf(endpoint) === index);
  let last: { failure: WikiFailure; source: string } | null = null;

  for (const endpoint of endpoints) {
    const result = await requestWikiJson(fetchFn, queryUrl(endpoint, params), options);
    if (result.ok) return result;
    last = result;
    if (!shouldFallbackToProxy(result.failure)) break;
  }

  throw new WikiSyncError(last ? failureMessage(last.failure) : 'GBF Wiki request failed.', last?.failure);
}

export function buildCargoQueryParams(type: WikiRegistryType, offset: number, limit: number, fields?: string) {
  const config = WIKI_CARGO_CONFIG[type];
  const params = new URLSearchParams({
    action: 'cargoquery',
    format: 'json',
    origin: '*',
    tables: config.tables,
    fields: fields ?? config.fields,
    where: config.where,
    limit: String(limit),
    offset: String(offset)
  });
  return params;
}

function isCargoImageFieldFailure(error: unknown) {
  if (!(error instanceof WikiSyncError)) return false;
  const failure = error.failure;
  return failure?.apiError === 'internal_api_error_MediaWiki\\Exception\\MWException' || failure?.bodyPreview.includes('internal_api_error_MediaWiki\\\\Exception\\\\MWException') === true;
}

export async function fetchCargoWindow(
  type: WikiRegistryType,
  offset: number,
  limit = WIKI_PAGE_LIMIT,
  options: WikiFetchOptions = {}
) {
  if (!Number.isInteger(offset) || offset < 0 || offset > WIKI_MAX_OFFSET) throw new WikiSyncError('Invalid Cargo offset.');
  if (!Number.isInteger(limit) || limit < 1 || limit > WIKI_MAX_PAGE_LIMIT) throw new WikiSyncError('Invalid Cargo page size.');
  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  const result = await requestWithFallback(fetchFn, buildCargoQueryParams(type, offset, limit, options.cargoFields), options);
  const rows = result.data.cargoquery;
  if (!Array.isArray(rows)) throw new WikiSyncError('GBF Wiki response did not contain a cargoquery array.');
  return { rows: rows as CargoRow[], source: result.source };
}

export async function fetchAllCargoRows(
  type: WikiRegistryType,
  options: WikiFetchOptions & { limit?: number; maxRows?: number; onProgress?: (progress: CargoProgress) => void } = {}
) {
  const limit = options.limit ?? WIKI_PAGE_LIMIT;
  const maxRows = options.maxRows ?? 10_000;
  const rows: CargoRow[] = [];
  const fullPages = new Set<string>();
  let offset = 0;
  let cargoFields = options.cargoFields;
  let cargoFallbackUsed = false;
  const fallbackConfig = WIKI_CARGO_FALLBACK_CONFIG[type];

  while (true) {
    const pageSize = Math.min(limit, maxRows - offset + 1);
    let page;
    try {
      page = await fetchCargoWindow(type, offset, pageSize, { ...options, cargoFields });
    } catch (error) {
      if (!fallbackConfig || cargoFallbackUsed || cargoFields !== undefined || !isCargoImageFieldFailure(error)) throw error;
      cargoFallbackUsed = true;
      cargoFields = fallbackConfig.fields;
      rows.length = 0;
      fullPages.clear();
      offset = 0;
      // TODO: wire these structured wiki fallback events into Axiom once an external observability backend lands.
      logStructuredEvent('wiki.cargo.query_fallback', { type, tier: 'minimal-cargo', reason: 'MediaWiki MWException' });
      continue;
    }
    if (page.rows.length > pageSize || rows.length + page.rows.length > maxRows) {
      throw new WikiSyncError('GBF Wiki pagination exceeded the configured safety limit.');
    }
    if (page.rows.length === pageSize) {
      const signature = JSON.stringify(page.rows);
      if (fullPages.has(signature)) throw new WikiSyncError('GBF Wiki pagination returned a repeated full page.');
      fullPages.add(signature);
    }
    rows.push(...page.rows);
    options.onProgress?.({ offset, rows: rows.length });
    if (page.rows.length < pageSize) break;
    offset += pageSize;
    if (offset > WIKI_MAX_OFFSET) throw new WikiSyncError('GBF Wiki pagination exceeded the configured safety limit.');
    if ((options.interPageDelayMs ?? WIKI_INTER_PAGE_DELAY_MS) > 0) await (options.sleep ?? defaultSleep)(options.interPageDelayMs ?? WIKI_INTER_PAGE_DELAY_MS);
  }

  return rows;
}

export async function fetchMediaWikiQuery(
  params: URLSearchParams,
  options: WikiFetchOptions = {}
) {
  const query = new URLSearchParams(params);
  query.set('format', 'json');
  query.set('origin', '*');
  const fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  return requestWithFallback(fetchFn, query, options);
}

function normalizeName(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

export function cargoTitle(row: CargoRow | Record<string, unknown>) {
  return row.title && typeof row.title === 'object' ? row.title as Record<string, unknown> : row;
}

export function canonicalCargoName(type: WikiRegistryType, row: CargoRow | Record<string, unknown>) {
  const title = cargoTitle(row);
  const baseName = normalizeName(title.name ?? title.Page ?? title._pageName ?? title.link);
  if (type !== 'characters') return baseName;
  const style = normalizeName(title['style name'] ?? title.style_name);
  const series = normalizeName(title.series).toLowerCase();
  const display = style || ({ grand: 'Grand', summer: 'Summer', yukata: 'Yukata', eternal: 'Eternal', evoker: 'Evoker' } as Record<string, string>)[series];
  return baseName && display && !baseName.includes(`(${display})`) ? `${baseName} (${display})` : baseName;
}

export function transformCargoToImportPayload(type: WikiRegistryType, cargoRows: unknown[]) {
  const seen = new Set<string>();
  const rows: CargoRow[] = [];

  for (const value of cargoRows) {
    if (!value || typeof value !== 'object') continue;
    const raw = value as CargoRow;
    const title = cargoTitle(raw);
    const name = canonicalCargoName(type, raw);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const output: CargoRow = { ...raw, title: { ...title } };
    const titleDetails = output.title?.wiki_details;
    if (titleDetails !== undefined && output.wiki_details === undefined) output.wiki_details = titleDetails;
    rows.push(output);
  }

  return { rows };
}

export function validateWikiImageUrl(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'gbf.wiki' && !url.username && !url.password && (url.pathname.startsWith('/Special:Redirect/file/') || url.pathname.startsWith('/images/'));
  } catch {
    return false;
  }
}

export function buildWikiImageRedirectUrl(fileName: string) {
  const normalized = fileName.trim().replaceAll(' ', '_');
  return `https://gbf.wiki/Special:Redirect/file/${encodeURIComponent(normalized)}`;
}

function rowImageFile(row: ExistingImageRow) {
  return row.imageFile ?? row.image_file ?? null;
}

function rowImageUrl(row: ExistingImageRow) {
  return row.imageUrl ?? row.image_url ?? null;
}

function rowImageSyncedAt(row: ExistingImageRow) {
  return row.imageSyncedAt ?? row.image_synced_at ?? null;
}

function imageCandidate(type: WikiRegistryType, row: CargoRow) {
  const title = cargoTitle(row);
  const cargoImage = normalizeName(title.image);
  if (cargoImage) return { fileName: cargoImage, tier: 'cargo-image-field' as const };
  if (type !== 'characters') return null;
  const pageTitle = (normalizeName(title.link ?? title._pageName ?? title.Page) || canonicalCargoName(type, row)).replaceAll('_', ' ');
  return pageTitle ? { fileName: `${pageTitle}.png`, tier: 'filename-guess' as const } : null;
}

function clearImageFields(row: CargoRow) {
  const copy = { ...row };
  delete copy.image_file;
  delete copy.image_url;
  delete copy.image_synced_at;
  return copy;
}

async function resolveImageBatch(
  batch: Array<{ index: number; fileName: string; tier: 'cargo-image-field' | 'filename-guess' }>,
  rows: CargoRow[],
  options: WikiFetchOptions
) {
  const titles = batch.map(({ fileName }) => `File:${fileName}`).join('|');
  const params = new URLSearchParams({ action: 'query', prop: 'imageinfo', iiprop: 'url', titles });
  const result = await fetchMediaWikiQuery(params, options);
  const pages = result.data.query && typeof result.data.query === 'object' ? (result.data.query as Record<string, unknown>).pages : null;
  if (!pages || typeof pages !== 'object') throw new WikiSyncError('GBF Wiki image response did not contain pages.');
  const byName = new Map<string, Record<string, unknown>>();
  for (const page of Object.values(pages)) {
    if (!page || typeof page !== 'object') continue;
    const value = page as Record<string, unknown>;
    const title = normalizeName(value.title).replace(/^File:/i, '');
    if (title) byName.set(title.toLowerCase(), value);
  }

  return batch.map(({ index, fileName, tier }) => {
    const page = byName.get(fileName.toLowerCase());
    const rawImageUrl = page?.imageinfo && Array.isArray(page.imageinfo) && page.imageinfo[0] && typeof page.imageinfo[0] === 'object' ? (page.imageinfo[0] as Record<string, unknown>).url : null;
    if (!page || page.missing !== undefined || !validateWikiImageUrl(rawImageUrl)) return { index, row: clearImageFields(rows[index]), status: 'preserved' as const, tier };
    const normalizedFileName = normalizeName(page.title).replace(/^File:/i, '') || fileName;
    return {
      index,
      row: { ...rows[index], image_file: normalizedFileName, image_url: buildWikiImageRedirectUrl(normalizedFileName), image_synced_at: Date.now() },
      status: 'synced' as const,
      tier
    };
  });
}

export async function resolveImagesForImport(
  type: WikiRegistryType,
  inputRows: CargoRow[],
  existingRows: ExistingImageRow[],
  options: WikiFetchOptions & { now?: number; onProgress?: (progress: WikiImageProgress) => void } = {}
) {
  const now = options.now ?? Date.now();
  const rows = inputRows.map((row) => ({ ...row }));
  const finalRows = new Array<CargoRow>(rows.length);
  const byName = new Map(existingRows.map((row) => [normalizeName(row.name).toLowerCase(), row]));
  const progress: WikiImageProgress = { reused: 0, synced: 0, preserved: 0, missing: 0, failed: 0, total: rows.length };
  const lookupQueue: Array<{ index: number; fileName: string; tier: 'cargo-image-field' | 'filename-guess' }> = [];

  for (const [index, row] of rows.entries()) {
    const name = canonicalCargoName(type, row).toLowerCase();
    const candidate = imageCandidate(type, row);
    const existing = byName.get(name);
    const fresh = Boolean(existing && candidate && rowImageFile(existing) === candidate.fileName && rowImageUrl(existing) && validateWikiImageUrl(rowImageUrl(existing)) && rowImageSyncedAt(existing) && now - Number(rowImageSyncedAt(existing)) < WIKI_IMAGE_FRESHNESS_MS);
    if (fresh) {
      finalRows[index] = clearImageFields(row);
      progress.reused += 1;
    } else if (!candidate) {
      finalRows[index] = clearImageFields(row);
      progress.missing += 1;
    } else {
      lookupQueue.push({ index, fileName: candidate.fileName, tier: candidate.tier });
    }
    if (index === 0 || (index + 1) % 25 === 0 || index === rows.length - 1) options.onProgress?.({ ...progress });
  }

  const batches: Array<Array<{ index: number; fileName: string; tier: 'cargo-image-field' | 'filename-guess' }>> = [];
  for (let i = 0; i < lookupQueue.length; i += WIKI_IMAGE_BATCH_SIZE) batches.push(lookupQueue.slice(i, i + WIKI_IMAGE_BATCH_SIZE));
  let nextBatch = 0;
  let consecutiveFailures = 0;
  const worker = async () => {
    while (true) {
      const batchIndex = nextBatch++;
      if (batchIndex >= batches.length) return;
      const batch = batches[batchIndex];
      if (batchIndex >= WIKI_IMAGE_CONCURRENCY && (options.imageBatchDelayMs ?? WIKI_IMAGE_INTER_BATCH_DELAY_MS) > 0) {
        await (options.sleep ?? defaultSleep)(options.imageBatchDelayMs ?? WIKI_IMAGE_INTER_BATCH_DELAY_MS);
      }
      if (consecutiveFailures >= WIKI_IMAGE_MAX_FAILURES) {
        for (const item of batch) {
          finalRows[item.index] = clearImageFields(rows[item.index]);
          progress.failed += 1;
        }
        options.onProgress?.({ ...progress });
        continue;
      }
      try {
        const results = await resolveImageBatch(batch, rows, options);
        consecutiveFailures = 0;
        for (const result of results) {
          finalRows[result.index] = result.row;
          progress[result.status] += 1;
        }
      } catch {
        consecutiveFailures += 1;
        for (const item of batch) {
          finalRows[item.index] = clearImageFields(rows[item.index]);
          progress.failed += 1;
        }
      }
      options.onProgress?.({ ...progress });
    }
  };
  await Promise.all(Array.from({ length: Math.min(WIKI_IMAGE_CONCURRENCY, Math.max(1, batches.length)) }, () => worker()));

  logStructuredEvent('wiki.image.summary', { type, ...progress });

  return { rows: finalRows.map((row, index) => row ?? clearImageFields(rows[index])), progress };
}
