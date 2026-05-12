import { and, desc, eq, exists, inArray, like, sql } from 'drizzle-orm';
import type { AppDb } from '$lib/db';
import { elements, summonCopies, summonSeries, summons } from '../../../../schema';
import { serviceError, serviceOk, type ServiceResult } from './service-response';

type SummonElement = (typeof elements)[number];
type SummonSeries = (typeof summonSeries)[number];

type SummonRegistryBody = {
  name?: string;
  element?: SummonElement;
  series?: SummonSeries;
};

type ListSummonsParams = {
  limit?: number;
  offset?: number;
  element?: string | null;
  series?: string | null;
  ownedOnly?: boolean;
  name?: string | null;
};

function isValidElement(value: unknown): value is SummonElement {
  return typeof value === 'string' && elements.includes(value as SummonElement);
}

function isValidSeries(value: unknown): value is SummonSeries {
  return typeof value === 'string' && summonSeries.includes(value as SummonSeries);
}

export async function listSummons(db: AppDb, params: ListSummonsParams): Promise<ServiceResult<{ data: any[]; total: number; limit: number; offset: number }>> {
  const limit = Math.min(params.limit ?? 50, 100);
  const offset = Math.max(params.offset ?? 0, 0);
  const filters = [] as any[];

  if (params.element) {
    if (!isValidElement(params.element)) return serviceError(400, 'Invalid element filter.');
    filters.push(eq(summons.element, params.element));
  }
  if (params.series) {
    if (!isValidSeries(params.series)) return serviceError(400, 'Invalid series filter.');
    filters.push(eq(summons.series, params.series));
  }
  if (params.name) {
    filters.push(like(summons.name, `%${params.name}%`));
  }
  if (params.ownedOnly) {
    filters.push(
      exists(
        db.select()
          .from(summonCopies)
          .where(eq(summonCopies.summonId, summons.id))
      )
    );
  }

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(summons)
    .where(filters.length > 0 ? and(...filters) : undefined);

  const paginatedSummonIds = await db
    .select({ id: summons.id })
    .from(summons)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(summons.updatedAt), desc(summons.id))
    .limit(limit)
    .offset(offset);

  if (paginatedSummonIds.length === 0) {
    return serviceOk({ data: [], total: count, limit, offset });
  }

  const ids = paginatedSummonIds.map((summon) => summon.id);
  const allRows = await db
    .select({
      summon: summons,
      copy: summonCopies
    })
    .from(summons)
    .leftJoin(summonCopies, eq(summons.id, summonCopies.summonId))
    .where(inArray(summons.id, ids))
    .orderBy(desc(summons.updatedAt), desc(summons.id));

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

  const result = ids
    .map((id) => {
      const summon = summonsMap.get(id);
      if (!summon) return null;
      summon.copies = summon.copies.sort((a: any, b: any) => b.stars - a.stars);
      return summon;
    })
    .filter(Boolean);

  return serviceOk({ data: result, total: count, limit, offset });
}

export async function createSummon(db: AppDb, body: SummonRegistryBody | null): Promise<ServiceResult<{ data: any }>> {
  if (!body) return serviceError(400, 'Invalid JSON body.');

  const name = body.name?.trim();
  if (!name) return serviceError(400, '"name" is required.');
  if (!isValidElement(body.element)) return serviceError(400, '"element" is required.');
  if (!isValidSeries(body.series)) return serviceError(400, '"series" is required.');

  const inserted = await db
    .insert(summons)
    .values({
      name,
      element: body.element,
      series: body.series,
      updatedAt: Date.now()
    })
    .returning();

  return serviceOk({ data: { ...inserted[0], copies: [] } });
}

export async function updateSummon(db: AppDb, body: (SummonRegistryBody & { id?: number }) | null): Promise<ServiceResult<{ data: any }>> {
  if (!body || !body.id) return serviceError(400, 'ID is required.');

  const forbidden = ['stars', 'notes', 'is_owned'];
  for (const key of forbidden) {
    if (key in body) return serviceError(400, `Field "${key}" must be managed via the copy endpoint.`);
  }

  const updates: Partial<typeof summons.$inferInsert> = {};
  if (body.name) updates.name = body.name.trim();
  if (body.element && isValidElement(body.element)) updates.element = body.element;
  if (body.series && isValidSeries(body.series)) updates.series = body.series;

  if (Object.keys(updates).length === 0) return serviceError(400, 'No registry fields to update.');
  updates.updatedAt = Date.now();

  const updated = await db
    .update(summons)
    .set(updates)
    .where(eq(summons.id, body.id))
    .returning();

  if (updated.length === 0) return serviceError(404, 'Summon not found.');

  return serviceOk({ data: updated[0] });
}

export async function deleteSummon(db: AppDb, body: { id?: number } | null): Promise<ServiceResult<{ data: { id: number } }>> {
  if (!body || !body.id) return serviceError(400, 'ID is required.');

  const deleted = await db
    .delete(summons)
    .where(eq(summons.id, body.id))
    .returning({ id: summons.id });

  if (deleted.length === 0) return serviceError(404, 'Summon not found.');

  return serviceOk({ data: { id: deleted[0].id } });
}
