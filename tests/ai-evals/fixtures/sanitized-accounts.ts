import type { AccountExport } from '../types';
import { productionScaleAccountFixture } from './production-scale-account';

type ElementCollections = Record<'Fire' | 'Water' | 'Earth' | 'Wind' | 'Light' | 'Dark', any[]>;
const emptyElements = (): ElementCollections => ({ Fire: [], Water: [], Earth: [], Wind: [], Light: [], Dark: [] });

const character = (id: number, name: string, element: string, version: string, owned: boolean, level: number, awakeningLevel: number, overrides: Record<string, unknown> = {}) => ({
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
});

const characters = [
  character(101, 'Narmaya', 'Dark', 'Standard', true, 100, 0, { ring_earring_notes: null, is_favorite: true }),
  character(102, 'Narmaya (Grand)', 'Earth', 'Grand', false, 0, 0),
  character(103, 'Narmaya (Summer)', 'Water', 'Summer', true, 80, 9, { notes: 'Defensive awakening' }),
  character(104, 'Percival', 'Fire', 'Standard', true, 100, 7),
  character(105, 'Percival (Grand)', 'Fire', 'Grand', true, 100, 9, { notes: null, awakening_type: 'Attack', is_favorite: true }),
  character(106, 'Percival (Summer)', 'Fire', 'Summer', false, 0, 0),
  character(107, 'Athena', 'Fire', 'Standard', true, 100, 9, { role_tags: 'sustain,dispel', is_favorite: true }),
  character(108, 'Satyr', 'Fire', 'Standard', true, 100, 7, { role_tags: 'healing,debuff' }),
  character(109, 'Medusa (Summer)', 'Fire', 'Summer', true, 80, 6, { role_tags: 'utility' }),
  character(110, 'Lily', 'Water', 'Standard', true, 100, 9, { role_tags: 'healing' }),
  character(111, 'Vajra', 'Water', 'Zodiac', true, 100, 7, { awakening_type: 'Multiattack', role_tags: 'support' }),
  character(112, 'Caim', 'Earth', 'Evoker', true, 100, 9, { role_tags: 'backline', is_favorite: true }),
  character(113, 'Lich', 'Dark', 'Grand', true, 80, 9, { role_tags: 'sustain' }),
  character(114, 'Fediel', 'Dark', 'Grand', false, 0, 0)
];

const weaponCopy = (overrides: Record<string, unknown> = {}) => ({ stars: 4, quantity: 1, awakening_type: 'None', awakening_level: 0, transcendence_level: 0, notes: '', plus_marks: 0, ax_skills: '', skill_level: 15, is_favorite: false, ...overrides });
const weapon = (id: number, name: string, element: string, type: string, series: string, copies: Record<string, unknown>[]) => ({ id, name, element, type, series, is_highlander_eligible: true, is_owned: copies.length > 0, total_copies: copies.reduce((sum, copy) => sum + Number(copy.quantity ?? 1), 0), copies });
const weapons = [
  weapon(201, 'Synthetic Fire Sword', 'Fire', 'Sabre', 'Magna', [weaponCopy({ stars: 5, quantity: 2, plus_marks: 99, is_favorite: true })]),
  weapon(202, 'Synthetic Fire Staff', 'Fire', 'Staff', 'Normal', [weaponCopy({ awakening_type: 'Defense', awakening_level: 4, notes: null })]),
  weapon(203, 'Synthetic Water Dagger', 'Water', 'Dagger', 'Magna', [weaponCopy({ stars: 5, transcendence_level: 2, ax_skills: 'HP 8%', skill_level: 20 })]),
  weapon(204, 'Synthetic Earth Spear', 'Earth', 'Spear', 'Magna', [weaponCopy({ quantity: 2 })]),
  weapon(205, 'Synthetic Dark Axe', 'Dark', 'Axe', 'Normal', [weaponCopy({ awakening_type: 'Attack', awakening_level: 5 })]),
  weapon(206, 'Unowned Future Katana', 'Dark', 'Katana', 'Grand', [])
];

const summonCopy = (overrides: Record<string, unknown> = {}) => ({ stars: 4, quantity: 1, transcendence_level: 0, notes: '', plus_marks: 0, sub_aura_relevance: false, is_favorite: false, ...overrides });
const summon = (id: number, name: string, element: string, series: string, copies: Record<string, unknown>[]) => ({ id, name, element, series, is_owned: copies.length > 0, total_copies: copies.reduce((sum, copy) => sum + Number(copy.quantity ?? 1), 0), copies });
const summons = [
  summon(301, 'Synthetic Fire Dragon', 'Fire', 'Magna', [summonCopy({ stars: 5, is_favorite: true })]),
  summon(302, 'Synthetic Utility Bell', 'Any', 'Event', [summonCopy({ notes: null, sub_aura_relevance: true })]),
  summon(303, 'Synthetic Water Spirit', 'Water', 'Magna', [summonCopy({ stars: 5, transcendence_level: 1 })]),
  summon(304, 'Unowned Providence Summon', 'Dark', 'Providence', [])
];

const gridWeaponSlot = (slotIndex: number, weaponId: number, name: string, element: string, type: string, overrides: Record<string, unknown> = {}) => ({
  slot_index: slotIndex, stars: 4, transcendence_level: 0, augmentation: null, weapon_copy_id: weaponId - 200, key_skill_2: null, key_skill_3: null,
  weapon: { id: weaponId, name, element, type, series: weaponId === 202 ? 'Normal' : 'Magna', is_highlander_eligible: true },
  ...overrides
});

const fireGrid = {
  id: 401, name: 'Fire Full Auto', element: 'Fire', category: 'Full Auto', created_at: 1700000000000, updated_at: 1700000000000,
  highlander: { enabled: false, ready: false, reason: null },
  weapons: {
    mainhand: [gridWeaponSlot(0, 201, 'Synthetic Fire Sword', 'Fire', 'Sabre', { stars: 5 })],
    basic: [gridWeaponSlot(0, 201, 'Synthetic Fire Sword', 'Fire', 'Sabre', { stars: 5 }), gridWeaponSlot(3, 202, 'Synthetic Fire Staff', 'Fire', 'Staff', { augmentation: 'Stamina' })],
    extra: [gridWeaponSlot(1, 201, 'Synthetic Fire Sword', 'Fire', 'Sabre', { stars: 5, key_skill_2: 'Synthetic Key' })]
  },
  summons: {
    main: [{ slot_index: 0, stars: 5, transcendence_level: 0, summon_copy_id: 1, summon: { id: 301, name: 'Synthetic Fire Dragon', element: 'Fire', series: 'Magna' } }],
    friend: [],
    sub: [{ slot_index: 2, stars: 4, transcendence_level: 0, summon_copy_id: 2, summon: { id: 302, name: 'Synthetic Utility Bell', element: 'Any', series: 'Event' } }],
    sub_aura: []
  },
  checklist: []
};

const earthGrid = {
  id: 402, name: 'Earth Incomplete Highlander', element: 'Earth', category: 'General', created_at: 1700000000000, updated_at: 1700000000000,
  highlander: { enabled: true, ready: false, reason: 'Duplicate basic and extra weapon identity' },
  weapons: {
    mainhand: [gridWeaponSlot(0, 204, 'Synthetic Earth Spear', 'Earth', 'Spear')],
    basic: [gridWeaponSlot(2, 204, 'Synthetic Earth Spear', 'Earth', 'Spear')],
    extra: [gridWeaponSlot(0, 204, 'Synthetic Earth Spear', 'Earth', 'Spear')]
  },
  summons: { main: [], friend: [], sub: [], sub_aura: [] },
  checklist: [{ key: 'mainSummon', label: 'Main summon assigned', ready: false }]
};

const grids = emptyElements();
grids.Fire.push(fireGrid);
grids.Earth.push(earthGrid);

const teams = emptyElements();
teams.Fire.push({
  id: 501, element: 'Fire', name: 'Saved Fire FA', type: 'FA', is_complete: true, missing_setup: [], linked_grid_id: 401,
  mc: { class: 'Paladin', skills: ['Miserable Mist', 'Substitute'], notes: '', mainhand_note: 'Use configured mainhand' },
  characters: [
    { slot_index: 0, position: 'frontline', character_id: 107, character_name: 'Athena', element: 'Fire', is_essential: true, slot_role: 'Standard' },
    { slot_index: 1, position: 'frontline', character_id: 108, character_name: 'Satyr', element: 'Fire', is_essential: true, slot_role: 'Standard' },
    { slot_index: 2, position: 'frontline', character_id: 105, character_name: 'Percival (Grand)', element: 'Fire', is_essential: false, slot_role: 'Standard' }
  ]
});
teams.Earth.push({
  id: 502, element: 'Earth', name: 'Saved Earth Draft', type: 'FA', is_complete: false, missing_setup: ['Missing MC Skills'], linked_grid_id: 402,
  mc: { class: 'Relic Buster', skills: [], notes: null, mainhand_note: '' },
  characters: [{ slot_index: 4, position: 'backline', character_id: 112, character_name: 'Caim', element: 'Earth', is_essential: true, slot_role: 'Standard' }]
});

export const balancedAccountFixture: AccountExport = {
  meta: { schema_version: '2.2.0', export_type: 'full', generated_at: 1700000000000, notes: 'Sanitized synthetic evaluation fixture', format: 'nested' },
  profile: { rank: 250, default_mc_class: 'Paladin', master_level: 30, hard_mode_unlocked: true, notes: '', derived: { total_owned_characters: 11, total_owned_weapons: 5, total_owned_summons: 3, grids_configured: 2, grids_empty: 0, teams_complete: 1, teams_incomplete: 1 } },
  unite_and_fight: { tier: null },
  eternals: [{ name: 'Siete', obtained: true, uncap_stage: 5, revenant_weapon: true, revenant_weapon_flb: true, domain_weapon: true, domain_weapon_flb: true, transcendence_stage: 1 }],
  evokers: [{ name: 'Caim', obtained: true, uncap_stage: 5, sephira_domain: true, nwf_weapon_stage: 4, domain_summon: true, providence_key_stage: 4 }],
  sandbox_zones: [], proud_quests: [], readiness_summary: { overall_status: 'warning', incomplete_teams_count: 1, empty_grids_count: 0, ai_export_checks: [] },
  summary: { highlander_ready: [], highlander_ready_grids: [], payload_stats: { characters: characters.length, owned_characters: characters.filter((row) => row.is_owned).length, weapons_exported: weapons.length, total_weapons_registry: weapons.length, summons_exported: summons.length, total_summons_registry: summons.length, estimated_json_bytes: 0, prompt_optimized: false, format: 'nested', total_owned_weapons: weapons.filter((row) => row.is_owned).length, all_characters_level_zero: false, default_mc_class_configured: true, unowned_characters_excluded: false } },
  characters, weapons, summons, grids, teams,
  recurring_tasks: { generated_at: 1700000000000, daily: [], weekly: [], monthly: [], summary: { daily_completed: 0, daily_total: 0, weekly_completed: 0, weekly_total: 0, monthly_completed: 0, monthly_total: 0 } }
};

const edgeTeams = structuredClone(teams);
edgeTeams.Fire = [];
const edgeGrids = structuredClone(grids);
edgeGrids.Water.push({ id: 403, name: 'Empty Water Draft', element: 'Water', category: '', created_at: 1700000000000, updated_at: 1700000000000, highlander: { enabled: false, ready: false, reason: null }, weapons: { mainhand: [], basic: [], extra: [] }, summons: { main: [], friend: [], sub: [], sub_aura: [] }, checklist: [] });

export const edgeAccountFixture: AccountExport = {
  ...structuredClone(balancedAccountFixture),
  meta: { ...balancedAccountFixture.meta, notes: 'Sanitized synthetic edge-case evaluation fixture' },
  profile: { ...balancedAccountFixture.profile, rank: null, master_level: null, notes: null },
  teams: edgeTeams,
  grids: edgeGrids
};

export const evaluationFixtures: Record<string, AccountExport> = {
  'balanced-account': balancedAccountFixture,
  'edge-account': edgeAccountFixture,
  'production-scale-account': productionScaleAccountFixture
};
