import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  canonicalJson,
  canonicalizeRegistryRecords,
  computeRegistryContentChecksum,
  normalizeRegistryRows,
  registryPublicationIdentityPayload,
  snapshotRecordsToImportRows,
  type NormalizedRegistryRecord,
  type RegistryImportRow
} from '../app/lib/registry-normalization';
import { STAGE_PUBLIC_SITE_URLS } from '../app/lib/runtime-identity';
import {
  MAX_SYNC_IMPORT_ROWS,
  REGISTRY_SYNC_SCHEMA_VERSION,
  syncImportSchemas
} from '../app/lib/validation/wiki-sync';

export const WIKI_USER_AGENT = 'mikhagbf-sync-tool/1.0 (+https://gbfroster.mikuy.my.id)';
export const WIKI_ENDPOINT = 'https://gbf.wiki/api.php';
export const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 20_000;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRY_DELAY_MS = 3_000;

export const REGISTRY_TYPES = ['characters', 'weapons', 'summons'] as const;
export const DEFAULT_SNAPSHOT_RETENTION = 3;
export const DEFAULT_SNAPSHOT_BUDGET_BYTES = 64 * 1024 * 1024;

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
  return new Promise<void>((resolveSleep) => setTimeout(resolveSleep, ms));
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
          name: title?.name ?? title?.Page ?? title?._pageName ?? title?.link,
          element: title?.element,
          type: title?.type,
          series: title?.series,
          rarity: title?.rarity,
          awakening: title?.awakening,
          image: title?.image,
          'style name': title?.['style name'],
          style_name: title?.style_name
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

export function resolveSyncStateDir(env: NodeJS.ProcessEnv = process.env) {
  const explicit = env.MIKHAGBF_SYNC_STATE_DIR?.trim();
  if (explicit) return resolve(explicit);
  const xdgDataHome = env.XDG_DATA_HOME?.trim();
  const base = xdgDataHome ? resolve(xdgDataHome) : join(homedir(), '.local', 'share');
  return join(base, 'mikhagbf', 'sync');
}

function parsePositiveInteger(value: string | undefined, fallback: number) {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function atomicWriteJson(path: string, value: unknown) {
  const directory = dirname(path);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const tempPath = join(directory, `.tmp-${process.pid}-${randomBytes(6).toString('hex')}`);
  let fd: number | undefined;
  try {
    fd = openSync(tempPath, 'wx', 0o600);
    writeFileSync(fd, `${JSON.stringify(value)}\n`);
    fsyncSync(fd);
    closeSync(fd);
    fd = undefined;
    renameSync(tempPath, path);
    const directoryFd = openSync(directory, 'r');
    try {
      fsyncSync(directoryFd);
    } finally {
      closeSync(directoryFd);
    }
  } catch (error) {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {
        // Ignore close failure while unwinding the original error.
      }
    }
    try {
      unlinkSync(tempPath);
    } catch {
      // The temporary file may never have been created.
    }
    throw error;
  }
}

export interface RegistrySnapshot {
  schemaVersion: number;
  registry: SyncType;
  createdAt: number;
  recordCount: number;
  contentChecksum: string;
  records: NormalizedRegistryRecord[];
  file?: string;
}

export type PublicationIntentStatus =
  | 'PREPARED'
  | 'PENDING'
  | 'IN_FLIGHT'
  | 'UNKNOWN'
  | 'CONFIRMED'
  | 'CONFLICT'
  | 'FAILED';

export type PublicationOutcome =
  | 'COMMITTED'
  | 'ALREADY_COMMITTED'
  | 'UNCHANGED'
  | 'CONFLICT'
  | 'INVALID'
  | 'UNKNOWN';

export interface PublicationIntent {
  schemaVersion: 1;
  registry: SyncType;
  publicationId: string;
  targetOrigin: string;
  snapshotFile: string;
  snapshotChecksum: string;
  recordCount: number;
  expectedRevision: number;
  status: PublicationIntentStatus;
  outcome?: PublicationOutcome;
  confirmedRevision?: number;
  currentRevision?: number;
  currentChecksum?: string | null;
  reason?: string;
  receipt?: Record<string, unknown> | null;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
}

function assertRecordsArray(type: SyncType, value: unknown): value is NormalizedRegistryRecord[] {
  return Array.isArray(value) && value.length > 0 && value.length <= MAX_SYNC_IMPORT_ROWS && value.every((record) =>
    record !== null && typeof record === 'object' && !Array.isArray(record)
    && typeof (record as Record<string, unknown>).name === 'string'
    && typeof (record as Record<string, unknown>).element === 'string'
    && (type === 'characters' ? typeof (record as Record<string, unknown>).version === 'string'
      : type === 'weapons' ? typeof (record as Record<string, unknown>).type === 'string' && typeof (record as Record<string, unknown>).series === 'string'
        : typeof (record as Record<string, unknown>).series === 'string')
  );
}

export async function validateSnapshotObject(type: SyncType, value: unknown): Promise<RegistrySnapshot> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new SyncError('snapshot_invalid', 'Snapshot must be a JSON object.');
  const record = value as Record<string, unknown>;
  const allowedKeys = new Set(['schemaVersion', 'registry', 'createdAt', 'recordCount', 'contentChecksum', 'records', 'file']);
  if (Object.keys(record).some((key) => !allowedKeys.has(key))) throw new SyncError('snapshot_invalid', 'Snapshot contains unsupported fields.');
  if (record.schemaVersion !== REGISTRY_SYNC_SCHEMA_VERSION) throw new SyncError('snapshot_schema_unsupported', 'Snapshot schema version is not supported.');
  if (record.registry !== type) throw new SyncError('snapshot_registry_mismatch', 'Snapshot registry does not match the requested registry.');
  if (typeof record.createdAt !== 'number' || !Number.isInteger(record.createdAt) || record.createdAt < 0) throw new SyncError('snapshot_invalid', 'Snapshot timestamp is invalid.');
  if (typeof record.contentChecksum !== 'string' || !/^[0-9a-f]{64}$/.test(record.contentChecksum)) throw new SyncError('snapshot_invalid', 'Snapshot checksum is invalid.');
  if (!assertRecordsArray(type, record.records)) throw new SyncError('snapshot_invalid', 'Snapshot records are missing, empty, or invalid.');
  if (typeof record.recordCount !== 'number' || record.recordCount !== record.records.length) throw new SyncError('snapshot_record_count_mismatch', 'Snapshot record count does not match its records.');
  if (record.file !== undefined && (typeof record.file !== 'string' || record.file.includes('/') || record.file.includes('\\') || record.file.includes('..'))) {
    throw new SyncError('snapshot_invalid', 'Snapshot filename is invalid.');
  }

  const importRows = snapshotRecordsToImportRows(type, record.records);
  const parsed = syncImportSchemas[type].safeParse({ rows: importRows });
  if (!parsed.success) throw new SyncError('snapshot_invalid', `Snapshot records failed registry validation (${parsed.error.issues.length} issue(s)).`);
  const normalized = canonicalizeRegistryRecords(type, normalizeRegistryRows(type, parsed.data.rows as RegistryImportRow[], { now: 0 }));
  const storedCanonical = canonicalizeRegistryRecords(type, record.records);
  if (canonicalJson(normalized) !== canonicalJson(storedCanonical)) {
    throw new SyncError('snapshot_invalid', 'Snapshot records are not in canonical normalized form.');
  }
  const checksum = await computeRegistryContentChecksum(type, normalized);
  if (checksum !== record.contentChecksum) throw new SyncError('snapshot_checksum_mismatch', 'Snapshot checksum does not match its normalized records.');

  return {
    schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
    registry: type,
    createdAt: record.createdAt,
    recordCount: normalized.length,
    contentChecksum: checksum,
    records: normalized,
    ...(typeof record.file === 'string' ? { file: record.file } : {})
  };
}

function validateIntent(type: SyncType, value: unknown): PublicationIntent {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new SyncError('intent_invalid', 'Publication intent is not a JSON object.');
  const record = value as Record<string, unknown>;
  if (record.schemaVersion !== 1) throw new SyncError('intent_invalid', 'Publication intent schema version is not supported.');
  if (record.registry !== type) throw new SyncError('intent_invalid', 'Publication intent registry does not match.');
  if (typeof record.publicationId !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(record.publicationId)) throw new SyncError('intent_invalid', 'Publication intent identity is invalid.');
  if (typeof record.targetOrigin !== 'string' || !record.targetOrigin) throw new SyncError('intent_invalid', 'Publication intent target origin is invalid.');
  if (typeof record.snapshotFile !== 'string' || record.snapshotFile.includes('/') || record.snapshotFile.includes('\\') || record.snapshotFile.includes('..')) throw new SyncError('intent_invalid', 'Publication intent snapshot reference is invalid.');
  if (typeof record.snapshotChecksum !== 'string' || !/^[0-9a-f]{64}$/.test(record.snapshotChecksum)) throw new SyncError('intent_invalid', 'Publication intent checksum is invalid.');
  if (typeof record.recordCount !== 'number' || !Number.isInteger(record.recordCount) || record.recordCount < 1) throw new SyncError('intent_invalid', 'Publication intent record count is invalid.');
  if (typeof record.expectedRevision !== 'number' || !Number.isInteger(record.expectedRevision) || record.expectedRevision < 0) throw new SyncError('intent_invalid', 'Publication intent expected revision is invalid.');
  const statuses: PublicationIntentStatus[] = ['PREPARED', 'PENDING', 'IN_FLIGHT', 'UNKNOWN', 'CONFIRMED', 'CONFLICT', 'FAILED'];
  if (typeof record.status !== 'string' || !statuses.includes(record.status as PublicationIntentStatus)) throw new SyncError('intent_invalid', 'Publication intent status is invalid.');
  if (typeof record.createdAt !== 'number' || typeof record.updatedAt !== 'number') throw new SyncError('intent_invalid', 'Publication intent timestamp is invalid.');
  return record as unknown as PublicationIntent;
}

export interface SnapshotStoreOptions {
  rootDir?: string;
  retention?: number;
  budgetBytes?: number;
  now?: () => number;
}

export class SnapshotStore {
  readonly rootDir: string;
  readonly snapshotsDir: string;
  readonly intentsDir: string;
  readonly retention: number;
  readonly budgetBytes: number;
  private readonly now: () => number;

  constructor(options: SnapshotStoreOptions = {}) {
    this.rootDir = resolve(options.rootDir ?? resolveSyncStateDir());
    this.snapshotsDir = join(this.rootDir, 'snapshots');
    this.intentsDir = join(this.rootDir, 'intents');
    this.retention = options.retention ?? parsePositiveInteger(process.env.MIKHAGBF_SYNC_SNAPSHOT_RETENTION, DEFAULT_SNAPSHOT_RETENTION);
    this.budgetBytes = options.budgetBytes ?? parsePositiveInteger(process.env.MIKHAGBF_SYNC_SNAPSHOT_BUDGET_BYTES, DEFAULT_SNAPSHOT_BUDGET_BYTES);
    this.now = options.now ?? (() => Date.now());
  }

  private snapshotDirectory(type: SyncType) {
    return join(this.snapshotsDir, type);
  }

  private intentPath(type: SyncType) {
    return join(this.intentsDir, `${type}.json`);
  }

  async readSnapshotFile(type: SyncType, file: string): Promise<RegistrySnapshot> {
    if (file.includes('/') || file.includes('\\') || file.includes('..')) throw new SyncError('snapshot_invalid', 'Snapshot filename is invalid.');
    const raw = readFileSync(join(this.snapshotDirectory(type), file), 'utf8');
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new SyncError('snapshot_invalid', 'Snapshot file is not valid JSON.');
    }
    const snapshot = await validateSnapshotObject(type, value);
    return { ...snapshot, file };
  }

  async listValidSnapshots(type: SyncType): Promise<RegistrySnapshot[]> {
    let names: string[];
    try {
      names = readdirSync(this.snapshotDirectory(type));
    } catch (error) {
      if (error !== null && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return [];
      throw error;
    }
    const snapshots: RegistrySnapshot[] = [];
    for (const name of names.filter((entry) => entry.endsWith('.json')).sort()) {
      try {
        snapshots.push(await this.readSnapshotFile(type, name));
      } catch {
        // Invalid or partially written snapshots are ignored so the last valid
        // snapshot remains available.
      }
    }
    return snapshots.sort((a, b) => b.createdAt - a.createdAt || (b.file ?? '').localeCompare(a.file ?? ''));
  }

  async readLatestSnapshot(type: SyncType): Promise<RegistrySnapshot | null> {
    return (await this.listValidSnapshots(type))[0] ?? null;
  }

  async writeSnapshot(type: SyncType, records: NormalizedRegistryRecord[]): Promise<RegistrySnapshot> {
    const canonical = canonicalizeRegistryRecords(type, records);
    const contentChecksum = await computeRegistryContentChecksum(type, canonical);
    const latest = await this.readLatestSnapshot(type);
    const createdAt = Math.max(this.now(), (latest?.createdAt ?? 0) + 1);
    const candidate = {
      schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
      registry: type,
      createdAt,
      recordCount: canonical.length,
      contentChecksum,
      records: canonical
    };
    const validated = await validateSnapshotObject(type, candidate);
    const file = `${createdAt}-${contentChecksum.slice(0, 16)}.json`;
    atomicWriteJson(join(this.snapshotDirectory(type), file), {
      schemaVersion: validated.schemaVersion,
      registry: validated.registry,
      createdAt: validated.createdAt,
      recordCount: validated.recordCount,
      contentChecksum: validated.contentChecksum,
      records: validated.records
    });
    await this.prune();
    return { ...validated, file };
  }

  readIntent(type: SyncType): PublicationIntent | null {
    let raw: string;
    try {
      raw = readFileSync(this.intentPath(type), 'utf8');
    } catch (error) {
      if (error !== null && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return null;
      throw error;
    }
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new SyncError('intent_invalid', 'Publication intent file is not valid JSON.');
    }
    return validateIntent(type, value);
  }

  writeIntent(intent: PublicationIntent) {
    atomicWriteJson(this.intentPath(intent.registry), intent);
  }

  private pinnedSnapshotFiles() {
    const pinned = new Set<string>();
    for (const type of REGISTRY_TYPES) {
      try {
        const intent = this.readIntent(type);
        if (intent?.snapshotFile) pinned.add(`${type}/${intent.snapshotFile}`);
      } catch {
        // An unreadable intent does not make unrelated snapshots deletable.
      }
    }
    return pinned;
  }

  async prune() {
    const pinned = this.pinnedSnapshotFiles();
    const deletions: Array<{ type: SyncType; file: string; createdAt: number }> = [];
    for (const type of REGISTRY_TYPES) {
      const snapshots = await this.listValidSnapshots(type);
      snapshots.slice(this.retention).forEach((snapshot) => {
        if (!snapshot.file) return;
        if (pinned.has(`${type}/${snapshot.file}`)) return;
        deletions.push({ type, file: snapshot.file, createdAt: snapshot.createdAt });
      });
    }
    for (const deletion of deletions) {
      try {
        unlinkSync(join(this.snapshotDirectory(deletion.type), deletion.file));
      } catch {
        // Another process may have pruned the same file.
      }
    }

    const remainingByType = new Map<SyncType, RegistrySnapshot[]>();
    let totalBytes = 0;
    for (const type of REGISTRY_TYPES) {
      const snapshots = await this.listValidSnapshots(type);
      remainingByType.set(type, snapshots);
      for (const snapshot of snapshots) {
        if (!snapshot.file) continue;
        try {
          totalBytes += statSync(join(this.snapshotDirectory(type), snapshot.file)).size;
        } catch {
          // Ignore a file removed concurrently.
        }
      }
    }

    const candidates = [...remainingByType.entries()]
      .flatMap(([type, snapshots]) => snapshots.slice(1).map((snapshot) => ({ type, snapshot })))
      .filter(({ type, snapshot }) => snapshot.file && !pinned.has(`${type}/${snapshot.file}`))
      .sort((a, b) => a.snapshot.createdAt - b.snapshot.createdAt);
    for (const { type, snapshot } of candidates) {
      if (totalBytes <= this.budgetBytes) break;
      if (!snapshot.file) continue;
      const path = join(this.snapshotDirectory(type), snapshot.file);
      try {
        const size = statSync(path).size;
        unlinkSync(path);
        totalBytes -= size;
      } catch {
        // Ignore a file removed concurrently.
      }
    }
  }
}

export function createPublicationId(input: {
  registry: SyncType;
  schemaVersion: number;
  contentChecksum: string;
  targetOrigin: string;
  expectedRevision: number;
}) {
  const digest = createHash('sha256').update(registryPublicationIdentityPayload(input)).digest('base64url').slice(0, 32);
  return `pub_${digest}`;
}

export interface TargetConfig {
  environment: 'local' | 'staging' | 'production' | 'custom';
  origin: string;
}

function configuredStagingOrigin(environment: NodeJS.ProcessEnv) {
  return validateTargetUrl(
    environment.MIKHAGBF_SYNC_STAGING_URL?.trim()
      || environment.STAGING_TARGET_URL?.trim()
      || STAGE_PUBLIC_SITE_URLS.staging
  );
}

export function resolveSyncTarget(options: {
  env?: string;
  url?: string;
  allowProduction?: boolean;
  requireUrl?: boolean;
  environment?: NodeJS.ProcessEnv;
} = {}): TargetConfig {
  const environment = options.environment ?? process.env;
  const requestedEnvironment = options.env?.trim().toLowerCase();
  const allowProduction = options.allowProduction ?? environment.MIKHAGBF_SYNC_ALLOW_PRODUCTION === '1';
  if (options.env !== undefined && requestedEnvironment !== 'staging' && requestedEnvironment !== 'production') {
    throw new SyncError('invalid_environment', 'Expected --env to be staging or production.');
  }
  const configuredUrl = options.url?.trim()
    ?? (requestedEnvironment === 'production'
      ? environment.MIKHAGBF_SYNC_PRODUCTION_URL?.trim() || environment.PRODUCTION_TARGET_URL?.trim()
      : requestedEnvironment === 'staging'
        ? environment.MIKHAGBF_SYNC_STAGING_URL?.trim() || environment.STAGING_TARGET_URL?.trim()
        : undefined);
  if (!configuredUrl) {
    if (options.requireUrl) throw new SyncError('missing_target_url', 'Set TARGET_URL or pass --url with an explicit application URL.');
    if (requestedEnvironment === 'production') {
      throw new SyncError('production_authorization_required', 'Set MIKHAGBF_SYNC_ALLOW_PRODUCTION=1 and configure MIKHAGBF_SYNC_PRODUCTION_URL for production publishing.');
    }
    const fallback = STAGE_PUBLIC_SITE_URLS.staging;
    const origin = validateTargetUrl(fallback);
    return { environment: 'staging', origin };
  }
  const origin = validateTargetUrl(configuredUrl);
  const isProductionOrigin = origin === STAGE_PUBLIC_SITE_URLS.production;
  const isStagingOrigin = origin === STAGE_PUBLIC_SITE_URLS.staging;
  if (requestedEnvironment === 'staging' && (origin !== configuredStagingOrigin(environment) || isProductionOrigin)) {
    throw new SyncError('target_environment_mismatch', 'Staging publishing must target the configured staging origin.');
  }
  if ((requestedEnvironment === 'production' || isProductionOrigin) && !allowProduction) {
    throw new SyncError('production_authorization_required', 'Production publishing requires MIKHAGBF_SYNC_ALLOW_PRODUCTION=1 and explicit production configuration.');
  }
  if (requestedEnvironment === 'production' && !isProductionOrigin) {
    throw new SyncError('target_environment_mismatch', 'Production publishing must target the configured production origin.');
  }
  const resolvedEnvironment = requestedEnvironment === 'production' || isProductionOrigin
    ? 'production'
    : requestedEnvironment === 'staging' || isStagingOrigin
      ? 'staging'
      : origin === validateTargetUrl(STAGE_PUBLIC_SITE_URLS.local)
        ? 'local'
        : 'custom';
  return { environment: resolvedEnvironment, origin };
}

export function resolveSyncTargetFromIntent(intent: PublicationIntent, environment: NodeJS.ProcessEnv = process.env): TargetConfig {
  const origin = validateTargetUrl(intent.targetOrigin);
  const isProductionOrigin = origin === STAGE_PUBLIC_SITE_URLS.production;
  if (isProductionOrigin && environment.MIKHAGBF_SYNC_ALLOW_PRODUCTION !== '1') {
    throw new SyncError('production_authorization_required', 'Resuming production publishing requires MIKHAGBF_SYNC_ALLOW_PRODUCTION=1.');
  }
  if (isProductionOrigin) return { environment: 'production', origin };
  if (origin === configuredStagingOrigin(environment)) return { environment: 'staging', origin };
  if (origin === validateTargetUrl(STAGE_PUBLIC_SITE_URLS.local)) return { environment: 'local', origin };
  throw new SyncError('target_environment_mismatch', 'Publication intent target must match the configured staging origin or an authorized production origin.');
}

export async function postImportPayload(targetUrl: string, type: SyncType, payload: { rows: unknown[] }, bearerToken: string) {
  const targetOrigin = validateTargetUrl(targetUrl);
  const endpoint = new URL(`/api/sync/import/${type}`, targetOrigin);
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
  let remoteStatus: Awaited<ReturnType<typeof fetchRemoteRegistryStatus>> | undefined;
  if (!options.dryRun) {
    logEvent('wiki_sync.run', { type: options.type, phase: 'status', status: 'started' });
    remoteStatus = await fetchRemoteRegistryStatus(targetUrl, options.type, options.bearerToken!);
    logEvent('wiki_sync.run', { type: options.type, phase: 'status', status: 'complete', revision: remoteStatus.revision });
  }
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
  const records = canonicalizeRegistryRecords(options.type, normalizeRegistryRows(options.type, payload.rows as RegistryImportRow[], { now: startedAt }));
  const contentChecksum = await computeRegistryContentChecksum(options.type, records);
  const snapshot: RegistrySnapshot = {
    schemaVersion: REGISTRY_SYNC_SCHEMA_VERSION,
    registry: options.type,
    createdAt: startedAt,
    recordCount: records.length,
    contentChecksum,
    records
  };
  const expectedRevision = remoteStatus!.revision;
  const intent = {
    publicationId: createPublicationId({
      registry: options.type,
      schemaVersion: snapshot.schemaVersion,
      contentChecksum,
      targetOrigin: targetUrl,
      expectedRevision
    }),
    expectedRevision
  };
  const outcome = await submitPublication(targetUrl, options.type, snapshot, intent, options.bearerToken!);
  if (outcome.kind !== 'confirmed') {
    const code = outcome.kind === 'conflict' ? 'revision_conflict'
      : outcome.kind === 'invalid' ? outcome.reason ?? 'import_validation_failed'
        : 'import_outcome_unknown';
    throw new SyncError(code, outcome.error, outcome.kind === 'conflict' ? 409 : outcome.status);
  }
  const result = outcome.result;
  logEvent('wiki_sync.run', { type: options.type, phase: 'import', status: 'complete', rows: payload.rows.length, processed: typeof result.processed === 'number' ? result.processed : undefined, durationMs: Date.now() - startedAt });
  return { ...result, type: options.type, rows: payload.rows.length, dryRun: false, durationMs: Date.now() - startedAt };
}

async function fetchWikiSnapshot(type: SyncType, delayMs: number) {
  const startedAt = Date.now();
  logEvent('wiki_sync.prepare', { type, phase: 'wiki_fetch', status: 'started' });
  const cargoRows = await fetchWikiCargo(type, delayMs);
  logEvent('wiki_sync.prepare', { type, phase: 'wiki_fetch', status: 'complete', rows: cargoRows.length, durationMs: Date.now() - startedAt });
  const transformed = transformCargoToImportPayload(type, cargoRows);
  const parsed = syncImportSchemas[type].safeParse(transformed);
  if (!parsed.success) {
    throw new SyncError('upstream_rows_invalid', `Transformed Wiki data failed registry validation (${parsed.error.issues.length} issue(s)).`);
  }
  const normalized = canonicalizeRegistryRecords(type, normalizeRegistryRows(type, parsed.data.rows as RegistryImportRow[], { now: startedAt }));
  if (normalized.length === 0) throw new SyncError('upstream_rows_invalid', 'Wiki snapshot contains no valid registry records.');
  return normalized;
}

export interface PreparedSnapshotSummary {
  type: SyncType;
  file: string;
  createdAt: number;
  recordCount: number;
  contentChecksum: string;
}

export async function prepareSnapshots(options: {
  store?: SnapshotStore;
  types?: readonly SyncType[];
  delayMs?: number;
} = {}) {
  const store = options.store ?? new SnapshotStore();
  const types = options.types ?? REGISTRY_TYPES;
  const delayMs = options.delayMs ?? 1000;
  // Fetch, normalize, and validate every requested registry before replacing
  // any stored snapshot, so a failed Wiki response keeps the previous valid
  // snapshot set intact.
  const staged: Array<{ type: SyncType; normalized: NormalizedRegistryRecord[] }> = [];
  for (const type of types) {
    staged.push({ type, normalized: await fetchWikiSnapshot(type, delayMs) });
  }
  const results: PreparedSnapshotSummary[] = [];
  for (const { type, normalized } of staged) {
    const snapshot = await store.writeSnapshot(type, normalized);
    const summary: PreparedSnapshotSummary = {
      type,
      file: snapshot.file!,
      createdAt: snapshot.createdAt,
      recordCount: snapshot.recordCount,
      contentChecksum: snapshot.contentChecksum
    };
    results.push(summary);
    logEvent('wiki_sync.prepare', {
      type,
      phase: 'snapshot',
      status: 'stored',
      file: summary.file,
      recordCount: summary.recordCount,
      contentChecksum: summary.contentChecksum,
      durationMs: Date.now() - summary.createdAt
    });
  }
  return { stateDir: store.rootDir, snapshots: results };
}

async function fetchRemoteRegistryStatus(targetOrigin: string, type: SyncType, bearerToken: string) {
  const endpoint = new URL(`/api/sync/import/${type}`, targetOrigin);
  const response = await fetchWithRetry(endpoint, {
    method: 'GET',
    redirect: 'manual',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${bearerToken}`
    }
  }, 'import', type);
  if (response.status === 401 || response.status === 403) {
    throw new SyncError('import_auth_rejected', `Registry import authentication was rejected (HTTP ${response.status}).`, response.status);
  }
  if (response.status >= 300 && response.status < 400) {
    throw new SyncError('redirect_rejected', `Registry status request was redirected (HTTP ${response.status}); credentials were not forwarded.`, response.status);
  }
  if (!response.ok) throw new SyncError('import_http_error', `Registry status request failed with HTTP ${response.status}.`, response.status);
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new SyncError('import_invalid_response', 'The application returned an invalid status response.');
  }
  const status = asRecord(result);
  if (status?.success !== true || typeof status.revision !== 'number' || !Number.isInteger(status.revision) || status.revision < 0) {
    throw new SyncError('import_invalid_response', 'The application status response is missing a valid registry revision.');
  }
  const reportedOrigin = asRecord(status.target)?.origin;
  if (typeof reportedOrigin === 'string' && validateTargetUrl(reportedOrigin) !== targetOrigin) {
    throw new SyncError('target_origin_mismatch', 'The application target origin does not match the configured sync target.');
  }
  return status as { revision: number; target?: { origin?: string }; contentChecksum?: string | null; publicationId?: string | null; receipt?: Record<string, unknown> | null };
}

type RequestOutcome =
  | { kind: 'confirmed'; outcome: 'COMMITTED' | 'ALREADY_COMMITTED' | 'UNCHANGED'; result: Record<string, unknown> }
  | { kind: 'conflict'; outcome: 'CONFLICT'; error: string; reason?: string; currentRevision?: number; currentChecksum?: string | null }
  | { kind: 'invalid'; outcome: 'INVALID'; error: string; reason?: string; status?: number }
  | { kind: 'unknown'; outcome: 'UNKNOWN'; error: string; status?: number };

async function submitPublication(
  targetOrigin: string,
  type: SyncType,
  snapshot: RegistrySnapshot,
  intent: Pick<PublicationIntent, 'publicationId' | 'expectedRevision'>,
  bearerToken: string
): Promise<RequestOutcome> {
  const endpoint = new URL(`/api/sync/import/${type}`, targetOrigin);
  if (endpoint.origin !== targetOrigin) {
    return { kind: 'invalid', outcome: 'INVALID', error: 'Resolved import endpoint origin does not match the configured target.', reason: 'target_origin_mismatch' };
  }
  const payload = {
    rows: snapshotRecordsToImportRows(type, snapshot.records),
    publication: {
      id: intent.publicationId,
      registry: type,
      schemaVersion: snapshot.schemaVersion,
      contentChecksum: snapshot.contentChecksum,
      recordCount: snapshot.recordCount,
      expectedRevision: intent.expectedRevision,
      targetOrigin
    }
  };
  let body: string;
  try {
    body = JSON.stringify(payload);
  } catch {
    return { kind: 'invalid', outcome: 'INVALID', error: 'Registry snapshot could not be serialized.', reason: 'serialization_failed' };
  }
  let response: Response;
  try {
    response = await fetchWithRetry(endpoint, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`
      },
      body
    }, 'import', type);
  } catch (error) {
    const failure = error instanceof SyncError ? error : new SyncError('network_error', 'Import request outcome is unknown.');
    return { kind: 'unknown', outcome: 'UNKNOWN', error: failure.message };
  }
  if (response.status >= 300 && response.status < 400) {
    return { kind: 'invalid', outcome: 'INVALID', error: `Registry import was redirected (HTTP ${response.status}); credentials were not forwarded.`, reason: 'redirect_rejected', status: response.status };
  }
  const responseBody: unknown = await response.json().catch(() => null);
  const json = asRecord(responseBody);
  if (response.ok) {
    const status = json?.status;
    if (json?.success === true && (status === 'COMMITTED' || status === 'ALREADY_COMMITTED' || status === 'UNCHANGED')) {
      return { kind: 'confirmed', outcome: status, result: json };
    }
    return { kind: 'unknown', outcome: 'UNKNOWN', error: 'The application returned an unrecognized publication response.' };
  }
  if (response.status === 409 || json?.status === 'CONFLICT') {
    return {
      kind: 'conflict',
      outcome: 'CONFLICT',
      error: typeof json?.error === 'string' ? json.error : 'Registry revision conflict.',
      reason: typeof json?.reason === 'string' ? json.reason : undefined,
      currentRevision: typeof json?.currentRevision === 'number' ? json.currentRevision : undefined,
      currentChecksum: typeof json?.currentChecksum === 'string' ? json.currentChecksum : null
    };
  }
  if (response.status === 400 || response.status === 413) {
    return {
      kind: 'invalid',
      outcome: 'INVALID',
      error: typeof json?.error === 'string' ? json.error : `Registry publication was rejected (HTTP ${response.status}).`,
      reason: typeof json?.reason === 'string' ? json.reason : undefined,
      status: response.status
    };
  }
  if (response.status === 401 || response.status === 403) {
    return {
      kind: 'invalid',
      outcome: 'INVALID',
      error: `Registry import authentication was rejected (HTTP ${response.status}).`,
      reason: 'import_auth_rejected',
      status: response.status
    };
  }
  return { kind: 'unknown', outcome: 'UNKNOWN', error: `Registry import outcome is unknown (HTTP ${response.status}).`, status: response.status };
}

function sanitizeReceipt(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

async function sendPublicationIntent(
  store: SnapshotStore,
  snapshot: RegistrySnapshot,
  intent: PublicationIntent,
  bearerToken: string
): Promise<{ result: Record<string, unknown>; intent: PublicationIntent }> {
  const now = Date.now();
  intent = { ...intent, status: 'PENDING', updatedAt: now };
  store.writeIntent(intent);
  intent = { ...intent, status: 'IN_FLIGHT', updatedAt: now };
  store.writeIntent(intent);

  const outcome = await submitPublication(intent.targetOrigin, intent.registry, snapshot, intent, bearerToken);
  const completedAt = Date.now();
  if (outcome.kind === 'confirmed') {
    const receipt = sanitizeReceipt(outcome.result.receipt);
    const confirmedRevision = typeof outcome.result.revision === 'number'
      ? outcome.result.revision
      : typeof receipt?.revision === 'number' ? receipt.revision : intent.expectedRevision;
    const nextIntent: PublicationIntent = {
      ...intent,
      status: 'CONFIRMED',
      outcome: outcome.outcome,
      confirmedRevision,
      receipt,
      lastError: undefined,
      reason: undefined,
      updatedAt: completedAt
    };
    store.writeIntent(nextIntent);
    return {
      intent: nextIntent,
      result: {
        type: intent.registry,
        publicationId: intent.publicationId,
        status: outcome.outcome,
        outcome: outcome.outcome,
        revision: confirmedRevision,
        expectedRevision: intent.expectedRevision,
        targetOrigin: intent.targetOrigin,
        contentChecksum: intent.snapshotChecksum,
        recordCount: intent.recordCount,
        receipt,
        httpResult: outcome.result
      }
    };
  }
  if (outcome.kind === 'conflict') {
    const nextIntent: PublicationIntent = {
      ...intent,
      status: 'CONFLICT',
      outcome: 'CONFLICT',
      currentRevision: outcome.currentRevision,
      currentChecksum: outcome.currentChecksum ?? null,
      reason: outcome.reason,
      lastError: outcome.error,
      updatedAt: completedAt
    };
    store.writeIntent(nextIntent);
    return {
      intent: nextIntent,
      result: {
        type: intent.registry,
        publicationId: intent.publicationId,
        status: 'CONFLICT',
        outcome: 'CONFLICT',
        expectedRevision: intent.expectedRevision,
        currentRevision: outcome.currentRevision,
        currentChecksum: outcome.currentChecksum ?? null,
        targetOrigin: intent.targetOrigin,
        reason: outcome.reason,
        error: outcome.error
      }
    };
  }
  if (outcome.kind === 'invalid') {
    const nextIntent: PublicationIntent = {
      ...intent,
      status: 'FAILED',
      outcome: 'INVALID',
      reason: outcome.reason,
      lastError: outcome.error,
      updatedAt: completedAt
    };
    store.writeIntent(nextIntent);
    return {
      intent: nextIntent,
      result: {
        type: intent.registry,
        publicationId: intent.publicationId,
        status: 'FAILED',
        outcome: 'INVALID',
        targetOrigin: intent.targetOrigin,
        reason: outcome.reason,
        error: outcome.error
      }
    };
  }
  const nextIntent: PublicationIntent = {
    ...intent,
    status: 'UNKNOWN',
    outcome: 'UNKNOWN',
    lastError: outcome.error,
    updatedAt: completedAt
  };
  store.writeIntent(nextIntent);
  return {
    intent: nextIntent,
    result: {
      type: intent.registry,
      publicationId: intent.publicationId,
      status: 'UNKNOWN',
      outcome: 'UNKNOWN',
      expectedRevision: intent.expectedRevision,
      targetOrigin: intent.targetOrigin,
      error: outcome.error
    }
  };
}

function baseIntent(input: Omit<PublicationIntent, 'schemaVersion' | 'createdAt' | 'updatedAt'>, now: number): PublicationIntent {
  return {
    schemaVersion: 1,
    ...input,
    createdAt: now,
    updatedAt: now
  };
}

export async function publishPreparedSnapshots(options: {
  store?: SnapshotStore;
  targetOrigin?: string;
  bearerToken?: string;
  types?: readonly SyncType[];
} = {}) {
  const store = options.store ?? new SnapshotStore();
  if (!options.targetOrigin) throw new SyncError('missing_target_url', 'An explicit target origin is required for publishing.');
  const targetOrigin = validateTargetUrl(options.targetOrigin);
  if (!options.bearerToken) throw new SyncError('missing_token', 'Set WIKI_SYNC_IMPORT_TOKEN before submitting an import.');
  const types = options.types ?? REGISTRY_TYPES;

  const snapshots = new Map<SyncType, RegistrySnapshot>();
  for (const type of types) {
    const snapshot = await store.readLatestSnapshot(type);
    if (!snapshot) throw new SyncError('snapshot_missing', `No valid prepared snapshot exists for ${type}. Run prepare first.`);
    snapshots.set(type, snapshot);
  }

  const intents = new Map<SyncType, PublicationIntent>();
  const results: Record<string, unknown> = {};

  for (const type of types) {
    const snapshot = snapshots.get(type)!;
    const existing = store.readIntent(type);
    if (existing) {
      const existingIdentity = createPublicationId({
        registry: type,
        schemaVersion: snapshot.schemaVersion,
        contentChecksum: snapshot.contentChecksum,
        targetOrigin,
        expectedRevision: existing.expectedRevision
      });
      if (existing.targetOrigin === targetOrigin && existing.publicationId === existingIdentity && existing.snapshotChecksum === snapshot.contentChecksum && existing.snapshotFile === snapshot.file) {
        if (existing.status === 'CONFIRMED' || existing.status === 'CONFLICT' || existing.status === 'FAILED') {
          results[type] = {
            type,
            publicationId: existing.publicationId,
            status: existing.outcome ?? (existing.status === 'CONFIRMED' ? 'COMMITTED' : existing.status),
            outcome: existing.outcome,
            statusState: existing.status,
            revision: existing.confirmedRevision,
            expectedRevision: existing.expectedRevision,
            currentRevision: existing.currentRevision,
            currentChecksum: existing.currentChecksum,
            targetOrigin,
            reason: existing.reason,
            error: existing.lastError,
            receipt: existing.receipt,
            reusedIntent: true
          };
          continue;
        }
        // An unresolved intent with the same identity is resumed without
        // rebasing its expected revision.
        intents.set(type, existing);
        continue;
      }
      if (existing.status === 'PREPARED' || existing.status === 'PENDING' || existing.status === 'IN_FLIGHT' || existing.status === 'UNKNOWN') {
        results[type] = {
          type,
          existingPublicationId: existing.publicationId,
          status: 'UNKNOWN',
          outcome: 'UNKNOWN',
          targetOrigin,
          error: 'An unresolved publication intent exists for a different snapshot. Run resume to resolve it before publishing a new snapshot.',
          reason: 'unresolved_intent'
        };
        continue;
      }
    }

    let remoteStatus: Awaited<ReturnType<typeof fetchRemoteRegistryStatus>>;
    try {
      remoteStatus = await fetchRemoteRegistryStatus(targetOrigin, type, options.bearerToken);
    } catch (error) {
      const failure = error instanceof SyncError ? error : new SyncError('import_invalid_response', 'Registry status lookup failed.');
      results[type] = {
        type,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        targetOrigin,
        error: failure.message,
        reason: failure.code
      };
      continue;
    }
    const publicationId = createPublicationId({
      registry: type,
      schemaVersion: snapshot.schemaVersion,
      contentChecksum: snapshot.contentChecksum,
      targetOrigin,
      expectedRevision: remoteStatus.revision
    });
    const now = Date.now();
    const intent = baseIntent({
      registry: type,
      publicationId,
      targetOrigin,
      snapshotFile: snapshot.file!,
      snapshotChecksum: snapshot.contentChecksum,
      recordCount: snapshot.recordCount,
      expectedRevision: remoteStatus.revision,
      status: 'PREPARED'
    }, now);
    store.writeIntent(intent);
    intents.set(type, intent);
  }

  for (const type of types) {
    const snapshot = snapshots.get(type)!;
    const intent = intents.get(type);
    if (!intent) continue;
    try {
      const sent = await sendPublicationIntent(store, snapshot, intent, options.bearerToken);
      results[type] = sent.result;
    } catch (error) {
      const failure = error instanceof SyncError ? error : new SyncError('unexpected_error', 'Unexpected publishing failure.');
      let unresolved: PublicationIntent = intent;
      try {
        unresolved = store.readIntent(type) ?? intent;
      } catch {
        // Keep the in-memory intent when the persisted file cannot be read.
      }
      if (unresolved.status === 'PREPARED' || unresolved.status === 'PENDING' || unresolved.status === 'IN_FLIGHT' || unresolved.status === 'UNKNOWN') {
        unresolved = {
          ...unresolved,
          status: 'UNKNOWN',
          outcome: 'UNKNOWN',
          lastError: failure.message,
          updatedAt: Date.now()
        };
        try {
          store.writeIntent(unresolved);
        } catch {
          // The original failure is reported even if the state update fails.
        }
      }
      results[type] = {
        type,
        publicationId: intent.publicationId,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        targetOrigin,
        error: failure.message,
        reason: failure.code,
        intentStatus: unresolved.status
      };
    }
  }

  const orderedResults = Object.fromEntries(types.map((type) => [type, results[type]]));
  const allConfirmed = types.every((type) => {
    const status = (results[type] as { status?: string; statusState?: string } | undefined)?.statusState
      ?? (results[type] as { status?: string } | undefined)?.status;
    return status === 'CONFIRMED' || status === 'COMMITTED' || status === 'ALREADY_COMMITTED' || status === 'UNCHANGED';
  });
  return { targetOrigin, results: orderedResults as Record<SyncType, Record<string, unknown>>, allConfirmed };
}

export async function resumePublishing(options: {
  store?: SnapshotStore;
  bearerToken: string;
  types?: readonly SyncType[];
  environment?: NodeJS.ProcessEnv;
}): Promise<{ results: Record<string, unknown>; allResolved: boolean }> {
  const store = options.store ?? new SnapshotStore();
  if (!options.bearerToken) throw new SyncError('missing_token', 'Set WIKI_SYNC_IMPORT_TOKEN before resuming publication.');
  const types = options.types ?? REGISTRY_TYPES;
  const results: Record<string, unknown> = {};
  for (const type of types) {
    const intent = store.readIntent(type);
    if (!intent) {
      results[type] = { type, status: 'NO_INTENT', outcome: 'UNKNOWN', error: 'No persisted publication intent exists for this registry.' };
      continue;
    }
    if (intent.status === 'CONFIRMED' || intent.status === 'CONFLICT' || intent.status === 'FAILED') {
      results[type] = {
        type,
        publicationId: intent.publicationId,
        status: intent.outcome ?? intent.status,
        outcome: intent.outcome,
        statusState: intent.status,
        expectedRevision: intent.expectedRevision,
        confirmedRevision: intent.confirmedRevision,
        currentRevision: intent.currentRevision,
        currentChecksum: intent.currentChecksum,
        targetOrigin: intent.targetOrigin,
        reason: intent.reason,
        error: intent.lastError,
        receipt: intent.receipt,
        resumed: false
      };
      continue;
    }
    // Resuming must never rebase onto a newer revision or refetch Wiki data.
    resolveSyncTargetFromIntent(intent, options.environment ?? process.env);
    let snapshot: RegistrySnapshot;
    try {
      snapshot = await store.readSnapshotFile(type, intent.snapshotFile);
    } catch (error) {
      const failure = error instanceof SyncError ? error : new SyncError('snapshot_invalid', 'Referenced snapshot could not be loaded.');
      const updated: PublicationIntent = {
        ...intent,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        lastError: `Cannot resume without the original snapshot: ${failure.message}`,
        updatedAt: Date.now()
      };
      store.writeIntent(updated);
      results[type] = {
        type,
        publicationId: intent.publicationId,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        targetOrigin: intent.targetOrigin,
        error: updated.lastError,
        resumed: false
      };
      continue;
    }
    if (snapshot.contentChecksum !== intent.snapshotChecksum || snapshot.recordCount !== intent.recordCount) {
      const updated: PublicationIntent = {
        ...intent,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        lastError: 'Referenced snapshot checksum or record count does not match the persisted intent.',
        updatedAt: Date.now()
      };
      store.writeIntent(updated);
      results[type] = {
        type,
        publicationId: intent.publicationId,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        targetOrigin: intent.targetOrigin,
        error: updated.lastError,
        resumed: false
      };
      continue;
    }
    try {
      const sent = await sendPublicationIntent(store, snapshot, intent, options.bearerToken);
      results[type] = { ...sent.result, resumed: true };
    } catch (error) {
      const failure = error instanceof SyncError ? error : new SyncError('unexpected_error', 'Unexpected publishing failure.');
      const updated: PublicationIntent = {
        ...intent,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        lastError: failure.message,
        updatedAt: Date.now()
      };
      try {
        store.writeIntent(updated);
      } catch {
        // Report the send failure even if the state update cannot be persisted.
      }
      results[type] = {
        type,
        publicationId: intent.publicationId,
        status: 'UNKNOWN',
        outcome: 'UNKNOWN',
        expectedRevision: intent.expectedRevision,
        targetOrigin: intent.targetOrigin,
        error: failure.message,
        reason: failure.code,
        resumed: true
      };
    }
  }
  const allResolved = types.every((type) => {
    const result = results[type] as { status?: string; statusState?: string } | undefined;
    const status = result?.statusState ?? result?.status;
    return status === 'CONFIRMED' || status === 'COMMITTED' || status === 'ALREADY_COMMITTED' || status === 'UNCHANGED';
  });
  return { results, allResolved };
}

export async function previewSnapshots(options: {
  store?: SnapshotStore;
  targetOrigin?: string;
  types?: readonly SyncType[];
} = {}) {
  const store = options.store ?? new SnapshotStore();
  const types = options.types ?? REGISTRY_TYPES;
  const snapshots: Record<string, unknown> = {};
  for (const type of types) {
    const snapshot = await store.readLatestSnapshot(type);
    if (!snapshot) {
      snapshots[type] = null;
      continue;
    }
    const elementCounts: Record<string, number> = {};
    for (const record of snapshot.records) elementCounts[record.element] = (elementCounts[record.element] ?? 0) + 1;
    const publicationId = options.targetOrigin
      ? readMatchingPublicationId(store, type, snapshot, options.targetOrigin)
      : undefined;
    snapshots[type] = {
      file: snapshot.file,
      createdAt: snapshot.createdAt,
      recordCount: snapshot.recordCount,
      contentChecksum: snapshot.contentChecksum,
      schemaVersion: snapshot.schemaVersion,
      elements: elementCounts,
      publicationId
    };
  }
  const intents: Record<string, unknown> = {};
  for (const type of types) {
    try {
      const intent = store.readIntent(type);
      intents[type] = intent ? {
        publicationId: intent.publicationId,
        status: intent.status,
        outcome: intent.outcome,
        expectedRevision: intent.expectedRevision,
        confirmedRevision: intent.confirmedRevision,
        targetOrigin: intent.targetOrigin,
        snapshotFile: intent.snapshotFile,
        updatedAt: intent.updatedAt
      } : null;
    } catch (error) {
      intents[type] = { error: error instanceof Error ? error.message : 'Publication intent could not be read.' };
    }
  }
  return { stateDir: store.rootDir, targetOrigin: options.targetOrigin, snapshots, intents };
}

function readMatchingPublicationId(store: SnapshotStore, type: SyncType, snapshot: RegistrySnapshot, targetOrigin: string) {
  try {
    const intent = store.readIntent(type);
    return intent?.targetOrigin === targetOrigin
      && intent.snapshotFile === snapshot.file
      && intent.snapshotChecksum === snapshot.contentChecksum
      ? intent.publicationId
      : undefined;
  } catch {
    return undefined;
  }
}

export async function getSyncStatus(options: {
  store?: SnapshotStore;
  targetOrigin?: string;
  bearerToken?: string;
  types?: readonly SyncType[];
} = {}) {
  const store = options.store ?? new SnapshotStore();
  const types = options.types ?? REGISTRY_TYPES;
  const local: Record<string, unknown> = {};
  for (const type of types) {
    const snapshot = await store.readLatestSnapshot(type);
    let intent: PublicationIntent | null = null;
    let intentError: string | undefined;
    try {
      intent = store.readIntent(type);
    } catch (error) {
      intentError = error instanceof Error ? error.message : 'Publication intent could not be read.';
    }
    let remote: unknown = null;
    let remoteError: string | undefined;
    if (options.targetOrigin && options.bearerToken) {
      try {
        const status = await fetchRemoteRegistryStatus(options.targetOrigin, type, options.bearerToken);
        remote = {
          revision: status.revision,
          contentChecksum: status.contentChecksum ?? null,
          publicationId: status.publicationId ?? null,
          receipt: status.receipt ?? null,
          intentMatchesHead: intent ? status.publicationId === intent.publicationId : undefined
        };
      } catch (error) {
        remoteError = error instanceof Error ? error.message : 'Registry status lookup failed.';
      }
    }
    local[type] = {
      snapshot: snapshot ? {
        file: snapshot.file,
        createdAt: snapshot.createdAt,
        recordCount: snapshot.recordCount,
        contentChecksum: snapshot.contentChecksum
      } : null,
      intent: intent ? {
        publicationId: intent.publicationId,
        status: intent.status,
        outcome: intent.outcome,
        expectedRevision: intent.expectedRevision,
        confirmedRevision: intent.confirmedRevision,
        currentRevision: intent.currentRevision,
        currentChecksum: intent.currentChecksum,
        targetOrigin: intent.targetOrigin,
        snapshotFile: intent.snapshotFile,
        reason: intent.reason,
        lastError: intent.lastError,
        receipt: intent.receipt,
        updatedAt: intent.updatedAt
      } : null,
      ...(intentError ? { intentError } : {}),
      remote,
      ...(remoteError ? { remoteError } : {})
    };
  }
  return { stateDir: store.rootDir, targetOrigin: options.targetOrigin ?? null, registries: local };
}

export async function runVerifiedSync(options: {
  store?: SnapshotStore;
  targetOrigin: string;
  bearerToken: string;
  delayMs?: number;
}) {
  const prepared = await prepareSnapshots({ store: options.store, delayMs: options.delayMs });
  const published = await publishPreparedSnapshots({
    store: options.store ?? new SnapshotStore(),
    targetOrigin: options.targetOrigin,
    bearerToken: options.bearerToken
  });
  return { ...published, snapshots: prepared.snapshots, stateDir: prepared.stateDir };
}

function selectedTypes(values: Record<string, unknown>): readonly SyncType[] | undefined {
  if (values.type === undefined) return undefined;
  if (typeof values.type !== 'string' || !(REGISTRY_TYPES as readonly string[]).includes(values.type)) {
    throw new SyncError('invalid_type', 'Expected --type to be characters, weapons, or summons.');
  }
  return [values.type as SyncType];
}

export async function runLegacyCli(values: Record<string, unknown>) {
  const typeValue = values.type ?? 'characters';
  if (typeof typeValue !== 'string' || !(REGISTRY_TYPES as readonly string[]).includes(typeValue)) throw new SyncError('invalid_type', 'Expected --type to be characters, weapons, or summons.');
  if (typeof values.url !== 'string' || !values.url) throw new SyncError('missing_target_url', 'Set TARGET_URL or pass --url with an explicit application URL.');
  if (typeof values.delay !== 'string') throw new SyncError('invalid_delay', '--delay must be an integer from 0 to 60000 milliseconds.');
  const type = typeValue as SyncType;
  const dryRun = values['dry-run'] === true;
  const targetUrl = values.url;
  const delayMs = Number(values.delay);
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 60_000) throw new SyncError('invalid_delay', '--delay must be an integer from 0 to 60000 milliseconds.');
  if (values.env !== undefined) {
    if (typeof values.env !== 'string') throw new SyncError('invalid_environment', 'Expected --env to be staging or production.');
    resolveSyncTarget({ env: values.env, url: targetUrl, requireUrl: true });
  } else if (!dryRun) {
    resolveSyncTarget({ url: targetUrl, requireUrl: true });
  }

  const startedAt = Date.now();
  logEvent('wiki_sync.run', { type, phase: 'start', status: 'running', dryRun });
  const result = await runSync({
    type,
    targetUrl,
    bearerToken: process.env.WIKI_SYNC_IMPORT_TOKEN,
    dryRun,
    delayMs
  });
  logEvent('wiki_sync.run', { type, phase: dryRun ? 'dry_run' : 'complete', status: 'success', rows: result.rows, durationMs: Date.now() - startedAt });
  return result;
}

async function runCliCommand(command: string, values: Record<string, unknown>) {
  const delayMs = Number(values.delay);
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 60_000) throw new SyncError('invalid_delay', '--delay must be an integer from 0 to 60000 milliseconds.');
  const store = new SnapshotStore();
  if ((command === 'prepare' || command === 'publish' || command === 'sync') && values.type !== undefined) {
    throw new SyncError('invalid_arguments', 'The --type option is not supported for full-registry commands.');
  }
  if (command === 'prepare') {
    const result = await prepareSnapshots({ store, delayMs });
    console.log(JSON.stringify({ event: 'wiki_sync.prepare', status: 'complete', ...result }));
    return result;
  }
  if (command === 'preview') {
    const url = typeof values.url === 'string' ? values.url : undefined;
    const env = typeof values.env === 'string' ? values.env : undefined;
    const target = url || env ? resolveSyncTarget({ env, url }) : undefined;
    const result = await previewSnapshots({ store, targetOrigin: target?.origin, types: selectedTypes(values) });
    console.log(JSON.stringify({ event: 'wiki_sync.preview', status: 'complete', environment: target?.environment, ...result }));
    return result;
  }
  if (command === 'publish') {
    const target = resolveSyncTarget({ env: typeof values.env === 'string' ? values.env : 'staging', url: typeof values.url === 'string' ? values.url : undefined });
    const result = await publishPreparedSnapshots({
      store,
      targetOrigin: target.origin,
      bearerToken: process.env.WIKI_SYNC_IMPORT_TOKEN ?? ''
    });
    console.log(JSON.stringify({ event: 'wiki_sync.publish', status: result.allConfirmed ? 'complete' : 'incomplete', environment: target.environment, ...result }));
    if (!result.allConfirmed) process.exitCode = 1;
    return result;
  }
  if (command === 'resume') {
    const result = await resumePublishing({ store, bearerToken: process.env.WIKI_SYNC_IMPORT_TOKEN ?? '', types: selectedTypes(values) });
    console.log(JSON.stringify({ event: 'wiki_sync.resume', status: result.allResolved ? 'complete' : 'incomplete', ...result }));
    if (!result.allResolved) process.exitCode = 1;
    return result;
  }
  if (command === 'status') {
    const url = typeof values.url === 'string' ? values.url : undefined;
    const env = typeof values.env === 'string' ? values.env : undefined;
    const target = url || env ? resolveSyncTarget({ env: env ?? (url ? 'staging' : undefined), url }) : undefined;
    const result = await getSyncStatus({
      store,
      targetOrigin: target?.origin,
      bearerToken: process.env.WIKI_SYNC_IMPORT_TOKEN,
      types: selectedTypes(values)
    });
    console.log(JSON.stringify({ event: 'wiki_sync.status', status: 'complete', ...result }));
    return result;
  }
  if (command === 'sync') {
    const target = resolveSyncTarget({ env: typeof values.env === 'string' ? values.env : 'staging', url: typeof values.url === 'string' ? values.url : undefined });
    if (!process.env.WIKI_SYNC_IMPORT_TOKEN) throw new SyncError('missing_token', 'Set WIKI_SYNC_IMPORT_TOKEN before submitting an import.');
    const result = await runVerifiedSync({
      store,
      targetOrigin: target.origin,
      bearerToken: process.env.WIKI_SYNC_IMPORT_TOKEN,
      delayMs
    });
    console.log(JSON.stringify({ event: 'wiki_sync.sync', status: result.allConfirmed ? 'complete' : 'incomplete', environment: target.environment, ...result }));
    if (!result.allConfirmed) process.exitCode = 1;
    return result;
  }
  throw new SyncError('invalid_arguments', 'Unsupported sync command.');
}

async function runUnderLock() {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: Bun.argv.slice(2),
      allowPositionals: true,
      options: {
        type: { type: 'string' },
        url: { type: 'string', default: process.env.TARGET_URL },
        env: { type: 'string' },
        delay: { type: 'string', default: '1000' },
        'dry-run': { type: 'boolean', default: false }
      },
      strict: true
    });
  } catch {
    throw new SyncError('invalid_arguments', 'Unsupported or malformed CLI arguments.');
  }
  const values = parsed.values as Record<string, unknown>;
  const positionalCommand = parsed.positionals[0];
  if (positionalCommand) {
    if (parsed.positionals.length > 1) throw new SyncError('invalid_arguments', 'Unexpected extra positional arguments.');
    if (!['prepare', 'preview', 'publish', 'status', 'resume', 'sync'].includes(positionalCommand)) {
      throw new SyncError('invalid_arguments', 'Expected command prepare, preview, publish, status, resume, or sync.');
    }
    logEvent('wiki_sync.run', { phase: 'start', status: 'running', command: positionalCommand });
    try {
      await runCliCommand(positionalCommand, values);
    } catch (error) {
      const failure = error instanceof SyncError ? error : new SyncError('unexpected_error', 'Synchronization failed unexpectedly.');
      logEvent('wiki_sync.run', { phase: 'complete', status: 'failed', command: positionalCommand, errorCode: failure.code, message: failure.message, httpStatus: failure.status });
      process.exitCode = 1;
    }
    return;
  }
  const startedAt = Date.now();
  logEvent('wiki_sync.run', { type: typeof values.type === 'string' ? values.type : 'characters', phase: 'start', status: 'running', dryRun: values['dry-run'] === true });
  try {
    await runLegacyCli(values);
  } catch (error) {
    const failure = error instanceof SyncError ? error : new SyncError('unexpected_error', 'Synchronization failed unexpectedly.');
    logEvent('wiki_sync.run', { type: typeof values.type === 'string' ? values.type : undefined, phase: 'complete', status: 'failed', errorCode: failure.code, message: failure.message, httpStatus: failure.status, durationMs: Date.now() - startedAt });
    process.exitCode = 1;
  }
}

function isLockedChild(lockPath: string) {
  if (process.env.MIKHAGBF_WIKI_SYNC_LOCKED !== '1') return false;
  try {
    // The environment marker is public; only trust it across our exact flock/timeout child chain.
    const parentPid = process.ppid;
    const parentArgs = readFileSync(`/proc/${parentPid}/cmdline`, 'utf8').split('\0').filter(Boolean);
    const parentExecutable = readlinkSync(`/proc/${parentPid}/exe`).split('/').pop();
    const parentStat = readFileSync(`/proc/${parentPid}/stat`, 'utf8');
    const flockPid = Number(parentStat.slice(parentStat.lastIndexOf(')') + 2).split(' ')[1]);
    if (!Number.isInteger(flockPid) || flockPid < 2) return false;
    const flockArgs = readFileSync(`/proc/${flockPid}/cmdline`, 'utf8').split('\0').filter(Boolean);
    const flockExecutable = readlinkSync(`/proc/${flockPid}/exe`).split('/').pop();
    return parentExecutable === 'timeout'
      && parentArgs[0] === 'timeout'
      && parentArgs[1] === '--kill-after=5s'
      && parentArgs[2] === '10m'
      && parentArgs[3] === process.execPath
      && parentArgs[4] === process.argv[1]
      && flockExecutable === 'flock'
      && flockArgs[0] === 'flock'
      && flockArgs[1] === '-n'
      && flockArgs[2] === '-E'
      && flockArgs[3] === '75'
      && flockArgs[4] === lockPath
      && flockArgs[5] === 'timeout';
  } catch {
    return false;
  }
}

async function main() {
  const lockDirectory = process.env.XDG_RUNTIME_DIR ? join(process.env.XDG_RUNTIME_DIR, 'mikhagbf') : join(homedir(), '.cache', 'mikhagbf');
  const lockPath = join(lockDirectory, 'sync-wiki.lock');
  if (isLockedChild(lockPath)) return runUnderLock();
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
  void main().catch((error) => {
    const failure = error instanceof SyncError ? error : new SyncError('lock_unavailable', 'Could not acquire the synchronization lock.');
    logEvent('wiki_sync.run', { phase: 'complete', status: 'failed', errorCode: failure.code, message: failure.message });
    process.exitCode = 1;
  });
}
