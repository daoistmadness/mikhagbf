import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { characterOwnership, characters } from '../../db/schema';
import type { AppDb } from '../auth';
import { executeAtomicBatch } from '../db-batch';
import { buildRegistryHeadInvalidationStatement } from './registry-revisions';

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const;
const versions = ['Standard', 'Grand', 'Eternal', 'Evoker', 'Summer', 'Yukata', '4 Saints', '12 Generals', 'Fantasy', 'Collab'] as const;

type CharacterFields = {
  id: number;
  name: string;
  element: string;
  version: string;
  wikiDetails: unknown;
  imageFile: string | null;
  imageUrl: string | null;
  imageSyncedAt: number | null;
  createdAt: number;
  updatedAt: number;
  isOwned: boolean;
  notes: string;
  level: number;
  awakeningType: string;
  awakeningLevel: number;
  empNotes: string;
  ringEarringNotes: string;
  roleTags: string;
  isFavorite: boolean;
};

type CharacterUpdateInput = Record<string, unknown> & { id: number };

function characterProjection() {
  return {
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
    level: sql<number>`coalesce(${characterOwnership.level}, 0)`.mapWith(Number),
    awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
    awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`.mapWith(Number),
    empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
    ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
    roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
    isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
  } as const;
}

function scopedCharacterQuery(db: AppDb, userId: string) {
  return db.select(characterProjection()).from(characters).leftJoin(
    characterOwnership,
    and(eq(characterOwnership.characterId, characters.id), eq(characterOwnership.userId, userId))
  );
}

export type CharacterListFilters = {
  element?: string;
  version?: string;
  ownedOnly?: boolean;
  name?: string;
};

export type CharacterListParams = CharacterListFilters & {
  limit: number;
  offset: number;
};

function characterFilters(userId: string, params: CharacterListFilters) {
  const filters = [] as ReturnType<typeof eq>[];
  if (params.element && params.element !== 'All') {
    if (!elements.includes(params.element as typeof elements[number])) throw new CharacterServiceError(400, 'Invalid element filter.');
    filters.push(eq(characters.element, params.element as typeof elements[number]));
  }
  if (params.version && params.version !== 'All') {
    if (!versions.includes(params.version as typeof versions[number])) throw new CharacterServiceError(400, 'Invalid version filter.');
    filters.push(eq(characters.version, params.version as typeof versions[number]));
  }
  if (params.ownedOnly) filters.push(eq(characterOwnership.isOwned, true), eq(characterOwnership.userId, userId));
  if (params.name?.trim()) filters.push(sql`${characters.name} LIKE ${`%${params.name.trim()}%`} `);
  return filters.length > 0 ? and(...filters) : undefined;
}

export async function listCharacters(db: AppDb, userId: string, params: CharacterListParams) {
  const limit = Math.min(Math.max(params.limit || 50, 1), 100);
  const offset = Math.max(params.offset || 0, 0);
  const where = characterFilters(userId, params);
  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(characters).leftJoin(
    characterOwnership,
    and(eq(characterOwnership.characterId, characters.id), eq(characterOwnership.userId, userId))
  ).where(where);
  const data = await scopedCharacterQuery(db, userId).where(where).orderBy(desc(characters.updatedAt), desc(characters.id)).limit(limit).offset(offset);
  return { data, total: Number(count), limit, offset };
}

export async function listAllCharactersForRoster(db: AppDb, userId: string, params: CharacterListFilters = {}) {
  const where = characterFilters(userId, params);
  const data = await scopedCharacterQuery(db, userId).where(where).orderBy(desc(characters.updatedAt), desc(characters.id));
  return { data, total: data.length, limit: data.length, offset: 0 };
}

export class CharacterServiceError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function createCharacter(db: AppDb, userId: string, body: Record<string, any>) {
  const ownershipFields = ['is_owned', 'notes', 'level', 'awakening_type', 'awakening_level', 'emp_notes', 'ring_earring_notes', 'role_tags', 'is_favorite'];
  const now = Date.now();
  const statements: unknown[] = [
    db.insert(characters).values({ name: body.name, element: body.element, version: body.version, wikiDetails: null })
  ];
  if (ownershipFields.some((key) => body[key] !== undefined)) {
    const characterId = sql<number>`(select id from characters where name = ${body.name})`;
    statements.push(db.insert(characterOwnership).values({
      userId, characterId, isOwned: body.is_owned ?? false, notes: body.notes ?? '', level: body.level ?? 0,
      awakeningType: body.awakening_type ?? '', awakeningLevel: body.awakening_level ?? 0, empNotes: body.emp_notes ?? '',
      ringEarringNotes: body.ring_earring_notes ?? '', roleTags: body.role_tags ?? '', isFavorite: body.is_favorite ?? false
    }));
  }
  statements.push(buildRegistryHeadInvalidationStatement(db, 'characters', now));
  await executeAtomicBatch(db, statements);
  const inserted = await db.select({ id: characters.id }).from(characters).where(eq(characters.name, body.name)).get();
  if (!inserted) throw new CharacterServiceError(500, 'Character creation failed.');
  const data = await getCharacter(db, userId, inserted.id);
  return data!;
}

function buildCharacterUpdateStatements(db: AppDb, userId: string, body: CharacterUpdateInput, now: number) {
  const statements: unknown[] = [];
  const registryUpdates: Record<string, unknown> = {};
  for (const [key, column] of [['name', 'name'], ['element', 'element'], ['version', 'version']] as const) if (body[key] !== undefined) registryUpdates[column] = body[key];
  if (Object.keys(registryUpdates).length > 0) {
    statements.push(db.update(characters).set({ ...registryUpdates, updatedAt: now }).where(eq(characters.id, body.id)));
    statements.push(buildRegistryHeadInvalidationStatement(db, 'characters', now));
  }
  const ownershipMap = { is_owned: 'isOwned', notes: 'notes', level: 'level', awakening_type: 'awakeningType', awakening_level: 'awakeningLevel', emp_notes: 'empNotes', ring_earring_notes: 'ringEarringNotes', role_tags: 'roleTags', is_favorite: 'isFavorite' } as const;
  const ownershipUpdates: Record<string, unknown> = { updatedAt: now };
  for (const [input, column] of Object.entries(ownershipMap)) if (body[input] !== undefined) ownershipUpdates[column] = body[input];
  if (Object.keys(ownershipUpdates).length > 1) {
    statements.push(db.insert(characterOwnership).values({ userId, characterId: body.id, ...ownershipUpdates }).onConflictDoUpdate({
      target: [characterOwnership.userId, characterOwnership.characterId],
      set: ownershipUpdates
    }));
  }
  return statements;
}

export async function updateCharacter(db: AppDb, userId: string, body: CharacterUpdateInput) {
  const statements = buildCharacterUpdateStatements(db, userId, body, Date.now());
  if (statements.length > 0) await executeAtomicBatch(db, statements);
  const data = await getCharacter(db, userId, body.id);
  if (!data) throw new CharacterServiceError(404, 'Character not found.');
  return data;
}

export async function getCharacter(db: AppDb, userId: string, id: number): Promise<CharacterFields | null> {
  return (await scopedCharacterQuery(db, userId).where(eq(characters.id, id)).limit(1).all())[0] ?? null;
}

export async function bulkUpdateCharacters(db: AppDb, userId: string, updates: CharacterUpdateInput[]) {
  const uniqueIds = Array.from(new Set(updates.map((update) => Number(update.id))));
  if (uniqueIds.length > 0) {
    const existing = await db.select({ id: characters.id }).from(characters).where(inArray(characters.id, uniqueIds));
    if (existing.length !== uniqueIds.length) throw new CharacterServiceError(404, 'Character not found.');
  }
  const now = Date.now();
  const statements = updates.flatMap((update) => buildCharacterUpdateStatements(db, userId, update, now));
  if (statements.length > 0) await executeAtomicBatch(db, statements);
  const data = [];
  for (const update of updates) {
    const row = await getCharacter(db, userId, update.id);
    if (!row) throw new CharacterServiceError(404, 'Character not found.');
    data.push(row);
  }
  return { data, updated: data.length };
}
