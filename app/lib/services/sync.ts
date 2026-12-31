import { and, eq, sql } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { characters, registrySyncHeads, registrySyncReceipts, summons, weapons } from '../../db/schema';
import { executeAtomicBatch } from '../db-batch';
import {
  canonicalizeRegistryRecords,
  computeRegistryPublicationId,
  computeRegistryContentChecksum,
  normalizeRegistryRows,
  type RegistryImportType,
  type NormalizedRegistryRecord,
  type RegistryImportRow
} from '../registry-normalization';
import {
  REGISTRY_SYNC_SCHEMA_VERSION,
  type RegistryPublication
} from '../validation/wiki-sync';
import {
  buildReceiptPruneStatement,
  buildUnversionedHeadAdvanceStatement,
  readRegistryHead,
  readRegistryReceipt,
  type RegistrySyncReceipt
} from './registry-revisions';

export type ImportType = RegistryImportType;
const CHUNK_SIZE = 10;

export function chunkArray<T>(items: T[], size = CHUNK_SIZE) {
  if (!Number.isInteger(size) || size <= 0) throw new Error(`Invalid chunk size: ${size}`);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export function createImportSuccessResponse(type: ImportType, received: number, processed: number, chunks: number, durationMs: number) {
  return { success: true, type, received, processed, duplicates: received - processed, upserted: processed, failed: 0, total: processed, inserted: 0, updated: processed, chunks, chunkSize: CHUNK_SIZE, durationMs };
}

function buildRegistryUpsertStatements(db: AppDb, type: ImportType, normalized: NormalizedRegistryRecord[], now: number) {
  const chunks = chunkArray(normalized);
  const statements = chunks.map((chunk) => {
    if (type === 'characters') return db.insert(characters).values(chunk as unknown as (typeof characters.$inferInsert)[]).onConflictDoUpdate({ target: characters.name, set: { element: sql`excluded.element`, version: sql`excluded.version`, wikiDetails: sql`coalesce(excluded.wiki_details, ${characters.wikiDetails})`, imageFile: sql`coalesce(excluded.image_file, ${characters.imageFile})`, imageUrl: sql`coalesce(excluded.image_url, ${characters.imageUrl})`, imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${characters.imageSyncedAt})`, updatedAt: now } });
    if (type === 'weapons') return db.insert(weapons).values(chunk as unknown as (typeof weapons.$inferInsert)[]).onConflictDoUpdate({ target: weapons.name, set: { element: sql`excluded.element`, type: sql`excluded.type`, series: sql`excluded.series`, imageFile: sql`coalesce(excluded.image_file, ${weapons.imageFile})`, imageUrl: sql`coalesce(excluded.image_url, ${weapons.imageUrl})`, imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${weapons.imageSyncedAt})`, updatedAt: now } });
    return db.insert(summons).values(chunk as unknown as (typeof summons.$inferInsert)[]).onConflictDoUpdate({ target: summons.name, set: { element: sql`excluded.element`, series: sql`excluded.series`, imageFile: sql`coalesce(excluded.image_file, ${summons.imageFile})`, imageUrl: sql`coalesce(excluded.image_url, ${summons.imageUrl})`, imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${summons.imageSyncedAt})`, updatedAt: now } });
  });
  return { chunks, statements };
}

export async function importRegistryRows(db: AppDb, type: ImportType, rows: RegistryImportRow[]) {
  if (rows.length === 0) throw new Error('Registry import requires at least one row.');
  const startedAt = Date.now();
  const now = startedAt;
  const normalized = normalizeRegistryRows(type, rows, { now });
  const contentChecksum = await computeRegistryContentChecksum(type, normalized);
  const { chunks, statements } = buildRegistryUpsertStatements(db, type, normalized, now);
  await executeAtomicBatch(db, [
    ...statements,
    buildUnversionedHeadAdvanceStatement(db, type, contentChecksum, now)
  ]);
  return createImportSuccessResponse(type, rows.length, normalized.length, chunks.length, Date.now() - startedAt);
}

export type PublicationStatus = 'COMMITTED' | 'ALREADY_COMMITTED' | 'UNCHANGED' | 'CONFLICT' | 'INVALID';

export interface PublicationResult {
  success: boolean;
  status: PublicationStatus;
  type: ImportType;
  targetOrigin?: string;
  publicationId?: string;
  revision?: number;
  contentChecksum?: string;
  recordCount?: number;
  received?: number;
  processed?: number;
  duplicates?: number;
  upserted?: number;
  inserted?: number;
  updated?: number;
  failed?: number;
  total?: number;
  chunks?: number;
  chunkSize?: number;
  durationMs?: number;
  receipt?: RegistrySyncReceipt | null;
  registryWritesSkipped?: boolean;
  currentRevision?: number;
  currentChecksum?: string | null;
  error?: string;
  code?: string;
}

function invalid(type: ImportType, code: string, message: string, targetOrigin?: string): PublicationResult {
  return { success: false, status: 'INVALID', type, targetOrigin, code, error: message };
}

function publicationEcho(type: ImportType, rows: number, processed: number, chunks: number, durationMs: number, publicationId: string, revision: number, contentChecksum: string, targetOrigin: string, receipt: RegistrySyncReceipt | null, upserted: number) {
  return {
    type,
    received: rows,
    processed,
    duplicates: rows - processed,
    upserted,
    failed: 0,
    total: processed,
    inserted: 0,
    updated: upserted,
    chunks,
    chunkSize: CHUNK_SIZE,
    durationMs,
    publicationId,
    revision,
    contentChecksum,
    recordCount: processed,
    targetOrigin,
    receipt
  };
}

function receiptEcho(type: ImportType, receipt: RegistrySyncReceipt) {
  return {
    registryType: receipt.registryType,
    publicationId: receipt.publicationId,
    revision: receipt.revision,
    contentChecksum: receipt.contentChecksum,
    recordCount: receipt.recordCount,
    schemaVersion: receipt.schemaVersion,
    targetOrigin: receipt.targetOrigin,
    createdAt: receipt.createdAt
  };
}

export async function publishRegistrySnapshot(
  db: AppDb,
  type: ImportType,
  publication: RegistryPublication,
  rows: RegistryImportRow[],
  serverTargetOrigin: string
): Promise<PublicationResult> {
  const startedAt = Date.now();
  const now = startedAt;

  if (publication.registry !== type) return invalid(type, 'registry_mismatch', 'Publication registry does not match the import route.', serverTargetOrigin);
  if (publication.schemaVersion !== REGISTRY_SYNC_SCHEMA_VERSION) return invalid(type, 'unsupported_schema_version', 'Unsupported publication schema version.', serverTargetOrigin);
  if (publication.targetOrigin !== serverTargetOrigin) return invalid(type, 'target_mismatch', 'Publication target does not match this application target.', serverTargetOrigin);
  if (rows.length === 0) return invalid(type, 'empty_registry', 'Registry publication requires at least one row.', serverTargetOrigin);

  let normalized: NormalizedRegistryRecord[];
  try {
    normalized = normalizeRegistryRows(type, rows, { now });
  } catch (error) {
    return invalid(type, 'invalid_rows', error instanceof Error ? error.message : 'Registry rows failed normalization.', serverTargetOrigin);
  }
  const canonical = canonicalizeRegistryRecords(type, normalized);
  if (canonical.length === 0) return invalid(type, 'empty_registry', 'Registry publication requires at least one record.', serverTargetOrigin);
  const contentChecksum = await computeRegistryContentChecksum(type, canonical);
  if (contentChecksum !== publication.contentChecksum) {
    return invalid(type, 'checksum_mismatch', 'Server-recomputed registry checksum does not match the publication checksum.', serverTargetOrigin);
  }
  if (canonical.length !== publication.recordCount) {
    return invalid(type, 'record_count_mismatch', 'Server-recomputed record count does not match the publication record count.', serverTargetOrigin);
  }
  const expectedPublicationId = await computeRegistryPublicationId({
    registry: type,
    schemaVersion: publication.schemaVersion,
    contentChecksum,
    targetOrigin: serverTargetOrigin,
    expectedRevision: publication.expectedRevision
  });
  if (publication.id !== expectedPublicationId) {
    return invalid(type, 'publication_id_reused', 'Publication identity does not match its registry content and target.', serverTargetOrigin);
  }

  const existingReceipt = await readRegistryReceipt(db, type, publication.id);
  if (existingReceipt) {
    const matches = existingReceipt.contentChecksum === contentChecksum
      && existingReceipt.recordCount === canonical.length
      && existingReceipt.schemaVersion === publication.schemaVersion
      && existingReceipt.targetOrigin === serverTargetOrigin
      && existingReceipt.registryType === type;
    if (!matches) return invalid(type, 'publication_id_reused', 'Publication identity was already used with different content or metadata.', serverTargetOrigin);
    return {
      success: true,
      status: 'ALREADY_COMMITTED',
      ...publicationEcho(type, rows.length, canonical.length, 0, Date.now() - startedAt, existingReceipt.publicationId, existingReceipt.revision, existingReceipt.contentChecksum, serverTargetOrigin, receiptEcho(type, existingReceipt), 0)
    };
  }

  const head = await readRegistryHead(db, type);
  const currentRevision = head?.revision ?? 0;
  if (publication.expectedRevision !== currentRevision) {
    return {
      success: false,
      status: 'CONFLICT',
      type,
      targetOrigin: serverTargetOrigin,
      publicationId: publication.id,
      currentRevision,
      currentChecksum: head?.contentChecksum ?? null,
      code: 'revision_conflict',
      error: 'Expected registry revision no longer matches the current registry revision.'
    };
  }

  const insertReceiptStatement = (revision: number) => db.insert(registrySyncReceipts).values({
    registryType: type,
    publicationId: publication.id,
    revision,
    contentChecksum,
    recordCount: canonical.length,
    schemaVersion: publication.schemaVersion,
    targetOrigin: serverTargetOrigin,
    createdAt: now
  });

  if (head && head.contentChecksum === contentChecksum) {
    const statements = [
      db.update(registrySyncHeads).set({
        publicationId: publication.id,
        targetOrigin: serverTargetOrigin,
        updatedAt: now
      }).where(and(
        eq(registrySyncHeads.registryType, type),
        eq(registrySyncHeads.revision, publication.expectedRevision),
        eq(registrySyncHeads.contentChecksum, contentChecksum)
      )),
      insertReceiptStatement(publication.expectedRevision),
      buildReceiptPruneStatement(db, type)
    ];
    const unchangedReceipt: RegistrySyncReceipt = {
      registryType: type,
      publicationId: publication.id,
      revision: publication.expectedRevision,
      contentChecksum,
      recordCount: canonical.length,
      schemaVersion: publication.schemaVersion,
      targetOrigin: serverTargetOrigin,
      createdAt: now
    };
    try {
      await executeAtomicBatch(db, statements);
    } catch (error) {
      const racedReceipt = await readRegistryReceipt(db, type, publication.id);
      if (racedReceipt) {
        if (racedReceipt.contentChecksum === contentChecksum && racedReceipt.recordCount === canonical.length && racedReceipt.schemaVersion === publication.schemaVersion && racedReceipt.targetOrigin === serverTargetOrigin) {
          return {
            success: true,
            status: 'ALREADY_COMMITTED',
            ...publicationEcho(type, rows.length, canonical.length, 0, Date.now() - startedAt, racedReceipt.publicationId, racedReceipt.revision, racedReceipt.contentChecksum, serverTargetOrigin, receiptEcho(type, racedReceipt), 0)
          };
        }
        return invalid(type, 'publication_id_reused', 'Publication identity was already used with different content or metadata.', serverTargetOrigin);
      }
      const racedHead = await readRegistryHead(db, type);
      if ((racedHead?.revision ?? 0) !== publication.expectedRevision) {
        return {
          success: false,
          status: 'CONFLICT',
          type,
          targetOrigin: serverTargetOrigin,
          publicationId: publication.id,
          currentRevision: racedHead?.revision ?? 0,
          currentChecksum: racedHead?.contentChecksum ?? null,
          code: 'revision_conflict',
          error: 'Expected registry revision no longer matches the current registry revision.'
        };
      }
      throw error;
    }
    return {
      success: true,
      status: 'UNCHANGED',
      ...publicationEcho(type, rows.length, canonical.length, 0, Date.now() - startedAt, publication.id, publication.expectedRevision, contentChecksum, serverTargetOrigin, receiptEcho(type, unchangedReceipt), 0),
      registryWritesSkipped: true
    };
  }

  const targetRevision = publication.expectedRevision + 1;
  const { chunks, statements: registryStatements } = buildRegistryUpsertStatements(db, type, normalized, now);
  const statements = [
    db.insert(registrySyncHeads).values({
      registryType: type,
      revision: 0,
      contentChecksum: null,
      publicationId: null,
      targetOrigin: serverTargetOrigin,
      updatedAt: now
    }).onConflictDoNothing(),
    db.update(registrySyncHeads).set({
      revision: targetRevision,
      contentChecksum,
      publicationId: publication.id,
      targetOrigin: serverTargetOrigin,
      updatedAt: now
    }).where(and(
      eq(registrySyncHeads.registryType, type),
      eq(registrySyncHeads.revision, publication.expectedRevision)
    )),
    ...registryStatements,
    insertReceiptStatement(targetRevision),
    buildReceiptPruneStatement(db, type)
  ];

  try {
    await executeAtomicBatch(db, statements);
  } catch (error) {
    const racedReceipt = await readRegistryReceipt(db, type, publication.id);
    if (racedReceipt) {
      if (racedReceipt.contentChecksum === contentChecksum && racedReceipt.recordCount === canonical.length && racedReceipt.schemaVersion === publication.schemaVersion && racedReceipt.targetOrigin === serverTargetOrigin) {
        return {
          success: true,
          status: 'ALREADY_COMMITTED',
          ...publicationEcho(type, rows.length, canonical.length, chunks.length, Date.now() - startedAt, racedReceipt.publicationId, racedReceipt.revision, racedReceipt.contentChecksum, serverTargetOrigin, receiptEcho(type, racedReceipt), 0)
        };
      }
      return invalid(type, 'publication_id_reused', 'Publication identity was already used with different content or metadata.', serverTargetOrigin);
    }
    const racedHead = await readRegistryHead(db, type);
    if ((racedHead?.revision ?? 0) !== publication.expectedRevision) {
      return {
        success: false,
        status: 'CONFLICT',
        type,
        targetOrigin: serverTargetOrigin,
        publicationId: publication.id,
        currentRevision: racedHead?.revision ?? 0,
        currentChecksum: racedHead?.contentChecksum ?? null,
        code: 'revision_conflict',
        error: 'Expected registry revision no longer matches the current registry revision.'
      };
    }
    throw error;
  }

  const receipt: RegistrySyncReceipt = {
    registryType: type,
    publicationId: publication.id,
    revision: targetRevision,
    contentChecksum,
    recordCount: canonical.length,
    schemaVersion: publication.schemaVersion,
    targetOrigin: serverTargetOrigin,
    createdAt: now
  };
  return {
    success: true,
    status: 'COMMITTED',
    ...publicationEcho(type, rows.length, canonical.length, chunks.length, Date.now() - startedAt, publication.id, targetRevision, contentChecksum, serverTargetOrigin, receiptEcho(type, receipt), canonical.length)
  };
}

/** Server-controlled target identity derived from deployed configuration, not the client payload. */
export function resolveRegistryTargetOrigin(request: Request, env: { PUBLIC_SITE_URL?: string }) {
  const configured = typeof env.PUBLIC_SITE_URL === 'string' ? env.PUBLIC_SITE_URL.trim() : '';
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall back to the observed request origin for local/test configurations.
    }
  }
  return new URL(request.url).origin;
}

export async function getRegistrySyncStatus(db: AppDb, type: ImportType, publicationId?: string) {
  const head = await readRegistryHead(db, type);
  const receipt = publicationId ? await readRegistryReceipt(db, type, publicationId) : null;
  return {
    type,
    revision: head?.revision ?? 0,
    contentChecksum: head?.contentChecksum ?? null,
    updatedAt: head?.updatedAt ?? null,
    publicationId: head?.publicationId ?? null,
    targetOrigin: head?.targetOrigin ?? null,
    receipt: receipt ? receiptEcho(type, receipt) : null
  };
}
