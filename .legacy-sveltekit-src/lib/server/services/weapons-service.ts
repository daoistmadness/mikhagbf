import { and, desc, eq, exists, inArray, like, sql } from 'drizzle-orm';
import type { AppDb } from '$lib/db';
import { elements, weaponCopies, weaponSeries, weapons, weaponTypes } from '../../../../schema';
import { serviceError, serviceOk, type ServiceResult } from './service-response';

import type { WeaponCreateInput, WeaponUpdateInput } from '../validation/registry';

type WeaponElement = (typeof elements)[number];
type WeaponType = (typeof weaponTypes)[number];
type WeaponSeries = (typeof weaponSeries)[number];

type ListWeaponsParams = {
  limit?: number;
  offset?: number;
  element?: string | null;
  series?: string | null;
  type?: string | null;
  ownedOnly?: boolean;
  name?: string | null;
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

export async function listWeapons(db: AppDb, userId: string, params: ListWeaponsParams): Promise<ServiceResult<{ data: any[]; total: number; limit: number; offset: number }>> {
  const limit = Math.min(params.limit ?? 50, 100);
  const offset = Math.max(params.offset ?? 0, 0);
  const filters = [] as any[];

  if (params.element) {
    if (!isValidElement(params.element)) return serviceError(400, 'Invalid element filter.');
    filters.push(eq(weapons.element, params.element));
  }
  if (params.series) {
    if (!isValidSeries(params.series)) return serviceError(400, 'Invalid series filter.');
    filters.push(eq(weapons.series, params.series));
  }
  if (params.type) {
    if (!isValidType(params.type)) return serviceError(400, 'Invalid type filter.');
    filters.push(eq(weapons.type, params.type));
  }
  if (params.name) {
    filters.push(like(weapons.name, `%${params.name}%`));
  }
  if (params.ownedOnly) {
    filters.push(
      exists(
        db
          .select()
          .from(weaponCopies)
          .where(and(eq(weaponCopies.userId, userId), eq(weaponCopies.weaponId, weapons.id)))
      )
    );
  }

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(weapons)
    .where(filters.length > 0 ? and(...filters) : undefined);

  const paginatedWeaponIds = await db
    .select({ id: weapons.id })
    .from(weapons)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(weapons.updatedAt), desc(weapons.id))
    .limit(limit)
    .offset(offset);

  if (paginatedWeaponIds.length === 0) {
    return serviceOk({ data: [], total: count, limit, offset });
  }

  const ids = paginatedWeaponIds.map((weapon) => weapon.id);
  const allRows = await db
    .select({
      weapon: weapons,
      copy: weaponCopies
    })
    .from(weapons)
    .leftJoin(weaponCopies, and(eq(weapons.id, weaponCopies.weaponId), eq(weaponCopies.userId, userId)))
    .where(inArray(weapons.id, ids))
    .orderBy(desc(weapons.updatedAt), desc(weapons.id));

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

  const result = ids
    .map((id) => {
      const weapon = weaponsMap.get(id);
      if (!weapon) return null;
      weapon.copies = weapon.copies.sort((a: any, b: any) => b.stars - a.stars);
      return weapon;
    })
    .filter(Boolean);

  return serviceOk({ data: result, total: count, limit, offset });
}

export async function createWeapon(db: AppDb, body: WeaponCreateInput): Promise<ServiceResult<{ data: any }>> {
  const inserted = await db
    .insert(weapons)
    .values([{
      name: body.name,
      element: body.element as any,
      type: body.type as any,
      series: body.series as any,
      isHighlanderEligible: body.is_highlander_eligible ?? true,
      updatedAt: Date.now()
    }])
    .returning();

  return serviceOk({ data: { ...inserted[0], copies: [] } });
}

export async function updateWeapon(db: AppDb, body: WeaponUpdateInput): Promise<ServiceResult<{ data: any }>> {
  const updates: Partial<typeof weapons.$inferInsert> = {};
  if (body.name !== undefined) updates.name = body.name;
  if (body.element !== undefined) updates.element = body.element;
  if (body.type !== undefined) updates.type = body.type;
  if (body.series !== undefined) updates.series = body.series;
  if (body.is_highlander_eligible !== undefined) updates.isHighlanderEligible = body.is_highlander_eligible;

  if (Object.keys(updates).length === 0) return serviceError(400, 'No registry fields to update.');
  updates.updatedAt = Date.now();

  const updated = await db
    .update(weapons)
    .set(updates)
    .where(eq(weapons.id, body.id))
    .returning();

  if (updated.length === 0) return serviceError(404, 'Weapon not found.');

  return serviceOk({ data: updated[0] });
}

export async function deleteWeapon(db: AppDb, body: { id: number }): Promise<ServiceResult<{ data: { id: number } }>> {

  const deleted = await db
    .delete(weapons)
    .where(eq(weapons.id, body.id))
    .returning({ id: weapons.id });

  if (deleted.length === 0) return serviceError(404, 'Weapon not found.');

  return serviceOk({ data: { id: deleted[0].id } });
}
