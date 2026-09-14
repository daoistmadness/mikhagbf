import type { AccountExport } from '../types';

export const FIELD_SEMANTICS_VERSION = 'field-semantics-v1' as const;

export type MissingMeaning = 'unknown' | 'untracked' | 'default' | 'not-applicable' | 'invalid' | 'same-as-explicit-value';
export type NullMeaning = 'unknown' | 'untracked' | 'not-applicable' | 'explicit-none' | 'invalid';
export type OmissionClass = 'never' | 'safe-if-default' | 'safe-if-empty' | 'safe-if-null' | 'safe-if-reconstructable';
export type SemanticRisk = 'low' | 'medium' | 'high';

export interface FieldSemantics {
  path: string;
  valueTypes: string[];
  missingMeaning: MissingMeaning;
  nullMeaning?: NullMeaning;
  zeroMeaning?: 'explicit-zero' | 'default' | 'untracked' | 'not-applicable';
  falseMeaning?: 'explicit-false' | 'default' | 'untracked';
  emptyStringMeaning?: 'explicit-empty' | 'untracked' | 'default' | 'not-applicable';
  emptyArrayMeaning?: 'explicit-empty' | 'untracked' | 'not-applicable';
  emptyObjectMeaning?: 'explicit-empty' | 'untracked' | 'not-applicable';
  omissionSafe: boolean;
  omissionClass: OmissionClass;
  omissionEquivalentTo?: string;
  risk: SemanticRisk;
  evidence: string;
}

export interface FieldInventoryEntry {
  path: string;
  valueTypes: string[];
  occurrences: number;
}

export interface FieldSemanticsContract {
  version: typeof FIELD_SEMANTICS_VERSION;
  defaultRule: 'preserve-unless-explicitly-allowlisted';
  sparseExportRule: string;
  fields: FieldSemantics[];
}

type Rule = Omit<FieldSemantics, 'path' | 'valueTypes'> & { matches: (path: string) => boolean };

const SAFE_EMPTY_STRING_PATHS = new Set([
  'characters[].notes',
  'characters[].emp_notes',
  'characters[].ring_earring_notes',
  'characters[].role_tags',
  'weapons[].copies[].notes',
  'weapons[].copies[].ax_skills',
  'summons[].copies[].notes'
]);

const SAFE_FALSE_PATHS = new Set([
  'characters[].is_favorite',
  'weapons[].copies[].is_favorite',
  'summons[].copies[].is_favorite'
]);

const FIELD_SEMANTICS_V1_SAFE_PATHS = [...SAFE_EMPTY_STRING_PATHS, ...SAFE_FALSE_PATHS].sort();
export const FIELD_SEMANTICS_V1_SAFE_PREDICATE_COUNT = 10 as const;

function isIdentityPath(path: string) {
  return /(^|\.)(id|name|element|version|type|series|schema_version|export_type|format|slot_index|character_id|character_name)$/.test(path);
}

function isProgressionPath(path: string) {
  return /(level|stars|uncap|transcendence|awakening|skill_level|plus_marks|weapon_stage|key_stage|master_level|domain_weapon|revenant_weapon|sephira_domain|domain_summon)/.test(path);
}

function isOwnershipOrCountPath(path: string) {
  return /(is_owned|obtained|quantity|total_copies|total_owned|_count|characters$|weapons_exported|summons_exported)/.test(path);
}

function isReferenceOrSlotPath(path: string) {
  return /(slot_index|_id$|linked_grid_id|weapon_copy_id|summon_copy_id|\.mainhand|\.basic|\.extra|\.frontline|\.backline)/.test(path);
}

const RULES: Rule[] = [
  {
    matches: (path) => SAFE_EMPTY_STRING_PATHS.has(path),
    missingMeaning: 'same-as-explicit-value', nullMeaning: 'untracked', emptyStringMeaning: 'default', omissionSafe: true, omissionClass: 'safe-if-empty', omissionEquivalentTo: '""', risk: 'low',
    evidence: 'The database/UI default is an empty string and current AI consumers treat absence of user-authored text as no supplied note; equivalence is field-specific.'
  },
  {
    matches: (path) => SAFE_FALSE_PATHS.has(path),
    missingMeaning: 'same-as-explicit-value', falseMeaning: 'default', omissionSafe: true, omissionClass: 'safe-if-default', omissionEquivalentTo: 'false', risk: 'low',
    evidence: 'The database/UI default is false and absence under this contract reconstructs false only for this favorite flag.'
  },
  {
    matches: isIdentityPath,
    missingMeaning: 'invalid', omissionSafe: false, omissionClass: 'never', risk: 'high',
    evidence: 'Identity, variant, element, schema, and canonical slot fields are required by the current export/reference contract.'
  },
  {
    matches: isOwnershipOrCountPath,
    missingMeaning: 'unknown', zeroMeaning: 'explicit-zero', falseMeaning: 'explicit-false', omissionSafe: false, omissionClass: 'never', risk: 'high',
    evidence: 'Ownership, obtained state, quantities, and counts are authoritative explicit facts; absence does not establish zero or false.'
  },
  {
    matches: isProgressionPath,
    missingMeaning: 'unknown', nullMeaning: 'untracked', zeroMeaning: 'explicit-zero', falseMeaning: 'explicit-false', emptyStringMeaning: 'not-applicable', omissionSafe: false, omissionClass: 'never', risk: 'high',
    evidence: 'Current grounding rules distinguish explicit zero/false, null or untracked, and missing progression.'
  },
  {
    matches: isReferenceOrSlotPath,
    missingMeaning: 'unknown', nullMeaning: 'explicit-none', zeroMeaning: 'explicit-zero', omissionSafe: false, omissionClass: 'never', risk: 'high',
    evidence: 'References and canonical positional identity must remain explicit; null is an intentional unlinked/none state where supported.'
  },
  {
    matches: (path) => /(^|\.)(is_highlander_eligible|is_complete|is_essential|hard_mode_unlocked|unlocked|boss_cleared|host_materials_farmed|cleared|ready|enabled|prompt_optimized|all_characters_level_zero|default_mc_class_configured|unowned_characters_excluded|sub_aura_relevance|is_enabled|isDefault|is_completed|skipped)$/.test(path),
    missingMeaning: 'unknown', falseMeaning: 'explicit-false', omissionSafe: false, omissionClass: 'never', risk: 'high',
    evidence: 'This boolean is an explicit configuration/readiness fact; false does not follow from absence.'
  },
  {
    matches: (path) => /(notes|role_tags|skills|reason|tier|augmentation|key_skill)/.test(path),
    missingMeaning: 'unknown', nullMeaning: 'explicit-none', emptyStringMeaning: 'explicit-empty', emptyArrayMeaning: 'explicit-empty', omissionSafe: false, omissionClass: 'never', risk: 'medium',
    evidence: 'No omission equivalence is proven for this text/configuration field; preserve the current explicit state.'
  },
  {
    matches: () => true,
    missingMeaning: 'unknown', nullMeaning: 'explicit-none', zeroMeaning: 'explicit-zero', falseMeaning: 'explicit-false', emptyStringMeaning: 'explicit-empty', emptyArrayMeaning: 'explicit-empty', omissionSafe: false, omissionClass: 'never', risk: 'medium',
    evidence: 'Conservative fallback: no field-specific omission equivalence has been demonstrated, so preserve the field.'
  }
];

function valueType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function visit(value: unknown, path: string, inventory: Map<string, { types: Set<string>; occurrences: number }>) {
  if (path) {
    const entry = inventory.get(path) ?? { types: new Set<string>(), occurrences: 0 };
    entry.types.add(valueType(value));
    entry.occurrences++;
    inventory.set(path, entry);
  }
  if (Array.isArray(value)) {
    for (const item of value) visit(item, `${path}[]`, inventory);
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (path === 'grids' || path === 'teams') {
    for (const rows of Object.values(value)) if (Array.isArray(rows)) for (const row of rows) visit(row, `${path}[]`, inventory);
    return;
  }
  for (const [key, child] of Object.entries(value)) visit(child, path ? `${path}.${key}` : key, inventory);
}

export function discoverExportFieldInventory(accounts: AccountExport[]): FieldInventoryEntry[] {
  const inventory = new Map<string, { types: Set<string>; occurrences: number }>();
  for (const account of accounts) visit(account, '', inventory);
  return [...inventory.entries()].map(([path, entry]) => ({ path, valueTypes: [...entry.types].sort(), occurrences: entry.occurrences })).sort((a, b) => a.path.localeCompare(b.path));
}

export function semanticsForField(entry: Pick<FieldInventoryEntry, 'path' | 'valueTypes'>): FieldSemantics {
  const knownCollectionPath = /^(characters|weapons|summons|eternals|evokers|sandbox_zones|proud_quests)$/.test(entry.path)
    || /\.(copies|checklist|missing_setup|skills|characters|mainhand|basic|extra|main|friend|sub|sub_aura|ai_export_checks|highlander_ready|highlander_ready_grids|daily|weekly|monthly)$/.test(entry.path);
  if (entry.valueTypes.includes('array') || knownCollectionPath) {
    return {
      path: entry.path,
      valueTypes: [...entry.valueTypes],
      missingMeaning: 'unknown',
      emptyArrayMeaning: 'explicit-empty',
      omissionSafe: false,
      omissionClass: 'never',
      risk: /(?:characters|slots|mainhand|basic|extra|summons\.(?:main|friend|sub|sub_aura))$/.test(entry.path) ? 'high' : 'medium',
      evidence: 'The current serializer uses an empty array to state that a collection or positional configuration has no entries; missing is not equivalent.'
    };
  }
  const rule = RULES.find((candidate) => candidate.matches(entry.path))!;
  const { matches: _, ...semantics } = rule;
  return {
    path: entry.path,
    valueTypes: [...entry.valueTypes],
    ...semantics,
    ...(entry.valueTypes.includes('object') ? { emptyObjectMeaning: 'explicit-empty' as const } : {})
  };
}

export function buildFieldSemanticsContract(accounts: AccountExport[]): FieldSemanticsContract {
  return {
    version: FIELD_SEMANTICS_VERSION,
    defaultRule: 'preserve-unless-explicitly-allowlisted',
    sparseExportRule: 'A missing field means its explicit default only for the exact path and value predicate allowlisted by field-semantics-v1. For every other field, missing remains unknown, untracked, invalid, or otherwise distinct and must be preserved.',
    fields: discoverExportFieldInventory(accounts).map(semanticsForField)
  };
}

export function buildFieldSemanticsV1OmissionContract(): FieldSemanticsContract {
  const fields = FIELD_SEMANTICS_V1_SAFE_PATHS.map((path) => semanticsForField({ path, valueTypes: [] }));
  if (fields.length !== FIELD_SEMANTICS_V1_SAFE_PREDICATE_COUNT || fields.some((field) => !field.omissionSafe)) {
    throw new Error(`${FIELD_SEMANTICS_VERSION} safe omission allowlist drifted; explicit version review required.`);
  }
  return {
    version: FIELD_SEMANTICS_VERSION,
    defaultRule: 'preserve-unless-explicitly-allowlisted',
    sparseExportRule: 'A missing field means its explicit default only for the exact path and value predicate allowlisted by field-semantics-v1. For every other field, missing remains unknown, untracked, invalid, or otherwise distinct and must be preserved.',
    fields
  };
}

export function getFieldSemantics(path: string): FieldSemantics {
  return semanticsForField({ path, valueTypes: [] });
}

export function assertOmissionAllowed(path: string, value: unknown): void {
  const semantics = getFieldSemantics(path);
  const allowed = semantics.omissionClass === 'safe-if-empty' && value === ''
    || semantics.omissionClass === 'safe-if-default' && value === false;
  if (!semantics.omissionSafe || !allowed) throw new Error(`field-semantics-v1 forbids omitting ${path} with value ${JSON.stringify(value)}`);
}

export function normalizeRecordAccordingToSemantics(record: Record<string, unknown>, recordPath: string): Record<string, unknown> {
  const result = { ...record };
  for (const path of [...SAFE_EMPTY_STRING_PATHS, ...SAFE_FALSE_PATHS]) {
    const prefix = `${recordPath}.`;
    if (!path.startsWith(prefix)) continue;
    const field = path.slice(prefix.length);
    if (field.includes('.')) continue;
    if (!Object.hasOwn(result, field)) result[field] = SAFE_FALSE_PATHS.has(path) ? false : '';
  }
  return result;
}

export interface FieldFrequency {
  path: string;
  value: 'empty-string' | 'false' | 'zero' | 'null' | 'empty-array' | 'empty-object' | 'nondefault';
  occurrences: number;
  memberBytes: number;
  omissionSafe: boolean;
  semantics: string;
}

function stateOf(value: unknown): FieldFrequency['value'] {
  if (value === '') return 'empty-string';
  if (value === false) return 'false';
  if (value === 0) return 'zero';
  if (value === null) return 'null';
  if (Array.isArray(value) && value.length === 0) return 'empty-array';
  if (value && typeof value === 'object' && Object.keys(value).length === 0) return 'empty-object';
  return 'nondefault';
}

function collectLeafFrequencies(value: unknown, path: string, rows: Map<string, FieldFrequency>) {
  if (Array.isArray(value)) {
    if (value.length === 0) addFrequency(path, value, rows);
    else for (const item of value) collectLeafFrequencies(item, `${path}[]`, rows);
    return;
  }
  if (value && typeof value === 'object') {
    if (Object.keys(value).length === 0) {
      addFrequency(path, value, rows);
      return;
    }
    if (path === 'grids' || path === 'teams') {
      for (const nested of Object.values(value)) if (Array.isArray(nested)) for (const item of nested) collectLeafFrequencies(item, `${path}[]`, rows);
      return;
    }
    for (const [key, child] of Object.entries(value)) collectLeafFrequencies(child, path ? `${path}.${key}` : key, rows);
    return;
  }
  addFrequency(path, value, rows);
}

function addFrequency(path: string, value: unknown, rows: Map<string, FieldFrequency>) {
  const state = stateOf(value);
  const key = `${path}\u0000${state}`;
  const semantics = getFieldSemantics(path);
  const fieldName = path.split('.').at(-1)?.replace(/\[\]$/, '') ?? path;
  const memberBytes = Buffer.byteLength(`${JSON.stringify(fieldName)}:${JSON.stringify(value)}`, 'utf8');
  const existing = rows.get(key) ?? { path, value: state, occurrences: 0, memberBytes: 0, omissionSafe: semantics.omissionSafe && ((state === 'empty-string' && semantics.omissionClass === 'safe-if-empty') || (state === 'false' && semantics.omissionClass === 'safe-if-default')), semantics: semantics.evidence };
  existing.occurrences++;
  existing.memberBytes += memberBytes;
  rows.set(key, existing);
}

export function analyzeFieldFrequencies(account: AccountExport): FieldFrequency[] {
  const rows = new Map<string, FieldFrequency>();
  collectLeafFrequencies(account, '', rows);
  return [...rows.values()].sort((a, b) => b.memberBytes - a.memberBytes || a.path.localeCompare(b.path) || a.value.localeCompare(b.value));
}

export interface AuthorityConflict {
  domain: 'eternal' | 'evoker';
  name: string;
  characterId: number;
  registryOwned: boolean;
  progressionObtained: boolean;
  resolution: string;
}

export const AUTHORITY_CONTRACT = {
  characterRegistry: 'Exact playable variant identity and roster is_owned state.',
  eternals: 'Eternal-specific obtained and progression tracking only.',
  evokers: 'Evoker-specific obtained and progression tracking only.',
  reconciliation: 'Do not merge by fuzzy name or choose a global winner; preserve and surface a disagreement between independently authoritative domains.'
} as const;

export function detectAuthorityConflicts(account: AccountExport): AuthorityConflict[] {
  const characters = new Map((account.characters ?? []).map((row: any) => [row.name, row]));
  const conflicts: AuthorityConflict[] = [];
  for (const [domain, rows] of [['eternal', account.eternals ?? []], ['evoker', account.evokers ?? []]] as const) {
    for (const row of rows) {
      const character: any = characters.get(row.name);
      if (!character || typeof character.is_owned !== 'boolean' || typeof row.obtained !== 'boolean' || character.is_owned === row.obtained) continue;
      conflicts.push({ domain, name: row.name, characterId: character.id, registryOwned: character.is_owned, progressionObtained: row.obtained, resolution: AUTHORITY_CONTRACT.reconciliation });
    }
  }
  return conflicts;
}
