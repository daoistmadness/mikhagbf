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
  summonCopies,
  summons,
  teams,
  weaponCopies,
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
  weaponCopyId?: number | null;
  summonId?: number | null;
  summonCopyId?: number | null;
  stars?: number;
  transcendenceLevel?: number;
  transcendence_level?: number;
  augmentation?: string | null;
  keySkill2?: string | null;
  keySkill3?: string | null;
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

function normalizeNullableId(value: unknown, fieldName: string): number | null | Response {
  if (value === undefined || value === null) return null;
  if (!Number.isInteger(value) || Number(value) <= 0) {
    return apiError(400, 'VALIDATION_ERROR', `"${fieldName}" must be a positive integer or null.`);
  }
  return Number(value);
}

function normalizeOptionalText(value: unknown, fieldName: string): string | null | Response {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return apiError(400, 'VALIDATION_ERROR', `"${fieldName}" must be a string or null.`);
  const trimmed = value.trim();
  return trimmed || null;
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function getGridByElement(db: ReturnType<typeof getDb>, userId: string, element: Element) {
  const rows = await db
    .select()
    .from(grids)
    .where(and(eq(grids.userId, userId), eq(grids.element, element)))
    .orderBy(desc(grids.id))
    .limit(1);

  return rows[0] ?? null;
}

async function getGridById(db: ReturnType<typeof getDb>, userId: string, gridId: number, element: Element) {
  const rows = await db
    .select()
    .from(grids)
    .where(and(eq(grids.userId, userId), eq(grids.id, gridId), eq(grids.element, element)))
    .limit(1);

  return rows[0] ?? null;
}

export const GET: RequestHandler = async ({ params, url, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const element = params.element;
  if (!element || !isValidElement(element)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid element parameter.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  const gridIdParam = url.searchParams.get('grid_id') ?? url.searchParams.get('gridId');
  const gridId = gridIdParam ? Number(gridIdParam) : null;
  if (gridId !== null && (!Number.isInteger(gridId) || gridId <= 0)) {
    return apiError(400, 'VALIDATION_ERROR', '"grid_id" must be a positive integer.');
  }

  const grid = gridId ? await getGridById(db, userId, gridId, element) : await getGridByElement(db, userId, element);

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
      weaponCopyId: gridWeapons.weaponCopyId,
      keySkill2: gridWeapons.keySkill2,
      keySkill3: gridWeapons.keySkill3,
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
      summonCopyId: gridSummons.summonCopyId,
      summon: summons
    })
    .from(gridSummons)
    .innerJoin(summons, eq(gridSummons.summonId, summons.id))
    .where(eq(gridSummons.gridId, grid.id))
    .orderBy(gridSummons.slotIndex);

  const groupedWeapons = {
    mainhand: weaponRows.filter((row) => row.slotType === 'mainhand').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, augmentation: row.augmentation, weaponCopyId: row.weaponCopyId, keySkill2: row.keySkill2, keySkill3: row.keySkill3, weapon: row.weapon })),
    basic: weaponRows.filter((row) => row.slotType === 'basic').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, augmentation: row.augmentation, weaponCopyId: row.weaponCopyId, keySkill2: row.keySkill2, keySkill3: row.keySkill3, weapon: row.weapon })),
    extra: weaponRows.filter((row) => row.slotType === 'extra').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, augmentation: row.augmentation, weaponCopyId: row.weaponCopyId, keySkill2: row.keySkill2, keySkill3: row.keySkill3, weapon: row.weapon }))
  };

  const groupedSummons = {
    main: summonRows.filter((row) => row.slotType === 'main').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, summonCopyId: row.summonCopyId, summon: row.summon })),
    friend: summonRows.filter((row) => row.slotType === 'friend').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, summonCopyId: row.summonCopyId, summon: row.summon })),
    sub: summonRows.filter((row) => row.slotType === 'sub').map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, summonCopyId: row.summonCopyId, summon: row.summon })),
    sub_aura: summonRows
      .filter((row) => row.slotType === 'sub_aura')
      .map((row) => ({ slotIndex: row.slotIndex, stars: row.stars, transcendenceLevel: row.transcendenceLevel, summonCopyId: row.summonCopyId, summon: row.summon }))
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

export const POST: RequestHandler = async ({ params, request, platform, locals }) => {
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
  const userId = locals.user!.id;
  let grid = payload.gridId ? await getGridById(db, userId, payload.gridId, element) : await getGridByElement(db, userId, element);

  if (payload.gridId && !grid) {
    return apiError(404, 'NOT_FOUND', 'Grid not found.');
  }

  if (!grid) {
    const created = await db
      .insert(grids)
      .values({
        userId,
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

    const normalizedWeaponCopyId = normalizeNullableId(payload.weaponCopyId, 'weaponCopyId');
    if (normalizedWeaponCopyId instanceof Response) return normalizedWeaponCopyId;
    let weaponCopyId = normalizedWeaponCopyId;
    if (weaponCopyId !== null) {
      const copyRows = await db.select().from(weaponCopies).where(and(eq(weaponCopies.userId, userId), eq(weaponCopies.id, weaponCopyId))).limit(1);
      const copy = copyRows[0];
      if (!copy) return apiError(404, 'NOT_FOUND', 'Weapon copy not found.');
      if (copy.weaponId !== weaponId) return apiError(400, 'VALIDATION_ERROR', 'Weapon copy must belong to the selected weapon.');
      if ((payload.stars ?? copy.stars) !== copy.stars) return apiError(400, 'VALIDATION_ERROR', 'Weapon copy stars must match the slot stars.');
      if (transcendenceLevel !== copy.transcendenceLevel) return apiError(400, 'VALIDATION_ERROR', 'Weapon copy transcendence level must match the slot transcendence level.');
    }

    const augmentation = normalizeOptionalText(payload.augmentation, 'augmentation');
    if (augmentation instanceof Response) return augmentation;
    const keySkill2 = normalizeOptionalText(payload.keySkill2, 'keySkill2');
    if (keySkill2 instanceof Response) return keySkill2;
    const keySkill3 = normalizeOptionalText(payload.keySkill3, 'keySkill3');
    if (keySkill3 instanceof Response) return keySkill3;

    if (existing[0]) {
      await db.update(gridWeapons).set({ weaponId, weaponCopyId, stars: payload.stars ?? 0, transcendenceLevel, augmentation, keySkill2, keySkill3 }).where(eq(gridWeapons.id, existing[0].id));
    } else {
      await db.insert(gridWeapons).values({
        gridId: grid.id,
        slotType: payload.slotType,
        slotIndex: payload.slotIndex,
        weaponId,
        weaponCopyId,
        stars: payload.stars ?? 0,
        transcendenceLevel,
        augmentation,
        keySkill2,
        keySkill3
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

    const normalizedSummonCopyId = normalizeNullableId(payload.summonCopyId, 'summonCopyId');
    if (normalizedSummonCopyId instanceof Response) return normalizedSummonCopyId;
    let summonCopyId = normalizedSummonCopyId;
    if (summonCopyId !== null) {
      const copyRows = await db.select().from(summonCopies).where(and(eq(summonCopies.userId, userId), eq(summonCopies.id, summonCopyId))).limit(1);
      const copy = copyRows[0];
      if (!copy) return apiError(404, 'NOT_FOUND', 'Summon copy not found.');
      if (copy.summonId !== summonId) return apiError(400, 'VALIDATION_ERROR', 'Summon copy must belong to the selected summon.');
      if ((payload.stars ?? copy.stars) !== copy.stars) return apiError(400, 'VALIDATION_ERROR', 'Summon copy stars must match the slot stars.');
      if (transcendenceLevel !== copy.transcendenceLevel) return apiError(400, 'VALIDATION_ERROR', 'Summon copy transcendence level must match the slot transcendence level.');
    }

    if (existing[0]) {
      await db.update(gridSummons).set({ summonId, summonCopyId, stars: payload.stars ?? 0, transcendenceLevel }).where(eq(gridSummons.id, existing[0].id));
    } else {
      await db.insert(gridSummons).values({
        gridId: grid.id,
        slotType: payload.slotType,
        slotIndex: payload.slotIndex,
        summonId,
        summonCopyId,
        stars: payload.stars ?? 0,
        transcendenceLevel
      });
    }

    await db.update(grids).set({ updatedAt: Date.now() }).where(eq(grids.id, grid.id));
    return json({ data: { upserted: true } });
  }

  return apiError(400, 'VALIDATION_ERROR', 'Invalid slotType.');
};

export const PUT: RequestHandler = async ({ params, request, platform, locals }) => {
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
  const userId = locals.user!.id;
  const grid = await getGridById(db, userId, payload.id, element);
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

export const DELETE: RequestHandler = async ({ params, url, request, platform, locals }) => {
  const env = platform?.env;
  if (!env?.DB) {
    return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  }

  const element = params.element;
  if (!element || !isValidElement(element)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid element parameter.');
  }

  const db = getDb(env);
  const userId = locals.user!.id;
  let payload: { id?: number } | null = null;
  if (request.headers.get('content-type')?.includes('application/json')) {
    payload = await readJson<{ id?: number }>(request);
  }
  const gridIdParam = url.searchParams.get('grid_id') ?? url.searchParams.get('gridId');
  const gridId = payload?.id ?? (gridIdParam ? Number(gridIdParam) : null);
  if (typeof gridId !== 'number' || !Number.isInteger(gridId) || gridId <= 0) {
    return apiError(400, 'VALIDATION_ERROR', '"id" or "grid_id" is required and must be a positive integer.');
  }

  const grid = await getGridById(db, userId, gridId, element);
  if (!grid) return apiError(404, 'NOT_FOUND', 'Grid not found.');

  if (grid) {
    const linkedTeams = await db.select({ id: teams.id }).from(teams).where(and(eq(teams.userId, userId), eq(teams.gridId, grid.id))).limit(1);
    if (linkedTeams[0]) {
      return apiError(409, 'GRID_LINKED', 'Cannot delete a grid while it is linked to an active team.');
    }
  }

  const deleted = await db.delete(grids).where(eq(grids.id, grid.id)).returning({ id: grids.id });

  return json({ data: { deleted: deleted.length } });
};
