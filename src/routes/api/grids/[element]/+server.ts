import { and, desc, eq } from 'drizzle-orm';
import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import {
  elements,
  grids,
  gridSummonSlotTypes,
  gridSummons,
  gridWeaponSlotTypes,
  gridWeapons,
  summons,
  teams,
  weapons
} from '../../../../../schema';

type Element = (typeof elements)[number];
type WeaponSlotType = (typeof gridWeaponSlotTypes)[number];
type SummonSlotType = (typeof gridSummonSlotTypes)[number];

type GridSlotUpsertBody = {
  gridId?: number;
  gridName?: string;
  category?: string;
  slotType?: WeaponSlotType | SummonSlotType;
  slotIndex?: number;
  weaponId?: number | null;
  summonId?: number | null;
  stars?: number;
  transcendenceLevel?: number;
  transcendence_level?: number;
  augmentation?: string | null;
};

function isValidElement(value: string): value is Element {
  return elements.includes(value as Element);
}

function isWeaponSlotType(value: unknown): value is WeaponSlotType {
  return typeof value === 'string' && gridWeaponSlotTypes.includes(value as WeaponSlotType);
}

function isSummonSlotType(value: unknown): value is SummonSlotType {
  return typeof value === 'string' && gridSummonSlotTypes.includes(value as SummonSlotType);
}

function isValidWeaponSlotIndex(slotType: WeaponSlotType, slotIndex: number): boolean {
  if (slotType === 'mainhand') return slotIndex === 0;
  if (slotType === 'basic') return slotIndex >= 0 && slotIndex <= 8;
  return slotIndex >= 0 && slotIndex <= 2;
}

function isValidSummonSlotIndex(slotType: SummonSlotType, slotIndex: number): boolean {
  if (slotType === 'main' || slotType === 'friend') return slotIndex === 0;
  if (slotType === 'sub') return slotIndex >= 0 && slotIndex <= 3;
  return slotIndex >= 0 && slotIndex <= 1;
}

function normalizeTranscendenceLevel(payload: GridSlotUpsertBody): number | Response {
  const value = payload.transcendenceLevel ?? payload.transcendence_level ?? 0;
  if (!Number.isInteger(value) || value < 0 || value > 5) {
    return apiError(400, 'VALIDATION_ERROR', '"transcendence_level" must be an integer between 0 and 5.');
  }
  return value;
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function getGridByElement(db: ReturnType<typeof getDb>, element: Element) {
  const rows = await db
    .select()
    .from(grids)
    .where(eq(grids.element, element))
    .orderBy(desc(grids.id))
    .limit(1);

  return rows[0] ?? null;
}

async function getGridById(db: ReturnType<typeof getDb>, gridId: number, element: Element) {
  const rows = await db
    .select()
    .from(grids)
    .where(and(eq(grids.id, gridId), eq(grids.element, element)))
    .limit(1);

  return rows[0] ?? null;
}

export const GET: RequestHandler = async ({ params, url, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const element = params.element;
  if (!element || !isValidElement(element)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid element parameter.');
  }

  const db = getDb(env);
  const gridIdParam = url.searchParams.get('grid_id') ?? url.searchParams.get('gridId');
  const gridId = gridIdParam ? Number(gridIdParam) : null;
  if (gridId !== null && (!Number.isInteger(gridId) || gridId <= 0)) {
    return apiError(400, 'VALIDATION_ERROR', '"grid_id" must be a positive integer.');
  }

  const grid = gridId ? await getGridById(db, gridId, element) : await getGridByElement(db, element);

  if (!grid) {
    return json({ data: null });
  }

  const weaponRows = await db
    .select({
      slotType: gridWeapons.slotType,
      slotIndex: gridWeapons.slotIndex,
      stars: gridWeapons.stars,
      transcendenceLevel: gridWeapons.transcendenceLevel,
      augmentation: gridWeapons.augmentation,
      weapon: weapons
    })
    .from(gridWeapons)
    .innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id))
    .where(eq(gridWeapons.gridId, grid.id))
    .orderBy(gridWeapons.slotIndex);

  const summonRows = await db
    .select({
      slotType: gridSummons.slotType,
      slotIndex: gridSummons.slotIndex,
      stars: gridSummons.stars,
      transcendenceLevel: gridSummons.transcendenceLevel,
      summon: summons
    })
    .from(gridSummons)
    .innerJoin(summons, eq(gridSummons.summonId, summons.id))
    .where(eq(gridSummons.gridId, grid.id))
    .orderBy(gridSummons.slotIndex);

  const groupedWeapons = {
    mainhand: weaponRows.filter((row) => row.slotType === 'mainhand').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, augmentation: row.augmentation, weapon: row.weapon })),
    basic: weaponRows.filter((row) => row.slotType === 'basic').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, augmentation: row.augmentation, weapon: row.weapon })),
    extra: weaponRows.filter((row) => row.slotType === 'extra').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, augmentation: row.augmentation, weapon: row.weapon }))
  };

  const groupedSummons = {
    main: summonRows.filter((row) => row.slotType === 'main').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, summon: row.summon })),
    friend: summonRows.filter((row) => row.slotType === 'friend').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, summon: row.summon })),
    sub: summonRows.filter((row) => row.slotType === 'sub').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, summon: row.summon })),
    sub_aura: summonRows
      .filter((row) => row.slotType === 'sub_aura')
      .map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, summon: row.summon }))
  };

  return json({
    data: {
      grid: {
        id: grid.id,
        name: grid.name,
        element: grid.element,
        category: grid.category,
        highlanderEnabled: grid.highlanderEnabled,
        highlanderReason: grid.highlanderReason,
        createdAt: grid.createdAt,
        updatedAt: grid.updatedAt
      },
      weapons: groupedWeapons,
      summons: groupedSummons
    }
  });
};

export const POST: RequestHandler = async ({ params, request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const element = params.element;
  if (!element || !isValidElement(element)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid element parameter.');
  }

  const payload = await readJson<GridSlotUpsertBody>(request);
  if (!payload) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid JSON body.');
  }

  if (!payload.slotType || typeof payload.slotIndex !== 'number' || !Number.isInteger(payload.slotIndex)) {
    return apiError(400, 'VALIDATION_ERROR', '"slotType" and integer "slotIndex" are required.');
  }

  const hasWeaponField = Object.prototype.hasOwnProperty.call(payload, 'weaponId');
  const hasSummonField = Object.prototype.hasOwnProperty.call(payload, 'summonId');
  if (hasWeaponField === hasSummonField) {
    return apiError(400, 'VALIDATION_ERROR', 'Provide exactly one of "weaponId" or "summonId".');
  }

  const db = getDb(env);
  let grid = payload.gridId ? await getGridById(db, payload.gridId, element) : await getGridByElement(db, element);

  if (payload.gridId && !grid) {
    return apiError(404, 'NOT_FOUND', 'Grid not found.');
  }

  if (!grid) {
    const created = await db
      .insert(grids)
      .values({
        name: payload.gridName?.trim() || `${element} Grid`,
        element,
        category: payload.category?.trim() ?? ''
      })
      .returning();
    grid = created[0] ?? null;
  }

  if (!grid) {
    return apiError(500, 'INTERNAL_ERROR', 'Failed to create grid.');
  }

  if (isWeaponSlotType(payload.slotType)) {
    if (!isValidWeaponSlotIndex(payload.slotType, payload.slotIndex)) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid slotIndex for weapon slotType.');
    }
    const transcendenceLevel = normalizeTranscendenceLevel(payload);
    if (transcendenceLevel instanceof Response) return transcendenceLevel;

    const weaponId = payload.weaponId;
    const existing = await db
      .select({ id: gridWeapons.id })
      .from(gridWeapons)
      .where(
        and(
          eq(gridWeapons.gridId, grid.id),
          eq(gridWeapons.slotType, payload.slotType),
          eq(gridWeapons.slotIndex, payload.slotIndex)
        )
      )
      .limit(1);

    if (weaponId === null) {
      if (existing[0]) {
        await db.delete(gridWeapons).where(eq(gridWeapons.id, existing[0].id));
      }
      return json({ data: { cleared: true } });
    }

    if (typeof weaponId !== 'number' || !Number.isInteger(weaponId) || weaponId <= 0) {
      return apiError(400, 'VALIDATION_ERROR', '"weaponId" must be a positive integer or null.');
    }

    const weaponExists = await db.select({ id: weapons.id }).from(weapons).where(eq(weapons.id, weaponId)).limit(1);
    if (!weaponExists[0]) {
      return apiError(404, 'NOT_FOUND', 'Weapon not found.');
    }

    if (payload.augmentation !== undefined && payload.augmentation !== null && typeof payload.augmentation !== 'string') {
      return apiError(400, 'VALIDATION_ERROR', '"augmentation" must be a string or null.');
    }
    const augmentation = payload.augmentation ?? null;

    if (existing[0]) {
      await db.update(gridWeapons).set({ weaponId, stars: payload.stars ?? 0, transcendenceLevel, augmentation }).where(eq(gridWeapons.id, existing[0].id));
    } else {
      await db.insert(gridWeapons).values({
        gridId: grid.id,
        slotType: payload.slotType,
        slotIndex: payload.slotIndex,
        weaponId,
        stars: payload.stars ?? 0,
        transcendenceLevel,
        augmentation
      });
    }

    await db.update(grids).set({ updatedAt: Date.now() }).where(eq(grids.id, grid.id));
    return json({ data: { upserted: true } });
  }

  if (isSummonSlotType(payload.slotType)) {
    if (!isValidSummonSlotIndex(payload.slotType, payload.slotIndex)) {
      return apiError(400, 'VALIDATION_ERROR', 'Invalid slotIndex for summon slotType.');
    }
    const transcendenceLevel = normalizeTranscendenceLevel(payload);
    if (transcendenceLevel instanceof Response) return transcendenceLevel;

    const summonId = payload.summonId;
    const existing = await db
      .select({ id: gridSummons.id })
      .from(gridSummons)
      .where(
        and(
          eq(gridSummons.gridId, grid.id),
          eq(gridSummons.slotType, payload.slotType),
          eq(gridSummons.slotIndex, payload.slotIndex)
        )
      )
      .limit(1);

    if (summonId === null) {
      if (existing[0]) {
        await db.delete(gridSummons).where(eq(gridSummons.id, existing[0].id));
      }
      return json({ data: { cleared: true } });
    }

    if (typeof summonId !== 'number' || !Number.isInteger(summonId) || summonId <= 0) {
      return apiError(400, 'VALIDATION_ERROR', '"summonId" must be a positive integer or null.');
    }

    const summonExists = await db.select({ id: summons.id }).from(summons).where(eq(summons.id, summonId)).limit(1);
    if (!summonExists[0]) {
      return apiError(404, 'NOT_FOUND', 'Summon not found.');
    }

    if (existing[0]) {
      await db.update(gridSummons).set({ summonId, stars: payload.stars ?? 0, transcendenceLevel }).where(eq(gridSummons.id, existing[0].id));
    } else {
      await db.insert(gridSummons).values({
        gridId: grid.id,
        slotType: payload.slotType,
        slotIndex: payload.slotIndex,
        summonId,
        stars: payload.stars ?? 0,
        transcendenceLevel
      });
    }

    await db.update(grids).set({ updatedAt: Date.now() }).where(eq(grids.id, grid.id));
    return json({ data: { upserted: true } });
  }

  return apiError(400, 'VALIDATION_ERROR', 'Invalid slotType.');
};

export const PUT: RequestHandler = async ({ params, request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const element = params.element;
  if (!element || !isValidElement(element)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid element parameter.');
  }

  const payload = await readJson<{ id?: number; name?: string; category?: string; highlanderEnabled?: boolean; highlanderReason?: string | null }>(request);
  if (!payload || typeof payload.id !== 'number' || !Number.isInteger(payload.id) || payload.id <= 0) {
    return apiError(400, 'VALIDATION_ERROR', '"id" is required and must be a positive integer.');
  }

  const name = payload.name?.trim();
  if (payload.name !== undefined && !name) return apiError(400, 'VALIDATION_ERROR', '"name" must not be empty.');

  const db = getDb(env);
  const grid = await getGridById(db, payload.id, element);
  if (!grid) return apiError(404, 'NOT_FOUND', 'Grid not found.');

  const updates: Partial<typeof grids.$inferInsert> = { updatedAt: Date.now() };
  if (payload.name !== undefined) updates.name = name;
  if (payload.category !== undefined) updates.category = payload.category.trim();
  if (payload.highlanderEnabled !== undefined) updates.highlanderEnabled = payload.highlanderEnabled;
  if (payload.highlanderReason !== undefined) {
    const trimmed = payload.highlanderReason?.trim();
    updates.highlanderReason = trimmed || null;
  }

  await db.update(grids).set(updates).where(eq(grids.id, payload.id));

  return json({
    data: {
      id: payload.id,
      name: updates.name ?? grid.name,
      element: grid.element,
      category: updates.category ?? grid.category,
      highlanderEnabled: updates.highlanderEnabled ?? grid.highlanderEnabled,
      highlanderReason: updates.highlanderReason !== undefined ? updates.highlanderReason : grid.highlanderReason
    }
  });
};

export const DELETE: RequestHandler = async ({ params, url, request, platform }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const element = params.element;
  if (!element || !isValidElement(element)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid element parameter.');
  }

  const db = getDb(env);
  let payload: { id?: number } | null = null;
  if (request.headers.get('content-type')?.includes('application/json')) {
    payload = await readJson<{ id?: number }>(request);
  }
  const gridIdParam = url.searchParams.get('grid_id') ?? url.searchParams.get('gridId');
  const gridId = payload?.id ?? (gridIdParam ? Number(gridIdParam) : null);
  if (typeof gridId !== 'number' || !Number.isInteger(gridId) || gridId <= 0) {
    return apiError(400, 'VALIDATION_ERROR', '"id" or "grid_id" is required and must be a positive integer.');
  }

  const grid = await getGridById(db, gridId, element);
  if (!grid) return apiError(404, 'NOT_FOUND', 'Grid not found.');

  if (grid) {
    const linkedTeams = await db.select({ id: teams.id }).from(teams).where(eq(teams.gridId, grid.id)).limit(1);
    if (linkedTeams[0]) {
      return apiError(409, 'GRID_LINKED', 'Cannot delete a grid while it is linked to an active team.');
    }
  }

  const deleted = await db.delete(grids).where(eq(grids.id, grid.id)).returning({ id: grids.id });

  return json({ data: { deleted: deleted.length } });
};
