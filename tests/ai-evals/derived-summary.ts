import { evaluateHighlanderGrid } from '../../app/lib/services/highlander';
import { hasGridContent } from '../../app/lib/services/export';
import type { AccountExport } from './types';

export const DERIVED_SUMMARY_VERSION = 'summary-v1' as const;

export const SUMMARY_AREAS = [
  'account',
  'ownership',
  'characters',
  'progression_tracking',
  'weapons',
  'summons',
  'grids',
  'teams',
  'existing_builds',
  'eternals',
  'evokers',
  'readiness',
  'tracking_completeness'
] as const;

export type SummaryArea = (typeof SUMMARY_AREAS)[number];

export interface SummaryPolicy {
  id: string;
  areas: readonly SummaryArea[];
}

export interface AiDerivedSummaryV1 {
  version: typeof DERIVED_SUMMARY_VERSION;
  source: 'deterministic';
  policy: string;
  included_areas: SummaryArea[];
  account?: Record<string, unknown>;
  ownership?: Record<string, unknown>;
  characters?: Record<string, unknown>;
  progression_tracking?: Record<string, unknown>;
  weapons?: Record<string, unknown>;
  summons?: Record<string, unknown>;
  grids?: Record<string, unknown>;
  teams?: Record<string, unknown>;
  existing_builds?: Array<Record<string, unknown>>;
  eternals?: Record<string, unknown>;
  evokers?: Record<string, unknown>;
  readiness?: Record<string, unknown>;
  tracking_completeness?: Record<string, unknown>;
}

const COMBAT_ELEMENTS = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
const INVENTORY_ELEMENTS = [...COMBAT_ELEMENTS, 'Any'] as const;

function flattenElementCollections(value: unknown): any[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  return Object.values(value).flatMap((rows) => Array.isArray(rows) ? rows : []);
}

function countsByElement(rows: any[], elements: readonly string[]) {
  const counts: Record<string, number> = Object.fromEntries(elements.map((element) => [element, 0]));
  for (const row of rows) {
    const element = typeof row.element === 'string' && Object.hasOwn(counts, row.element) ? row.element : 'Other';
    counts[element] = (counts[element] ?? 0) + 1;
  }
  return counts;
}

function numericState(rows: any[], field: string) {
  let nonzero = 0;
  let zero = 0;
  let nullValues = 0;
  let missing = 0;
  for (const row of rows) {
    if (!Object.hasOwn(row, field)) missing++;
    else if (row[field] === null) nullValues++;
    else if (typeof row[field] === 'number' && row[field] === 0) zero++;
    else if (typeof row[field] === 'number' && row[field] !== 0) nonzero++;
  }
  return { nonzero, zero, null: nullValues, missing };
}

function distribution(rows: any[], field: string) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = Object.hasOwn(row, field) ? String(row[field]) : 'missing';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Object.fromEntries([...counts.entries()].sort(([left], [right]) => left.localeCompare(right, 'en', { numeric: true })));
}

function copyRows(rows: any[]) {
  return rows.flatMap((row) => Array.isArray(row.copies) ? row.copies : []);
}

function gridWeaponIds(grids: any[]) {
  const ids = new Set<number>();
  for (const grid of grids) {
    for (const group of ['mainhand', 'basic', 'extra']) {
      for (const slot of grid.weapons?.[group] ?? []) {
        const id = slot.weapon_id ?? slot.weapon?.id;
        if (typeof id === 'number') ids.add(id);
      }
    }
  }
  return ids;
}

function gridSummonIds(grids: any[]) {
  const ids = new Set<number>();
  for (const grid of grids) {
    for (const group of ['main', 'friend', 'sub', 'sub_aura']) {
      for (const slot of grid.summons?.[group] ?? []) {
        const id = slot.summon_id ?? slot.summon?.id;
        if (typeof id === 'number') ids.add(id);
      }
    }
  }
  return ids;
}

function buildGridFacts(grids: any[], teams: any[]) {
  const linkedTeamCounts = new Map<number, number>();
  for (const team of teams) {
    if (typeof team.linked_grid_id === 'number') linkedTeamCounts.set(team.linked_grid_id, (linkedTeamCounts.get(team.linked_grid_id) ?? 0) + 1);
  }
  const entries = grids.map((grid) => {
    const weaponCounts = {
      mainhand: grid.weapons?.mainhand?.length ?? 0,
      basic: grid.weapons?.basic?.length ?? 0,
      extra: grid.weapons?.extra?.length ?? 0
    };
    const summonSlots = ['main', 'friend', 'sub', 'sub_aura'].reduce((sum, group) => sum + (grid.summons?.[group]?.length ?? 0), 0);
    const highlanderRows = ['mainhand', 'basic', 'extra'].flatMap((slotType) => (grid.weapons?.[slotType] ?? []).map((slot: any) => ({
      slotType,
      weapon: {
        name: String(slot.weapon?.name ?? ''),
        isHighlanderEligible: slot.weapon?.is_highlander_eligible !== false
      }
    })));
    const highlander = evaluateHighlanderGrid(Boolean(grid.highlander?.enabled), highlanderRows, grid.highlander?.reason);
    return {
      id: grid.id,
      name: grid.name,
      element: grid.element,
      weapon_slots: weaponCounts,
      weapon_slots_total: weaponCounts.mainhand + weaponCounts.basic + weaponCounts.extra,
      summon_slots_total: summonSlots,
      linked_team_count: linkedTeamCounts.get(grid.id) ?? 0,
      empty: !hasGridContent(grid),
      highlander_enabled: Boolean(grid.highlander?.enabled),
      highlander_valid: 'ready' in highlander ? highlander.ready : null
    };
  });
  return {
    total: entries.length,
    by_element: countsByElement(grids, COMBAT_ELEMENTS),
    empty: entries.filter((grid) => grid.empty).length,
    populated: entries.filter((grid) => !grid.empty).length,
    highlander_valid_grid_ids: entries.filter((grid) => grid.highlander_enabled && grid.highlander_valid).map((grid) => grid.id),
    entries
  };
}

function buildTeamFacts(teams: any[]) {
  const entries = teams.map((team) => ({
    id: team.id,
    name: team.name,
    element: team.element,
    linked_grid_id: team.linked_grid_id ?? null,
    complete: team.is_complete === true,
    frontline_count: (team.characters ?? []).filter((row: any) => row.position === 'frontline').length,
    backline_count: (team.characters ?? []).filter((row: any) => row.position === 'backline').length,
    mc_configured: Boolean(team.mc?.class?.trim()) && Array.isArray(team.mc?.skills) && team.mc.skills.length > 0
  }));
  return {
    total: entries.length,
    by_element: countsByElement(teams, COMBAT_ELEMENTS),
    complete: entries.filter((team) => team.complete).length,
    incomplete: entries.filter((team) => !team.complete).length,
    linked_to_grid: entries.filter((team) => team.linked_grid_id !== null).length,
    without_grid: entries.filter((team) => team.linked_grid_id === null).length,
    mc_configured: entries.filter((team) => team.mc_configured).length,
    entries
  };
}

export function buildDerivedSummary(account: AccountExport, policy: SummaryPolicy): AiDerivedSummaryV1 {
  const ownedCharacters = (account.characters ?? []).filter((row: any) => row.is_owned === true);
  const ownedWeapons = (account.weapons ?? []).filter((row: any) => row.is_owned === true);
  const ownedSummons = (account.summons ?? []).filter((row: any) => row.is_owned === true);
  const weaponCopies = copyRows(ownedWeapons);
  const summonCopies = copyRows(ownedSummons);
  const grids = flattenElementCollections(account.grids);
  const teams = flattenElementCollections(account.teams);
  const usedWeaponIds = gridWeaponIds(grids);
  const usedSummonIds = gridSummonIds(grids);
  const gridFacts = buildGridFacts(grids, teams);
  const teamFacts = buildTeamFacts(teams);
  const eternals = account.eternals ?? [];
  const evokers = account.evokers ?? [];

  const areas: Record<SummaryArea, unknown> = {
    account: {
      rank: account.profile?.rank ?? null,
      default_mc_class: account.profile?.default_mc_class ?? null,
      master_level: account.profile?.master_level ?? null
    },
    ownership: {
      characters: ownedCharacters.length,
      weapon_registry_entries: ownedWeapons.length,
      weapon_copies: ownedWeapons.reduce((sum: number, row: any) => sum + Number(row.total_copies ?? 0), 0),
      summon_registry_entries: ownedSummons.length,
      summon_copies: ownedSummons.reduce((sum: number, row: any) => sum + Number(row.total_copies ?? 0), 0)
    },
    characters: {
      candidate_records_total: account.characters?.length ?? 0,
      owned_total: ownedCharacters.length,
      owned_by_element: countsByElement(ownedCharacters, INVENTORY_ELEMENTS),
      owned_by_version: distribution(ownedCharacters, 'version'),
      favorites: ownedCharacters.filter((row: any) => row.is_favorite === true).length,
      with_nonempty_notes: ownedCharacters.filter((row: any) => typeof row.notes === 'string' && row.notes.trim().length > 0).length,
      with_nonempty_role_tags: ownedCharacters.filter((row: any) => typeof row.role_tags === 'string' && row.role_tags.trim().length > 0).length
    },
    progression_tracking: {
      owned_character_records: ownedCharacters.length,
      owned_character_level: numericState(ownedCharacters, 'level'),
      owned_character_awakening_level: numericState(ownedCharacters, 'awakening_level'),
      owned_characters_with_any_nonzero_tracked_progression: ownedCharacters.filter((row: any) => (typeof row.level === 'number' && row.level !== 0) || (typeof row.awakening_level === 'number' && row.awakening_level !== 0)).length,
      weapon_copy_stars: numericState(weaponCopies, 'stars'),
      weapon_copy_awakening_level: numericState(weaponCopies, 'awakening_level'),
      weapon_copy_transcendence_level: numericState(weaponCopies, 'transcendence_level'),
      summon_copy_stars: numericState(summonCopies, 'stars'),
      summon_copy_transcendence_level: numericState(summonCopies, 'transcendence_level')
    },
    weapons: {
      owned_registry_entries: ownedWeapons.length,
      owned_copies: ownedWeapons.reduce((sum: number, row: any) => sum + Number(row.total_copies ?? 0), 0),
      owned_by_element: countsByElement(ownedWeapons, INVENTORY_ELEMENTS),
      owned_used_in_grids: ownedWeapons.filter((row: any) => usedWeaponIds.has(row.id)).length,
      owned_unused: ownedWeapons.filter((row: any) => !usedWeaponIds.has(row.id)).length,
      copy_records: weaponCopies.length
    },
    summons: {
      owned_registry_entries: ownedSummons.length,
      owned_copies: ownedSummons.reduce((sum: number, row: any) => sum + Number(row.total_copies ?? 0), 0),
      owned_by_element: countsByElement(ownedSummons, INVENTORY_ELEMENTS),
      owned_used_in_grids: ownedSummons.filter((row: any) => usedSummonIds.has(row.id)).length,
      owned_unused: ownedSummons.filter((row: any) => !usedSummonIds.has(row.id)).length,
      copy_records: summonCopies.length
    },
    grids: gridFacts,
    teams: teamFacts,
    existing_builds: teamFacts.entries.map((team: any) => ({
      team_id: team.id,
      team_name: team.name,
      element: team.element,
      linked_grid_id: team.linked_grid_id,
      complete: team.complete
    })),
    eternals: {
      tracked: eternals.length,
      obtained: eternals.filter((row: any) => row.obtained === true).length,
      not_obtained: eternals.filter((row: any) => row.obtained === false).length,
      uncap_stage_distribution: distribution(eternals, 'uncap_stage'),
      transcendence_stage_distribution: distribution(eternals, 'transcendence_stage'),
      transcendence_nonzero: eternals.filter((row: any) => typeof row.transcendence_stage === 'number' && row.transcendence_stage !== 0).length
    },
    evokers: {
      tracked: evokers.length,
      obtained: evokers.filter((row: any) => row.obtained === true).length,
      not_obtained: evokers.filter((row: any) => row.obtained === false).length,
      uncap_stage_distribution: distribution(evokers, 'uncap_stage'),
      sephira_domain_true: evokers.filter((row: any) => row.sephira_domain === true).length,
      nwf_weapon_stage_distribution: distribution(evokers, 'nwf_weapon_stage'),
      providence_key_stage_distribution: distribution(evokers, 'providence_key_stage')
    },
    readiness: {
      source: 'exported_readiness_summary',
      overall_status: account.readiness_summary?.overall_status ?? null,
      incomplete_teams_count: account.readiness_summary?.incomplete_teams_count ?? null,
      empty_grids_count: account.readiness_summary?.empty_grids_count ?? null,
      failed_check_keys: (account.readiness_summary?.ai_export_checks ?? []).filter((check: any) => check.ready === false).map((check: any) => check.key)
    },
    tracking_completeness: {
      owned_characters_with_nonzero_level: ownedCharacters.filter((row: any) => typeof row.level === 'number' && row.level !== 0).length,
      owned_characters_with_nonzero_awakening: ownedCharacters.filter((row: any) => typeof row.awakening_level === 'number' && row.awakening_level !== 0).length,
      weapon_copy_records: weaponCopies.length,
      weapon_copies_with_nonzero_stars: weaponCopies.filter((row: any) => typeof row.stars === 'number' && row.stars !== 0).length,
      summon_copy_records: summonCopies.length,
      summon_copies_with_nonzero_stars: summonCopies.filter((row: any) => typeof row.stars === 'number' && row.stars !== 0).length,
      grids_configured: grids.length,
      teams_configured: teams.length
    }
  };

  const result: AiDerivedSummaryV1 = {
    version: DERIVED_SUMMARY_VERSION,
    source: 'deterministic',
    policy: policy.id,
    included_areas: [...policy.areas]
  };
  for (const area of SUMMARY_AREAS) {
    if (policy.areas.includes(area)) (result as unknown as Record<string, unknown>)[area] = areas[area];
  }
  return result;
}

export function validateDerivedSummary(summary: AiDerivedSummaryV1, account: AccountExport, policy: SummaryPolicy): string[] {
  const expected = buildDerivedSummary(account, policy);
  const errors: string[] = [];
  const receivedVersion = String(summary.version);
  if (receivedVersion !== DERIVED_SUMMARY_VERSION) errors.push(`Expected summary version ${DERIVED_SUMMARY_VERSION}.`);
  if (summary.source !== 'deterministic') errors.push('Summary source must be deterministic.');
  for (const key of ['policy', 'included_areas', ...SUMMARY_AREAS] as const) {
    if (JSON.stringify(summary[key]) !== JSON.stringify(expected[key])) errors.push(`Summary field ${key} disagrees with raw account state or policy.`);
  }
  return errors;
}

export function countSummaryLeafFields(value: unknown): number {
  if (value === null || typeof value !== 'object') return 1;
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + countSummaryLeafFields(item), 0);
  return Object.values(value).reduce((sum, item) => sum + countSummaryLeafFields(item), 0);
}
