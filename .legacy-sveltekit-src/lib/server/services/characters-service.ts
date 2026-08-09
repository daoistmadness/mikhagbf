import { and, desc, eq, sql } from 'drizzle-orm';
import type { AppDb } from '$lib/db';
import { characterOwnership, characters, characterVersions, elements } from '../../../../schema';
import { serviceError, serviceOk, type ServiceResult } from './service-response';

import type { CharacterCreateInput, CharacterUpdateInput } from '../validation/registry';

type CharacterElement = (typeof elements)[number];
type CharacterVersion = (typeof characterVersions)[number];

type ListCharactersParams = {
  userId: string;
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

export async function listCharacters(db: AppDb, params: ListCharactersParams): Promise<ServiceResult<{ data: any[]; total: number; limit: number; offset: number }>> {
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
    filters.push(eq(characterOwnership.isOwned, true));
    filters.push(eq(characterOwnership.userId, params.userId));
  }
  if (params.name) {
    filters.push(sql`${characters.name} LIKE ${`%${params.name}%`}`);
  }

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(characters)
    .leftJoin(
      characterOwnership,
      and(
        eq(characterOwnership.characterId, characters.id),
        eq(characterOwnership.userId, params.userId)
      )
    )
    .where(filters.length > 0 ? and(...filters) : undefined);

  const rows = await db
    .select({
      id: characters.id,
      name: characters.name,
      element: characters.element,
      version: characters.version,
      wikiDetails: characters.wikiDetails,
      imageFile: characters.imageFile,
      imageUrl: characters.imageUrl,
      imageSyncedAt: characters.imageSyncedAt,
      createdAt: characters.createdAt,
      updatedAt: characters.updatedAt,
      isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
      notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
      level: sql<number>`coalesce(${characterOwnership.level}, 0)`,
      awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
      awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`,
      empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
      ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
      roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
      isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
    })
    .from(characters)
    .leftJoin(
      characterOwnership,
      and(
        eq(characterOwnership.characterId, characters.id),
        eq(characterOwnership.userId, params.userId)
      )
    )
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(characters.updatedAt), desc(characters.id))
    .limit(limit)
    .offset(offset);

  return serviceOk({ data: rows, total: count, limit, offset });
}

export async function createCharacter(db: AppDb, userId: string, body: CharacterCreateInput): Promise<ServiceResult<{ data: any }>> {
  const inserted = await db
    .insert(characters)
    .values({
      name: body.name,
      element: body.element,
      version: body.version,
      wikiDetails: null
    })
    .returning();

  const character = inserted[0];

  const hasOwnershipData = body.is_owned !== undefined || (body.notes && body.notes.trim().length > 0) ||
    body.level !== undefined || body.awakening_type !== undefined || body.awakening_level !== undefined ||
    body.emp_notes !== undefined || body.ring_earring_notes !== undefined || body.role_tags !== undefined ||
    body.is_favorite !== undefined;
  if (hasOwnershipData) {
    await db.insert(characterOwnership).values({
      userId,
      characterId: character.id,
      isOwned: body.is_owned ?? false,
      notes: body.notes ?? '',
      level: body.level ?? 0,
      awakeningType: body.awakening_type ?? '',
      awakeningLevel: body.awakening_level ?? 0,
      empNotes: body.emp_notes ?? '',
      ringEarringNotes: body.ring_earring_notes ?? '',
      roleTags: body.role_tags ?? '',
      isFavorite: body.is_favorite ?? false
    });
  }

  return serviceOk({
    data: {
      ...character,
      isOwned: body.is_owned ?? false,
      notes: body.notes ?? '',
      level: body.level ?? 0,
      awakeningType: body.awakening_type ?? '',
      awakeningLevel: body.awakening_level ?? 0,
      empNotes: body.emp_notes ?? '',
      ringEarringNotes: body.ring_earring_notes ?? '',
      roleTags: body.role_tags ?? '',
      isFavorite: body.is_favorite ?? false
    }
  });
}

export async function updateCharacter(db: AppDb, userId: string, body: CharacterUpdateInput): Promise<ServiceResult<{ data: any }>> {
  const updates: Partial<typeof characters.$inferInsert> = {};

  if (body.name !== undefined) updates.name = body.name;
  if (body.element !== undefined) updates.element = body.element;
  if (body.version !== undefined) updates.version = body.version;

  const now = Date.now();
  if (Object.keys(updates).length > 0) {
    updates.updatedAt = now;
    await db
      .update(characters)
      .set(updates)
      .where(eq(characters.id, body.id));
  }

  const hasOwnershipUpdates = body.is_owned !== undefined || body.notes !== undefined ||
    body.level !== undefined || body.awakening_type !== undefined || body.awakening_level !== undefined ||
    body.emp_notes !== undefined || body.ring_earring_notes !== undefined || body.role_tags !== undefined ||
    body.is_favorite !== undefined;
  if (hasOwnershipUpdates) {
    const existing = await db
      .select()
      .from(characterOwnership)
      .where(
        and(
          eq(characterOwnership.characterId, body.id),
          eq(characterOwnership.userId, userId)
        )
      )
      .limit(1)
      .then((rows) => rows[0] ?? null);

    if (existing) {
      const ownershipUpdates: Partial<typeof characterOwnership.$inferInsert> = {
        updatedAt: now
      };
      if (body.is_owned !== undefined) ownershipUpdates.isOwned = body.is_owned;
      if (body.notes !== undefined) ownershipUpdates.notes = body.notes;
      if (body.level !== undefined) ownershipUpdates.level = body.level;
      if (body.awakening_type !== undefined) ownershipUpdates.awakeningType = body.awakening_type;
      if (body.awakening_level !== undefined) ownershipUpdates.awakeningLevel = body.awakening_level;
      if (body.emp_notes !== undefined) ownershipUpdates.empNotes = body.emp_notes;
      if (body.ring_earring_notes !== undefined) ownershipUpdates.ringEarringNotes = body.ring_earring_notes;
      if (body.role_tags !== undefined) ownershipUpdates.roleTags = body.role_tags;
      if (body.is_favorite !== undefined) ownershipUpdates.isFavorite = body.is_favorite;

      await db
        .update(characterOwnership)
        .set(ownershipUpdates)
        .where(eq(characterOwnership.id, existing.id));
    } else {
      await db.insert(characterOwnership).values({
        userId,
        characterId: body.id,
        isOwned: body.is_owned ?? false,
        notes: body.notes ?? '',
        level: body.level ?? 0,
        awakeningType: body.awakening_type ?? '',
        awakeningLevel: body.awakening_level ?? 0,
        empNotes: body.emp_notes ?? '',
        ringEarringNotes: body.ring_earring_notes ?? '',
        roleTags: body.role_tags ?? '',
        isFavorite: body.is_favorite ?? false
      });
    }
  }

  // Get current merged record
  const [updatedRecord] = await db
    .select({
      id: characters.id,
      name: characters.name,
      element: characters.element,
      version: characters.version,
      wikiDetails: characters.wikiDetails,
      imageFile: characters.imageFile,
      imageUrl: characters.imageUrl,
      imageSyncedAt: characters.imageSyncedAt,
      createdAt: characters.createdAt,
      updatedAt: characters.updatedAt,
      isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
      notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
      level: sql<number>`coalesce(${characterOwnership.level}, 0)`,
      awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
      awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`,
      empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
      ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
      roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
      isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
    })
    .from(characters)
    .leftJoin(
      characterOwnership,
      and(
        eq(characterOwnership.characterId, characters.id),
        eq(characterOwnership.userId, userId)
      )
    )
    .where(eq(characters.id, body.id))
    .limit(1);

  if (!updatedRecord) {
    return serviceError(404, 'Character not found.');
  }

  return serviceOk({ data: updatedRecord });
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
