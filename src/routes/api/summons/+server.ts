import { and, desc, eq, exists, inArray, like, sql } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { elements, summonCopies, summonSeries, summons } from '../../../../schema';

type SummonElement = (typeof elements)[number];
type SummonSeries = (typeof summonSeries)[number];

type SummonRegistryBody = {
  name?: string;
  element?: SummonElement;
  series?: SummonSeries;
};

function isValidElement(value: unknown): value is SummonElement {
  return typeof value === 'string' && elements.includes(value as SummonElement);
}

function isValidSeries(value: unknown): value is SummonSeries {
  return typeof value === 'string' && summonSeries.includes(value as SummonSeries);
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
  const ownedOnly = url.searchParams.get('owned') === 'true';
  const nameParam = url.searchParams.get('name')?.trim();

  const filters = [];

  if (elementParam) {
    if (!isValidElement(elementParam)) return badRequest('Invalid element filter.');
    filters.push(eq(summons.element, elementParam));
  }
  if (seriesParam) {
    if (!isValidSeries(seriesParam)) return badRequest('Invalid series filter.');
    filters.push(eq(summons.series, seriesParam));
  }
  if (nameParam) {
    filters.push(like(summons.name, `%${nameParam}%`));
  }
  if (ownedOnly) {
    filters.push(
      exists(
        db.select()
          .from(summonCopies)
          .where(eq(summonCopies.summonId, summons.id))
      )
    );
  }

  // 1. Get total count
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(summons)
    .where(filters.length > 0 ? and(...filters) : undefined);

  // 2. Fetch paginated IDs
  const paginatedSummonIds = await db
    .select({ id: summons.id })
    .from(summons)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(summons.updatedAt), desc(summons.id))
    .limit(limit)
    .offset(offset);

  if (paginatedSummonIds.length === 0) {
    return json({ data: [], total: count, limit, offset });
  }

  const ids = paginatedSummonIds.map((s) => s.id);

  // 3. Fetch full data + copies for these IDs
  const allRows = await db
    .select({
      summon: summons,
      copy: summonCopies
    })
    .from(summons)
    .leftJoin(summonCopies, eq(summons.id, summonCopies.summonId))
    .where(inArray(summons.id, ids))
    .orderBy(desc(summons.updatedAt), desc(summons.id));

  // 4. Group into final shape
  const summonsMap = new Map<number, any>();
  for (const row of allRows) {
    const { summon, copy } = row;
    if (!summonsMap.has(summon.id)) {
      summonsMap.set(summon.id, { ...summon, isOwned: false, totalCopies: 0, copies: [] });
    }
    if (copy) {
      const item = summonsMap.get(summon.id);
      item.copies.push(copy);
      item.totalCopies += copy.quantity;
      item.isOwned = item.totalCopies > 0;
    }
  }

  const result = ids.map(id => {
    const summon = summonsMap.get(id);
    if (!summon) return null;
    summon.copies = summon.copies.sort((a: any, b: any) => b.stars - a.stars);
    return summon;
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

  const payload = await readJson<SummonRegistryBody>(request);
  if (!payload) return badRequest('Invalid JSON body.');

  const name = payload.name?.trim();
  if (!name) return badRequest('"name" is required.');
  if (!isValidElement(payload.element)) return badRequest('"element" is required.');
  if (!isValidSeries(payload.series)) return badRequest('"series" is required.');

  const db = getDb(env);
  const inserted = await db
    .insert(summons)
    .values({
      name,
      element: payload.element,
      series: payload.series,
      updatedAt: Date.now()
    })
    .returning();

  return json({ data: { ...inserted[0], copies: [] } }, { status: 201 });
};

export const PUT: RequestHandler = async ({ request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  }

  const payload = await readJson<SummonRegistryBody & { id?: number }>(request);
  if (!payload || !payload.id) return badRequest('ID is required.');

  const forbidden = ['stars', 'notes', 'is_owned'];
  for (const key of forbidden) {
    if (key in payload) return badRequest(`Field "${key}" must be managed via the copy endpoint.`);
  }

  const updates: Partial<typeof summons.$inferInsert> = {};
  if (payload.name) updates.name = payload.name.trim();
  if (payload.element && isValidElement(payload.element)) updates.element = payload.element;
  if (payload.series && isValidSeries(payload.series)) updates.series = payload.series;

  if (Object.keys(updates).length === 0) return badRequest('No registry fields to update.');
  updates.updatedAt = Date.now();

  const db = getDb(env);
  const updated = await db
    .update(summons)
    .set(updates)
    .where(eq(summons.id, payload.id))
    .returning();

  if (updated.length === 0) return json({ error: 'Summon not found.' }, { status: 404 });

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
    .delete(summons)
    .where(eq(summons.id, payload.id))
    .returning({ id: summons.id });

  if (deleted.length === 0) return json({ error: 'Summon not found.' }, { status: 404 });
  return json({ data: { id: deleted[0].id } });
};
