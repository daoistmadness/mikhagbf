import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { executeAtomicBatch } from '../db-batch';
import { characters, elements, gridWeapons, grids, teamCharacterSlotRoles, teamCharacters, teamTypes, teams, weapons } from '../../db/schema';
import { evaluateHighlanderGrid } from './highlander';

const TEAM_GRID_ID_BATCH_SIZE = 99;

type Element = Exclude<(typeof elements)[number], 'Any'>;
type TeamType = (typeof teamTypes)[number];
type SlotRole = (typeof teamCharacterSlotRoles)[number];
export type TeamSlotInput = { characterId?: number | null; slotIndex: number; isEssential?: boolean; slotRole?: string };
export type TeamInput = { id?: number; name: string; element: Element; type: TeamType; mcClass?: string; mcSkills?: string[]; mcNotes?: string; mainhandNote?: string; gridId: number; notes?: string; characters?: TeamSlotInput[] };

export class TeamServiceError extends Error { constructor(public status: number, message: string, public code?: string) { super(message); } }
export function isElement(value: unknown): value is Element { return typeof value === 'string' && elements.includes(value as (typeof elements)[number]) && value !== 'Any'; }
export function isTeamType(value: unknown): value is TeamType { return typeof value === 'string' && teamTypes.includes(value as TeamType); }

async function matchingGrid(db: AppDb, userId: string, gridId: number, element: Element) {
  if (!Number.isInteger(gridId) || gridId <= 0) throw new TeamServiceError(400, '"grid_id" must be a positive integer.');
  const grid = (await db.select().from(grids).where(and(eq(grids.userId, userId), eq(grids.id, gridId))).limit(1))[0];
  if (!grid) throw new TeamServiceError(404, 'Grid not found.');
  if (grid.element !== element) throw new TeamServiceError(400, 'Linked grid must match the team element.');
  return grid;
}

function normalizeRole(value: unknown): SlotRole { if (value === undefined || value === null || value === '') return 'Standard'; if (typeof value !== 'string' || !teamCharacterSlotRoles.includes(value as SlotRole)) throw new TeamServiceError(400, '"slotRole" must be Standard, Sacrifice, or Swap Target.'); return value as SlotRole; }

async function normalizeCharacters(db: AppDb, slots?: TeamSlotInput[]) {
  if (!slots) return undefined;
  const normalized = slots.filter((slot) => slot.characterId !== null && slot.characterId !== undefined).map((slot) => {
    if (!Number.isInteger(slot.characterId) || Number(slot.characterId) <= 0) throw new TeamServiceError(400, 'Character ids must be positive integers.');
    if (!Number.isInteger(slot.slotIndex) || slot.slotIndex < 0 || slot.slotIndex > 4) throw new TeamServiceError(400, 'Team character slots must be between 0 and 4.');
    return { characterId: Number(slot.characterId), slotIndex: slot.slotIndex, isEssential: Boolean(slot.isEssential), slotRole: normalizeRole(slot.slotRole) as SlotRole };
  });
  const slotsSeen = new Set<number>(); const charactersSeen = new Set<number>();
  for (const slot of normalized) { if (slotsSeen.has(slot.slotIndex)) throw new TeamServiceError(400, 'Each slot can only contain one character.'); if (charactersSeen.has(slot.characterId)) throw new TeamServiceError(400, 'A character cannot be assigned twice to the same team.'); slotsSeen.add(slot.slotIndex); charactersSeen.add(slot.characterId); }
  if (normalized.length) { const existing = await db.select({ id: characters.id }).from(characters).where(inArray(characters.id, normalized.map((slot) => slot.characterId))); if (existing.length !== normalized.length) throw new TeamServiceError(404, 'One or more characters were not found.'); }
  return normalized;
}

async function serializeTeams(db: AppDb, userId: string, element?: Element) {
  const rows = await db.select({ team: teams, grid: grids, character: characters, slotIndex: teamCharacters.slotIndex, isEssential: teamCharacters.isEssential, slotRole: teamCharacters.slotRole }).from(teams).leftJoin(grids, and(eq(teams.gridId, grids.id), eq(grids.userId, userId))).leftJoin(teamCharacters, eq(teams.id, teamCharacters.teamId)).leftJoin(characters, eq(teamCharacters.characterId, characters.id)).where(element ? and(eq(teams.userId, userId), eq(teams.element, element)) : eq(teams.userId, userId)).orderBy(asc(teams.element), asc(teams.name), asc(teamCharacters.slotIndex));
  const gridIds = Array.from(new Set(rows.flatMap((row) => row.grid ? [row.grid.id] : [])));
  const weaponRows: Array<{ gridId: number; slotType: string; weapon: typeof weapons.$inferSelect }> = [];
  for (let start = 0; start < gridIds.length; start += TEAM_GRID_ID_BATCH_SIZE) {
    const idBatch = gridIds.slice(start, start + TEAM_GRID_ID_BATCH_SIZE);
    weaponRows.push(...await db.select({ gridId: gridWeapons.gridId, slotType: gridWeapons.slotType, weapon: weapons })
      .from(gridWeapons)
      .innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id))
      .where(inArray(gridWeapons.gridId, idBatch)));
  }
  const weaponsByGridId = new Map<number, Array<{ gridId: number; slotType: string; weapon: typeof weapons.$inferSelect }>>();
  for (const row of weaponRows) {
    const group = weaponsByGridId.get(row.gridId) ?? [];
    group.push(row);
    weaponsByGridId.set(row.gridId, group);
  }
  const output = new Map<number, any>();
  for (const row of rows) {
    if (!output.has(row.team.id)) {
      let highlanderReady = false;
      if (row.grid) {
        const result = evaluateHighlanderGrid(row.grid.highlanderEnabled, weaponsByGridId.get(row.grid.id) ?? [], row.grid.highlanderReason);
        highlanderReady = 'ready' in result ? Boolean(result.ready) : false;
      }
      output.set(row.team.id, { ...row.team, grid: row.grid ? { id: row.grid.id, name: row.grid.name, element: row.grid.element, category: row.grid.category, highlanderReady } : null, characters: [] });
    }
    if (row.character && row.slotIndex !== null) output.get(row.team.id).characters.push({ slotIndex: row.slotIndex, isEssential: row.isEssential, slotRole: row.slotRole ?? 'Standard', character: row.character });
  }
  return Array.from(output.values());
}

export async function listTeams(db: AppDb, userId: string, element?: Element) { return { data: await serializeTeams(db, userId, element) }; }

function teamValues(userId: string, input: TeamInput) { return { userId, name: input.name.trim(), element: input.element, type: input.type, mcClass: input.mcClass?.trim() ?? '', mcSkills: (input.mcSkills ?? []).slice(0, 4).map((skill) => String(skill).trim()), mcNotes: input.mcNotes?.trim() ?? '', mainhandNote: input.mainhandNote?.trim() ?? '', gridId: input.gridId, notes: input.notes?.trim() ?? '', updatedAt: Date.now() }; }

export async function createTeam(db: AppDb, userId: string, input: TeamInput) { if (!input.name.trim()) throw new TeamServiceError(400, '"name" is required.'); if (!isElement(input.element)) throw new TeamServiceError(400, '"element" must be a combat element.'); if (!isTeamType(input.type)) throw new TeamServiceError(400, '"type" must be FA, Manual, Burst, or OTK.'); await matchingGrid(db, userId, input.gridId, input.element); const name = input.name.trim(); const normalizedCharacters = await normalizeCharacters(db, input.characters); const statements: any[] = [db.insert(teams).values(teamValues(userId, input))]; if (normalizedCharacters?.length) { const teamId = sql<number>`(select id from teams where user_id = ${userId} and name = ${name})`; statements.push(db.insert(teamCharacters).values(normalizedCharacters.map((slot) => ({ teamId, ...slot })))); } await executeAtomicBatch(db, statements); const inserted = (await db.select({ id: teams.id }).from(teams).where(and(eq(teams.userId, userId), eq(teams.name, name))).limit(1))[0]; return { data: (await serializeTeams(db, userId)).find((row) => row.id === inserted?.id) }; }

export async function updateTeam(db: AppDb, userId: string, input: TeamInput & { id: number }) {
  const existing = (await db.select().from(teams).where(and(eq(teams.id, input.id), eq(teams.userId, userId))).limit(1))[0];
  if (!existing) throw new TeamServiceError(404, 'Team not found.');

  const element = input.element ?? existing.element as Element;
  const gridId = input.gridId ?? existing.gridId;
  if (gridId === null) throw new TeamServiceError(400, 'A team must link to a grid.');
  await matchingGrid(db, userId, gridId, element);

  const updates: Partial<typeof teams.$inferInsert> = { updatedAt: Date.now() };
  if (input.name !== undefined) {
    if (!input.name.trim()) throw new TeamServiceError(400, '"name" must not be empty.');
    updates.name = input.name.trim();
  }
  if (input.element !== undefined) updates.element = element;
  if (input.type !== undefined) {
    if (!isTeamType(input.type)) throw new TeamServiceError(400, '"type" must be FA, Manual, Burst, or OTK.');
    updates.type = input.type;
  }
  if (input.mcClass !== undefined) updates.mcClass = input.mcClass.trim();
  if (input.mcSkills !== undefined) updates.mcSkills = input.mcSkills.slice(0, 4).map((skill) => String(skill).trim());
  if (input.mcNotes !== undefined) updates.mcNotes = input.mcNotes.trim();
  if (input.mainhandNote !== undefined) updates.mainhandNote = input.mainhandNote.trim();
  if (input.gridId !== undefined) updates.gridId = input.gridId;
  if (input.notes !== undefined) updates.notes = input.notes.trim();

  // Character validation completes before this batch is constructed or executed.
  const normalizedCharacters = await normalizeCharacters(db, input.characters);
  const statements: any[] = [
    db.update(teams).set(updates).where(and(eq(teams.id, input.id), eq(teams.userId, userId)))
  ];
  if (normalizedCharacters !== undefined) {
    statements.push(db.delete(teamCharacters).where(eq(teamCharacters.teamId, input.id)));
    if (normalizedCharacters.length) statements.push(db.insert(teamCharacters).values(normalizedCharacters.map((slot) => ({ teamId: input.id, ...slot }))));
  }

  await executeAtomicBatch(db, statements);
  return { data: (await serializeTeams(db, userId)).find((row) => row.id === input.id) };
}

export async function deleteTeam(db: AppDb, userId: string, id: number) { const [deleted] = await db.delete(teams).where(and(eq(teams.userId, userId), eq(teams.id, id))).returning({ id: teams.id }); if (!deleted) throw new TeamServiceError(404, 'Team not found.'); return { data: deleted }; }
