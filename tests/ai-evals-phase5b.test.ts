import { describe, expect, test } from 'bun:test';
import { isDeepStrictEqual } from 'node:util';
import { evaluationCases } from './ai-evals/cases/cases';
import { createAuthorityConflictFixture } from './ai-evals/field-semantics/audit';
import { evaluationFixtures } from './ai-evals/fixtures/sanitized-accounts';
import { buildEvaluationPrompt, estimateTokensApprox, serializeAccountExport, utf8Bytes } from './ai-evals/harness';
import { buildPhase1aCandidatePrompt } from './ai-evals/projections/phase-1a';
import { buildPhase2CandidatePrompt } from './ai-evals/projections/phase-2';
import { buildPhase3CandidatePrompt, serializeDerivedSummary } from './ai-evals/projections/phase-3';
import { buildPhase4bCandidate, buildPhase4bCandidatePrompt, rehydrateSparseAccordingToSemantics } from './ai-evals/projections/phase-4b';
import {
  applyTaskEvidenceV1CurrentProgressionProjection,
  buildPhase5bCandidate,
  buildPhase5bCandidatePrompt,
  comparePhase5bEvidenceState,
  PHASE_5B_CANDIDATE_METADATA,
  TASK_EVIDENCE_PROJECTION_TEXT,
  validatePhase5bCandidate
} from './ai-evals/projections/phase-5b';
import { attributeRawDatasetBytes, PRE_PHASE_5_STRESS_PROMPT_BYTES } from './ai-evals/task-evidence/audit';
import { FUTURE_ACQUISITION_AUDIT_CASE, TASK_EVIDENCE_VERSION } from './ai-evals/task-evidence/contract';
import type { EvalCase } from './ai-evals/types';

function caseById(id: string) {
  return evaluationCases.find((row) => row.id === id)!;
}

function fixtureFor(evalCase: EvalCase) {
  return evaluationFixtures[evalCase.fixture];
}

describe('Phase 5B task-evidence selection', () => {
  test('is driven by task-evidence-v1 optionality for exactly current-account progression', () => {
    const evalCase = caseById('progression-next-001');
    const candidate = buildPhase5bCandidate(evalCase, fixtureFor(evalCase));
    expect(candidate.applied).toBeTrue();
    expect(PHASE_5B_CANDIDATE_METADATA).toMatchObject({ taskEvidence: TASK_EVIDENCE_VERSION, selectedTaskMode: 'progression_review', selectedEvidenceScope: 'current_account', selectedDataset: 'characters.unowned', productionDefault: false });
    const denied: EvalCase = { ...evalCase, evidenceOverrides: { 'characters.unowned': { requirement: 'raw_required', reason: 'Explicit test denial.' } } };
    const phase4b = buildPhase4bCandidate(denied, fixtureFor(denied));
    expect(() => applyTaskEvidenceV1CurrentProgressionProjection(phase4b.sparseRawAccount, denied)).toThrow('optional_candidate');
  });

  test('removes optional unowned characters while preserving every owned character', () => {
    const evalCase = caseById('stress-progression-review-003');
    const candidate = buildPhase5bCandidate(evalCase, fixtureFor(evalCase));
    expect(candidate.phase4bSparseRawAccount.characters).toHaveLength(873);
    expect(candidate.projectedRawAccount.characters).toHaveLength(122);
    expect(candidate.optionalUnownedDiscovered).toBe(751);
    expect(candidate.optionalUnownedRemoved).toBe(751);
    expect(candidate.optionalUnownedPromoted).toBe(0);
    expect(candidate.projectedRawAccount.characters.every((row: any) => row.is_owned === true)).toBeTrue();
  });

  test('rejects applying current-account removal to future acquisition', () => {
    const baseline = fixtureFor(FUTURE_ACQUISITION_AUDIT_CASE);
    const phase4b = buildPhase4bCandidate(FUTURE_ACQUISITION_AUDIT_CASE, baseline);
    const projection = applyTaskEvidenceV1CurrentProgressionProjection(phase4b.sparseRawAccount, FUTURE_ACQUISITION_AUDIT_CASE);
    expect(projection.applied).toBeFalse();
    expect(projection.value).toBe(phase4b.sparseRawAccount);
    expect(projection.value.characters).toHaveLength(873);
    expect(projection.value.characters.filter((row: any) => row.is_owned !== true)).toHaveLength(751);
    expect(buildPhase5bCandidatePrompt(FUTURE_ACQUISITION_AUDIT_CASE, baseline)).toBe(buildPhase4bCandidatePrompt(FUTURE_ACQUISITION_AUDIT_CASE, baseline));
  });

  test('is byte-identical to Phase 4B for account assessment, team build, and grid review', () => {
    for (const id of ['stress-account-assessment-001', 'stress-fire-team-002', 'fire-grid-review-001']) {
      const evalCase = caseById(id);
      const baseline = fixtureFor(evalCase);
      const phase4b = buildPhase4bCandidate(evalCase, baseline);
      const phase5b = buildPhase5bCandidate(evalCase, baseline);
      expect(serializeAccountExport(phase5b.projectedRawAccount)).toBe(serializeAccountExport(phase4b.sparseRawAccount));
      expect(buildPhase5bCandidatePrompt(evalCase, baseline)).toBe(buildPhase4bCandidatePrompt(evalCase, baseline));
      expect(phase5b.applied).toBeFalse();
    }
  });
});

describe('Phase 5B reference and authority promotion', () => {
  test('promotes an optional unowned character referenced by a team using stable IDs', () => {
    const baseline = structuredClone(evaluationFixtures['balanced-account']);
    baseline.teams.Fire[0].characters.push({ slot_index: 4, position: 'backline', character_id: 102, character_name: 'Narmaya (Grand)', element: 'Earth', is_essential: false, slot_role: 'Synthetic reference closure' });
    const evalCase = caseById('progression-next-001');
    const candidate = buildPhase5bCandidate(evalCase, baseline);
    const promoted = candidate.promotions.find((row) => row.characterId === 102);
    expect(promoted?.canonicalName).toBe('Narmaya (Grand)');
    expect(promoted?.reasons.some((reason) => reason.startsWith('team_character:team:501->character:102'))).toBeTrue();
    expect(candidate.projectedRawAccount.characters.find((row: any) => row.id === 102)?.is_owned).toBe(false);
  });

  test('preserves the sanitized Caim ownership/Evoker conflict and both authority domains', () => {
    const baseline = createAuthorityConflictFixture();
    const evalCase = caseById('progression-next-001');
    const candidate = buildPhase5bCandidate(evalCase, baseline);
    const caim = candidate.projectedRawAccount.characters.find((row: any) => row.name === 'Caim');
    const evoker = candidate.projectedRawAccount.evokers.find((row: any) => row.name === 'Caim');
    expect(caim?.is_owned).toBe(false);
    expect(evoker?.obtained).toBe(true);
    expect(candidate.promotions.find((row) => row.characterId === 112)?.reasons).toEqual(expect.arrayContaining([
      expect.stringContaining('team_character'),
      'authority_conflict:evoker:Caim'
    ]));
    expect(validatePhase5bCandidate(evalCase, baseline).counters.authorityRegressions).toBe(0);
  });
});

describe('Phase 5B semantic and dataset integrity', () => {
  test('keeps field-semantics-v1 active for surviving records, including explicit zero and null', () => {
    const evalCase = caseById('stress-progression-review-003');
    const candidate = buildPhase5bCandidate(evalCase, fixtureFor(evalCase));
    const zero = candidate.projectedRawAccount.characters.find((row: any) => row.level === 0 && row.awakening_level === 0);
    expect(zero).toBeDefined();
    expect(zero.level).toBe(0);
    expect(zero.awakening_level).toBe(0);
    expect(candidate.projectedRawAccount.profile.master_level).toBeNull();
    const sparseEmptyNote = candidate.projectedRawAccount.characters.find((row: any) => !Object.hasOwn(row, 'notes'));
    expect(sparseEmptyNote).toBeDefined();
    expect(rehydrateSparseAccordingToSemantics(candidate.projectedRawAccount).characters.find((row: any) => row.id === sparseEmptyNote.id).notes).toBe('');
  });

  test('preserves progression, Eternals, Evokers, readiness, and every non-character section byte-for-byte', () => {
    const evalCase = caseById('stress-progression-review-003');
    const candidate = buildPhase5bCandidate(evalCase, fixtureFor(evalCase));
    for (const key of Object.keys(candidate.phase4bSparseRawAccount).filter((key) => key !== 'characters')) {
      expect(JSON.stringify(candidate.projectedRawAccount[key])).toBe(JSON.stringify(candidate.phase4bSparseRawAccount[key]));
    }
    expect(candidate.projectedRawAccount.eternals).toEqual(candidate.phase4bSparseRawAccount.eternals);
    expect(candidate.projectedRawAccount.evokers).toEqual(candidate.phase4bSparseRawAccount.evokers);
    expect(candidate.projectedRawAccount.readiness_summary).toEqual(candidate.phase4bSparseRawAccount.readiness_summary);
  });

  test('preserves the Phase 3 summary exactly and keeps owned counts consistent', () => {
    const evalCase = caseById('stress-progression-review-003');
    const baseline = fixtureFor(evalCase);
    const phase4b = buildPhase4bCandidate(evalCase, baseline);
    const phase5b = buildPhase5bCandidate(evalCase, baseline);
    expect(serializeDerivedSummary(phase5b.derivedSummary)).toBe(serializeDerivedSummary(phase4b.derivedSummary));
    expect(phase5b.derivedSummary.ownership?.characters).toBe(122);
    expect(phase5b.projectedRawAccount.characters.filter((row: any) => row.is_owned === true)).toHaveLength(122);
  });

  test('keeps every surviving rehydrated character semantically equal', () => {
    const evalCase = caseById('stress-progression-review-003');
    const validation = validatePhase5bCandidate(evalCase, fixtureFor(evalCase));
    const before = new Map(validation.phase4bRehydrated.characters.map((row: any) => [row.id, row]));
    for (const row of validation.phase5bRehydrated.characters) expect(isDeepStrictEqual(row, before.get(row.id))).toBeTrue();
    expect(validation.totalRegressions).toBe(0);
  });

  test('rejects deletion of a non-character unknown-preserve dataset', () => {
    const evalCase = caseById('stress-progression-review-003');
    const phase4b = buildPhase4bCandidate(evalCase, fixtureFor(evalCase)).sparseRawAccount;
    const invalid = structuredClone(phase4b);
    delete invalid.weapons;
    expect(comparePhase5bEvidenceState(phase4b, invalid).unknownPreserveRecordsLost).toBe(1);
  });

  test('attributes only the character section change deterministically', () => {
    const evalCase = caseById('stress-progression-review-003');
    const candidate = buildPhase5bCandidate(evalCase, fixtureFor(evalCase));
    const before = attributeRawDatasetBytes(candidate.phase4bSparseRawAccount);
    const after = attributeRawDatasetBytes(candidate.projectedRawAccount);
    for (const row of before) {
      const next = after.find((item) => item.section === row.section)!;
      expect(next.bytes - row.bytes).toBe(row.section === 'characters' ? -176020 : 0);
    }
    expect(attributeRawDatasetBytes(candidate.projectedRawAccount)).toEqual(after);
  });
});

describe('Phase 5B prompts, measurements, and regression gates', () => {
  test('adds compact task-evidence semantics without requiring unsupported acquisition ranking', () => {
    const evalCase = caseById('stress-progression-review-003');
    const prompt = buildPhase5bCandidatePrompt(evalCase, fixtureFor(evalCase));
    for (const marker of [TASK_EVIDENCE_VERSION, 'all account-owned and reference-required character records', 'does not mean no other characters exist globally', 'future_acquisition scope']) expect(prompt).toContain(marker);
    expect(prompt).toContain('Only when the projection policy intentionally includes unowned entities');
    expect(utf8Bytes(`${TASK_EVIDENCE_PROJECTION_TEXT}\n\n`)).toBe(462);
  });

  test('measures the actual production-scale current-progression result', () => {
    const evalCase = caseById('stress-progression-review-003');
    const baseline = fixtureFor(evalCase);
    const validation = validatePhase5bCandidate(evalCase, baseline);
    expect(validation.metrics).toEqual({ phase4bRawBytes: 246070, phase5bRawBytes: 70050, phase4bPromptBytes: 255739, phase5bPromptBytes: 80181, taskEvidenceInstructionBytes: 462 });
    expect([estimateTokensApprox(buildPhase4bCandidatePrompt(evalCase, baseline)), estimateTokensApprox(buildPhase5bCandidatePrompt(evalCase, baseline))]).toEqual([63935, 20046]);
    expect(validation.candidate.optionalUnownedRemoved).toBe(751);
  });

  test('keeps every structural and semantic regression counter zero across all 18 cases', () => {
    for (const evalCase of evaluationCases) {
      const validation = validatePhase5bCandidate(evalCase, fixtureFor(evalCase));
      expect(validation.totalRegressions).toBe(0);
      expect(Object.values(validation.counters).every((value) => value === 0)).toBeTrue();
    }
  });

  test('is deterministic', () => {
    const evalCase = caseById('stress-progression-review-003');
    const baseline = fixtureFor(evalCase);
    expect(buildPhase5bCandidate(evalCase, baseline)).toEqual(buildPhase5bCandidate(evalCase, baseline));
    expect(buildPhase5bCandidatePrompt(evalCase, baseline)).toBe(buildPhase5bCandidatePrompt(evalCase, baseline));
  });

  test('keeps all established earlier candidate prompt bytes reproducible', () => {
    const evalCase = caseById('stress-account-assessment-001');
    const baseline = fixtureFor(evalCase);
    expect({
      baseline: utf8Bytes(buildEvaluationPrompt(evalCase, baseline)),
      phase1a: utf8Bytes(buildPhase1aCandidatePrompt(evalCase, baseline)),
      phase2: utf8Bytes(buildPhase2CandidatePrompt(evalCase, baseline)),
      phase3: utf8Bytes(buildPhase3CandidatePrompt(evalCase, baseline)),
      phase4b: utf8Bytes(buildPhase4bCandidatePrompt(evalCase, baseline))
    }).toEqual(PRE_PHASE_5_STRESS_PROMPT_BYTES);
    expect(utf8Bytes(buildPhase5bCandidatePrompt(evalCase, baseline))).toBe(80463);
  });
});
