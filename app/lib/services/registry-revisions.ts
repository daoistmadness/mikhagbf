import { and, desc, eq, notInArray, sql } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { registrySyncHeads, registrySyncReceipts } from '../../db/schema';
import type { RegistryImportType } from '../registry-normalization';

export const REGISTRY_RECEIPT_HISTORY_LIMIT = 50;

export interface RegistrySyncHead {
  registryType: RegistryImportType;
  revision: number;
  contentChecksum: string | null;
  publicationId: string | null;
  targetOrigin: string | null;
  updatedAt: number;
}

export interface RegistrySyncReceipt {
  registryType: RegistryImportType;
  publicationId: string;
  revision: number;
  contentChecksum: string;
  recordCount: number;
  schemaVersion: number;
  targetOrigin: string;
  createdAt: number;
}

export async function readRegistryHead(db: AppDb, type: RegistryImportType): Promise<RegistrySyncHead | null> {
  const row = await db.select().from(registrySyncHeads).where(eq(registrySyncHeads.registryType, type)).get();
  return (row as RegistrySyncHead | undefined) ?? null;
}

export async function readRegistryReceipt(db: AppDb, type: RegistryImportType, publicationId: string): Promise<RegistrySyncReceipt | null> {
  const row = await db.select().from(registrySyncReceipts).where(and(
    eq(registrySyncReceipts.registryType, type),
    eq(registrySyncReceipts.publicationId, publicationId)
  )).get();
  return (row as RegistrySyncReceipt | undefined) ?? null;
}

export async function listRegistryReceipts(db: AppDb, type: RegistryImportType, limit = 10) {
  return await db.select().from(registrySyncReceipts)
    .where(eq(registrySyncReceipts.registryType, type))
    .orderBy(desc(registrySyncReceipts.revision), desc(registrySyncReceipts.createdAt))
    .limit(limit) as RegistrySyncReceipt[];
}

/**
 * Any direct registry mutation (admin create/update/delete, backup restore)
 * advances the revision and clears the accepted checksum so an older
 * versioned snapshot cannot overwrite newer registry state.
 */
export function buildRegistryHeadInvalidationStatement(db: AppDb, type: RegistryImportType, now: number) {
  return db.insert(registrySyncHeads).values({
    registryType: type,
    revision: 1,
    contentChecksum: null,
    publicationId: null,
    targetOrigin: null,
    updatedAt: now
  }).onConflictDoUpdate({
    target: registrySyncHeads.registryType,
    set: {
      revision: sql`${registrySyncHeads.revision} + 1`,
      contentChecksum: null,
      publicationId: null,
      targetOrigin: null,
      updatedAt: now
    }
  });
}

export function buildUnversionedHeadAdvanceStatement(db: AppDb, type: RegistryImportType, contentChecksum: string, now: number) {
  return db.insert(registrySyncHeads).values({
    registryType: type,
    revision: 1,
    contentChecksum,
    publicationId: null,
    targetOrigin: null,
    updatedAt: now
  }).onConflictDoUpdate({
    target: registrySyncHeads.registryType,
    set: {
      revision: sql`${registrySyncHeads.revision} + 1`,
      contentChecksum,
      publicationId: null,
      targetOrigin: null,
      updatedAt: now
    }
  });
}

export function buildReceiptPruneStatement(db: AppDb, type: RegistryImportType) {
  const kept = db.select({ publicationId: registrySyncReceipts.publicationId })
    .from(registrySyncReceipts)
    .where(eq(registrySyncReceipts.registryType, type))
    .orderBy(desc(registrySyncReceipts.revision), desc(registrySyncReceipts.createdAt), desc(registrySyncReceipts.publicationId))
    .limit(REGISTRY_RECEIPT_HISTORY_LIMIT);
  return db.delete(registrySyncReceipts).where(and(
    eq(registrySyncReceipts.registryType, type),
    notInArray(registrySyncReceipts.publicationId, kept)
  ));
}
