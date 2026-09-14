import { describe, expect, test } from 'bun:test';
import { isDeepStrictEqual } from 'node:util';
import { evaluationCases } from './ai-evals/cases/cases';
import { createAuthorityConflictFixture, PRE_PHASE_4_PROMPT_BYTES } from './ai-evals/field-semantics/audit';
import { buildFieldSemanticsV1OmissionContract, FIELD_SEMANTICS_V1_SAFE_PREDICATE_COUNT, FIELD_SEMANTICS_VERSION } from './ai-evals/field-semantics/contract';
import { evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';
import { buildEvaluationPrompt, estimateTokensApprox, serializeAccountExport, utf8Bytes } from './ai-evals/harness';
import { buildPhase1aCandidatePrompt } from './ai-evals/projections/phase-1a';
import { buildPhase2CandidatePrompt, validateGeneratedTaskContract } from './ai-evals/projections/phase-2';
import { buildPhase3Candidate, buildPhase3CandidatePrompt, serializeDerivedSummary } from './ai-evals/projections/phase-3';
import { applyFieldSemanticsOmissions, buildPhase4bCandidate, buildPhase4bCandidatePrompt, PHASE_4B_CANDIDATE_METADATA, rehydrateSparseAccordingToSemantics, SPARSE_SEMANTICS_TEXT, validatePhase4bCandidate } from './ai-evals/projections/phase-4b';
import type { EvalCase } from './ai-evals/types';

const caseById = (id: string) => evaluationCases.find((row) => row.id === id)! as EvalCase;

function boundaryValue() {
  return {
    characters: [
      { id: 1, notes: '', emp_notes: '', ring_earring_notes: '', role_tags: '', is_favorite: false, is_owned: false, level: 0, awakening_level: 0, awakening_type: '', nullable: null, empty_array: [], empty_object: {} },
      { id: 2, notes: 'keep', emp_notes: 'keep', ring_earring_notes: 'keep', role_tags: 'keep', is_favorite: true, is_owned: true, level: 100, awakening_level: 9 }
    ],
    weapons: [{ id: 10, total_copies: 0, copies: [{ notes: '', ax_skills: '', is_favorite: false, quantity: 0, awakening_level: 0 }] }],
    summons: [{ id: 20, total_copies: 0, copies: [{ notes: '', is_favorite: false, transcendence_level: 0 }] }],
    eternals: [{ name: 'Synthetic Eternal', obtained: false, uncap_stage: 0 }],
    evokers: [{ name: 'Synthetic Evoker', obtained: false, nwf_weapon_stage: 0 }],
    grids: { Fire: [{ id: 30, weapons: { mainhand: [], basic: [], extra: [] }, summons: { main: [], friend: [], sub: [], sub_aura: [] } }] },
    teams: { Fire: [{ id: 40, linked_grid_id: null, characters: [] }] }
  };
}

describe('Phase 4B exact allowlist and boundary behavior', () => {
  test('uses exactly the 10 field-semantics-v1 predicates', () => {
    const contract = buildFieldSemanticsV1OmissionContract();
    expect(contract.version).toBe(FIELD_SEMANTICS_VERSION);
    expect(FIELD_SEMANTICS_V1_SAFE_PREDICATE_COUNT).toBe(10);
    expect(contract.fields).toHaveLength(10);
    expect(contract.fields.map((field) => field.path)).toEqual([
      'characters[].emp_notes', 'characters[].is_favorite', 'characters[].notes', 'characters[].ring_earring_notes', 'characters[].role_tags',
      'summons[].copies[].is_favorite', 'summons[].copies[].notes',
      'weapons[].copies[].ax_skills', 'weapons[].copies[].is_favorite', 'weapons[].copies[].notes'
    ]);
    expect(contract.fields.every((field) => field.omissionSafe)).toBe(true);
  });

  test('applies all safe predicates while retaining safe non-default values', () => {
    const result = applyFieldSemanticsOmissions(boundaryValue());
    expect(result.omissions).toHaveLength(10);
    expect(new Set(result.omissions.map((row) => row.path))).toEqual(new Set(buildFieldSemanticsV1OmissionContract().fields.map((field) => field.path)));
    const sparse: any = result.value;
    for (const key of ['notes', 'emp_notes', 'ring_earring_notes', 'role_tags', 'is_favorite']) expect(sparse.characters[0]).not.toHaveProperty(key);
    expect(sparse.characters[1]).toMatchObject({ notes: 'keep', emp_notes: 'keep', ring_earring_notes: 'keep', role_tags: 'keep', is_favorite: true });
    expect(sparse.weapons[0].copies[0]).not.toHaveProperty('notes');
    expect(sparse.weapons[0].copies[0]).not.toHaveProperty('ax_skills');
    expect(sparse.summons[0].copies[0]).not.toHaveProperty('is_favorite');
  });

  test('preserves every forbidden false, zero, null, array, object, position, ownership, count, and progression value', () => {
    const sparse: any = applyFieldSemanticsOmissions(boundaryValue()).value;
    expect(sparse.characters[0]).toMatchObject({ is_owned: false, level: 0, awakening_level: 0, awakening_type: '', nullable: null, empty_array: [], empty_object: {} });
    expect(sparse.weapons[0]).toMatchObject({ total_copies: 0, copies: [{ quantity: 0, awakening_level: 0 }] });
    expect(sparse.summons[0]).toMatchObject({ total_copies: 0, copies: [{ transcendence_level: 0 }] });
    expect(sparse.eternals[0]).toMatchObject({ obtained: false, uncap_stage: 0 });
    expect(sparse.evokers[0]).toMatchObject({ obtained: false, nwf_weapon_stage: 0 });
    expect(sparse.grids.Fire[0].weapons).toEqual({ mainhand: [], basic: [], extra: [] });
    expect(sparse.teams.Fire[0]).toMatchObject({ linked_grid_id: null, characters: [] });
  });

  test('preserves unknown paths and rejects a mismatched semantics version', () => {
    const value = { unknown_empty: '', unknown_false: false, unknown_null: null };
    expect(applyFieldSemanticsOmissions(value).value).toEqual(value);
    const wrong = { ...buildFieldSemanticsV1OmissionContract(), version: 'field-semantics-v2' } as any;
    expect(() => applyFieldSemanticsOmissions(value, wrong)).toThrow(`requires ${FIELD_SEMANTICS_VERSION}`);
  });
});

describe('Phase 4B semantic equivalence and audits', () => {
  test('rehydrates the boundary value exactly under field-specific semantics', () => {
    const dense = boundaryValue();
    const sparse = applyFieldSemanticsOmissions(dense);
    expect(isDeepStrictEqual(rehydrateSparseAccordingToSemantics(sparse.value), dense)).toBe(true);
    expect(sparse.eligibleOmissions).toBe(sparse.omissions.length);
    expect(sparse.eligibleOmissionsMissed).toBe(0);
  });

  test('audits every omission with path, location, predicate, version, and exact bytes', () => {
    const dense = boundaryValue();
    const sparse = applyFieldSemanticsOmissions(dense);
    for (const omission of sparse.omissions) {
      expect(omission.contractVersion).toBe(FIELD_SEMANTICS_VERSION);
      expect(typeof omission.path).toBe('string');
      expect(typeof omission.location).toBe('string');
      expect(typeof omission.semanticPredicate).toBe('string');
      expect(typeof omission.bytesRemoved).toBe('number');
    }
    expect(sparse.omissions.reduce((sum, row) => sum + row.bytesRemoved, 0)).toBe(utf8Bytes(serializeAccountExport(dense)) - utf8Bytes(serializeAccountExport(sparse.value)));
  });

  test('rehydrates every Phase 4B case to exact Phase 3 semantic state', () => {
    for (const evalCase of evaluationCases) {
      const baseline = evaluationFixtures[evalCase.fixture];
      const candidate = buildPhase4bCandidate(evalCase, baseline);
      expect(isDeepStrictEqual(rehydrateSparseAccordingToSemantics(candidate.sparseRawAccount), candidate.phase3RawAccount)).toBe(true);
      expect(candidate.eligibleOmissionsMissed).toBe(0);
    }
  });

  test('keeps all sparse-specific and prior structural counters zero', () => {
    for (const evalCase of evaluationCases) {
      const validation = validatePhase4bCandidate(evalCase, evaluationFixtures[evalCase.fixture]);
      expect(Object.values(validation.counters).every((value) => value === 0)).toBe(true);
      expect(Object.values(validation.structural.counters).every((value) => value === 0)).toBe(true);
    }
  });

  test('preserves the Caim cross-dataset conflict visibly through sparse serialization and rehydration', () => {
    const dense: any = createAuthorityConflictFixture();
    const sparse: any = applyFieldSemanticsOmissions(dense).value;
    expect(sparse.characters.find((row: any) => row.name === 'Caim').is_owned).toBe(false);
    expect(sparse.evokers.find((row: any) => row.name === 'Caim').obtained).toBe(true);
    expect(isDeepStrictEqual(rehydrateSparseAccordingToSemantics(sparse), dense)).toBe(true);
  });
});

describe('Phase 4B prompt and summary composition', () => {
  test('declares compact sparse semantics without changing task contracts', () => {
    const evalCase = caseById('account-assessment-001');
    const prompt = buildPhase4bCandidatePrompt(evalCase, evaluationFixtures[evalCase.fixture]);
    for (const marker of [FIELD_SEMANTICS_VERSION, 'omitted allowlisted note-like field means empty', 'omitted allowlisted favorite field means false', 'Every other missing or null field retains its normal schema meaning', 'unknown or untracked']) expect(prompt).toContain(marker);
    expect(validateGeneratedTaskContract(prompt, evalCase)).toEqual({ modeMatches: true, missingRequiredSections: [], presentForbiddenMarkers: [] });
    expect(utf8Bytes(`${SPARSE_SEMANTICS_TEXT}\n\n`)).toBe(393);
  });

  test('preserves the Phase 3 summary byte-for-byte and keeps it consistent with rehydrated raw state', () => {
    for (const id of ['account-assessment-001', 'fire-team-001', 'fire-grid-review-001', 'progression-next-001']) {
      const evalCase = caseById(id);
      const baseline = evaluationFixtures[evalCase.fixture];
      const phase3 = buildPhase3Candidate(evalCase, baseline);
      const phase4b = buildPhase4bCandidate(evalCase, baseline);
      expect(serializeDerivedSummary(phase4b.derivedSummary)).toBe(serializeDerivedSummary(phase3.derivedSummary));
      expect(validatePhase4bCandidate(evalCase, baseline).counters.summarySparseInconsistencies).toBe(0);
    }
  });

  test('measures the actual production-scale account-assessment result', () => {
    const evalCase = caseById('stress-account-assessment-001');
    const baseline = evaluationFixtures[evalCase.fixture];
    const candidate = buildPhase4bCandidate(evalCase, baseline);
    const phase3Prompt = buildPhase3CandidatePrompt(evalCase, baseline);
    const phase4bPrompt = buildPhase4bCandidatePrompt(evalCase, baseline);
    expect(utf8Bytes(serializeAccountExport(candidate.phase3RawAccount))).toBe(81053);
    expect(utf8Bytes(serializeAccountExport(candidate.sparseRawAccount))).toBe(70050);
    expect(candidate.omissions).toHaveLength(650);
    expect(utf8Bytes(phase3Prompt)).toBe(91073);
    expect(utf8Bytes(phase4bPrompt)).toBe(80463);
    expect([estimateTokensApprox(phase3Prompt), estimateTokensApprox(phase4bPrompt)]).toEqual([22769, 20116]);
  });

  test('is deterministic and explicitly evaluation-only', () => {
    const evalCase = caseById('stress-account-assessment-001');
    const baseline = evaluationFixtures[evalCase.fixture];
    expect(buildPhase4bCandidatePrompt(evalCase, baseline)).toBe(buildPhase4bCandidatePrompt(evalCase, baseline));
    expect(buildPhase4bCandidate(evalCase, baseline)).toEqual(buildPhase4bCandidate(evalCase, baseline));
    expect(PHASE_4B_CANDIDATE_METADATA).toMatchObject({ fieldSemantics: FIELD_SEMANTICS_VERSION, sparseRawFields: true, genericFalsyPruning: false, productionDefault: false });
  });
});

describe('Phase 4B prior artifact immutability', () => {
  test('keeps the known baseline and Phase 1A/2/3 prompt bytes unchanged', () => {
    const evalCase = caseById('stress-account-assessment-001');
    const baseline = evaluationFixtures[evalCase.fixture];
    expect({
      baseline: utf8Bytes(buildEvaluationPrompt(evalCase, baseline)),
      phase1a: utf8Bytes(buildPhase1aCandidatePrompt(evalCase, baseline)),
      phase2: utf8Bytes(buildPhase2CandidatePrompt(evalCase, baseline)),
      phase3: utf8Bytes(buildPhase3CandidatePrompt(evalCase, baseline))
    }).toEqual(PRE_PHASE_4_PROMPT_BYTES);
  });
});
