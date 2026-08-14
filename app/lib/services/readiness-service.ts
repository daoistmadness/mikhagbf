import { and, asc, eq, inArray } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { queryInBatches } from '../db-utils';
import {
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
  weaponCopies,
  weapons
} from '../../db/schema';
import { getRecurringTasks } from './recurring-tasks';

const combatElements = elements.filter((element) => element !== 'Any');

type ReadinessState = 'Ready' | 'Needs Setup' | 'Incomplete' | 'Warning';

function copyKey(itemId: number, stars: number, transcendenceLevel: number) {
  return `${itemId}:${stars}:${transcendenceLevel}`;
}

import { buildGridChecklist, isHighlanderRelevant, type GridCheckItem } from '../grid-checklist';
export { buildGridChecklist, isHighlanderRelevant, type GridCheckItem };

function auraMismatchWarning(
  gridName: string,
  weaponSlots: typeof gridWeapons.$inferSelect[],
  summonSlots: typeof gridSummons.$inferSelect[],
  weaponsById: Map<number, typeof weapons.$inferSelect>,
  summonsById: Map<number, typeof summons.$inferSelect>
) {
  const boostableSlots = weaponSlots.filter((slot) => slot.slotType === 'basic' || slot.slotType === 'extra');
  const seriesCounts = { Omega: 0, Primal: 0 };
  for (const slot of boostableSlots) {
    const series = weaponsById.get(slot.weaponId)?.series;
    if (series === 'Omega' || series === 'Primal') seriesCounts[series]++;
  }

  const mainSummon = summonSlots.find((slot) => slot.slotType === 'main');
  const mainSeries = mainSummon ? summonsById.get(mainSummon.summonId)?.series : null;
  if (mainSeries !== 'Omega' && mainSeries !== 'Primal') return null;

  const mismatchedSeries = mainSeries === 'Omega' ? 'Primal' : 'Omega';
  const mismatchCount = seriesCounts[mismatchedSeries];
  if (mismatchCount < 3) return null;

  return `${gridName} aura mismatch: ${mismatchCount} ${mismatchedSeries} weapons receive no boost from ${mainSeries} main summon.`;
}

function stateFromWarnings(warnings: any[], setupWarnings: any[], hasGrid: boolean, hasTeam: boolean): ReadinessState {
  if (warnings.length > 0) return 'Warning';
  if (!hasGrid || !hasTeam) return 'Incomplete';
  if (setupWarnings.length > 0) return 'Needs Setup';
  return 'Ready';
}

export async function buildReadinessReport(db: AppDb, userId: string) {
  const [
    ownedCharacters,
    weaponRows,
    weaponCopyRows,
    summonRows,
    summonCopyRows,
    gridRows,
    teamRows
  ] = await Promise.all([
    db.select().from(characterOwnership).where(and(eq(characterOwnership.userId, userId), eq(characterOwnership.isOwned, true))),
    db.select().from(weapons),
    db.select().from(weaponCopies).where(eq(weaponCopies.userId, userId)),
    db.select().from(summons),
    db.select().from(summonCopies).where(eq(summonCopies.userId, userId)),
    db.select().from(grids).where(eq(grids.userId, userId)).orderBy(asc(grids.element), asc(grids.name)),
    db.select().from(teams).where(eq(teams.userId, userId)).orderBy(asc(teams.element), asc(teams.name))
  ]);
  const gridIds = gridRows.map((grid) => grid.id);
  const teamIds = teamRows.map((team) => team.id);
  const [gridWeaponRows, gridSummonRows, teamCharacterRows] = await Promise.all([
    queryInBatches(gridIds, (batchGridIds) => db.select().from(gridWeapons).where(inArray(gridWeapons.gridId, batchGridIds))),
    queryInBatches(gridIds, (batchGridIds) => db.select().from(gridSummons).where(inArray(gridSummons.gridId, batchGridIds))),
    queryInBatches(teamIds, (batchTeamIds) => db.select().from(teamCharacters).where(inArray(teamCharacters.teamId, batchTeamIds)))
  ]);
  const recurringTasks = await getRecurringTasks(db, { userId, frequency: 'all', includeDisabled: false });

  const weaponsById = new Map(weaponRows.map((weapon) => [weapon.id, weapon]));
  const summonsById = new Map(summonRows.map((summon) => [summon.id, summon]));
  const gridsById = new Map(gridRows.map((grid) => [grid.id, grid]));
  const weaponCopySet = new Set(weaponCopyRows.map((copy) => copyKey(copy.weaponId, copy.stars, copy.transcendenceLevel)));
  const summonCopySet = new Set(summonCopyRows.map((copy) => copyKey(copy.summonId, copy.stars, copy.transcendenceLevel)));
  const weaponCopiesById = new Map(weaponCopyRows.map((copy) => [copy.id, copy]));
  const summonCopiesById = new Map(summonCopyRows.map((copy) => [copy.id, copy]));

  const weaponCopyCountsByElement = new Map<string, number>();
  for (const copy of weaponCopyRows) {
    const weapon = weaponsById.get(copy.weaponId);
    if (!weapon) continue;
    weaponCopyCountsByElement.set(weapon.element, (weaponCopyCountsByElement.get(weapon.element) ?? 0) + copy.quantity);
  }

  const summonCopyCountsByElement = new Map<string, number>();
  for (const copy of summonCopyRows) {
    const summon = summonsById.get(copy.summonId);
    if (!summon) continue;
    summonCopyCountsByElement.set(summon.element, (summonCopyCountsByElement.get(summon.element) ?? 0) + copy.quantity);
  }

  const teamCharacterCounts = new Map<number, number>();
  for (const slot of teamCharacterRows) {
    teamCharacterCounts.set(slot.teamId, (teamCharacterCounts.get(slot.teamId) ?? 0) + 1);
  }

  const gridWeaponSlots = new Map<number, typeof gridWeaponRows>();
  for (const slot of gridWeaponRows) {
    const slots = gridWeaponSlots.get(slot.gridId) ?? [];
    slots.push(slot);
    gridWeaponSlots.set(slot.gridId, slots);
  }

  const gridSummonSlots = new Map<number, typeof gridSummonRows>();
  for (const slot of gridSummonRows) {
    const slots = gridSummonSlots.get(slot.gridId) ?? [];
    slots.push(slot);
    gridSummonSlots.set(slot.gridId, slots);
  }

  const teamsByElement = new Map<string, typeof teamRows>();
  const teamCountsByGridId = new Map<number, number>();
  for (const team of teamRows) {
    const list = teamsByElement.get(team.element) ?? [];
    list.push(team);
    teamsByElement.set(team.element, list);
    if (team.gridId) teamCountsByGridId.set(team.gridId, (teamCountsByGridId.get(team.gridId) ?? 0) + 1);
  }

  const gridsByElement = new Map<string, typeof gridRows>();
  for (const grid of gridRows) {
    const list = gridsByElement.get(grid.element) ?? [];
    list.push(grid);
    gridsByElement.set(grid.element, list);
  }

  const elementReadinessRaw = combatElements.map((element) => {
    const elementGrids = gridsByElement.get(element) ?? [];
    const elementTeams = teamsByElement.get(element) ?? [];
    const warnings: { message: string; fixHref?: string }[] = [];
    const setupWarnings: { message: string; fixHref?: string }[] = [];

    const gridSummaries = elementGrids.map((grid) => {
      const weaponSlots = gridWeaponSlots.get(grid.id) ?? [];
      const summonSlots = gridSummonSlots.get(grid.id) ?? [];
      const highlanderSlots = weaponSlots.filter((slot) => slot.slotType === 'basic' || slot.slotType === 'extra');
      const duplicateIds = new Set<number>();
      const seenIds = new Set<number>();
      let hasIneligibleHighlanderWeapon = false;

      for (const slot of highlanderSlots) {
        if (seenIds.has(slot.weaponId)) duplicateIds.add(slot.weaponId);
        seenIds.add(slot.weaponId);
        if (!weaponsById.get(slot.weaponId)?.isHighlanderEligible) hasIneligibleHighlanderWeapon = true;
      }

      const unboundWeaponCopies = weaponSlots
        .filter((slot) => !slot.weaponCopyId)
        .map((slot) => weaponsById.get(slot.weaponId)?.name ?? `Weapon ${slot.weaponId}`);
      const mismatchedWeaponCopies = weaponSlots
        .filter((slot) => {
          if (!slot.weaponCopyId) return false;
          const copy = weaponCopiesById.get(slot.weaponCopyId);
          return !copy || copy.weaponId !== slot.weaponId || copy.stars !== slot.stars || copy.transcendenceLevel !== slot.transcendenceLevel;
        })
        .map((slot) => weaponsById.get(slot.weaponId)?.name ?? `Weapon ${slot.weaponId}`);
      const missingWeaponCopies = weaponSlots
        .filter((slot) => !slot.weaponCopyId && !weaponCopySet.has(copyKey(slot.weaponId, slot.stars, slot.transcendenceLevel)))
        .map((slot) => weaponsById.get(slot.weaponId)?.name ?? `Weapon ${slot.weaponId}`);
      const mismatchedSummonCopies = summonSlots
        .filter((slot) => {
          if (!slot.summonCopyId) return false;
          const copy = summonCopiesById.get(slot.summonCopyId);
          return !copy || copy.summonId !== slot.summonId || copy.stars !== slot.stars || copy.transcendenceLevel !== slot.transcendenceLevel;
        })
        .map((slot) => summonsById.get(slot.summonId)?.name ?? `Summon ${slot.summonId}`);
      const missingSummonCopies = summonSlots
        .filter((slot) => !slot.summonCopyId && !summonCopySet.has(copyKey(slot.summonId, slot.stars, slot.transcendenceLevel)))
        .map((slot) => summonsById.get(slot.summonId)?.name ?? `Summon ${slot.summonId}`);
      const duplicateNames = Array.from(duplicateIds).map((id) => weaponsById.get(id)?.name ?? `Weapon ${id}`);
      const highlanderRelevant = isHighlanderRelevant(grid.name, grid.category);
      const highlanderValid = highlanderSlots.length > 0 && duplicateIds.size === 0 && !hasIneligibleHighlanderWeapon;
      const gridWarnings: string[] = [];
      const auraWarning = auraMismatchWarning(grid.name, weaponSlots, summonSlots, weaponsById, summonsById);

      if (weaponSlots.length === 0) gridWarnings.push(`${grid.name} has no weapons assigned.`);
      if (summonSlots.length === 0) gridWarnings.push(`${grid.name} has no summons assigned.`);
      if (unboundWeaponCopies.length > 0) gridWarnings.push(`${grid.name} uses weapon slots without linked inventory copies: ${unboundWeaponCopies.join(', ')}.`);
      if (mismatchedWeaponCopies.length > 0) gridWarnings.push(`${grid.name} uses weapon copy bindings that no longer match the slot state: ${mismatchedWeaponCopies.join(', ')}.`);
      if (missingWeaponCopies.length > 0) gridWarnings.push(`${grid.name} uses weapon copy states that are not recorded: ${missingWeaponCopies.join(', ')}.`);
      if (mismatchedSummonCopies.length > 0) gridWarnings.push(`${grid.name} uses summon copy bindings that no longer match the slot state: ${mismatchedSummonCopies.join(', ')}.`);
      if (missingSummonCopies.length > 0) gridWarnings.push(`${grid.name} uses summon copy states that are not recorded: ${missingSummonCopies.join(', ')}.`);
      if (auraWarning) gridWarnings.push(auraWarning);
      if (highlanderRelevant && !highlanderValid) {
        if (duplicateNames.length > 0) gridWarnings.push(`${grid.name} has duplicate Highlander weapons: ${duplicateNames.join(', ')}.`);
        if (hasIneligibleHighlanderWeapon) gridWarnings.push(`${grid.name} includes weapons not marked Highlander eligible.`);
        if (highlanderSlots.length === 0) gridWarnings.push(`${grid.name} has no Highlander weapon slots filled.`);
      }

      const gridEditHref = `/grids/${grid.element}?grid_id=${grid.id}`;
      for (const warning of gridWarnings) {
        if (warning.includes('not recorded') || warning.includes('linked inventory') || warning.includes('bindings') || warning.includes('duplicate') || warning.includes('not marked') || warning.includes('aura mismatch')) warnings.push({ message: warning, fixHref: gridEditHref });
        else setupWarnings.push({ message: warning, fixHref: gridEditHref });
      }

      const checklist = buildGridChecklist(
        grid,
        weaponSlots,
        summonSlots,
        weaponsById,
        summonsById
      );

      return {
        id: grid.id,
        name: grid.name,
        category: grid.category,
        editHref: `/grids/${grid.element}?grid_id=${grid.id}`,
        weaponCount: weaponSlots.length,
        summonCount: summonSlots.length,
        teamCount: teamCountsByGridId.get(grid.id) ?? 0,
        highlanderRelevant,
        highlanderValid,
        duplicateHighlanderWeapons: duplicateNames,
        unboundWeaponCopyStates: unboundWeaponCopies,
        missingWeaponCopyStates: missingWeaponCopies,
        missingSummonCopyStates: missingSummonCopies,
        warnings: gridWarnings,
        checklist
      };
    });

    const teamSummaries = elementTeams.map((team) => {
      const linkedGrid = team.gridId ? gridsById.get(team.gridId) ?? null : null;
      const teamEditHref = `/teams?element=${team.element}&team_id=${team.id}`;
      const teamWarnings: string[] = [];
      const mcSkills = Array.isArray(team.mcSkills) ? team.mcSkills.filter(Boolean) : [];

      if (!team.gridId) teamWarnings.push(`${team.name} is not linked to a grid.`);
      if (team.gridId && !linkedGrid) teamWarnings.push(`${team.name} links to a missing grid.`);
      if (linkedGrid && linkedGrid.element !== team.element) teamWarnings.push(`${team.name} links to ${linkedGrid.name}, which is ${linkedGrid.element}.`);
      if (!team.mcClass.trim()) teamWarnings.push(`${team.name} has no MC class selected.`);
      if (mcSkills.length === 0) teamWarnings.push(`${team.name} has no MC skills selected.`);
      if ((teamCharacterCounts.get(team.id) ?? 0) === 0) teamWarnings.push(`${team.name} has no characters assigned.`);

      for (const warning of teamWarnings) {
        if (warning.includes('not linked') || warning.includes('missing grid') || warning.includes('no characters assigned')) warnings.push({ message: warning, fixHref: teamEditHref });
        else if (warning.includes('which is') || warning.includes('no MC class') || warning.includes('no MC skills')) warnings.push({ message: warning, fixHref: teamEditHref });
        else setupWarnings.push({ message: warning, fixHref: teamEditHref });
      }

      return {
        id: team.id,
        name: team.name,
        type: team.type,
        editHref: `/teams?element=${team.element}&team_id=${team.id}`,
        gridId: team.gridId,
        linkedGridName: linkedGrid?.name ?? null,
        linkedGridHref: linkedGrid ? `/grids/${linkedGrid.element}?grid_id=${linkedGrid.id}` : null,
        gridLinked: Boolean(team.gridId && linkedGrid),
        gridElementMatches: Boolean(linkedGrid && linkedGrid.element === team.element),
        mcClassFilled: Boolean(team.mcClass.trim()),
        mcSkillsFilled: mcSkills.length > 0,
        characterCount: teamCharacterCounts.get(team.id) ?? 0,
        warnings: teamWarnings
      };
    });

    if (elementGrids.length === 0) setupWarnings.push({ message: `${element} has no grids yet.`, fixHref: `/grids/${element}` });
    if (elementTeams.length === 0) setupWarnings.push({ message: `${element} has no teams yet.`, fixHref: `/teams?element=${element}` });
    if ((weaponCopyCountsByElement.get(element) ?? 0) === 0) setupWarnings.push({ message: `${element} has no weapon copy states recorded.`, fixHref: '/roster/weapons' });
    if ((summonCopyCountsByElement.get(element) ?? 0) === 0) setupWarnings.push({ message: `${element} has no summon copy states recorded.`, fixHref: '/roster/summons' });

    return {
      element,
      state: stateFromWarnings(warnings, setupWarnings, elementGrids.length > 0, elementTeams.length > 0),
      gridCount: elementGrids.length,
      teamCount: elementTeams.length,
      gridNames: elementGrids.map((grid) => grid.name),
      teamNames: elementTeams.map((team) => team.name),
      hasWeaponCopyStates: (weaponCopyCountsByElement.get(element) ?? 0) > 0,
      hasSummonCopyStates: (summonCopyCountsByElement.get(element) ?? 0) > 0,
      weaponCopyQuantity: weaponCopyCountsByElement.get(element) ?? 0,
      summonCopyQuantity: summonCopyCountsByElement.get(element) ?? 0,
      grids: gridSummaries,
      teams: teamSummaries,
      rawWarnings: warnings,
      rawSetupWarnings: setupWarnings
    };
  });

  const allTeamsLinked = teamRows.every((team) => Boolean(team.gridId && gridsById.has(team.gridId)));
  const allTeamGridElementsMatch = teamRows.every((team) => {
    const grid = team.gridId ? gridsById.get(team.gridId) : null;
    return Boolean(grid && grid.element === team.element);
  });
  const allTeamsHaveMc = teamRows.every((team) => team.mcClass.trim() && Array.isArray(team.mcSkills) && team.mcSkills.filter(Boolean).length > 0);

  let dailyTotal = 0;
  let dailyCompleted = 0;
  let weeklyTotal = 0;
  let weeklyCompleted = 0;
  let monthlyTotal = 0;
  let monthlyCompleted = 0;
  let highPriorityRemaining = 0;

  for (const task of recurringTasks) {
    const complete = task.status.is_completed;
    if (task.frequency === 'daily') {
      dailyTotal++;
      if (complete) dailyCompleted++;
    } else if (task.frequency === 'weekly') {
      weeklyTotal++;
      if (complete) weeklyCompleted++;
    } else if (task.frequency === 'monthly') {
      monthlyTotal++;
      if (complete) monthlyCompleted++;
    }
    if (!complete && task.effective_priority === 'high') highPriorityRemaining++;
  }

  const routineSummary = {
    daily_completed: dailyCompleted,
    daily_total: dailyTotal,
    weekly_completed: weeklyCompleted,
    weekly_total: weeklyTotal,
    monthly_completed: monthlyCompleted,
    monthly_total: monthlyTotal,
    high_priority_remaining: highPriorityRemaining
  };

  const aiExportChecks = [
    { key: 'ownedCharacters', label: 'Has owned characters', ready: ownedCharacters.length > 0, fixHref: '/roster/characters' },
    { key: 'weaponCopyStates', label: 'Has weapon copy states', ready: weaponCopyRows.length > 0, fixHref: '/roster/weapons' },
    { key: 'summonCopyStates', label: 'Has summon copy states', ready: summonCopyRows.length > 0, fixHref: '/roster/summons' },
    { key: 'grids', label: 'Has at least one grid', ready: gridRows.length > 0, fixHref: '/grids' },
    { key: 'teams', label: 'Has at least one team', ready: teamRows.length > 0, fixHref: '/teams' },
    { key: 'teamGridLinks', label: 'Teams are linked to grids', ready: teamRows.length > 0 && allTeamsLinked, fixHref: '/teams' },
    { key: 'teamGridElements', label: 'Linked grids match team elements', ready: teamRows.length > 0 && allTeamGridElementsMatch, fixHref: '/teams' },
    { key: 'mcSetup', label: 'MC class and skills are filled', ready: teamRows.length > 0 && allTeamsHaveMc, fixHref: '/teams' }
  ];

  const nextFixes = elementReadinessRaw
    .flatMap((entry) => [
      ...entry.rawWarnings.map((warning: any) => ({ element: entry.element, severity: 'Warning', message: warning.message, fixHref: warning.fixHref })),
      ...entry.rawSetupWarnings.map((warning: any) => ({ element: entry.element, severity: entry.gridCount === 0 || entry.teamCount === 0 ? 'Incomplete' : 'Needs Setup', message: warning.message, fixHref: warning.fixHref }))
    ])
    .slice(0, 10);

  const elementReadiness = elementReadinessRaw.map(({ rawWarnings, rawSetupWarnings, ...rest }) => ({
    ...rest,
    warnings: rawWarnings.map((warning: any) => warning.message),
    setupWarnings: rawSetupWarnings.map((warning: any) => warning.message)
  }));

  return {
    data: {
      generatedAt: new Date().toISOString(),
      aiExportReady: aiExportChecks.every((check) => check.ready),
      aiExportChecks,
      elements: elementReadiness,
      nextFixes,
      routineSummary
    }
  };
}
