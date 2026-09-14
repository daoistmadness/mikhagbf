import { describe, expect, test } from 'bun:test';
import { buildFieldSemanticsAudit, createAuthorityConflictFixture, PHASE_4A_METADATA, PRE_PHASE_4_PROMPT_BYTES } from './ai-evals/field-semantics/audit';
import {
  assertOmissionAllowed,
  buildFieldSemanticsContract,
  detectAuthorityConflicts,
  discoverExportFieldInventory,
  FIELD_SEMANTICS_VERSION,
  getFieldSemantics,
  normalizeRecordAccordingToSemantics,
  semanticsForField
} from './ai-evals/field-semantics/contract';
import { evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';

const accounts = () => Object.values(evaluationFixtures);

describe('Phase 4A field inventory and contract coverage', () => {
  test('discovers a deterministic normalized inventory from real sanitized exports', () => {
    const first = discoverExportFieldInventory(accounts());
    const second = discoverExportFieldInventory(accounts());
    expect(first).toEqual(second);
    expect(first).toHaveLength(262);
    expect(first.some((row) => row.path === 'characters[].level')).toBe(true);
    expect(first.some((row) => row.path === 'grids[].weapons.mainhand[].slot_index')).toBe(true);
    expect(first.some((row) => row.path.startsWith('grids.Fire'))).toBe(false);
  });

  test('classifies every discovered path under a versioned preserve-by-default contract', () => {
    const contract = buildFieldSemanticsContract(accounts());
    expect(contract.version).toBe(FIELD_SEMANTICS_VERSION);
    expect(contract.defaultRule).toBe('preserve-unless-explicitly-allowlisted');
    expect(contract.fields).toHaveLength(262);
    expect(new Set(contract.fields.map((row) => row.path)).size).toBe(contract.fields.length);
    expect(PHASE_4A_METADATA).toMatchObject({ sparseSerialization: false, fieldPruning: false, promptChanged: false, productionDefault: false });
  });

  test('audits Phase 3 derived-summary metadata separately from raw fields', () => {
    const audit = buildFieldSemanticsAudit();
    expect(audit.inventory.some((row) => row.path === 'derived_summary.version')).toBe(true);
    expect(audit.inventory.some((row) => row.path === 'derived_summary.source')).toBe(true);
    expect(audit.contract.fields.find((row) => row.path === 'derived_summary.version')?.omissionSafe).toBe(false);
  });

  test('covers optional production serializer branches with sanitized boundary data', () => {
    const paths = new Set(buildFieldSemanticsAudit().inventory.map((row) => row.path));
    for (const path of ['characters[].wiki_details', 'sandbox_zones[].boss_cleared', 'proud_quests[].cleared', 'readiness_summary.ai_export_checks[].ready', 'recurring_tasks.daily[].status.is_completed']) expect(paths.has(path)).toBe(true);
  });

  test('reports existing fixture values that do not match authoritative schema enums', () => {
    const mismatches = buildFieldSemanticsAudit().schemaFixtureMismatches;
    expect(mismatches.length).toBeGreaterThan(0);
    expect(mismatches).toContainEqual(expect.objectContaining({ path: 'characters[].version', value: 'Event' }));
    expect(mismatches).toContainEqual(expect.objectContaining({ path: 'characters[].awakening_type', value: '' }));
  });
});

describe('Phase 4A semantic boundaries', () => {
  test('keeps explicit zero distinct from missing for character progression', () => {
    const semantics = getFieldSemantics('characters[].level');
    expect(semantics).toMatchObject({ missingMeaning: 'unknown', zeroMeaning: 'explicit-zero', omissionSafe: false, omissionClass: 'never' });
    expect(() => assertOmissionAllowed('characters[].level', 0)).toThrow('forbids omitting');
  });

  test('keeps null distinct from missing for progression', () => {
    const semantics = getFieldSemantics('characters[].awakening_type');
    expect(semantics.nullMeaning).toBe('untracked');
    expect(semantics.missingMeaning).toBe('unknown');
    expect(semantics.omissionSafe).toBe(false);
    expect(() => assertOmissionAllowed('characters[].awakening_type', null)).toThrow('forbids omitting');
  });

  test('keeps authoritative false distinct from missing while narrowly allowing favorite defaults', () => {
    expect(getFieldSemantics('characters[].is_owned')).toMatchObject({ falseMeaning: 'explicit-false', omissionSafe: false });
    expect(() => assertOmissionAllowed('characters[].is_owned', false)).toThrow('forbids omitting');
    expect(getFieldSemantics('characters[].is_favorite')).toMatchObject({ falseMeaning: 'default', omissionSafe: true, omissionClass: 'safe-if-default' });
    expect(() => assertOmissionAllowed('characters[].is_favorite', false)).not.toThrow();
    expect(() => assertOmissionAllowed('characters[].is_favorite', true)).toThrow('forbids omitting');
  });

  test('keeps arbitrary empty strings distinct from missing and allowlists note paths only', () => {
    expect(getFieldSemantics('profile.default_mc_class')).toMatchObject({ emptyStringMeaning: 'explicit-empty', omissionSafe: false });
    expect(() => assertOmissionAllowed('profile.default_mc_class', '')).toThrow('forbids omitting');
    expect(getFieldSemantics('characters[].notes')).toMatchObject({ emptyStringMeaning: 'default', omissionSafe: true, omissionClass: 'safe-if-empty' });
    expect(() => assertOmissionAllowed('characters[].notes', '')).not.toThrow();
    expect(() => assertOmissionAllowed('characters[].notes', 'keep this')).toThrow('forbids omitting');
  });

  test('treats empty positional collections as explicit empty and protects present slot identity', () => {
    expect(getFieldSemantics('teams[].characters')).toMatchObject({ emptyArrayMeaning: 'explicit-empty', omissionSafe: false });
    expect(getFieldSemantics('grids[].weapons.basic')).toMatchObject({ omissionSafe: false });
    expect(getFieldSemantics('teams[].characters[].slot_index')).toMatchObject({ missingMeaning: 'invalid', omissionSafe: false, risk: 'high' });
    expect(() => assertOmissionAllowed('teams[].characters[].slot_index', 0)).toThrow('forbids omitting');
  });

  test('treats an empty object as explicit empty rather than a missing default', () => {
    expect(semanticsForField({ path: 'characters[].wiki_details', valueTypes: ['object'] })).toMatchObject({ emptyObjectMeaning: 'explicit-empty', omissionSafe: false });
  });

  test('protects ownership and copy-count semantics', () => {
    for (const path of ['characters[].is_owned', 'weapons[].total_copies', 'weapons[].copies[].quantity', 'summons[].total_copies']) {
      expect(getFieldSemantics(path).omissionSafe).toBe(false);
    }
    expect(getFieldSemantics('weapons[].copies[].quantity').zeroMeaning).toBe('explicit-zero');
  });

  test('protects Eternal obtained and progression semantics', () => {
    expect(getFieldSemantics('eternals[].obtained')).toMatchObject({ falseMeaning: 'explicit-false', omissionSafe: false, risk: 'high' });
    expect(getFieldSemantics('eternals[].transcendence_stage')).toMatchObject({ zeroMeaning: 'explicit-zero', omissionSafe: false, risk: 'high' });
  });

  test('protects Evoker obtained and progression semantics', () => {
    expect(getFieldSemantics('evokers[].obtained')).toMatchObject({ falseMeaning: 'explicit-false', omissionSafe: false, risk: 'high' });
    expect(getFieldSemantics('evokers[].nwf_weapon_stage')).toMatchObject({ zeroMeaning: 'explicit-zero', omissionSafe: false, risk: 'high' });
  });
});

describe('Phase 4A omission equivalence and measurement', () => {
  test('reconstructs only proven safe defaults for semantic equivalence', () => {
    const full = { id: 1, notes: '', emp_notes: '', ring_earring_notes: '', role_tags: '', is_favorite: false, level: 0 };
    const sparse = { id: 1, level: 0 };
    expect(normalizeRecordAccordingToSemantics(sparse, 'characters[]')).toEqual(full);
    expect(normalizeRecordAccordingToSemantics(full, 'characters[]')).toEqual(full);
  });

  test('does not reconstruct unsafe missing progression', () => {
    const sparse = normalizeRecordAccordingToSemantics({ id: 1 }, 'characters[]');
    expect(sparse).not.toHaveProperty('level');
    expect(() => assertOmissionAllowed('characters[].level', 0)).toThrow();
  });

  test('analyzes field frequencies deterministically at production scale', () => {
    const account = buildFieldSemanticsAudit();
    const first = account.stress.frequencies;
    const second = buildFieldSemanticsAudit().stress.frequencies;
    expect(first).toEqual(second);
    expect(first.find((row) => row.path === 'characters[].notes' && row.value === 'empty-string')).toMatchObject({ occurrences: 121, memberBytes: 1210, omissionSafe: true });
    expect(first.find((row) => row.path === 'characters[].is_favorite' && row.value === 'false')).toMatchObject({ occurrences: 114, memberBytes: 2166, omissionSafe: true });
    expect(first.find((row) => row.path === 'characters[].awakening_level' && row.value === 'zero')).toMatchObject({ occurrences: 1, omissionSafe: false });
  });

  test('reports complete coverage and theoretical opportunity without creating a sparse candidate', () => {
    const audit = buildFieldSemanticsAudit();
    expect(audit.coverage).toEqual({ discovered: 506, classified: 506, unclassified: 0, highRisk: 265, omissionSafe: 10, explicitlyUnsafe: 496, preserveUnknown: 197 });
    expect(audit.stress).toMatchObject({ rawAccountBytes: 81053, theoreticalSafeOccurrences: 650, theoreticalMemberBytes: 10353 });
    expect(audit.metadata.sparseSerialization).toBe(false);
  });
});

describe('Phase 4A authority and regression gates', () => {
  test('reproduces and resolves a sanitized cross-dataset authority conflict by domain', () => {
    const conflicts = detectAuthorityConflicts(createAuthorityConflictFixture());
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ domain: 'evoker', name: 'Caim', characterId: 112, registryOwned: false, progressionObtained: true });
    expect(conflicts[0].resolution).toContain('global winner');
  });

  test('does not report authority conflict when independent facts agree', () => {
    expect(detectAuthorityConflicts(evaluationFixtures['balanced-account'])).toEqual([]);
  });

  test('keeps baseline and Phase 1A/2/3 prompt bytes immutable', () => {
    const audit = buildFieldSemanticsAudit();
    expect(audit.previousPromptIntegrity.expected).toEqual(PRE_PHASE_4_PROMPT_BYTES);
    expect(audit.previousPromptIntegrity.actual).toEqual(PRE_PHASE_4_PROMPT_BYTES);
    expect(audit.previousPromptIntegrity.failures).toBe(0);
  });
});
