import { and, desc, eq, sql } from 'drizzle-orm';
import type { AppDb } from '$lib/db';
import { characters, characterVersions, elements } from '../../../../schema';
import { serviceError, serviceOk, type ServiceResult } from './service-response';

import type { CharacterCreateInput, CharacterUpdateInput } from '../validation/registry';

type CharacterElement = (typeof elements)[number];
type CharacterVersion = (typeof characterVersions)[number];

type ListCharactersParams = {
  limit?: number;
  offset?: number;
  element?: string | null;
  version?: string | null;
  ownedOnly?: boolean;
  name?: string | null;
};

function isValidElement(value: unknown): value is CharacterElement {
  return typeof value === 'string' && elements.includes(value as CharacterElement);
}

function isValidVersion(value: unknown): value is CharacterVersion {
  return typeof value === 'string' && characterVersions.includes(value as CharacterVersion);
}

export async function listCharacters(db: AppDb, params: ListCharactersParams): Promise<ServiceResult<{ data: typeof characters.$inferSelect[]; total: number; limit: number; offset: number }>> {
  const limit = Math.min(params.limit ?? 50, 100);
  const offset = Math.max(params.offset ?? 0, 0);
  const filters = [] as any[];

  if (params.element && params.element !== 'All') {
    if (!isValidElement(params.element)) return serviceError(400, 'Invalid element filter.');
    filters.push(eq(characters.element, params.element));
  }
  if (params.version && params.version !== 'All') {
    if (!isValidVersion(params.version)) return serviceError(400, 'Invalid version filter.');
    filters.push(eq(characters.version, params.version));
  }
  if (params.ownedOnly) {
    filters.push(eq(characters.isOwned, true));
  }
  if (params.name) {
    filters.push(sql`${characters.name} LIKE ${`%${params.name}%`}`);
  }

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(characters)
    .where(filters.length > 0 ? and(...filters) : undefined);

  const rows = await db
    .select()
    .from(characters)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(characters.updatedAt), desc(characters.id))
    .limit(limit)
    .offset(offset);

  return serviceOk({ data: rows, total: count, limit, offset });
}

export async function createCharacter(db: AppDb, body: CharacterCreateInput): Promise<ServiceResult<{ data: typeof characters.$inferSelect }>> {
  const inserted = await db
    .insert(characters)
    .values({
      name: body.name,
      element: body.element,
      version: body.version,
      notes: body.notes ?? '',
      isOwned: body.is_owned ?? false
    })
    .returning();

  return serviceOk({ data: inserted[0] });
}

export async function updateCharacter(db: AppDb, body: CharacterUpdateInput): Promise<ServiceResult<{ data: typeof characters.$inferSelect }>> {
  const updates: Partial<typeof characters.$inferInsert> = {};

  if (body.name !== undefined) updates.name = body.name;
  if (body.element !== undefined) updates.element = body.element;
  if (body.version !== undefined) updates.version = body.version;
  if (body.notes !== undefined) updates.notes = body.notes;
  if (body.is_owned !== undefined) updates.isOwned = body.is_owned;

  if (Object.keys(updates).length === 0) {
    return serviceError(400, 'No updatable fields provided.');
  }

  updates.updatedAt = Date.now();

  const updated = await db
    .update(characters)
    .set(updates)
    .where(eq(characters.id, body.id))
    .returning();

  if (updated.length === 0) {
    return serviceError(404, 'Character not found.');
  }

  return serviceOk({ data: updated[0] });
}

export async function deleteCharacter(db: AppDb, body: { id: number }): Promise<ServiceResult<{ data: { id: number } }>> {

  const deleted = await db
    .delete(characters)
    .where(eq(characters.id, body.id))
    .returning({ id: characters.id });

  if (deleted.length === 0) {
    return serviceError(404, 'Character not found.');
  }

  return serviceOk({ data: { id: deleted[0].id } });
}
