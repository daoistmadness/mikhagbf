import { and, desc, eq, sql } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { characters, characterVersions, elements } from '../../../../schema';

type CharacterElement = (typeof elements)[number];
type CharacterVersion = (typeof characterVersions)[number];

type CharacterCreateBody = {
  name?: string;
  element?: CharacterElement;
  version?: CharacterVersion;
  notes?: string;
  is_owned?: boolean;
};

type CharacterUpdateBody = CharacterCreateBody & { id?: number };

function isValidElement(value: unknown): value is CharacterElement {
  return typeof value === 'string' && elements.includes(value as CharacterElement);
}

function isValidVersion(value: unknown): value is CharacterVersion {
  return typeof value === 'string' && characterVersions.includes(value as CharacterVersion);
}

function badRequest(message: string) {
  return json({ error: message }, { status: 400 });
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

export const GET: RequestHandler = async ({ url, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const db = getDb(env);
  const limit = Math.min(Number(url.searchParams.get('limit')) || 50, 100);
  const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);
  const elementParam = url.searchParams.get('element');
  const versionParam = url.searchParams.get('version');
  const ownedOnly = url.searchParams.get('owned') === 'true';
  const nameParam = url.searchParams.get('name');

  const filters = [];
  if (elementParam && elementParam !== 'All') {
    if (!isValidElement(elementParam)) return badRequest('Invalid element filter.');
    filters.push(eq(characters.element, elementParam));
  }
  if (versionParam && versionParam !== 'All') {
    if (!isValidVersion(versionParam)) return badRequest('Invalid version filter.');
    filters.push(eq(characters.version, versionParam));
  }
  if (ownedOnly) {
    filters.push(eq(characters.isOwned, true));
  }
  if (nameParam) {
    filters.push(sql`${characters.name} LIKE ${`%${nameParam}%`}`);
  }

  // 1. Get total count
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(characters)
    .where(filters.length > 0 ? and(...filters) : undefined);

  // 2. Fetch data
  const rows = await db
    .select()
    .from(characters)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(characters.updatedAt), desc(characters.id))
    .limit(limit)
    .offset(offset);

  return json({
    data: rows,
    total: count,
    limit,
    offset
  });
};

export const POST: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const payload = await readJson<CharacterCreateBody>(request);
  if (!payload) {
    return badRequest('Invalid JSON body.');
  }

  const name = payload.name?.trim();
  if (!name) {
    return badRequest('"name" is required.');
  }
  if (!isValidElement(payload.element)) {
    return badRequest('"element" is required and must be valid.');
  }
  if (!isValidVersion(payload.version)) {
    return badRequest('"version" is required and must be valid.');
  }

  const db = getDb(env);
  const inserted = await db
    .insert(characters)
    .values({
      name,
      element: payload.element,
      version: payload.version,
      notes: payload.notes?.trim() ?? '',
      isOwned: payload.is_owned ?? false
    })
    .returning();

  return json({ data: inserted[0] }, { status: 201 });
};

export const PUT: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const payload = await readJson<CharacterUpdateBody>(request);
  if (!payload) {
    return badRequest('Invalid JSON body.');
  }

  if (typeof payload.id !== 'number' || !Number.isInteger(payload.id) || payload.id <= 0) {
    return badRequest('"id" is required and must be a positive integer.');
  }

  const updates: Partial<typeof characters.$inferInsert> = {};

  if (payload.name !== undefined) {
    const name = payload.name.trim();
    if (!name) {
      return badRequest('"name" must not be empty.');
    }
    updates.name = name;
  }

  if (payload.element !== undefined) {
    if (!isValidElement(payload.element)) {
      return badRequest('"element" must be valid.');
    }
    updates.element = payload.element;
  }

  if (payload.version !== undefined) {
    if (!isValidVersion(payload.version)) {
      return badRequest('"version" must be valid.');
    }
    updates.version = payload.version;
  }

  if (payload.notes !== undefined) {
    updates.notes = payload.notes.trim();
  }

  if (payload.is_owned !== undefined) {
    if (typeof payload.is_owned !== 'boolean') {
      return badRequest('"is_owned" must be a boolean.');
    }
    updates.isOwned = payload.is_owned;
  }

  if (Object.keys(updates).length === 0) {
    return badRequest('No updatable fields provided.');
  }

  updates.updatedAt = Date.now();

  const db = getDb(env);
  const updated = await db
    .update(characters)
    .set(updates)
    .where(eq(characters.id, payload.id))
    .returning();

  if (updated.length === 0) {
    return json({ error: 'Character not found.' }, { status: 404 });
  }

  return json({ data: updated[0] });
};

export const DELETE: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const payload = await readJson<{ id?: number }>(request);
  if (!payload || typeof payload.id !== 'number' || !Number.isInteger(payload.id) || payload.id <= 0) {
    return badRequest('"id" is required and must be a positive integer.');
  }

  const db = getDb(env);
  const deleted = await db
    .delete(characters)
    .where(eq(characters.id, payload.id))
    .returning({ id: characters.id });

  if (deleted.length === 0) {
    return json({ error: 'Character not found.' }, { status: 404 });
  }

  return json({ data: { id: deleted[0].id } });
};
