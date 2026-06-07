import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { AppDb } from '$lib/db';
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
} from '../../../../schema';
import { getRecurringTasks } from '$lib/server/recurring-tasks';
import { evaluateHighlanderGrid } from '$lib/server/services/highlander';
import { ensureProgressionSeeded } from '$lib/server/services/registration-service';
import { buildGridChecklist } from './readiness-service';

type CombatElement = Exclude<(typeof elements)[number], 'Any'>;
const combatElements: CombatElement[] = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'];
export const EXPORT_SCHEMA_VERSION = '2.2.0';

type GridWeaponRow = { gridId: number; slotType: typeof gridWeapons.$inferSelect.slotType; slotIndex: number; stars: number; transcendenceLevel: number; augmentation: string | null; weaponCopyId: number | null; keySkill2: string | null; keySkill3: string | null; weaponId: number; weapon: typeof weapons.$inferSelect };
type GridSummonRow = { gridId: number; slotType: typeof gridSummons.$inferSelect.slotType; slotIndex: number; stars: number; transcendenceLevel: number; summonCopyId: number | null; summon: typeof summons.$inferSelect };
type AiExportCheck = {
  key: string;
  label: string;
  ready: boolean;
  fixHref: string;
};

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

function byteLength(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

function serializeCharacter(character: any, includeCharacterDetails = false) {
  const c = {
    ...character,
    is_owned: character.isOwned,
    awakening_type: character.awakeningType ?? '',
    awakening_level: character.awakeningLevel ?? 0,
    emp_notes: character.empNotes ?? '',
    ring_earring_notes: character.ringEarringNotes ?? '',
    role_tags: character.roleTags ?? '',
    is_favorite: character.isFavorite ?? false,
    ...(includeCharacterDetails ? { wiki_details: character.wikiDetails } : {})
  };
  delete (c as any).isOwned;
  delete (c as any).wikiDetails;
  delete (c as any).createdAt;
  delete (c as any).updatedAt;
  delete (c as any).awakeningType;
  delete (c as any).awakeningLevel;
  delete (c as any).empNotes;
  delete (c as any).ringEarringNotes;
  delete (c as any).roleTags;
  delete (c as any).isFavorite;
  return c;
}

function serializeGrid(grid: typeof grids.$inferSelect, gridWeaponRows: GridWeaponRow[], gridSummonRows: GridSummonRow[]) {
  const weaponsBySlot = {
    mainhand: gridWeaponRows.filter((row) => row.slotType === 'mainhand').map(serializeGridWeaponSlot),
    basic: gridWeaponRows.filter((row) => row.slotType === 'basic').map(serializeGridWeaponSlot),
    extra: gridWeaponRows.filter((row) => row.slotType === 'extra').map(serializeGridWeaponSlot)
  };
  const summonsBySlot = {
    main: gridSummonRows.filter((row) => row.slotType === 'main').map(serializeGridSummonSlot),
    friend: gridSummonRows.filter((row) => row.slotType === 'friend').map(serializeGridSummonSlot),
    sub: gridSummonRows.filter((row) => row.slotType === 'sub').map(serializeGridSummonSlot),
    sub_aura: gridSummonRows.filter((row) => row.slotType === 'sub_aura').map(serializeGridSummonSlot)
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

function serializeGridWeaponSlot(row: GridWeaponRow) {
  return {
    slotIndex: row.slotIndex,
    stars: row.stars,
    transcendence_level: row.transcendenceLevel,
    augmentation: row.augmentation ?? null,
    weapon_copy_id: row.weaponCopyId ?? null,
    key_skill_2: row.keySkill2 ?? null,
    key_skill_3: row.keySkill3 ?? null,
    weapon: row.weapon
  };
}

function serializeGridSummonSlot(row: GridSummonRow) {
  return {
    slotIndex: row.slotIndex,
    stars: row.stars,
    transcendence_level: row.transcendenceLevel,
    summon_copy_id: row.summonCopyId ?? null,
    summon: row.summon
  };
}

function aggregateWeapons(rows: { weapon: typeof weapons.$inferSelect; copy: typeof weaponCopies.$inferSelect | null }[]) {
  const map = new Map<number, any>();
  for (const row of rows) {
    if (!map.has(row.weapon.id)) {
      const w = { ...row.weapon };
      delete (w as any).createdAt;
      delete (w as any).updatedAt;
      map.set(row.weapon.id, { ...w, is_owned: false, total_copies: 0, copies: [] });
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

function aggregateSummons(rows: { summon: typeof summons.$inferSelect; copy: typeof summonCopies.$inferSelect | null }[]) {
  const map = new Map<number, any>();
  for (const row of rows) {
    if (!map.has(row.summon.id)) {
      const s = { ...row.summon };
      delete (s as any).createdAt;
      delete (s as any).updatedAt;
      map.set(row.summon.id, { ...s, is_owned: false, total_copies: 0, copies: [] });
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
  const isGridPopulated = (grid: any) => {
    return (
      grid.weapons.mainhand.length > 0 ||
      grid.weapons.basic.length > 0 ||
      grid.weapons.extra.length > 0 ||
      grid.summons.main.length > 0 ||
      grid.summons.friend.length > 0 ||
      grid.summons.sub.length > 0 ||
      grid.summons.sub_aura.length > 0
    );
  };

  return {
    total_owned_characters: snapshot.characters.filter((c) => c.is_owned).length,
    total_owned_weapons: snapshot.allWeaponsForOwnershipCounts.filter((w) => w.is_owned).length,
    total_owned_summons: snapshot.allSummonsForOwnershipCounts.filter((s) => s.is_owned).length,
    grids_configured: snapshot.grids.filter(isGridPopulated).length,
    grids_empty: snapshot.grids.filter((g) => !isGridPopulated(g)).length,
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

export async function buildRosterExport(db: AppDb, userId: string, includeUnowned: boolean = false, includeCharacterDetails = false) {
  await ensureProgressionSeeded(db, userId);
  const [allCharacters, weaponRows, summonRows, profileRow, uniteRow, eternalsRows, evokersRows, sandboxZoneRows, proudQuestRows] = await Promise.all([
    db
      .select({
        id: characters.id,
        name: characters.name,
        element: characters.element,
        version: characters.version,
        wikiDetails: characters.wikiDetails,
        createdAt: characters.createdAt,
        updatedAt: characters.updatedAt,
        isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
        notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
        level: sql<number>`coalesce(${characterOwnership.level}, 0)`,
        awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
        awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`,
        empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
        ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
        roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
        isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
      })
      .from(characters)
      .leftJoin(
        characterOwnership,
        and(
          eq(characterOwnership.characterId, characters.id),
          eq(characterOwnership.userId, userId)
        )
      ),
    db.select({ weapon: weapons, copy: weaponCopies }).from(weapons).leftJoin(weaponCopies, and(eq(weapons.id, weaponCopies.weaponId), eq(weaponCopies.userId, userId))),
    db.select({ summon: summons, copy: summonCopies }).from(summons).leftJoin(summonCopies, and(eq(summons.id, summonCopies.summonId), eq(summonCopies.userId, userId))),
    db.select().from(accountProfile).where(eq(accountProfile.userId, userId)).limit(1).then((rows) => rows[0] ?? null),
    db.select().from(uniteAndFight).where(eq(uniteAndFight.userId, userId)).limit(1).then((rows) => rows[0] ?? null),
    db.select().from(eternals).where(eq(eternals.userId, userId)).orderBy(asc(eternals.id)).all(),
    db.select().from(evokers).where(eq(evokers.userId, userId)).orderBy(asc(evokers.id)).all(),
    db.select().from(sandboxZones).where(eq(sandboxZones.userId, userId)).orderBy(asc(sandboxZones.id)).all(),
    db.select().from(proudQuests).where(eq(proudQuests.userId, userId)).orderBy(asc(proudQuests.id)).all()
  ]);
  const recurringTasks = await getRecurringTasks(db, { userId, frequency: 'all', includeDisabled: false });
  const recurringByFrequency = { daily: recurringTasks.filter((task) => task.frequency === 'daily'), weekly: recurringTasks.filter((task) => task.frequency === 'weekly'), monthly: recurringTasks.filter((task) => task.frequency === 'monthly') };

  const allWeaponsAggregated = aggregateWeapons(weaponRows);
  const totalWeaponsRegistry = allWeaponsAggregated.length;
  let weaponsData = allWeaponsAggregated;
  if (!includeUnowned) weaponsData = weaponsData.filter((w) => w.is_owned);

  const allSummonsAggregated = aggregateSummons(summonRows);
  const totalSummonsRegistry = allSummonsAggregated.length;
  let summonsData = allSummonsAggregated;
  if (!includeUnowned) summonsData = summonsData.filter((s) => s.is_owned);

  const gridRows = await db.select().from(grids).where(eq(grids.userId, userId)).orderBy(asc(grids.element), asc(grids.name));
  const gridIds = gridRows.map((grid) => grid.id);
  const [allGridWeaponRows, allGridSummonRows, teamRows] = await Promise.all([
    gridIds.length > 0 ? db.select({ gridId: gridWeapons.gridId, slotType: gridWeapons.slotType, slotIndex: gridWeapons.slotIndex, stars: gridWeapons.stars, transcendenceLevel: gridWeapons.transcendenceLevel, augmentation: gridWeapons.augmentation, weaponCopyId: gridWeapons.weaponCopyId, keySkill2: gridWeapons.keySkill2, keySkill3: gridWeapons.keySkill3, weaponId: gridWeapons.weaponId, weapon: weapons }).from(gridWeapons).innerJoin(weapons, eq(gridWeapons.weaponId, weapons.id)).where(inArray(gridWeapons.gridId, gridIds)).orderBy(gridWeapons.gridId, gridWeapons.slotType, gridWeapons.slotIndex) : Promise.resolve([]),
    gridIds.length > 0 ? db.select({ gridId: gridSummons.gridId, slotType: gridSummons.slotType, slotIndex: gridSummons.slotIndex, stars: gridSummons.stars, transcendenceLevel: gridSummons.transcendenceLevel, summonCopyId: gridSummons.summonCopyId, summon: summons }).from(gridSummons).innerJoin(summons, eq(gridSummons.summonId, summons.id)).where(inArray(gridSummons.gridId, gridIds)).orderBy(gridSummons.gridId, gridSummons.slotType, gridSummons.slotIndex) : Promise.resolve([]),
    db.select({ team: teams, grid: grids, character: characters, slotIndex: teamCharacters.slotIndex, isEssential: teamCharacters.isEssential, slotRole: teamCharacters.slotRole }).from(teams).leftJoin(grids, and(eq(teams.gridId, grids.id), eq(grids.userId, userId))).leftJoin(teamCharacters, eq(teams.id, teamCharacters.teamId)).leftJoin(characters, eq(teamCharacters.characterId, characters.id)).where(eq(teams.userId, userId)).orderBy(teams.element, teams.name, teamCharacters.slotIndex)
  ]);
  const gridWeaponsByGridId = groupByGridId(allGridWeaponRows); const gridSummonsByGridId = groupByGridId(allGridSummonRows);
  const serializedGrids = gridRows.map((grid) => serializeGrid(grid, gridWeaponsByGridId.get(grid.id) ?? [], gridSummonsByGridId.get(grid.id) ?? []));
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
  const formattedCharacters = allCharacters.map((character) => serializeCharacter(character, includeCharacterDetails));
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
  const emptyGridsCount = serializedGrids.filter((grid) => grid.weapons.mainhand.length === 0).length;
  const aiExportChecks: AiExportCheck[] = [
    { key: 'ownedCharacters', label: 'Has owned characters', ready: formattedCharacters.some((character) => character.is_owned), fixHref: '/roster/characters' },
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

  const serializedTeams = Array.from(teamsMap.values());
  const profile = buildExportProfile(profileRow, {
    characters: formattedCharacters,
    allWeaponsForOwnershipCounts: allWeaponsAggregated,
    allSummonsForOwnershipCounts: allSummonsAggregated,
    grids: serializedGrids,
    teams: serializedTeams
  });

  const formattedEternals = eternalsRows.map((row) => ({
    name: row.name,
    obtained: Boolean(row.obtained),
    uncap_stage: row.uncapStage,
    revenant_weapon: Boolean(row.revenantWeapon),
    revenant_weapon_flb: Boolean(row.revenantWeaponFlb),
    domain_weapon: Boolean(row.revenantWeapon),
    domain_weapon_flb: Boolean(row.revenantWeaponFlb),
    transcendence_stage: row.transcendenceStage
  }));

  const formattedEvokers = evokersRows.map((row) => ({
    name: row.name,
    obtained: Boolean(row.obtained),
    uncap_stage: row.uncapStage,
    sephira_domain: Boolean(row.sephiraDomain),
    nwf_weapon_stage: row.nwfWeaponStage,
    domain_summon: Boolean(row.sephiraDomain),
    providence_key_stage: row.nwfWeaponStage
  }));

  const formattedSandboxZones = sandboxZoneRows.map((row) => ({
    name: row.name,
    element: row.element,
    unlocked: Boolean(row.unlocked),
    boss_cleared: Boolean(row.bossCleared),
    host_materials_farmed: Boolean(row.hostMaterialsFarmed)
  }));

  const formattedProudQuests = proudQuestRows.map((row) => ({
    name: row.name,
    cleared: Boolean(row.cleared)
  }));

  const buildPayload = (estimatedJsonBytes: number) => ({
    meta: {
      schema_version: EXPORT_SCHEMA_VERSION,
      export_type: 'full',
      generated_at: generatedAt,
      notes: 'Complete roster export'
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
        owned_characters: formattedCharacters.filter((c) => c.is_owned).length,
        weapons_exported: weaponsData.length,
        total_weapons_registry: totalWeaponsRegistry,
        summons_exported: summonsData.length,
        total_summons_registry: totalSummonsRegistry,
        estimated_json_bytes: estimatedJsonBytes,
        total_owned_weapons: allWeaponsAggregated.filter((w) => w.is_owned).length,
        all_characters_level_zero: formattedCharacters.length > 0 && formattedCharacters.every((c) => c.level === 0),
        default_mc_class_configured: Boolean(profileRow?.defaultMcClass && profileRow.defaultMcClass.trim().length > 0)
      }
    },
    characters: formattedCharacters,
    weapons: weaponsData,
    summons: summonsData,
    grids: gridsByElement,
    teams: teamsByElement,
    recurring_tasks: {
      generated_at: generatedAt,
      ...recurringByFrequency,
      summary: recurringSummary
    }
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

export async function buildOwnedCharactersExport(db: AppDb, userId: string, includeCharacterDetails = false) {
  const rows = await db
    .select({
      id: characters.id,
      name: characters.name,
      element: characters.element,
      version: characters.version,
      wikiDetails: characters.wikiDetails,
      createdAt: characters.createdAt,
      updatedAt: characters.updatedAt,
      isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
      notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
      level: sql<number>`coalesce(${characterOwnership.level}, 0)`,
      awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
      awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`,
      empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
      ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
      roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
      isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
    })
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
      charactersByElement[character.element as CombatElement].push(serializeCharacter(character, includeCharacterDetails));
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
      scope: 'owned-characters'
    },
    summary: {
      total_owned_characters: rows.length,
      by_element: summaryByElement
    },
    characters: charactersByElement
  };
}

export async function buildElementCharactersExport(db: AppDb, userId: string, element: CombatElement, includeCharacterDetails = false) {
  const rows = await db
    .select({
      id: characters.id,
      name: characters.name,
      element: characters.element,
      version: characters.version,
      wikiDetails: characters.wikiDetails,
      createdAt: characters.createdAt,
      updatedAt: characters.updatedAt,
      isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
      notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
      level: sql<number>`coalesce(${characterOwnership.level}, 0)`,
      awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
      awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`,
      empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
      ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
      roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
      isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
    })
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

  return {
    meta: {
      schema_version: EXPORT_SCHEMA_VERSION,
      generated_at: Date.now(),
      export_type: 'element_characters',
      scope: 'characters',
      element
    },
    summary: {
      element,
      total_characters: rows.length,
      owned_characters: ownedCount
    },
    characters: rows.map((character) => serializeCharacter(character, includeCharacterDetails))
  };
}

export async function buildElementTeamExport(db: AppDb, userId: string, element: CombatElement) {
  const team = await buildTeamExport(db, userId, element);
  return {
    meta: {
      schema_version: EXPORT_SCHEMA_VERSION,
      generated_at: Date.now(),
      export_type: 'element_team',
      scope: 'team',
      element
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

export async function buildElementPackageExport(db: AppDb, userId: string, element: CombatElement, includeUnowned: boolean = false, includeCharacterDetails = false) {
  const [charactersForElement, teamExport, gridsForElement] = await Promise.all([
    db
      .select({
        id: characters.id,
        name: characters.name,
        element: characters.element,
        version: characters.version,
        wikiDetails: characters.wikiDetails,
        createdAt: characters.createdAt,
        updatedAt: characters.updatedAt,
        isOwned: sql<boolean>`coalesce(${characterOwnership.isOwned}, 0)`.mapWith(Boolean),
        notes: sql<string>`coalesce(${characterOwnership.notes}, '')`,
        level: sql<number>`coalesce(${characterOwnership.level}, 0)`,
        awakeningType: sql<string>`coalesce(${characterOwnership.awakeningType}, '')`,
        awakeningLevel: sql<number>`coalesce(${characterOwnership.awakeningLevel}, 0)`,
        empNotes: sql<string>`coalesce(${characterOwnership.empNotes}, '')`,
        ringEarringNotes: sql<string>`coalesce(${characterOwnership.ringEarringNotes}, '')`,
        roleTags: sql<string>`coalesce(${characterOwnership.roleTags}, '')`,
        isFavorite: sql<boolean>`coalesce(${characterOwnership.isFavorite}, 0)`.mapWith(Boolean)
      })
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

  const grid = gridsForElement[0]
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
      ]).then(([weaponRows, summonRows]) => serializeGrid(gridsForElement[0], weaponRows as GridWeaponRow[], summonRows as GridSummonRow[]))
    : null;

  // Extract referenced items for easier consumption
  const referencedWeapons = grid
    ? [
        ...grid.weapons.mainhand.map((w: any) => w.weapon),
        ...grid.weapons.basic.map((w: any) => w.weapon),
        ...grid.weapons.extra.map((w: any) => w.weapon)
      ]
    : [];

  const referencedSummons = grid
    ? [
        ...grid.summons.main.map((s: any) => s.summon),
        ...grid.summons.friend.map((s: any) => s.summon),
        ...grid.summons.sub.map((s: any) => s.summon),
        ...grid.summons.sub_aura.map((s: any) => s.summon)
      ]
    : [];

  return {
    meta: {
      schema_version: EXPORT_SCHEMA_VERSION,
      generated_at: Date.now(),
      export_type: 'element_package',
      scope: 'element',
      element
    },
    summary: {
      element,
      character_count: charactersForElement.length,
      has_team: !!teamExport,
      has_grid: !!grid
    },
    characters: charactersForElement.map((character) => serializeCharacter(character, includeCharacterDetails)),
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
