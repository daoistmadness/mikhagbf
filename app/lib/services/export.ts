import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { isD1, queryInBatches } from '../db-utils';
import {
  accountProfile,
  characterOwnership,
  characters,
  elements,
  grids,
  gridSummons,
  gridWeapons,
  summonCopies,
  summons,
  teamCharacters,
  teams,
  uniteAndFight,
  weaponCopies,
  weapons,
  eternals,
  evokers,
  sandboxZones,
  proudQuests
} from '../../db/schema';
import { getRecurringTasks } from './recurring-tasks';
import { evaluateHighlanderGrid } from './highlander';
import { ensureProgressionSeeded } from './registration';
import { buildGridChecklist } from './readiness-service';

type CombatElement = Exclude<(typeof elements)[number], 'Any'>;
const combatElements: CombatElement[] = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'];
export const EXPORT_SCHEMA_VERSION = '2.2.0';
export type ExportFormat = 'nested' | 'compact';
export type RecurringTasksMode = 'summary' | 'pending' | 'full' | 'none';

type GridWeaponRow = { gridId: number; slotType: typeof gridWeapons.$inferSelect.slotType; slotIndex: number; stars: number; transcendenceLevel: number; augmentation: string | null; weaponCopyId: number | null; keySkill2: string | null; keySkill3: string | null; weaponId: number; weapon: typeof weapons.$inferSelect };
type GridSummonRow = { gridId: number; slotType: typeof gridSummons.$inferSelect.slotType; slotIndex: number; stars: number; transcendenceLevel: number; summonCopyId: number | null; summon: typeof summons.$inferSelect };
type AiExportCheck = {
  key: string;
  label: string;
  ready: boolean;
  fixHref: string;
};
type ExportOptions = {
  includeCharacterDetails?: boolean;
  promptOptimized?: boolean;
  format?: ExportFormat;
};
type RecurringTaskLike = { status: { is_completed: boolean; skipped: boolean } };

function groupByGridId<T extends { gridId: number }>(rows: T[]) {
  const grouped = new Map<number, T[]>();
  for (const row of rows) {
    const list = grouped.get(row.gridId) ?? [];
    list.push(row);
    grouped.set(row.gridId, list);
  }
  return grouped;
}

function countCompletedTasks<T extends { status: { is_completed: boolean } }>(tasks: T[]) {
  return tasks.reduce((count, task) => count + (task.status.is_completed ? 1 : 0), 0);
}

export function normalizeRecurringTasksMode(value: string | null | undefined): RecurringTasksMode {
  if (value === 'summary' || value === 'pending' || value === 'full' || value === 'none') {
    return value;
  }
  return 'full';
}

function isPendingRecurringTask(task: RecurringTaskLike) {
  return !task.status.is_completed && !task.status.skipped;
}

function byteLength(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export function hasGridContent(grid: any) {
  return (
    grid.weapons.mainhand.length > 0 ||
    grid.weapons.basic.length > 0 ||
    grid.weapons.extra.length > 0 ||
    grid.summons.main.length > 0 ||
    grid.summons.friend.length > 0 ||
    grid.summons.sub.length > 0 ||
    grid.summons.sub_aura.length > 0
  );
}

function omitPromptNoise<T extends Record<string, unknown>>(value: T) {
  const result = { ...value };
  for (const key of ['notes', 'emp_notes', 'ring_earring_notes', 'role_tags'] as const) {
    if (result[key] === null || result[key] === '') delete result[key];
  }
  if (result.is_favorite === false) delete result.is_favorite;
  if (result.awakening_level === 0) delete result.awakening_level;
  return result;
}

function serializeCharacter(character: any, options: ExportOptions = {}) {
  const isOwned = character.isOwned;
  const serialized = {
    id: character.id,
    name: character.name,
    element: character.element,
    version: character.version,
    is_owned: isOwned,
    notes: isOwned ? (character.notes ?? '') : null,
    level: isOwned ? (character.level ?? 0) : 0,
    awakening_type: isOwned ? (character.awakeningType ?? '') : null,
    awakening_level: isOwned ? (character.awakeningLevel ?? 0) : 0,
    emp_notes: isOwned ? (character.empNotes ?? '') : null,
    ring_earring_notes: isOwned ? (character.ringEarringNotes ?? '') : null,
    role_tags: isOwned ? (character.roleTags ?? '') : null,
    is_favorite: isOwned ? (character.isFavorite ?? false) : false,
    ...(options.includeCharacterDetails && 'wikiDetails' in character ? { wiki_details: character.wikiDetails } : {})
  };
  return options.promptOptimized && !isOwned ? omitPromptNoise(serialized) : serialized;
}

function serializeGridWeaponSlot(row: GridWeaponRow, format: ExportFormat, weaponIds: Set<number>) {
  const weapon = serializeWeaponRegistryItem(row.weapon);
  const base = {
    slot_index: row.slotIndex,
    stars: row.stars,
    transcendence_level: row.transcendenceLevel,
    augmentation: row.augmentation ?? null,
    weapon_copy_id: row.weaponCopyId ?? null,
    key_skill_2: row.keySkill2 ?? null,
    key_skill_3: row.keySkill3 ?? null
  };

  if (format === 'compact') {
    if (weapon?.id != null && weaponIds.has(weapon.id)) {
      return {
        ...base,
        weapon_id: weapon.id
      };
    }

    return {
      ...base,
      weapon
    };
  }

  return {
    ...base,
    weapon
  };
}

function serializeGridSummonSlot(row: GridSummonRow, format: ExportFormat, summonIds: Set<number>) {
  const summon = serializeSummonRegistryItem(row.summon);
  const base = {
    slot_index: row.slotIndex,
    stars: row.stars,
    transcendence_level: row.transcendenceLevel,
    summon_copy_id: row.summonCopyId ?? null
  };

  if (format === 'compact') {
    if (summon?.id != null && summonIds.has(summon.id)) {
      return {
        ...base,
        summon_id: summon.id
      };
    }

    return {
      ...base,
      summon
    };
  }

  return {
    ...base,
    summon
  };
}

function serializeGrid(
  grid: typeof grids.$inferSelect,
  gridWeaponRows: GridWeaponRow[],
  gridSummonRows: GridSummonRow[],
  options: { format?: ExportFormat; weaponIds?: Set<number>; summonIds?: Set<number> } = {}
) {
  const format = options.format ?? 'nested';
  const weaponIds = options.weaponIds ?? new Set(gridWeaponRows.map((row) => row.weapon.id));
  const summonIds = options.summonIds ?? new Set(gridSummonRows.map((row) => row.summon.id));
  const weaponsBySlot = {
    mainhand: gridWeaponRows.filter((row) => row.slotType === 'mainhand').map((row) => serializeGridWeaponSlot(row, format, weaponIds)),
    basic: gridWeaponRows.filter((row) => row.slotType === 'basic').map((row) => serializeGridWeaponSlot(row, format, weaponIds)),
    extra: gridWeaponRows.filter((row) => row.slotType === 'extra').map((row) => serializeGridWeaponSlot(row, format, weaponIds))
  };
  const summonsBySlot = {
    main: gridSummonRows.filter((row) => row.slotType === 'main').map((row) => serializeGridSummonSlot(row, format, summonIds)),
    friend: gridSummonRows.filter((row) => row.slotType === 'friend').map((row) => serializeGridSummonSlot(row, format, summonIds)),
    sub: gridSummonRows.filter((row) => row.slotType === 'sub').map((row) => serializeGridSummonSlot(row, format, summonIds)),
    sub_aura: gridSummonRows.filter((row) => row.slotType === 'sub_aura').map((row) => serializeGridSummonSlot(row, format, summonIds))
  };

  const highlander = evaluateHighlanderGrid(grid.highlanderEnabled, gridWeaponRows, grid.highlanderReason);

  const weaponsById = new Map<number, typeof weapons.$inferSelect>();
  for (const row of gridWeaponRows) {
    weaponsById.set(row.weaponId, row.weapon);
  }
  const summonsById = new Map<number, typeof summons.$inferSelect>();
  for (const row of gridSummonRows) {
    summonsById.set(row.summon.id, row.summon);
  }

  const checklist = buildGridChecklist(
    grid,
    gridWeaponRows,
    gridSummonRows.map((r) => ({ ...r, summonId: r.summon.id })),
    weaponsById,
    summonsById
  );

  return { id: grid.id, name: grid.name, element: grid.element, category: grid.category, created_at: grid.createdAt, updated_at: grid.updatedAt, highlander, weapons: weaponsBySlot, summons: summonsBySlot, checklist };
}

function serializeWeaponRegistryItem(weapon: typeof weapons.$inferSelect) {
  const { createdAt, updatedAt, isHighlanderEligible, ...rest } = weapon;
  return {
    ...rest,
    is_highlander_eligible: isHighlanderEligible ?? null
  };
}

function serializeSummonRegistryItem(summon: typeof summons.$inferSelect) {
  const { createdAt, updatedAt, ...rest } = summon;
  return rest;
}

function aggregateWeapons(rows: { weapon: typeof weapons.$inferSelect; copy: typeof weaponCopies.$inferSelect | null }[]) {
  const map = new Map<number, any>();
  for (const row of rows) {
    if (!map.has(row.weapon.id)) {
      map.set(row.weapon.id, { ...serializeWeaponRegistryItem(row.weapon), is_owned: false, total_copies: 0, copies: [] });
    }
    if (row.copy) {
      const weapon = map.get(row.weapon.id);
      weapon.copies.push({
        stars: row.copy.stars,
        quantity: row.copy.quantity,
        awakening_type: row.copy.awakeningType,
        awakening_level: row.copy.awakeningLevel,
        transcendence_level: row.copy.transcendenceLevel,
        notes: row.copy.notes,
        plus_marks: row.copy.plusMarks,
        ax_skills: row.copy.axSkills,
        skill_level: row.copy.skillLevel,
        is_favorite: row.copy.isFavorite
      });
      weapon.total_copies += row.copy.quantity;
      weapon.is_owned = weapon.total_copies > 0;
    }
  }
  return Array.from(map.values()).map((weapon) => ({ ...weapon, copies: weapon.copies.sort((a: any, b: any) => b.stars - a.stars) }));
}

type WeaponAggregationRow = { weapon: typeof weapons.$inferSelect; copy: typeof weaponCopies.$inferSelect | null };
type SummonAggregationRow = { summon: typeof summons.$inferSelect; copy: typeof summonCopies.$inferSelect | null };

function combineWeaponRows(registry: (typeof weapons.$inferSelect)[], copies: (typeof weaponCopies.$inferSelect)[]): WeaponAggregationRow[] {
  const copiesByWeaponId = new Map<number, (typeof weaponCopies.$inferSelect)[]>();
  const rows: WeaponAggregationRow[] = [];
  for (const copy of copies) {
    const existing = copiesByWeaponId.get(copy.weaponId) ?? [];
    existing.push(copy);
    copiesByWeaponId.set(copy.weaponId, existing);
  }
  for (const weapon of registry) {
    const weaponCopiesForRegistryRow = copiesByWeaponId.get(weapon.id) ?? [];
    if (weaponCopiesForRegistryRow.length > 0) {
      for (const copy of weaponCopiesForRegistryRow) rows.push({ weapon, copy });
    } else {
      rows.push({ weapon, copy: null });
    }
  }
  return rows;
}

function combineSummonRows(registry: (typeof summons.$inferSelect)[], copies: (typeof summonCopies.$inferSelect)[]): SummonAggregationRow[] {
  const copiesBySummonId = new Map<number, (typeof summonCopies.$inferSelect)[]>();
  const rows: SummonAggregationRow[] = [];
  for (const copy of copies) {
    const existing = copiesBySummonId.get(copy.summonId) ?? [];
    existing.push(copy);
    copiesBySummonId.set(copy.summonId, existing);
  }
  for (const summon of registry) {
    const summonCopiesForRegistryRow = copiesBySummonId.get(summon.id) ?? [];
    if (summonCopiesForRegistryRow.length > 0) {
      for (const copy of summonCopiesForRegistryRow) rows.push({ summon, copy });
    } else {
      rows.push({ summon, copy: null });
    }
  }
  return rows;
}

function aggregateSummons(rows: { summon: typeof summons.$inferSelect; copy: typeof summonCopies.$inferSelect | null }[]) {
  const map = new Map<number, any>();
  for (const row of rows) {
    if (!map.has(row.summon.id)) {
      map.set(row.summon.id, { ...serializeSummonRegistryItem(row.summon), is_owned: false, total_copies: 0, copies: [] });
    }
    if (row.copy) {
      const summon = map.get(row.summon.id);
      summon.copies.push({
        stars: row.copy.stars,
        quantity: row.copy.quantity,
        transcendence_level: row.copy.transcendenceLevel,
        notes: row.copy.notes,
        plus_marks: row.copy.plusMarks,
        sub_aura_relevance: row.copy.subAuraRelevance,
        is_favorite: row.copy.isFavorite
      });
      summon.total_copies += row.copy.quantity;
      summon.is_owned = summon.total_copies > 0;
    }
  }
  return Array.from(map.values()).map((summon) => ({ ...summon, copies: summon.copies.sort((a: any, b: any) => b.stars - a.stars) }));
}

function serializeTeam(team: typeof teams.$inferSelect, grid: typeof grids.$inferSelect | null, charactersRows: { slotIndex: number | null; isEssential: boolean; slotRole?: string | null; character: typeof characters.$inferSelect | null }[], gridWeaponRows: GridWeaponRow[], gridSummonRows: GridSummonRow[]) {
  const isComplete = Boolean(team.mcClass && team.mcSkills?.length && grid);
  const missingSetup: string[] = [];
  if (!team.mcClass) missingSetup.push('Missing MC Class');
  if (!team.mcSkills?.length) missingSetup.push('Missing MC Skills');
  if (!grid) missingSetup.push('Missing Grid');

  return {
    id: team.id,
    element: team.element,
    name: team.name,
    type: team.type,
    is_complete: isComplete,
    missing_setup: missingSetup,
    linked_grid_id: grid ? grid.id : null,
    mc: {
      class: team.mcClass,
      skills: team.mcSkills?.filter(s => s && s.trim().length > 0) ?? [],
      notes: team.mcNotes,
      mainhand_note: team.mainhandNote
    },
    characters: charactersRows
      .filter((row) => row.character && row.slotIndex !== null)
      .map((row) =>
        serializeTeamCharacter({ slotIndex: row.slotIndex!, isEssential: row.isEssential, slotRole: row.slotRole, character: row.character! })
      )
  };
}

function serializeTeamCharacter(row: { slotIndex: number; isEssential: boolean; slotRole?: string | null; character: typeof characters.$inferSelect }) {
  return {
    slot_index: row.slotIndex,
    position: row.slotIndex < 3 ? 'frontline' : row.slotIndex < 5 ? 'backline' : 'sub',
    character_id: row.character.id,
    character_name: row.character.name,
    element: row.character.element,
    is_essential: row.isEssential,
    slot_role: row.slotRole ?? 'Standard'
  };
}

async function buildTeamExport(db: AppDb, userId: string, element: CombatElement) {
  const [teamRow] = await db.select().from(teams).where(and(eq(teams.userId, userId), eq(teams.element, element))).orderBy(asc(teams.updatedAt)).limit(1);
  if (!teamRow) return null;
  const teamCharacterRows = await db.select({ teamCharacter: teamCharacters, character: characters }).from(teamCharacters).innerJoin(characters, eq(teamCharacters.characterId, characters.id)).where(eq(teamCharacters.teamId, teamRow.id)).orderBy(teamCharacters.slotIndex);
  const gridRow = teamRow.gridId ? await db.select().from(grids).where(and(eq(grids.userId, userId), eq(grids.id, teamRow.gridId))).limit(1).then((rows) => rows[0] ?? null) : null;
  const [gridWeaponRows, gridSummonRows] = gridRow ? await Promise.all([
    db.select({ gridId: gridWeapons.gridId, slotType: gridWeapons.slotType, slotIndex: gridWeapons.slotIndex, stars: gridWeapons.stars, transcendenceLevel: gridWeapons.transcendenceLevel, augmentation: gridWeapons.augmentation, weaponCopyId: gridWeapons.weaponCopyId, keySkill2: gridWeapons.keySkill2, keySkill3: gridWeapons.keySkill3, weaponId: gridWeapons.weaponId, weapon: weapons }).from(gridWeapons).innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id)).where(eq(gridWeapons.gridId, gridRow.id)).orderBy(gridWeapons.slotType, gridWeapons.slotIndex),
    db.select({ gridId: gridSummons.gridId, slotType: gridSummons.slotType, slotIndex: gridSummons.slotIndex, stars: gridSummons.stars, transcendenceLevel: gridSummons.transcendenceLevel, summonCopyId: gridSummons.summonCopyId, summon: summons }).from(gridSummons).innerJoin(summons, eq(gridSummons.summonId, summons.id)).where(eq(gridSummons.gridId, gridRow.id)).orderBy(gridSummons.slotType, gridSummons.slotIndex)
  ]) : [[], []];
  const serializedTeam = serializeTeam(
    teamRow,
    gridRow,
    teamCharacterRows.map((row) => ({
      slotIndex: row.teamCharacter.slotIndex,
      isEssential: row.teamCharacter.isEssential,
      slotRole: row.teamCharacter.slotRole,
      character: row.character
    })),
    gridWeaponRows as GridWeaponRow[],
    gridSummonRows as GridSummonRow[]
  );
  return {
    ...serializedTeam,
    linked_grid: gridRow ? serializeGrid(gridRow, gridWeaponRows as GridWeaponRow[], gridSummonRows as GridSummonRow[]) : null
  };
}

function deriveProfileCounts(snapshot: {
  characters: any[];
  allWeaponsForOwnershipCounts: any[];
  allSummonsForOwnershipCounts: any[];
  grids: any[];
  teams: any[];
}) {
  return {
    total_owned_characters: snapshot.characters.filter((c) => c.is_owned).length,
    total_owned_weapons: snapshot.allWeaponsForOwnershipCounts.filter((w) => w.is_owned).length,
    total_owned_summons: snapshot.allSummonsForOwnershipCounts.filter((s) => s.is_owned).length,
    grids_configured: snapshot.grids.filter(hasGridContent).length,
    grids_empty: snapshot.grids.filter((g) => !hasGridContent(g)).length,
    teams_complete: snapshot.teams.filter((t) => t.is_complete).length,
    teams_incomplete: snapshot.teams.filter((t) => !t.is_complete).length
  };
}

function buildExportProfile(
  profileRow: typeof accountProfile.$inferSelect | null,
  snapshot: {
    characters: any[];
    allWeaponsForOwnershipCounts: any[];
    allSummonsForOwnershipCounts: any[];
    grids: any[];
    teams: any[];
  }
) {
  return {
    rank: profileRow?.rank ?? null,
    default_mc_class: profileRow?.defaultMcClass ?? null,
    master_level: profileRow?.masterLevel ?? null,
    hard_mode_unlocked: Boolean(profileRow?.hardModeUnlocked ?? 0),
    notes: profileRow?.notes ?? null,
    derived: deriveProfileCounts(snapshot)
  };
}

export type RosterExportOptions = {
  includeUnowned?: boolean;
  includeCharacterDetails?: boolean;
  promptOptimized?: boolean;
  includeUnownedCharacters?: boolean;
  characters?: 'owned' | 'all';
  recurringTasksMode?: RecurringTasksMode;
  include?: string[];
  format?: ExportFormat;
};

function resolveIncludeUnownedCharacters(options: {
  includeUnownedCharacters?: boolean;
  characters?: 'owned' | 'all';
}) {
  if (typeof options.includeUnownedCharacters === 'boolean') {
    return options.includeUnownedCharacters;
  }
  if (options.characters === 'owned') {
    return false;
  }
  if (options.characters === 'all') {
    return true;
  }
  return true;
}

export async function buildRosterExport(db: AppDb, userId: string, options: RosterExportOptions = {}) {
  const {
    includeUnowned = false,
    includeCharacterDetails = false,
    promptOptimized = false,
    format = 'nested'
  } = options;
  const includeUnownedCharacters = resolveIncludeUnownedCharacters(options);
  const recurringTasksMode = options.recurringTasksMode ?? 'full';
  const includeSet = options.include?.length ? new Set(options.include) : null;
  await ensureProgressionSeeded(db, userId);

  const characterFields: Record<string, any> = {
    id: characters.id,
    name: characters.name,
    element: characters.element,
    version: characters.version,
    isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
    notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
    level: sql<number>`coalesce(${characterOwnership.level}, 0)`.mapWith(Number),
    awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
    awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`.mapWith(Number),
    empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
    ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
    roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
    isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
  };
  if (includeCharacterDetails) {
    characterFields.wikiDetails = characters.wikiDetails;
  }

  const charactersQuery = db
    .select(characterFields)
    .from(characters)
    .leftJoin(
      characterOwnership,
      and(
        eq(characterOwnership.characterId, characters.id),
        eq(characterOwnership.userId, userId)
      )
    );
  const weaponsQuery = db.select().from(weapons);
  const weaponCopiesQuery = db.select().from(weaponCopies).where(eq(weaponCopies.userId, userId));
  const summonsQuery = db.select().from(summons);
  const summonCopiesQuery = db.select().from(summonCopies).where(eq(summonCopies.userId, userId));
  const profileQueryRaw = db.select().from(accountProfile).where(eq(accountProfile.userId, userId)).limit(1);
  const uniteQueryRaw = db.select().from(uniteAndFight).where(eq(uniteAndFight.userId, userId)).limit(1);
  const eternalsQuery = db.select().from(eternals).where(eq(eternals.userId, userId)).orderBy(asc(eternals.id));
  const evokersQuery = db.select().from(evokers).where(eq(evokers.userId, userId)).orderBy(asc(evokers.id));
  const sandboxZonesQuery = db.select().from(sandboxZones).where(eq(sandboxZones.userId, userId)).orderBy(asc(sandboxZones.id));
  const proudQuestsQuery = db.select().from(proudQuests).where(eq(proudQuests.userId, userId)).orderBy(asc(proudQuests.id));

  const queries = [
    charactersQuery,
    weaponsQuery,
    weaponCopiesQuery,
    summonsQuery,
    summonCopiesQuery,
    profileQueryRaw,
    uniteQueryRaw,
    eternalsQuery,
    evokersQuery,
    sandboxZonesQuery,
    proudQuestsQuery
  ] as const;

  let results: any[];
  if (isD1(db)) {
    results = await (db as any).batch(queries);
  } else {
    results = await Promise.all(queries);
  }

  const allCharacters = results[0];
  const weaponRows = combineWeaponRows(results[1], results[2]);
  const summonRows = combineSummonRows(results[3], results[4]);
  const profileRow = results[5][0] ?? null;
  const uniteRow = results[6][0] ?? null;
  const eternalsRows = results[7];
  const evokersRows = results[8];
  const sandboxZoneRows = results[9];
  const proudQuestRows = results[10];
  const recurringTasks = await getRecurringTasks(db, { userId, frequency: 'all', includeDisabled: false });
  const recurringByFrequency = { daily: recurringTasks.filter((task) => task.frequency === 'daily'), weekly: recurringTasks.filter((task) => task.frequency === 'weekly'), monthly: recurringTasks.filter((task) => task.frequency === 'monthly') };

  const allWeaponsAggregated = aggregateWeapons(weaponRows);
  const totalWeaponsRegistry = allWeaponsAggregated.length;
  let weaponsData = allWeaponsAggregated;
  if (!includeUnowned) weaponsData = weaponsData.filter((w) => w.is_owned);
  const weaponsLookup = new Set(weaponsData.map((weapon: any) => weapon.id));

  const allSummonsAggregated = aggregateSummons(summonRows);
  const totalSummonsRegistry = allSummonsAggregated.length;
  let summonsData = allSummonsAggregated;
  if (!includeUnowned) summonsData = summonsData.filter((s) => s.is_owned);
  const summonsLookup = new Set(summonsData.map((summon: any) => summon.id));

  const gridRows = await db.select().from(grids).where(eq(grids.userId, userId)).orderBy(asc(grids.element), asc(grids.name));
  const gridIds = gridRows.map((grid) => grid.id);
  const [allGridWeaponRows, allGridSummonRows] = await Promise.all([
    queryInBatches(gridIds, (batchIds) => db.select({ gridId: gridWeapons.gridId, slotType: gridWeapons.slotType, slotIndex: gridWeapons.slotIndex, stars: gridWeapons.stars, transcendenceLevel: gridWeapons.transcendenceLevel, augmentation: gridWeapons.augmentation, weaponCopyId: gridWeapons.weaponCopyId, keySkill2: gridWeapons.keySkill2, keySkill3: gridWeapons.keySkill3, weaponId: gridWeapons.weaponId, weapon: weapons }).from(gridWeapons).innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id)).where(inArray(gridWeapons.gridId, batchIds)).orderBy(gridWeapons.gridId, gridWeapons.slotType, gridWeapons.slotIndex)),
    queryInBatches(gridIds, (batchIds) => db.select({ gridId: gridSummons.gridId, slotType: gridSummons.slotType, slotIndex: gridSummons.slotIndex, stars: gridSummons.stars, transcendenceLevel: gridSummons.transcendenceLevel, summonCopyId: gridSummons.summonCopyId, summon: summons }).from(gridSummons).innerJoin(summons, eq(gridSummons.summonId, summons.id)).where(inArray(gridSummons.gridId, batchIds)).orderBy(gridSummons.gridId, gridSummons.slotType, gridSummons.slotIndex))
  ]);
  const teamRows = await db.select({ team: teams, grid: grids, character: characters, slotIndex: teamCharacters.slotIndex, isEssential: teamCharacters.isEssential, slotRole: teamCharacters.slotRole }).from(teams).leftJoin(grids, and(eq(teams.gridId, grids.id), eq(grids.userId, userId))).leftJoin(teamCharacters, eq(teams.id, teamCharacters.teamId)).leftJoin(characters, eq(teamCharacters.characterId, characters.id)).where(eq(teams.userId, userId)).orderBy(teams.element, teams.name, teamCharacters.slotIndex);
  const gridWeaponsByGridId = groupByGridId(allGridWeaponRows); const gridSummonsByGridId = groupByGridId(allGridSummonRows);
  const serializedGrids = gridRows.map((grid) => serializeGrid(grid, gridWeaponsByGridId.get(grid.id) ?? [], gridSummonsByGridId.get(grid.id) ?? [], { format, weaponIds: weaponsLookup, summonIds: summonsLookup }));
  const gridsByElement: Record<CombatElement, any[]> = { Fire: [], Water: [], Earth: [], Wind: [], Light: [], Dark: [] };
  for (const grid of serializedGrids) gridsByElement[grid.element as CombatElement].push(grid);
  const highlanderReady = Array.from(new Set(serializedGrids.filter((grid) => grid.highlander.enabled && grid.highlander.ready).map((grid) => grid.element as CombatElement)));
  const highlanderReadyGrids = serializedGrids.filter((grid) => grid.highlander.enabled && grid.highlander.ready).map((grid) => ({ id: grid.id, name: grid.name, element: grid.element }));
  const teamsMap = new Map<number, any>();
  for (const row of teamRows) {
    if (!teamsMap.has(row.team.id)) teamsMap.set(row.team.id, serializeTeam(row.team, row.grid, [], gridWeaponsByGridId.get(row.grid?.id ?? -1) ?? [], gridSummonsByGridId.get(row.grid?.id ?? -1) ?? []));
    if (row.character && row.slotIndex !== null) {
      teamsMap.get(row.team.id).characters.push(
        serializeTeamCharacter({ slotIndex: row.slotIndex, isEssential: Boolean(row.isEssential), slotRole: row.slotRole, character: row.character })
      );
    }
  }
  let formattedCharacters = allCharacters.map((character: any) => serializeCharacter(character, { includeCharacterDetails, promptOptimized }));
  if (!includeUnownedCharacters) {
    formattedCharacters = formattedCharacters.filter((c: any) => c.is_owned);
  }
  const teamsByElement = {} as Record<CombatElement, any[]>;
  for (const element of combatElements) {
    teamsByElement[element] = [];
  }
  for (const team of teamsMap.values()) {
    if (team.element in teamsByElement) {
      teamsByElement[team.element as CombatElement].push(team);
    }
  }

  const incompleteTeamsCount = Array.from(teamsMap.values()).filter((team) => !team.is_complete).length;
  const emptyGridsCount = serializedGrids.filter((grid) => !hasGridContent(grid)).length;
  const aiExportChecks: AiExportCheck[] = [
    { key: 'ownedCharacters', label: 'Has owned characters', ready: formattedCharacters.some((character: any) => character.is_owned), fixHref: '/roster/characters' },
    { key: 'weaponCopyStates', label: 'Has weapon copy states', ready: weaponsData.some((weapon) => weapon.copies.length > 0), fixHref: '/roster/weapons' },
    { key: 'summonCopyStates', label: 'Has summon copy states', ready: summonsData.some((summon) => summon.copies.length > 0), fixHref: '/roster/summons' },
    { key: 'grids', label: 'Has at least one grid', ready: serializedGrids.length > 0, fixHref: '/grids' },
    { key: 'teams', label: 'Has at least one team', ready: teamsMap.size > 0, fixHref: '/teams' },
    { key: 'teamGridLinks', label: 'Teams are linked to grids', ready: teamsMap.size > 0 && Array.from(teamsMap.values()).every((team) => Boolean(team.linked_grid_id)), fixHref: '/teams' },
    { key: 'teamGridElements', label: 'Linked grids match team elements', ready: teamRows.length > 0 && teamRows.every((row) => Boolean(row.team.gridId && row.grid && row.grid.element === row.team.element)), fixHref: '/teams' },
    { key: 'mcSetup', label: 'MC class and skills are filled', ready: teamsMap.size > 0 && Array.from(teamsMap.values()).every((team) => Boolean(team.mc.class.trim()) && team.mc.skills.length > 0), fixHref: '/teams' }
  ];
  const generatedAt = Date.now();

  const recurringSummary = {
    daily_completed: countCompletedTasks(recurringByFrequency.daily),
    daily_total: recurringByFrequency.daily.length,
    weekly_completed: countCompletedTasks(recurringByFrequency.weekly),
    weekly_total: recurringByFrequency.weekly.length,
    monthly_completed: countCompletedTasks(recurringByFrequency.monthly),
    monthly_total: recurringByFrequency.monthly.length
  };
  const recurringTasksPayload =
    recurringTasksMode === 'none'
      ? null
      : recurringTasksMode === 'summary'
        ? { summary: recurringSummary }
        : {
            generated_at: generatedAt,
            ...(recurringTasksMode === 'pending'
              ? {
                  daily: recurringByFrequency.daily.filter(isPendingRecurringTask),
                  weekly: recurringByFrequency.weekly.filter(isPendingRecurringTask),
                  monthly: recurringByFrequency.monthly.filter(isPendingRecurringTask)
                }
              : recurringByFrequency),
            summary: recurringSummary
          };

  const serializedTeams = Array.from(teamsMap.values());
  const profile = buildExportProfile(profileRow, {
    characters: formattedCharacters,
    allWeaponsForOwnershipCounts: allWeaponsAggregated,
    allSummonsForOwnershipCounts: allSummonsAggregated,
    grids: serializedGrids,
    teams: serializedTeams
  });

  const formattedEternals = eternalsRows.map((row: any) => ({
    name: row.name,
    obtained: Boolean(row.obtained),
    uncap_stage: row.uncapStage,
    revenant_weapon: Boolean(row.revenantWeapon),
    revenant_weapon_flb: Boolean(row.revenantWeaponFlb),
    domain_weapon: Boolean(row.revenantWeapon),
    domain_weapon_flb: Boolean(row.revenantWeaponFlb),
    transcendence_stage: row.transcendenceStage
  }));

  const formattedEvokers = evokersRows.map((row: any) => ({
    name: row.name,
    obtained: Boolean(row.obtained),
    uncap_stage: row.uncapStage,
    sephira_domain: Boolean(row.sephiraDomain),
    nwf_weapon_stage: row.nwfWeaponStage,
    domain_summon: Boolean(row.sephiraDomain),
    providence_key_stage: row.nwfWeaponStage
  }));

  const formattedSandboxZones = sandboxZoneRows.map((row: any) => ({
    name: row.name,
    element: row.element,
    unlocked: Boolean(row.unlocked),
    boss_cleared: Boolean(row.bossCleared),
    host_materials_farmed: Boolean(row.hostMaterialsFarmed)
  }));

  const formattedProudQuests = proudQuestRows.map((row: any) => ({
    name: row.name,
    cleared: Boolean(row.cleared)
  }));

  const filterIncludedRootKeys = (payload: Record<string, any>) => {
    if (!includeSet) return payload;

    const filteredEntries = Object.entries(payload).filter(([key]) => {
      if (key === 'meta' || key === 'summary') return true;
      return includeSet.has(key);
    });

    return Object.fromEntries(filteredEntries);
  };

  const buildPayload = (estimatedJsonBytes: number) =>
    filterIncludedRootKeys({
      meta: {
        schema_version: EXPORT_SCHEMA_VERSION,
        export_type: 'full',
        generated_at: generatedAt,
        notes: 'Complete roster export',
        format
      },
      profile,
      unite_and_fight: {
        tier: uniteRow?.tier ?? null
      },
      eternals: formattedEternals,
      evokers: formattedEvokers,
      sandbox_zones: formattedSandboxZones,
      proud_quests: formattedProudQuests,
      readiness_summary: {
        overall_status: aiExportChecks.every((check) => check.ready) && incompleteTeamsCount === 0 && emptyGridsCount === 0 ? 'ok' : 'warning',
        incomplete_teams_count: incompleteTeamsCount,
        empty_grids_count: emptyGridsCount,
        ai_export_checks: aiExportChecks
      },
      summary: {
        highlander_ready: highlanderReady,
        highlander_ready_grids: highlanderReadyGrids,
        payload_stats: {
          characters: formattedCharacters.length,
          owned_characters: formattedCharacters.filter((c: any) => c.is_owned).length,
          weapons_exported: weaponsData.length,
          total_weapons_registry: totalWeaponsRegistry,
          summons_exported: summonsData.length,
          total_summons_registry: totalSummonsRegistry,
          estimated_json_bytes: estimatedJsonBytes,
          prompt_optimized: promptOptimized,
          format,
          total_owned_weapons: allWeaponsAggregated.filter((w) => w.is_owned).length,
          all_characters_level_zero: formattedCharacters.length > 0 && formattedCharacters.every((c: any) => c.level === 0),
          default_mc_class_configured: Boolean(profileRow?.defaultMcClass && profileRow.defaultMcClass.trim().length > 0),
          unowned_characters_excluded: !includeUnownedCharacters
        }
      },
      characters: formattedCharacters,
      weapons: weaponsData,
      summons: summonsData,
      grids: gridsByElement,
      teams: teamsByElement,
      ...(recurringTasksPayload ? { recurring_tasks: recurringTasksPayload } : {})
    });

  let payload = buildPayload(0);
  let estimatedJsonBytes = byteLength(payload);
  for (let i = 0; i < 5; i++) {
    const nextPayload = buildPayload(estimatedJsonBytes);
    const nextEstimatedJsonBytes = byteLength(nextPayload);
    payload = nextPayload;
    if (nextEstimatedJsonBytes === estimatedJsonBytes) {
      break;
    }
    estimatedJsonBytes = nextEstimatedJsonBytes;
  }

  return payload;
}

export type OwnedCharactersExportOptions = {
  includeCharacterDetails?: boolean;
  promptOptimized?: boolean;
  includeUnownedCharacters?: boolean;
  characters?: 'owned' | 'all';
  format?: ExportFormat;
};

export async function buildOwnedCharactersExport(db: AppDb, userId: string, options: OwnedCharactersExportOptions = {}) {
  const {
    includeCharacterDetails = false,
    promptOptimized = false,
    // includeUnownedCharacters is a no-op here because buildOwnedCharactersExport always returns owned characters only.
  } = options;
  const format = options.format ?? 'nested';
  const characterFields: Record<string, any> = {
    id: characters.id,
    name: characters.name,
    element: characters.element,
    version: characters.version,
    isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
    notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
    level: sql<number>`coalesce(${characterOwnership.level}, 0)`.mapWith(Number),
    awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
    awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`.mapWith(Number),
    empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
    ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
    roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
    isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
  };
  if (includeCharacterDetails) {
    characterFields.wikiDetails = characters.wikiDetails;
  }

  const rows = await db
    .select(characterFields)
    .from(characters)
    .innerJoin(
      characterOwnership,
      and(
        eq(characterOwnership.characterId, characters.id),
        eq(characterOwnership.userId, userId),
        eq(characterOwnership.isOwned, true)
      )
    );
  const charactersByElement = {} as Record<CombatElement, any[]>;
  for (const element of combatElements) {
    charactersByElement[element] = [];
  }
  for (const character of rows) {
    if (character.element in charactersByElement) {
      charactersByElement[character.element as CombatElement].push(serializeCharacter(character, { includeCharacterDetails, promptOptimized }));
    }
  }

  const summaryByElement = {} as Record<CombatElement, number>;
  for (const element of combatElements) {
    summaryByElement[element] = charactersByElement[element].length;
  }

  return {
    meta: {
      schema_version: EXPORT_SCHEMA_VERSION,
      generated_at: Date.now(),
      export_type: 'owned_characters',
      scope: 'owned-characters',
      format
    },
    summary: {
      total_owned_characters: rows.length,
      by_element: summaryByElement,
      payload_stats: {
        format,
        unowned_characters_excluded: true
      }
    },
    characters: charactersByElement
  };
}

export type ElementCharactersExportOptions = {
  includeCharacterDetails?: boolean;
  promptOptimized?: boolean;
  includeUnownedCharacters?: boolean;
  characters?: 'owned' | 'all';
  format?: ExportFormat;
};

export async function buildElementCharactersExport(db: AppDb, userId: string, element: CombatElement, options: ElementCharactersExportOptions = {}) {
  const {
    includeCharacterDetails = false,
    promptOptimized = false,
  } = options;
  const includeUnownedCharacters = resolveIncludeUnownedCharacters(options);
  const format = options.format ?? 'nested';
  const characterFields: Record<string, any> = {
    id: characters.id,
    name: characters.name,
    element: characters.element,
    version: characters.version,
    isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
    notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
    level: sql<number>`coalesce(${characterOwnership.level}, 0)`.mapWith(Number),
    awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
    awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`.mapWith(Number),
    empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
    ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
    roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
    isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
  };
  if (includeCharacterDetails) {
    characterFields.wikiDetails = characters.wikiDetails;
  }

  const rows = await db
    .select(characterFields)
    .from(characters)
    .leftJoin(
      characterOwnership,
      and(
        eq(characterOwnership.characterId, characters.id),
        eq(characterOwnership.userId, userId)
      )
    )
    .where(eq(characters.element, element));
  const ownedCount = rows.filter((c) => c.isOwned).length;

  let elementCharacters = rows.map((character) => serializeCharacter(character, { includeCharacterDetails, promptOptimized }));
  if (!includeUnownedCharacters) {
    elementCharacters = elementCharacters.filter((c: any) => c.is_owned);
  }

  return {
    meta: {
      schema_version: EXPORT_SCHEMA_VERSION,
      generated_at: Date.now(),
      export_type: 'element_characters',
      scope: 'characters',
      element,
      format
    },
    summary: {
      element,
      total_characters: elementCharacters.length,
      owned_characters: ownedCount,
      payload_stats: {
        format,
        unowned_characters_excluded: !includeUnownedCharacters
      }
    },
    characters: elementCharacters
  };
}

export async function buildElementTeamExport(db: AppDb, userId: string, element: CombatElement, options: { format?: ExportFormat } = {}) {
  const team = await buildTeamExport(db, userId, element);
  return {
    meta: {
      schema_version: EXPORT_SCHEMA_VERSION,
      generated_at: Date.now(),
      export_type: 'element_team',
      scope: 'team',
      element,
      format: options.format ?? 'nested'
    },
    team: team ?? {
      id: 0,
      element,
      name: 'Empty Team',
      is_complete: false,
      missing_setup: ['No team found'],
      linked_grid_id: null,
      linked_grid: null,
      mc: {
        class: null,
        skills: [],
        notes: '',
        mainhand_note: ''
      },
      characters: []
    }
  };
}

export type ElementPackageExportOptions = {
  includeUnowned?: boolean;
  includeCharacterDetails?: boolean;
  promptOptimized?: boolean;
  includeUnownedCharacters?: boolean;
  characters?: 'owned' | 'all';
  format?: ExportFormat;
};

export async function buildElementPackageExport(db: AppDb, userId: string, element: CombatElement, options: ElementPackageExportOptions = {}) {
  const {
    includeUnowned = false,
    includeCharacterDetails = false,
    promptOptimized = false,
    format = 'nested'
  } = options;
  const includeUnownedCharacters = resolveIncludeUnownedCharacters(options);
  const characterFields: Record<string, any> = {
    id: characters.id,
    name: characters.name,
    element: characters.element,
    version: characters.version,
    isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
    notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
    level: sql<number>`coalesce(${characterOwnership.level}, 0)`.mapWith(Number),
    awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
    awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`.mapWith(Number),
    empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
    ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
    roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
    isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
  };
  if (includeCharacterDetails) {
    characterFields.wikiDetails = characters.wikiDetails;
  }

  const [charactersForElement, teamExport, gridsForElement] = await Promise.all([
    db
      .select(characterFields)
      .from(characters)
      .leftJoin(
        characterOwnership,
        and(
          eq(characterOwnership.characterId, characters.id),
          eq(characterOwnership.userId, userId)
        )
      )
      .where(eq(characters.element, element)),
    buildTeamExport(db, userId, element),
    db.select().from(grids).where(and(eq(grids.userId, userId), eq(grids.element, element)))
  ]);

  const [gridWeaponRows, gridSummonRows] = gridsForElement[0]
    ? await Promise.all([
        db
          .select({
            gridId: gridWeapons.gridId,
            slotType: gridWeapons.slotType,
            slotIndex: gridWeapons.slotIndex,
            stars: gridWeapons.stars,
            transcendenceLevel: gridWeapons.transcendenceLevel,
            augmentation: gridWeapons.augmentation,
            weaponCopyId: gridWeapons.weaponCopyId,
            keySkill2: gridWeapons.keySkill2,
            keySkill3: gridWeapons.keySkill3,
            weaponId: gridWeapons.weaponId,
            weapon: weapons
          })
          .from(gridWeapons)
          .innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id))
          .where(eq(gridWeapons.gridId, gridsForElement[0].id))
          .orderBy(gridWeapons.slotType, gridWeapons.slotIndex),
        db
          .select({
            gridId: gridSummons.gridId,
            slotType: gridSummons.slotType,
            slotIndex: gridSummons.slotIndex,
            stars: gridSummons.stars,
            transcendenceLevel: gridSummons.transcendenceLevel,
            summonCopyId: gridSummons.summonCopyId,
            summon: summons
          })
          .from(gridSummons)
          .innerJoin(summons, eq(gridSummons.summonId, summons.id))
          .where(eq(gridSummons.gridId, gridsForElement[0].id))
          .orderBy(gridSummons.slotType, gridSummons.slotIndex)
      ])
    : [[], []];
  const gridWeaponIds = new Set((gridWeaponRows as GridWeaponRow[]).map((row) => row.weapon.id));
  const gridSummonIds = new Set((gridSummonRows as GridSummonRow[]).map((row) => row.summon.id));
  const grid = gridsForElement[0]
    ? serializeGrid(gridsForElement[0], gridWeaponRows as GridWeaponRow[], gridSummonRows as GridSummonRow[], {
        format,
        weaponIds: gridWeaponIds,
        summonIds: gridSummonIds
      })
    : null;

  // Extract referenced items for easier consumption
  const referencedWeapons = Array.from(new Map((gridWeaponRows as GridWeaponRow[]).map((row) => [row.weapon.id, row.weapon])).values());

  const referencedSummons = Array.from(new Map((gridSummonRows as GridSummonRow[]).map((row) => [row.summon.id, row.summon])).values());

  let pkgCharacters = charactersForElement.map((character) => serializeCharacter(character, { includeCharacterDetails, promptOptimized }));
  if (!includeUnownedCharacters) {
    pkgCharacters = pkgCharacters.filter((c: any) => c.is_owned);
  }

  return {
    meta: {
      schema_version: EXPORT_SCHEMA_VERSION,
      generated_at: Date.now(),
      export_type: 'element_package',
      scope: 'element',
      element,
      format
    },
    summary: {
      element,
      character_count: pkgCharacters.length,
      has_team: !!teamExport,
      has_grid: !!grid,
      payload_stats: {
        format,
        prompt_optimized: promptOptimized,
        unowned_characters_excluded: !includeUnownedCharacters
      }
    },
    characters: pkgCharacters,
    team: teamExport ?? {
      id: 0,
      element,
      name: 'Empty Team',
      is_complete: false,
      missing_setup: ['No team found'],
      linked_grid_id: null,
      linked_grid: null,
      mc: {
        class: null,
        skills: [],
        notes: '',
        mainhand_note: ''
      },
      characters: []
    },
    grid,
    referenced_weapons: Array.from(new Map(referencedWeapons.map((w) => [w.id, w])).values()),
    referenced_summons: Array.from(new Map(referencedSummons.map((s) => [s.id, s])).values())
  };
}
