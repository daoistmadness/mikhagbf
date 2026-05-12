import { and, desc, eq, exists, inArray, like, sql } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { elements, weaponCopies, weaponSeries, weapons, weaponTypes } from '../../../../schema';

type WeaponElement = (typeof elements)[number];
type WeaponType = (typeof weaponTypes)[number];
type WeaponSeries = (typeof weaponSeries)[number];

type WeaponRegistryBody = {
  name?: string;
  element?: WeaponElement;
  type?: WeaponType;
  series?: WeaponSeries;
  is_highlander_eligible?: boolean;
};

function isValidElement(value: unknown): value is WeaponElement {
  return typeof value === 'string' && elements.includes(value as WeaponElement);
}

function isValidType(value: unknown): value is WeaponType {
  return typeof value === 'string' && weaponTypes.includes(value as WeaponType);
}

function isValidSeries(value: unknown): value is WeaponSeries {
  return typeof value === 'string' && weaponSeries.includes(value as WeaponSeries);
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
  const seriesParam = url.searchParams.get('series');
  const typeParam = url.searchParams.get('type');
  const ownedOnly = url.searchParams.get('owned') === 'true';
  const nameParam = url.searchParams.get('name')?.trim();

  const filters = [];

  if (elementParam) {
    if (!isValidElement(elementParam)) return badRequest('Invalid element filter.');
    filters.push(eq(weapons.element, elementParam));
  }
  if (seriesParam) {
    if (!isValidSeries(seriesParam)) return badRequest('Invalid series filter.');
    filters.push(eq(weapons.series, seriesParam));
  }
  if (typeParam) {
    if (!isValidType(typeParam)) return badRequest('Invalid type filter.');
    filters.push(eq(weapons.type, typeParam));
  }
  if (nameParam) {
    filters.push(like(weapons.name, `%${nameParam}%`));
  }
  if (ownedOnly) {
    filters.push(
      exists(
        db
          .select()
          .from(weaponCopies)
          .where(eq(weaponCopies.weaponId, weapons.id))
      )
    );
  }

  // 1. Get total count (applying filters)
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(weapons)
    .where(filters.length > 0 ? and(...filters) : undefined);

  // 2. Fetch paginated weapon IDs first
  let weaponQuery = db
    .select({ id: weapons.id })
    .from(weapons)
    .where(filters.length > 0 ? and(...filters) : undefined);

  const paginatedWeaponIds = await weaponQuery
    .orderBy(desc(weapons.updatedAt), desc(weapons.id))
    .limit(limit)
    .offset(offset);

  if (paginatedWeaponIds.length === 0) {
    return json({ data: [], total: count, limit, offset });
  }

  const ids = paginatedWeaponIds.map((w) => w.id);

  // 3. Fetch full data + copies for these IDs
  const allRows = await db
    .select({
      weapon: weapons,
      copy: weaponCopies
    })
    .from(weapons)
    .leftJoin(weaponCopies, eq(weapons.id, weaponCopies.weaponId))
    .where(inArray(weapons.id, ids))
    .orderBy(desc(weapons.updatedAt), desc(weapons.id));

  // 4. Group into final shape
  const weaponsMap = new Map<number, any>();
  for (const row of allRows) {
    const { weapon, copy } = row;
    if (!weaponsMap.has(weapon.id)) {
      weaponsMap.set(weapon.id, { ...weapon, isOwned: false, totalCopies: 0, copies: [] });
    }
    if (copy) {
      const item = weaponsMap.get(weapon.id);
      item.copies.push(copy);
      item.totalCopies += copy.quantity;
      item.isOwned = item.totalCopies > 0;
    }
  }

  // Sort the map results by the same order as IDs to maintain pagination sequence
  const result = ids.map(id => {
    const weapon = weaponsMap.get(id);
    if (!weapon) return null;
    weapon.copies = weapon.copies.sort((a: any, b: any) => b.stars - a.stars);
    return weapon;
  }).filter(Boolean);

  return json({
    data: result,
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

  const payload = await readJson<WeaponRegistryBody>(request);
  if (!payload) return badRequest('Invalid JSON body.');

  const name = payload.name?.trim();
  if (!name) return badRequest('"name" is required.');
  if (!isValidElement(payload.element)) return badRequest('"element" is required.');
  if (!isValidType(payload.type)) return badRequest('"type" is required.');
  if (!isValidSeries(payload.series)) return badRequest('"series" is required.');

  const db = getDb(env);
  const inserted = await db
    .insert(weapons)
    .values([{
      name,
      element: payload.element as any,
      type: payload.type as any,
      series: payload.series as any,
      isHighlanderEligible: payload.is_highlander_eligible ?? true,
      updatedAt: Date.now()
    }])
    .returning();

  return json({ data: { ...inserted[0], copies: [] } }, { status: 201 });
};

export const PUT: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const payload = await readJson<WeaponRegistryBody & { id?: number }>(request);
  if (!payload || !payload.id) return badRequest('ID is required.');

  // Explicitly reject ownership fields in this registry endpoint
  const forbidden = ['stars', 'quantity', 'awakening_type', 'awakening_level', 'notes'];
  for (const key of forbidden) {
    if (key in payload) return badRequest(`Field "${key}" must be updated via the copy management endpoint.`);
  }

  const updates: Partial<typeof weapons.$inferInsert> = {};
  if (payload.name) updates.name = payload.name.trim();
  if (payload.element && isValidElement(payload.element)) updates.element = payload.element;
  if (payload.type && isValidType(payload.type)) updates.type = payload.type;
  if (payload.series && isValidSeries(payload.series)) updates.series = payload.series;
  if (payload.is_highlander_eligible !== undefined) updates.isHighlanderEligible = payload.is_highlander_eligible;

  if (Object.keys(updates).length === 0) return badRequest('No registry fields to update.');
  updates.updatedAt = Date.now();

  const db = getDb(env);
  const updated = await db
    .update(weapons)
    .set(updates)
    .where(eq(weapons.id, payload.id))
    .returning();

  if (updated.length === 0) return json({ error: 'Weapon not found.' }, { status: 404 });

  // Note: This returns the updated weapon without copies for simplicity
  // The frontend should ideally refresh the full weapon object if needed
  return json({ data: updated[0] });
};

export const DELETE: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const payload = await readJson<{ id?: number }>(request);
  if (!payload || !payload.id) return badRequest('ID is required.');

  const db = getDb(env);
  const deleted = await db
    .delete(weapons)
    .where(eq(weapons.id, payload.id))
    .returning({ id: weapons.id });

  if (deleted.length === 0) return json({ error: 'Weapon not found.' }, { status: 404 });
  return json({ data: { id: deleted[0].id } });
};
