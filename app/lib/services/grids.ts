import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { executeAtomicBatch } from '../db-batch';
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
  const weaponRows: Array<{ gridId: number; slotType: string; weapon: { name: string; isHighlanderEligible: boolean } }> = [];
  const summonRows: Array<{ gridId: number; id: number }> = [];
  const linkedTeams: Array<{ gridId: number; id: number }> = [];

  for (let start = 0; start < gridIds.length; start += GRID_ID_BATCH_SIZE) {
    const idBatch = gridIds.slice(start, start + GRID_ID_BATCH_SIZE);
    const [batchWeapons, batchSummons, batchTeams] = await Promise.all([
      db.select({ gridId: gridWeapons.gridId, slotType: gridWeapons.slotType, weapon: { name: weapons.name, isHighlanderEligible: weapons.isHighlanderEligible } })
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
  weaponRows: Array<{ slotType: string; weapon: { name: string; isHighlanderEligible: boolean } }>,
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
    db.select({ slotType: gridWeapons.slotType, weapon: { name: weapons.name, isHighlanderEligible: weapons.isHighlanderEligible } }).from(gridWeapons).innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id)).where(eq(gridWeapons.gridId, grid.id)),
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

export type GridWeaponReplacementSlot = {
  slotType: WeaponSlotType;
  slotIndex: number;
  weaponId: number;
  weaponCopyId?: number | null;
  stars?: number;
  transcendenceLevel?: number;
  transcendence_level?: number;
  augmentation?: string | null;
  keySkill2?: string | null;
  keySkill3?: string | null;
};

export type GridSummonReplacementSlot = {
  slotType: SummonSlotType;
  slotIndex: number;
  summonId: number;
  summonCopyId?: number | null;
  stars?: number;
  transcendenceLevel?: number;
  transcendence_level?: number;
};

export type GridSlotReplacement = {
  gridId: number;
  weaponSlots?: GridWeaponReplacementSlot[];
  summonSlots?: GridSummonReplacementSlot[];
};

function ensureUniqueSlotKeys(slots: Array<{ slotType: string; slotIndex: number }>, label: string) {
  const seen = new Set<string>();
  for (const slot of slots) {
    const key = `${slot.slotType}:${slot.slotIndex}`;
    if (seen.has(key)) throw new GridServiceError(400, `Each ${label} slot can only be provided once.`);
    seen.add(key);
  }
}

async function normalizeWeaponReplacementSlots(db: AppDb, userId: string, slots?: GridWeaponReplacementSlot[]) {
  if (slots === undefined) return undefined;
  const normalized = slots.map((slot) => {
    if (!gridWeaponSlotTypes.includes(slot.slotType) || !weaponSlotIndexValid(slot.slotType, slot.slotIndex)) throw new GridServiceError(400, 'Invalid weapon slot type or index.');
    const slotIndex = validateInteger(slot.slotIndex, 'slotIndex', 0);
    const weaponId = validateInteger(slot.weaponId, 'weaponId', 1);
    const stars = validateInteger(slot.stars ?? 0, 'stars', 0, 5);
    const level = validateInteger(slot.transcendenceLevel ?? slot.transcendence_level ?? 0, 'transcendence_level', 0, 5);
    const weaponCopyId = slot.weaponCopyId == null ? null : validateInteger(slot.weaponCopyId, 'weaponCopyId', 1);
    return {
      slotType: slot.slotType,
      slotIndex,
      weaponId,
      weaponCopyId,
      stars,
      transcendenceLevel: level,
      augmentation: slot.augmentation?.trim() || null,
      keySkill2: slot.keySkill2?.trim() || null,
      keySkill3: slot.keySkill3?.trim() || null
    };
  });
  ensureUniqueSlotKeys(normalized, 'weapon');

  const weaponIds = Array.from(new Set(normalized.map((slot) => slot.weaponId)));
  const registryRows = await db.select({ id: weapons.id }).from(weapons).where(inArray(weapons.id, weaponIds));
  const registryIds = new Set(registryRows.map((row) => row.id));
  if (registryIds.size !== weaponIds.length) throw new GridServiceError(404, 'Weapon not found.');

  const copyIds = Array.from(new Set(normalized.flatMap((slot) => slot.weaponCopyId === null ? [] : [slot.weaponCopyId])));
  const copyRows = copyIds.length
    ? await db.select().from(weaponCopies).where(and(eq(weaponCopies.userId, userId), inArray(weaponCopies.id, copyIds)))
    : [];
  const copiesById = new Map(copyRows.map((copy) => [copy.id, copy]));
  for (const slot of normalized) {
    if (slot.weaponCopyId === null) continue;
    const copy = copiesById.get(slot.weaponCopyId);
    if (!copy) throw new GridServiceError(404, 'Weapon copy not found.');
    if (copy.weaponId !== slot.weaponId) throw new GridServiceError(400, 'Weapon copy must belong to the selected weapon.');
    if (slot.stars !== copy.stars) throw new GridServiceError(400, 'Weapon copy stars must match the slot stars.');
    if (slot.transcendenceLevel !== copy.transcendenceLevel) throw new GridServiceError(400, 'Weapon copy transcendence level must match the slot transcendence level.');
  }
  return normalized;
}

async function normalizeSummonReplacementSlots(db: AppDb, userId: string, slots?: GridSummonReplacementSlot[]) {
  if (slots === undefined) return undefined;
  const normalized = slots.map((slot) => {
    if (!gridSummonSlotTypes.includes(slot.slotType) || !summonSlotIndexValid(slot.slotType, slot.slotIndex)) throw new GridServiceError(400, 'Invalid summon slot type or index.');
    const slotIndex = validateInteger(slot.slotIndex, 'slotIndex', 0);
    const summonId = validateInteger(slot.summonId, 'summonId', 1);
    const stars = validateInteger(slot.stars ?? 0, 'stars', 0, 5);
    const level = validateInteger(slot.transcendenceLevel ?? slot.transcendence_level ?? 0, 'transcendence_level', 0, 5);
    const summonCopyId = slot.summonCopyId == null ? null : validateInteger(slot.summonCopyId, 'summonCopyId', 1);
    return { slotType: slot.slotType, slotIndex, summonId, summonCopyId, stars, transcendenceLevel: level };
  });
  ensureUniqueSlotKeys(normalized, 'summon');

  const summonIds = Array.from(new Set(normalized.map((slot) => slot.summonId)));
  const registryRows = await db.select({ id: summons.id }).from(summons).where(inArray(summons.id, summonIds));
  const registryIds = new Set(registryRows.map((row) => row.id));
  if (registryIds.size !== summonIds.length) throw new GridServiceError(404, 'Summon not found.');

  const copyIds = Array.from(new Set(normalized.flatMap((slot) => slot.summonCopyId === null ? [] : [slot.summonCopyId])));
  const copyRows = copyIds.length
    ? await db.select().from(summonCopies).where(and(eq(summonCopies.userId, userId), inArray(summonCopies.id, copyIds)))
    : [];
  const copiesById = new Map(copyRows.map((copy) => [copy.id, copy]));
  for (const slot of normalized) {
    if (slot.summonCopyId === null) continue;
    const copy = copiesById.get(slot.summonCopyId);
    if (!copy) throw new GridServiceError(404, 'Summon copy not found.');
    if (copy.summonId !== slot.summonId) throw new GridServiceError(400, 'Summon copy must belong to the selected summon.');
    if (slot.stars !== copy.stars) throw new GridServiceError(400, 'Summon copy stars must match the slot stars.');
    if (slot.transcendenceLevel !== copy.transcendenceLevel) throw new GridServiceError(400, 'Summon copy transcendence level must match the slot transcendence level.');
  }
  return normalized;
}

function weaponReplacementSlotFromRow(row: typeof gridWeapons.$inferSelect): GridWeaponReplacementSlot {
  return {
    slotType: row.slotType,
    slotIndex: row.slotIndex,
    weaponId: row.weaponId,
    weaponCopyId: row.weaponCopyId,
    stars: row.stars,
    transcendenceLevel: row.transcendenceLevel,
    augmentation: row.augmentation,
    keySkill2: row.keySkill2,
    keySkill3: row.keySkill3
  };
}

function summonReplacementSlotFromRow(row: typeof gridSummons.$inferSelect): GridSummonReplacementSlot {
  return {
    slotType: row.slotType,
    slotIndex: row.slotIndex,
    summonId: row.summonId,
    summonCopyId: row.summonCopyId,
    stars: row.stars,
    transcendenceLevel: row.transcendenceLevel
  };
}

export async function replaceGridSlots(db: AppDb, userId: string, element: CombatElement, body: GridSlotReplacement) {
  const gridId = validateInteger(body.gridId, 'gridId', 1);
  if (body.weaponSlots === undefined && body.summonSlots === undefined) throw new GridServiceError(400, 'Provide weaponSlots or summonSlots.');
  const parent = await gridForUser(db, userId, gridId, element);
  if (!parent) throw new GridServiceError(404, 'Grid not found.');

  const weaponSlots = await normalizeWeaponReplacementSlots(db, userId, body.weaponSlots);
  const summonSlots = await normalizeSummonReplacementSlots(db, userId, body.summonSlots);
  const statements: any[] = [];
  if (weaponSlots !== undefined) {
    statements.push(db.delete(gridWeapons).where(eq(gridWeapons.gridId, parent.id)));
    if (weaponSlots.length) statements.push(db.insert(gridWeapons).values(weaponSlots.map((slot) => ({ gridId: parent.id, ...slot }))));
  }
  if (summonSlots !== undefined) {
    statements.push(db.delete(gridSummons).where(eq(gridSummons.gridId, parent.id)));
    if (summonSlots.length) statements.push(db.insert(gridSummons).values(summonSlots.map((slot) => ({ gridId: parent.id, ...slot }))));
  }
  statements.push(db.update(grids).set({ updatedAt: Date.now() }).where(and(eq(grids.id, parent.id), eq(grids.userId, userId))));
  await executeAtomicBatch(db, statements);

  const refreshed = await gridForUser(db, userId, parent.id, element);
  if (!refreshed) throw new GridServiceError(404, 'Grid not found.');
  return { data: { replaced: true, summary: await summarizeGrid(db, userId, refreshed) } };
}

export async function upsertGridSlot(db: AppDb, userId: string, element: CombatElement, body: SlotUpsert) {
  const hasWeapon = Object.prototype.hasOwnProperty.call(body, 'weaponId');
  const hasSummon = Object.prototype.hasOwnProperty.call(body, 'summonId');
  if (hasWeapon === hasSummon) throw new GridServiceError(400, 'Provide exactly one of "weaponId" or "summonId".');
  const slotIndex = validateInteger(body.slotIndex, 'slotIndex', 0);
  const level = validateInteger(body.transcendenceLevel ?? body.transcendence_level ?? 0, 'transcendence_level', 0, 5);

  if (hasWeapon) {
    if (!gridWeaponSlotTypes.includes(body.slotType as WeaponSlotType) || !weaponSlotIndexValid(body.slotType as WeaponSlotType, slotIndex)) throw new GridServiceError(400, 'Invalid weapon slot type or index.');
  } else if (!gridSummonSlotTypes.includes(body.slotType as SummonSlotType) || !summonSlotIndexValid(body.slotType as SummonSlotType, slotIndex)) {
    throw new GridServiceError(400, 'Invalid summon slot type or index.');
  }

  const grid = body.gridId ? await gridForUser(db, userId, body.gridId, element) : await latestGridForElement(db, userId, element);
  if (body.gridId && !grid) throw new GridServiceError(404, 'Grid not found.');
  const parent = grid;
  if (!parent && (hasWeapon ? body.weaponId === null : body.summonId === null)) return { data: { cleared: true } };
  if (!parent) throw new GridServiceError(404, 'Grid not found. Create a grid before assigning slots.');

  if (hasWeapon) {
    const existing = await db.select().from(gridWeapons).where(eq(gridWeapons.gridId, parent.id));
    const replacement = existing
      .filter((row) => row.slotType !== body.slotType || row.slotIndex !== slotIndex)
      .map(weaponReplacementSlotFromRow);
    if (body.weaponId !== null) {
      replacement.push({
        slotType: body.slotType as WeaponSlotType,
        slotIndex,
        weaponId: validateInteger(body.weaponId, 'weaponId', 1),
        weaponCopyId: body.weaponCopyId == null ? null : validateInteger(body.weaponCopyId, 'weaponCopyId', 1),
        stars: body.stars ?? 0,
        transcendenceLevel: level,
        augmentation: body.augmentation,
        keySkill2: body.keySkill2,
        keySkill3: body.keySkill3
      });
    }
    const normalized = await normalizeWeaponReplacementSlots(db, userId, replacement);
    const slot = normalized?.find((row) => row.slotType === body.slotType && row.slotIndex === slotIndex);
    const statements: unknown[] = [db.delete(gridWeapons).where(and(
      eq(gridWeapons.gridId, parent.id),
      eq(gridWeapons.slotType, body.slotType as WeaponSlotType),
      eq(gridWeapons.slotIndex, slotIndex)
    ))];
    if (slot) statements.push(db.insert(gridWeapons).values({ gridId: parent.id, ...slot }));
    statements.push(db.update(grids).set({ updatedAt: Date.now() }).where(and(eq(grids.id, parent.id), eq(grids.userId, userId))));
    await executeAtomicBatch(db, statements);
    if (!await gridForUser(db, userId, parent.id, element)) throw new GridServiceError(404, 'Grid not found.');
    return { data: body.weaponId === null ? { cleared: true } : { upserted: true } };
  }

  const existing = await db.select().from(gridSummons).where(eq(gridSummons.gridId, parent.id));
  const replacement = existing
    .filter((row) => row.slotType !== body.slotType || row.slotIndex !== slotIndex)
    .map(summonReplacementSlotFromRow);
  if (body.summonId !== null) {
    replacement.push({
      slotType: body.slotType as SummonSlotType,
      slotIndex,
      summonId: validateInteger(body.summonId, 'summonId', 1),
      summonCopyId: body.summonCopyId == null ? null : validateInteger(body.summonCopyId, 'summonCopyId', 1),
      stars: body.stars ?? 0,
      transcendenceLevel: level
    });
  }
  const normalized = await normalizeSummonReplacementSlots(db, userId, replacement);
  const slot = normalized?.find((row) => row.slotType === body.slotType && row.slotIndex === slotIndex);
  const statements: unknown[] = [db.delete(gridSummons).where(and(
    eq(gridSummons.gridId, parent.id),
    eq(gridSummons.slotType, body.slotType as SummonSlotType),
    eq(gridSummons.slotIndex, slotIndex)
  ))];
  if (slot) statements.push(db.insert(gridSummons).values({ gridId: parent.id, ...slot }));
  statements.push(db.update(grids).set({ updatedAt: Date.now() }).where(and(eq(grids.id, parent.id), eq(grids.userId, userId))));
  await executeAtomicBatch(db, statements);
  if (!await gridForUser(db, userId, parent.id, element)) throw new GridServiceError(404, 'Grid not found.');
  return { data: body.summonId === null ? { cleared: true } : { upserted: true } };
}
