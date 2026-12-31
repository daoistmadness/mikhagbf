import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'util';
import { MAX_SYNC_IMPORT_ROWS, syncImportSchemas } from '../app/lib/validation/wiki-sync';

export const WIKI_USER_AGENT = 'mikhagbf-sync-tool/1.0 (+https://gbfroster.mikuy.my.id)';
export const WIKI_ENDPOINT = 'https://gbf.wiki/api.php';
export const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 20_000;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRY_DELAY_MS = 3_000;

export const CARGO_QUERY_PARAMS = {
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

export const CARGO_IMAGE_FALLBACK_FIELDS = {
  characters: 'id,name,element,rarity,series',
  weapons: 'id,name,element,type,series',
  summons: 'id,name,element,series'
} as const;

export type SyncType = 'characters' | 'weapons' | 'summons';

export class SyncError extends Error {
  constructor(readonly code: string, message: string, readonly status?: number) {
    super(message);
    this.name = 'SyncError';
  }
}

function logEvent(event: string, fields: Record<string, string | number | boolean | undefined> = {}) {
  console.log(JSON.stringify({ event, ...fields }));
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function retryDelay(response: Response, attempt: number) {
  const retryAfter = response.headers.get('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const date = Date.parse(retryAfter);
    const delay = Number.isFinite(seconds) ? seconds * 1000 : Number.isFinite(date) ? date - Date.now() : NaN;
    if (Number.isFinite(delay)) return Math.max(0, Math.min(MAX_RETRY_DELAY_MS, delay));
  }
  return Math.min(MAX_RETRY_DELAY_MS, attempt * 250);
}

function isChallenge(response: Response, phase: 'wiki' | 'import') {
  const html = response.headers.get('content-type')?.toLowerCase().includes('text/html');
  return response.status === 403
    || response.headers.has('cf-mitigated')
    || Boolean(html && (phase === 'wiki' || response.status === 429 || response.status === 503));
}

async function fetchWithRetry(input: string | URL, init: RequestInit, phase: 'wiki' | 'import', type: SyncType) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let response: Response;
    try {
      response = await fetch(input, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch {
      if (attempt === MAX_ATTEMPTS) throw new SyncError('network_error', `${phase} request failed after ${MAX_ATTEMPTS} attempts.`);
      logEvent('wiki_sync.retry', { type, phase, attempt, reason: 'network_error' });
      await sleep(Math.min(MAX_RETRY_DELAY_MS, attempt * 250));
      continue;
    }

    if (isChallenge(response, phase) || !RETRYABLE_STATUSES.has(response.status) || attempt === MAX_ATTEMPTS) return response;
    logEvent('wiki_sync.retry', { type, phase, attempt, reason: 'http_retry', status: response.status });
    await response.body?.cancel().catch(() => undefined);
    await sleep(retryDelay(response, attempt));
  }
  throw new SyncError('network_error', `${phase} request did not complete.`);
}

export function transformCargoToImportPayload(_type: SyncType, cargoRows: unknown[]) {
  return {
    rows: cargoRows.map((row) => {
      const title = asRecord(asRecord(row)?.title ?? row) ?? {};
      return {
        title: {
          name: title.name ?? title.Page ?? title._pageName ?? title.link,
          element: title.element,
          type: title.type,
          series: title.series,
          rarity: title.rarity,
          awakening: title.awakening,
          image: title.image,
          'style name': title['style name'],
          style_name: title.style_name
        }
      };
    })
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

export async function fetchWikiCargo(type: SyncType, delayMs = 1000) {
  const config = CARGO_QUERY_PARAMS[type];
  const allRows: unknown[] = [];
  let offset = 0;
  const limit = 500;
  let fields: string = config.fields;
  let usedImageFallback = false;
  const fullPages = new Set<string>();

  while (true) {
    const pageSize = Math.min(limit, MAX_SYNC_IMPORT_ROWS - offset + 1);
    const url = new URL(WIKI_ENDPOINT);
    url.searchParams.set('action', 'cargoquery');
    url.searchParams.set('format', 'json');
    url.searchParams.set('tables', config.tables);
    url.searchParams.set('fields', fields);
    url.searchParams.set('where', config.where);
    url.searchParams.set('limit', String(pageSize));
    url.searchParams.set('offset', String(offset));

    const response = await fetchWithRetry(url, {
      headers: {
        Accept: 'application/json, text/plain, */*',
        'Api-User-Agent': WIKI_USER_AGENT,
        'User-Agent': WIKI_USER_AGENT
      }
    }, 'wiki', type);

    if (isChallenge(response, 'wiki')) {
      throw new SyncError('upstream_access_denied', `gbf.wiki denied the request or returned a challenge (HTTP ${response.status}).`, response.status);
    }
    if (!response.ok) throw new SyncError('upstream_http_error', `gbf.wiki request failed with HTTP ${response.status}.`, response.status);

    let json: unknown;
    try {
      json = await response.json() as unknown;
    } catch {
      throw new SyncError('upstream_invalid_json', 'gbf.wiki returned invalid JSON.');
    }

    const body = asRecord(json);
    if (!body) throw new SyncError('upstream_invalid_response', 'gbf.wiki returned a response without Cargo rows.');
    const apiError = asRecord(body.error);
    const apiErrorCode = response.headers.get('MediaWiki-API-Error') ?? (typeof apiError?.code === 'string' ? apiError.code : null);
    if (apiErrorCode || body.error) {
      const isCargoRecoveryFailure = !usedImageFallback && fields === config.fields && apiErrorCode === 'internal_api_error_MediaWiki\\Exception\\MWException';
      if (isCargoRecoveryFailure) {
        usedImageFallback = true;
        allRows.length = 0;
        offset = 0;
        fullPages.clear();
        fields = CARGO_IMAGE_FALLBACK_FIELDS[type];
        logEvent('wiki_sync.query_fallback', { type, phase: 'wiki', status: 'minimal_cargo' });
        continue;
      }
      throw new SyncError('upstream_api_error', 'MediaWiki rejected the Cargo query.');
    }

    if (!Array.isArray(body.cargoquery)) throw new SyncError('upstream_invalid_response', 'gbf.wiki returned a response without Cargo rows.');
    const rows = body.cargoquery as unknown[];
    if (allRows.length + rows.length > MAX_SYNC_IMPORT_ROWS) {
      throw new SyncError('upstream_row_limit', `Wiki snapshot exceeds ${MAX_SYNC_IMPORT_ROWS} rows.`);
    }
    if (rows.length === limit) {
      const page = JSON.stringify(rows);
      if (fullPages.has(page)) throw new SyncError('upstream_repeated_page', 'Wiki returned the same full page twice.');
      fullPages.add(page);
    }
    allRows.push(...rows);
    if (rows.length < pageSize) break;
    offset += pageSize;
    if (delayMs > 0) await sleep(delayMs);
  }

  return allRows;
}

export function validateTargetUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new SyncError('invalid_target_url', 'Set TARGET_URL or pass --url with an absolute application URL.');
  }
  if (url.username || url.password || url.search || url.hash || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new SyncError('invalid_target_url', 'The application URL must use HTTPS, except for a loopback development URL.');
  }
  return url.origin;
}

export async function postImportPayload(targetUrl: string, type: SyncType, payload: { rows: unknown[] }, bearerToken: string) {
  const endpoint = new URL(`/api/sync/import/${type}`, targetUrl);
  const response = await fetchWithRetry(endpoint, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearerToken}`
    },
    body: JSON.stringify(payload)
  }, 'import', type);

  if (response.status === 401 || response.status === 403) throw new SyncError('import_auth_rejected', `Registry import authentication was rejected (HTTP ${response.status}).`, response.status);
  if (!response.ok) throw new SyncError(response.status === 413 || response.status === 400 ? 'import_validation_failed' : 'import_http_error', `Registry import failed with HTTP ${response.status}.`, response.status);

  let result: Record<string, unknown>;
  try {
    result = await response.json() as Record<string, unknown>;
  } catch {
    throw new SyncError('import_invalid_response', 'The application returned an invalid import response.');
  }
  if (result.success !== true) throw new SyncError('import_rejected', 'The application rejected the registry snapshot.');
  return result;
}

export async function runSync(options: {
  type: SyncType;
  targetUrl: string;
  bearerToken?: string;
  dryRun?: boolean;
  delayMs?: number;
}) {
  const targetUrl = validateTargetUrl(options.targetUrl);
  if (!options.dryRun && !options.bearerToken) throw new SyncError('missing_token', 'Set WIKI_SYNC_IMPORT_TOKEN before submitting an import.');
  const startedAt = Date.now();
  logEvent('wiki_sync.run', { type: options.type, phase: 'wiki_fetch', status: 'started' });
  const cargoRows = await fetchWikiCargo(options.type, options.delayMs ?? 1000);
  logEvent('wiki_sync.run', { type: options.type, phase: 'wiki_fetch', status: 'complete', rows: cargoRows.length, durationMs: Date.now() - startedAt });
  logEvent('wiki_sync.run', { type: options.type, phase: 'transform', status: 'started' });
  const transformed = transformCargoToImportPayload(options.type, cargoRows);
  logEvent('wiki_sync.run', { type: options.type, phase: 'transform', status: 'complete', rows: transformed.rows.length, durationMs: Date.now() - startedAt });
  logEvent('wiki_sync.run', { type: options.type, phase: 'validation', status: 'started', rows: transformed.rows.length });
  const parsed = syncImportSchemas[options.type].safeParse(transformed);
  if (!parsed.success) throw new SyncError('upstream_rows_invalid', `Transformed Wiki data failed registry validation (${parsed.error.issues.length} issue(s)).`);
  const payload = parsed.data;
  logEvent('wiki_sync.run', { type: options.type, phase: 'validation', status: 'complete', rows: payload.rows.length, durationMs: Date.now() - startedAt });
  if (options.dryRun) return { type: options.type, rows: payload.rows.length, dryRun: true, durationMs: Date.now() - startedAt };
  logEvent('wiki_sync.run', { type: options.type, phase: 'import', status: 'started', rows: payload.rows.length });
  const result = await postImportPayload(targetUrl, options.type, payload, options.bearerToken!);
  logEvent('wiki_sync.run', { type: options.type, phase: 'import', status: 'complete', rows: payload.rows.length, processed: typeof result.processed === 'number' ? result.processed : undefined, durationMs: Date.now() - startedAt });
  return { ...result, type: options.type, rows: payload.rows.length, dryRun: false, durationMs: Date.now() - startedAt };
}

async function runUnderLock() {
  let values: ReturnType<typeof parseArgs>['values'];
  try {
    ({ values } = parseArgs({
      args: Bun.argv.slice(2),
      options: {
        type: { type: 'string', default: 'characters' },
        url: { type: 'string', default: process.env.TARGET_URL },
        delay: { type: 'string', default: '1000' },
        'dry-run': { type: 'boolean', default: false }
      },
      strict: true
    }));
  } catch {
    throw new SyncError('invalid_arguments', 'Unsupported or malformed CLI arguments.');
  }
  if (typeof values.type !== 'string' || !['characters', 'weapons', 'summons'].includes(values.type)) throw new SyncError('invalid_type', 'Expected --type to be characters, weapons, or summons.');
  if (typeof values.url !== 'string' || !values.url) throw new SyncError('missing_target_url', 'Set TARGET_URL or pass --url with an explicit application URL.');
  if (typeof values.delay !== 'string') throw new SyncError('invalid_delay', '--delay must be an integer from 0 to 60000 milliseconds.');
  const type = values.type as SyncType;
  const dryRun = values['dry-run'] === true;
  const targetUrl = values.url;
  const delayMs = Number(values.delay);
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 60_000) throw new SyncError('invalid_delay', '--delay must be an integer from 0 to 60000 milliseconds.');

  const startedAt = Date.now();
  logEvent('wiki_sync.run', { type, phase: 'start', status: 'running', dryRun });
  try {
    const result = await runSync({
      type,
      targetUrl,
      bearerToken: process.env.WIKI_SYNC_IMPORT_TOKEN,
      dryRun,
      delayMs
    });
    logEvent('wiki_sync.run', { type, phase: dryRun ? 'dry_run' : 'complete', status: 'success', rows: result.rows, durationMs: Date.now() - startedAt });
  } catch (error) {
    const failure = error instanceof SyncError ? error : new SyncError('unexpected_error', 'Synchronization failed unexpectedly.');
    logEvent('wiki_sync.run', { type, phase: 'complete', status: 'failed', errorCode: failure.code, message: failure.message, httpStatus: failure.status, durationMs: Date.now() - startedAt });
    process.exitCode = 1;
  }
}

async function main() {
  if (process.env.MIKHAGBF_WIKI_SYNC_LOCKED === '1') return runUnderLock();
  const lockDirectory = process.env.XDG_RUNTIME_DIR ? join(process.env.XDG_RUNTIME_DIR, 'mikhagbf') : join(homedir(), '.cache', 'mikhagbf');
  const lockPath = join(lockDirectory, 'sync-wiki.lock');
  mkdirSync(lockDirectory, { recursive: true, mode: 0o700 });
  const child = Bun.spawn([
    'flock', '-n', '-E', '75', lockPath, 'timeout', '--kill-after=5s', '10m', process.execPath, process.argv[1], ...process.argv.slice(2)
  ], {
    env: { ...process.env, MIKHAGBF_WIKI_SYNC_LOCKED: '1' },
    stdout: 'inherit',
    stderr: 'inherit'
  });
  const exitCode = await child.exited;
  if (exitCode === 75) {
    logEvent('wiki_sync.run', { phase: 'lock', status: 'busy', errorCode: 'sync_already_running' });
    process.exitCode = 1;
  } else if (exitCode !== 0) {
    if (exitCode === 124) {
      logEvent('wiki_sync.run', { phase: 'complete', status: 'failed', errorCode: 'sync_runtime_limit' });
    }
    process.exitCode = exitCode;
  }
}

if (import.meta.main && !process.env.BUN_TEST) {
  await main().catch((error) => {
    const failure = error instanceof SyncError ? error : new SyncError('lock_unavailable', 'Could not acquire the synchronization lock.');
    logEvent('wiki_sync.run', { phase: 'complete', status: 'failed', errorCode: failure.code, message: failure.message });
    process.exitCode = 1;
  });
}
