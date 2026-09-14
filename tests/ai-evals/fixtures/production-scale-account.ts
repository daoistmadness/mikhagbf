import type { AccountExport } from '../types';

const ELEMENTS = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
const VERSIONS = ['Standard', 'Grand', 'Summer', 'Event'] as const;
const FIXED_TIME = 1700000000000;
const CHARACTER_TOTAL = 873;
const CHARACTER_OWNED = 122;

function character(id: number, name: string, element: string, version: string, owned: boolean, level: number, awakeningLevel: number, overrides: Record<string, unknown> = {}) {
  return {
    id, name, element, version, is_owned: owned,
    notes: owned ? '' : null,
    level,
    awakening_type: owned ? (awakeningLevel > 0 ? 'Defense' : '') : null,
    awakening_level: awakeningLevel,
    emp_notes: owned ? '' : null,
    ring_earring_notes: owned ? '' : null,
    role_tags: owned ? 'synthetic-role' : null,
    is_favorite: false,
    ...overrides
  };
}

export function createSyntheticCharacterRegistry() {
  const crafted = [
    character(10001, 'Percival', 'Fire', 'Standard', false, 0, 0),
    character(10002, 'Percival (Grand)', 'Fire', 'Grand', true, 100, 9, { awakening_type: 'Attack', is_favorite: true }),
    character(10003, 'Percival (Summer)', 'Fire', 'Summer', false, 0, 0),
    character(10004, 'Narmaya', 'Dark', 'Standard', true, 100, 7),
    character(10005, 'Narmaya (Grand)', 'Earth', 'Grand', false, 0, 0),
    character(10006, 'Narmaya (Summer)', 'Water', 'Summer', true, 80, 9, { notes: 'Synthetic defensive build' }),
    character(10007, 'Vira', 'Dark', 'Standard', false, 0, 0),
    character(10008, 'Vira (Grand)', 'Light', 'Grand', true, 100, 6),
    character(10009, 'Synthetic Explicit Zero', 'Wind', 'Standard', true, 0, 0, { notes: '', awakening_type: '' }),
    character(10010, 'Synthetic Untracked Progression', 'Earth', 'Event', false, 0, 0, { awakening_type: null, notes: null }),
    character(10011, 'Athena', 'Fire', 'Standard', true, 100, 9, { role_tags: 'sustain,dispel' }),
    character(10012, 'Satyr', 'Fire', 'Standard', true, 100, 7, { role_tags: 'healing,debuff' })
  ];
  const craftedOwned = crafted.filter((row) => row.is_owned).length;
  const fillerOwned = CHARACTER_OWNED - craftedOwned;
  const filler = Array.from({ length: CHARACTER_TOTAL - crafted.length }, (_, offset) => {
    const id = 10013 + offset;
    const owned = offset < fillerOwned;
    const ordinal = String(offset + 1).padStart(4, '0');
    const element = ELEMENTS[offset % ELEMENTS.length];
    const version = VERSIONS[Math.floor(offset / ELEMENTS.length) % VERSIONS.length];
    const level = owned ? 80 + (offset % 3) * 10 : 0;
    const awakeningLevel = owned ? 5 + (offset % 5) : 0;
    return character(id, `Synthetic Registry Character ${ordinal}`, element, version, owned, level, awakeningLevel, {
      awakening_type: owned ? ['Balanced', 'Attack', 'Defense'][offset % 3] : null,
      is_favorite: owned && offset % 17 === 0
    });
  });
  return [...crafted, ...filler];
}

function weaponCopy(index: number) {
  return {
    stars: 3 + (index % 3),
    quantity: 1 + Number(index % 11 === 0),
    awakening_type: index % 4 === 0 ? 'Defense' : 'None',
    awakening_level: index % 4 === 0 ? 3 + (index % 7) : 0,
    transcendence_level: index % 9 === 0 ? 1 + (index % 5) : 0,
    notes: index % 10 === 0 ? null : '',
    plus_marks: index % 5 === 0 ? 99 : 0,
    ax_skills: index % 8 === 0 ? 'Synthetic HP 8%' : '',
    skill_level: index % 9 === 0 ? 20 : 15,
    is_favorite: index % 13 === 0
  };
}

export function createSyntheticWeapons() {
  return Array.from({ length: 72 }, (_, index) => {
    const owned = index < 48;
    const copies = owned ? [weaponCopy(index)] : [];
    return {
      id: 20001 + index,
      name: `Synthetic ${ELEMENTS[index % ELEMENTS.length]} Weapon ${String(index + 1).padStart(3, '0')}`,
      element: ELEMENTS[index % ELEMENTS.length],
      type: ['Sabre', 'Dagger', 'Spear', 'Axe', 'Staff', 'Katana'][index % 6],
      series: ['Magna', 'Normal', 'Grand', 'Event'][index % 4],
      is_highlander_eligible: true,
      is_owned: owned,
      total_copies: copies.reduce((sum, copy) => sum + copy.quantity, 0),
      copies
    };
  });
}

function summonCopy(index: number) {
  return {
    stars: 3 + (index % 3), quantity: 1,
    transcendence_level: index % 8 === 0 ? 1 + (index % 5) : 0,
    notes: index % 9 === 0 ? null : '', plus_marks: index % 7 === 0 ? 99 : 0,
    sub_aura_relevance: index % 3 === 0, is_favorite: index % 11 === 0
  };
}

export function createSyntheticSummons() {
  return Array.from({ length: 36 }, (_, index) => {
    const owned = index < 24;
    const copies = owned ? [summonCopy(index)] : [];
    return {
      id: 30001 + index,
      name: `Synthetic ${ELEMENTS[index % ELEMENTS.length]} Summon ${String(index + 1).padStart(3, '0')}`,
      element: ELEMENTS[index % ELEMENTS.length],
      series: ['Magna', 'Primal', 'Providence', 'Event'][index % 4],
      is_owned: owned,
      total_copies: copies.length,
      copies
    };
  });
}

function weaponRegistryShape(weapon: any) {
  const { is_owned, total_copies, copies, ...registry } = weapon;
  return registry;
}

function summonRegistryShape(summon: any) {
  const { is_owned, total_copies, copies, ...registry } = summon;
  return registry;
}

function gridWeaponSlot(weapon: any, slotIndex: number, overrides: Record<string, unknown> = {}) {
  return { slot_index: slotIndex, stars: weapon.copies[0].stars, transcendence_level: weapon.copies[0].transcendence_level, augmentation: null, weapon_copy_id: weapon.id - 20000, key_skill_2: null, key_skill_3: null, weapon: weaponRegistryShape(weapon), ...overrides };
}

function gridSummonSlot(summon: any, slotIndex: number) {
  return { slot_index: slotIndex, stars: summon.copies[0].stars, transcendence_level: summon.copies[0].transcendence_level, summon_copy_id: summon.id - 30000, summon: summonRegistryShape(summon) };
}

function createGrid(id: number, name: string, element: string, highlander: boolean, weapons: any[], summons: any[]) {
  const selectedWeapons = weapons.filter((weapon) => weapon.element === element && weapon.is_owned).slice(0, 8);
  const selectedSummons = summons.filter((summon) => summon.element === element && summon.is_owned).slice(0, 4);
  return {
    id, name, element, category: highlander ? 'Highlander' : 'Full Auto', created_at: FIXED_TIME, updated_at: FIXED_TIME,
    highlander: { enabled: highlander, ready: highlander, reason: highlander ? 'Synthetic valid unique basic and extra slots' : null },
    weapons: {
      mainhand: [gridWeaponSlot(selectedWeapons[0], 0)],
      basic: selectedWeapons.slice(0, 6).map((weapon, slotIndex) => gridWeaponSlot(weapon, slotIndex)),
      extra: selectedWeapons.slice(6, 8).map((weapon, slotIndex) => gridWeaponSlot(weapon, slotIndex, slotIndex === 0 ? { key_skill_2: 'Synthetic Key' } : {}))
    },
    summons: {
      main: [gridSummonSlot(selectedSummons[0], 0)],
      friend: [gridSummonSlot(selectedSummons[1], 0)],
      sub: selectedSummons.slice(2, 4).map((summon, slotIndex) => gridSummonSlot(summon, slotIndex)),
      sub_aura: []
    },
    checklist: []
  };
}

function emptyElements(): Record<(typeof ELEMENTS)[number], any[]> {
  return { Fire: [], Water: [], Earth: [], Wind: [], Light: [], Dark: [] };
}

function teamCharacter(character: any, slotIndex: number) {
  return { slot_index: slotIndex, position: slotIndex < 3 ? 'frontline' : 'backline', character_id: character.id, character_name: character.name, element: character.element, is_essential: slotIndex < 2, slot_role: 'Standard' };
}

export function createProductionScaleAccountFixture(): AccountExport {
  const characters = createSyntheticCharacterRegistry();
  const weapons = createSyntheticWeapons();
  const summons = createSyntheticSummons();
  const grids = emptyElements();
  grids.Fire.push(createGrid(40001, 'Synthetic Fire Full Auto', 'Fire', false, weapons, summons));
  grids.Water.push(createGrid(40002, 'Synthetic Water Full Auto', 'Water', false, weapons, summons));
  grids.Earth.push(createGrid(40003, 'Synthetic Earth Highlander', 'Earth', true, weapons, summons));
  grids.Dark.push(createGrid(40004, 'Synthetic Dark Full Auto', 'Dark', false, weapons, summons));

  const byCharacterId = new Map(characters.map((row) => [row.id, row]));
  const teams = emptyElements();
  const teamDefinitions = [
    { id: 50001, element: 'Fire', name: 'Synthetic Fire FA Existing Build', gridId: 40001, characterIds: [10002, 10011, 10012, 10013, 10014] },
    { id: 50002, element: 'Water', name: 'Synthetic Water FA', gridId: 40002, characterIds: [10006, 10015, 10016, 10017, 10018] },
    { id: 50003, element: 'Earth', name: 'Synthetic Earth Highlander', gridId: 40003, characterIds: [10019, 10020, 10021, 10022, 10023] },
    { id: 50004, element: 'Dark', name: 'Synthetic Dark FA', gridId: 40004, characterIds: [10004, 10024, 10025, 10026, 10027] }
  ] as const;
  for (const definition of teamDefinitions) {
    teams[definition.element].push({
      id: definition.id, element: definition.element, name: definition.name, type: 'FA', is_complete: true, missing_setup: [], linked_grid_id: definition.gridId,
      mc: { class: 'Paladin', skills: ['Miserable Mist', 'Substitute', 'Synthetic Utility Skill'], notes: '', mainhand_note: 'Use configured mainhand' },
      characters: definition.characterIds.map((id, slotIndex) => teamCharacter(byCharacterId.get(id), slotIndex))
    });
  }

  return {
    meta: { schema_version: '2.2.0', export_type: 'full', generated_at: FIXED_TIME, notes: 'Deterministic sanitized production-scale synthetic fixture', format: 'nested' },
    profile: { rank: 325, default_mc_class: 'Paladin', master_level: null, hard_mode_unlocked: true, notes: null, derived: { total_owned_characters: CHARACTER_OWNED, total_owned_weapons: 48, total_owned_summons: 24, grids_configured: 4, grids_empty: 0, teams_complete: 4, teams_incomplete: 0 } },
    unite_and_fight: { tier: 'Synthetic Tier' },
    eternals: [
      { name: 'Synthetic Eternal Alpha', obtained: true, uncap_stage: 5, revenant_weapon: true, revenant_weapon_flb: true, domain_weapon: true, domain_weapon_flb: true, transcendence_stage: 2 },
      { name: 'Synthetic Eternal Beta', obtained: false, uncap_stage: 0, revenant_weapon: false, revenant_weapon_flb: false, domain_weapon: false, domain_weapon_flb: false, transcendence_stage: 0 }
    ],
    evokers: [
      { name: 'Synthetic Evoker Alpha', obtained: true, uncap_stage: 5, sephira_domain: true, nwf_weapon_stage: 4, domain_summon: true, providence_key_stage: 4 },
      { name: 'Synthetic Evoker Beta', obtained: false, uncap_stage: 0, sephira_domain: false, nwf_weapon_stage: 0, domain_summon: false, providence_key_stage: 0 }
    ],
    sandbox_zones: [], proud_quests: [],
    readiness_summary: { overall_status: 'ok', incomplete_teams_count: 0, empty_grids_count: 0, ai_export_checks: [] },
    summary: { highlander_ready: ['Earth'], highlander_ready_grids: [{ id: 40003, name: 'Synthetic Earth Highlander', element: 'Earth' }], payload_stats: { characters: characters.length, owned_characters: CHARACTER_OWNED, weapons_exported: weapons.length, total_weapons_registry: weapons.length, summons_exported: summons.length, total_summons_registry: summons.length, estimated_json_bytes: 0, prompt_optimized: false, format: 'nested', total_owned_weapons: 48, all_characters_level_zero: false, default_mc_class_configured: true, unowned_characters_excluded: false } },
    characters, weapons, summons, grids, teams,
    recurring_tasks: { generated_at: FIXED_TIME, daily: [], weekly: [], monthly: [], summary: { daily_completed: 0, daily_total: 0, weekly_completed: 0, weekly_total: 0, monthly_completed: 0, monthly_total: 0 } }
  };
}

export const productionScaleAccountFixture = createProductionScaleAccountFixture();
