import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { AppDb } from '../auth';
import {
  elements,
  gridSummonSlotTypes,
  gridSummons,
  gridWeaponSlotTypes,
  gridWeapons,
  grids,
  summonCopies,
  summons,
  teams,
  weaponCopies,
  weapons
} from '../../db/schema';
import { evaluateHighlanderGrid } from './highlander';

export type CombatElement = Exclude<(typeof elements)[number], 'Any'>;
export type WeaponSlotType = (typeof gridWeaponSlotTypes)[number];
export type SummonSlotType = (typeof gridSummonSlotTypes)[number];

export class GridServiceError extends Error {
  constructor(public status: number, message: string, public code = status === 409 ? 'GRID_LINKED' : undefined) {
    super(message);
  }
}

export function isCombatElement(value: unknown): value is CombatElement {
  return typeof value === 'string' && elements.includes(value as (typeof elements)[number]) && value !== 'Any';
}

function weaponSlotIndexValid(slotType: WeaponSlotType, slotIndex: number) {
  return slotType === 'mainhand'
    ? slotIndex === 0
    : slotType === 'basic'
      ? slotIndex >= 0 && slotIndex <= 8
      : slotIndex >= 0 && slotIndex <= 2;
}

function summonSlotIndexValid(slotType: SummonSlotType, slotIndex: number) {
  return slotType === 'main' || slotType === 'friend'
    ? slotIndex === 0
    : slotType === 'sub'
      ? slotIndex >= 0 && slotIndex <= 3
      : slotIndex >= 0 && slotIndex <= 1;
}

function validateInteger(value: unknown, name: string, min: number, max?: number): number {
  if (!Number.isInteger(value) || Number(value) < min || (max !== undefined && Number(value) > max)) {
    throw new GridServiceError(400, `"${name}" must be an integer between ${min}${max === undefined ? '' : ` and ${max}`}.`);
  }
  return Number(value);
}

async function gridForUser(db: AppDb, userId: string, gridId: number, element?: CombatElement) {
  const rows = await db.select().from(grids).where(
    element
      ? and(eq(grids.id, gridId), eq(grids.userId, userId), eq(grids.element, element))
      : and(eq(grids.id, gridId), eq(grids.userId, userId))
  ).limit(1);
  return rows[0] ?? null;
}

async function latestGridForElement(db: AppDb, userId: string, element: CombatElement) {
  const rows = await db.select().from(grids).where(and(eq(grids.userId, userId), eq(grids.element, element))).orderBy(desc(grids.id)).limit(1);
  return rows[0] ?? null;
}

function highlanderForRows(enabled: boolean, reason: string | null, rows: Array<{ slotType: string; weapon: { name: string; isHighlanderEligible: boolean } }>) {
  return evaluateHighlanderGrid(enabled, rows, reason);
}

const GRID_ID_BATCH_SIZE = 99;

function groupByGridId<T extends { gridId: number }>(rows: T[]) {
  const grouped = new Map<number, T[]>();
  for (const row of rows) {
    const group = grouped.get(row.gridId) ?? [];
    group.push(row);
    grouped.set(row.gridId, group);
  }
  return grouped;
}

async function fetchGridSummaryRows(db: AppDb, userId: string, gridIds: number[]) {
  const weaponRows: Array<{ gridId: number; slotType: string; weapon: typeof weapons.$inferSelect }> = [];
  const summonRows: Array<{ gridId: number; id: number }> = [];
  const linkedTeams: Array<{ gridId: number; id: number }> = [];

  for (let start = 0; start < gridIds.length; start += GRID_ID_BATCH_SIZE) {
    const idBatch = gridIds.slice(start, start + GRID_ID_BATCH_SIZE);
    const [batchWeapons, batchSummons, batchTeams] = await Promise.all([
      db.select({ gridId: gridWeapons.gridId, slotType: gridWeapons.slotType, weapon: weapons })
        .from(gridWeapons)
        .innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id))
        .where(inArray(gridWeapons.gridId, idBatch)),
      db.select({ gridId: gridSummons.gridId, id: gridSummons.id })
        .from(gridSummons)
        .where(inArray(gridSummons.gridId, idBatch)),
      db.select({ gridId: teams.gridId, id: teams.id })
        .from(teams)
        .where(and(eq(teams.userId, userId), inArray(teams.gridId, idBatch)))
    ]);
    weaponRows.push(...batchWeapons);
    summonRows.push(...batchSummons);
    linkedTeams.push(...batchTeams.filter((row): row is { gridId: number; id: number } => row.gridId !== null));
  }

  return { weaponRows, summonRows, linkedTeams };
}

function gridSummary(
  grid: typeof grids.$inferSelect,
  weaponRows: Array<{ slotType: string; weapon: typeof weapons.$inferSelect }>,
  summonRows: Array<{ id: number }>,
  linkedTeams: Array<{ id: number }>
) {
  const highlander = highlanderForRows(grid.highlanderEnabled, grid.highlanderReason, weaponRows);
  return {
    id: grid.id,
    name: grid.name,
    element: grid.element,
    category: grid.category,
    highlanderEnabled: grid.highlanderEnabled,
    highlanderReason: grid.highlanderReason,
    highlanderReady: 'ready' in highlander ? highlander.ready : false,
    createdAt: grid.createdAt,
    updatedAt: grid.updatedAt,
    weaponCount: weaponRows.length,
    summonCount: summonRows.length,
    teamCount: linkedTeams.length
  };
}

async function summarizeGrid(db: AppDb, userId: string, grid: typeof grids.$inferSelect) {
  const [weaponRows, summonRows, linkedTeams] = await Promise.all([
    db.select({ slotType: gridWeapons.slotType, weapon: weapons }).from(gridWeapons).innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id)).where(eq(gridWeapons.gridId, grid.id)),
    db.select({ id: gridSummons.id }).from(gridSummons).where(eq(gridSummons.gridId, grid.id)),
    db.select({ id: teams.id }).from(teams).where(and(eq(teams.userId, userId), eq(teams.gridId, grid.id)))
  ]);
  return gridSummary(grid, weaponRows, summonRows, linkedTeams);
}

export async function listGrids(db: AppDb, userId: string, element?: CombatElement) {
  const rows = await db.select().from(grids).where(element ? and(eq(grids.userId, userId), eq(grids.element, element)) : eq(grids.userId, userId)).orderBy(asc(grids.element), asc(grids.name));
  const groupedRows = await fetchGridSummaryRows(db, userId, rows.map((grid) => grid.id));
  const weaponsByGridId = groupByGridId(groupedRows.weaponRows);
  const summonsByGridId = groupByGridId(groupedRows.summonRows);
  const teamsByGridId = groupByGridId(groupedRows.linkedTeams);
  return {
    data: rows.map((grid) => gridSummary(
      grid,
      weaponsByGridId.get(grid.id) ?? [],
      summonsByGridId.get(grid.id) ?? [],
      teamsByGridId.get(grid.id) ?? []
    ))
  };
}

export async function createGrid(db: AppDb, userId: string, body: { name?: string; element: CombatElement; category?: string; highlanderEnabled?: boolean; highlanderReason?: string | null }) {
  const [grid] = await db.insert(grids).values({
    userId,
    name: body.name?.trim() || `${body.element} Grid`,
    element: body.element,
    category: body.category?.trim() ?? '',
    highlanderEnabled: body.highlanderEnabled ?? false,
    highlanderReason: body.highlanderReason?.trim() || null,
    updatedAt: Date.now()
  }).returning();
  return { data: await summarizeGrid(db, userId, grid) };
}

export async function getGrid(db: AppDb, userId: string, element: CombatElement, gridId?: number) {
  const grid = gridId ? await gridForUser(db, userId, gridId, element) : await latestGridForElement(db, userId, element);
  if (!grid) return { data: null };

  const [weaponRows, summonRows] = await Promise.all([
    db.select({ slotType: gridWeapons.slotType, slotIndex: gridWeapons.slotIndex, stars: gridWeapons.stars, transcendenceLevel: gridWeapons.transcendenceLevel, augmentation: gridWeapons.augmentation, weaponCopyId: gridWeapons.weaponCopyId, keySkill2: gridWeapons.keySkill2, keySkill3: gridWeapons.keySkill3, weapon: weapons }).from(gridWeapons).innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id)).where(eq(gridWeapons.gridId, grid.id)).orderBy(asc(gridWeapons.slotType), asc(gridWeapons.slotIndex)),
    db.select({ slotType: gridSummons.slotType, slotIndex: gridSummons.slotIndex, stars: gridSummons.stars, transcendenceLevel: gridSummons.transcendenceLevel, summonCopyId: gridSummons.summonCopyId, summon: summons }).from(gridSummons).innerJoin(summons, eq(gridSummons.summonId, summons.id)).where(eq(gridSummons.gridId, grid.id)).orderBy(asc(gridSummons.slotType), asc(gridSummons.slotIndex))
  ]);
  const weapon = (slotType: WeaponSlotType) => weaponRows.filter((row) => row.slotType === slotType).map(({ slotType: _slotType, ...row }) => row);
  const summon = (slotType: SummonSlotType) => summonRows.filter((row) => row.slotType === slotType).map(({ slotType: _slotType, ...row }) => row);
  return { data: { grid, weapons: { mainhand: weapon('mainhand'), basic: weapon('basic'), extra: weapon('extra') }, summons: { main: summon('main'), friend: summon('friend'), sub: summon('sub'), sub_aura: summon('sub_aura') } } };
}

export async function updateGrid(db: AppDb, userId: string, element: CombatElement, body: { id: number; name?: string; category?: string; highlanderEnabled?: boolean; highlanderReason?: string | null }) {
  const grid = await gridForUser(db, userId, body.id, element);
  if (!grid) throw new GridServiceError(404, 'Grid not found.');
  const updates: Partial<typeof grids.$inferInsert> = { updatedAt: Date.now() };
  if (body.name !== undefined) {
    if (!body.name.trim()) throw new GridServiceError(400, '"name" must not be empty.');
    updates.name = body.name.trim();
  }
  if (body.category !== undefined) updates.category = body.category.trim();
  if (body.highlanderEnabled !== undefined) updates.highlanderEnabled = body.highlanderEnabled;
  if (body.highlanderReason !== undefined) updates.highlanderReason = body.highlanderReason?.trim() || null;
  const [updated] = await db.update(grids).set(updates).where(and(eq(grids.id, body.id), eq(grids.userId, userId))).returning();
  return { data: { id: updated.id, name: updated.name, element: updated.element, category: updated.category, highlanderEnabled: updated.highlanderEnabled, highlanderReason: updated.highlanderReason } };
}

export async function deleteGrid(db: AppDb, userId: string, element: CombatElement, gridId: number) {
  const grid = await gridForUser(db, userId, gridId, element);
  if (!grid) throw new GridServiceError(404, 'Grid not found.');
  const linked = await db.select({ id: teams.id }).from(teams).where(and(eq(teams.userId, userId), eq(teams.gridId, grid.id))).limit(1);
  if (linked[0]) throw new GridServiceError(409, 'Cannot delete a grid while it is linked to an active team.', 'GRID_LINKED');
  const [deleted] = await db.delete(grids).where(and(eq(grids.id, grid.id), eq(grids.userId, userId))).returning({ id: grids.id });
  return { data: { deleted: deleted ? 1 : 0 } };
}

export type SlotUpsert = {
  gridId?: number;
  gridName?: string;
  category?: string;
  slotType: string;
  slotIndex: number;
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

export async function upsertGridSlot(db: AppDb, userId: string, element: CombatElement, body: SlotUpsert) {
  const hasWeapon = Object.prototype.hasOwnProperty.call(body, 'weaponId');
  const hasSummon = Object.prototype.hasOwnProperty.call(body, 'summonId');
  if (hasWeapon === hasSummon) throw new GridServiceError(400, 'Provide exactly one of "weaponId" or "summonId".');
  const slotIndex = validateInteger(body.slotIndex, 'slotIndex', 0);
  const level = validateInteger(body.transcendenceLevel ?? body.transcendence_level ?? 0, 'transcendence_level', 0, 5);
  const grid = body.gridId ? await gridForUser(db, userId, body.gridId, element) : await latestGridForElement(db, userId, element);
  if (body.gridId && !grid) throw new GridServiceError(404, 'Grid not found.');
  let parent = grid;
  if (!parent) {
    const created = await createGrid(db, userId, { element, name: body.gridName, category: body.category });
    parent = await gridForUser(db, userId, created.data.id, element);
  }
  if (!parent) throw new GridServiceError(500, 'Failed to create grid.');

  if (hasWeapon) {
    if (!gridWeaponSlotTypes.includes(body.slotType as WeaponSlotType) || !weaponSlotIndexValid(body.slotType as WeaponSlotType, slotIndex)) throw new GridServiceError(400, 'Invalid weapon slot type or index.');
    const existing = await db.select({ id: gridWeapons.id }).from(gridWeapons).where(and(eq(gridWeapons.gridId, parent.id), eq(gridWeapons.slotType, body.slotType as WeaponSlotType), eq(gridWeapons.slotIndex, slotIndex))).limit(1);
    if (body.weaponId === null) {
      if (existing[0]) await db.delete(gridWeapons).where(and(eq(gridWeapons.id, existing[0].id), eq(gridWeapons.gridId, parent.id)));
      return { data: { cleared: true } };
    }
    const weaponId = validateInteger(body.weaponId, 'weaponId', 1);
    const registry = await db.select({ id: weapons.id }).from(weapons).where(eq(weapons.id, weaponId)).limit(1);
    if (!registry[0]) throw new GridServiceError(404, 'Weapon not found.');
    const copyId = body.weaponCopyId == null ? null : validateInteger(body.weaponCopyId, 'weaponCopyId', 1);
    if (copyId !== null) {
      const copy = (await db.select().from(weaponCopies).where(and(eq(weaponCopies.id, copyId), eq(weaponCopies.userId, userId))).limit(1))[0];
      if (!copy) throw new GridServiceError(404, 'Weapon copy not found.');
      if (copy.weaponId !== weaponId) throw new GridServiceError(400, 'Weapon copy must belong to the selected weapon.');
      if (body.stars !== undefined && body.stars !== copy.stars) throw new GridServiceError(400, 'Weapon copy stars must match the slot stars.');
      if (level !== copy.transcendenceLevel) throw new GridServiceError(400, 'Weapon copy transcendence level must match the slot transcendence level.');
    }
    const values = { weaponId, weaponCopyId: copyId, stars: body.stars ?? 0, transcendenceLevel: level, augmentation: body.augmentation?.trim() || null, keySkill2: body.keySkill2?.trim() || null, keySkill3: body.keySkill3?.trim() || null };
    if (existing[0]) await db.update(gridWeapons).set(values).where(and(eq(gridWeapons.id, existing[0].id), eq(gridWeapons.gridId, parent.id)));
    else await db.insert(gridWeapons).values({ gridId: parent.id, slotType: body.slotType as WeaponSlotType, slotIndex, ...values });
    await db.update(grids).set({ updatedAt: Date.now() }).where(and(eq(grids.id, parent.id), eq(grids.userId, userId)));
    return { data: { upserted: true } };
  }

  if (!gridSummonSlotTypes.includes(body.slotType as SummonSlotType) || !summonSlotIndexValid(body.slotType as SummonSlotType, slotIndex)) throw new GridServiceError(400, 'Invalid summon slot type or index.');
  const existing = await db.select({ id: gridSummons.id }).from(gridSummons).where(and(eq(gridSummons.gridId, parent.id), eq(gridSummons.slotType, body.slotType as SummonSlotType), eq(gridSummons.slotIndex, slotIndex))).limit(1);
  if (body.summonId === null) {
    if (existing[0]) await db.delete(gridSummons).where(and(eq(gridSummons.id, existing[0].id), eq(gridSummons.gridId, parent.id)));
    return { data: { cleared: true } };
  }
  const summonId = validateInteger(body.summonId, 'summonId', 1);
  if (!(await db.select({ id: summons.id }).from(summons).where(eq(summons.id, summonId)).limit(1))[0]) throw new GridServiceError(404, 'Summon not found.');
  const copyId = body.summonCopyId == null ? null : validateInteger(body.summonCopyId, 'summonCopyId', 1);
  if (copyId !== null) {
    const copy = (await db.select().from(summonCopies).where(and(eq(summonCopies.id, copyId), eq(summonCopies.userId, userId))).limit(1))[0];
    if (!copy) throw new GridServiceError(404, 'Summon copy not found.');
    if (copy.summonId !== summonId) throw new GridServiceError(400, 'Summon copy must belong to the selected summon.');
    if (body.stars !== undefined && body.stars !== copy.stars) throw new GridServiceError(400, 'Summon copy stars must match the slot stars.');
    if (level !== copy.transcendenceLevel) throw new GridServiceError(400, 'Summon copy transcendence level must match the slot transcendence level.');
  }
  const values = { summonId, summonCopyId: copyId, stars: body.stars ?? 0, transcendenceLevel: level };
  if (existing[0]) await db.update(gridSummons).set(values).where(and(eq(gridSummons.id, existing[0].id), eq(gridSummons.gridId, parent.id)));
  else await db.insert(gridSummons).values({ gridId: parent.id, slotType: body.slotType as SummonSlotType, slotIndex, ...values });
  await db.update(grids).set({ updatedAt: Date.now() }).where(and(eq(grids.id, parent.id), eq(grids.userId, userId)));
  return { data: { upserted: true } };
}
