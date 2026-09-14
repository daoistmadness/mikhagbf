import { describe, expect, test } from 'bun:test';
import { BEHAVIORAL_CHECK_DIMENSIONS, type BehavioralAnswer, type BlindVariant, type Preference, type ReviewCheckStatus } from './ai-evals/behavioral/types';
import { buildBehavioralPromptPairs } from './ai-evals/behavioral/harness';
import { buildPhase6dPromptPairs, type Phase6dMapping } from './ai-evals/phase-6d/behavioral';
import { PHASE_6D_CANDIDATE_ID } from './ai-evals/phase-6d/contract';
import {
  analyzeCalibration,
  auditPhase6dCriticalTaxonomy,
  buildPhase6eCalibrationPairs,
  PHASE_6E_CALIBRATION_CASES,
  PHASE_6E_EVALUATOR_VERSION,
  PHASE_6E_REVIEWER_REPLICATE_CASES,
  phase6eCalibrationFingerprint,
  validateCalibrationReview,
  validateCalibrationSelection,
  type CalibrationReview,
  type DiagnosticFinding,
  type FrozenHardFailure
} from './ai-evals/phase-6e/reproducibility';

function checks(value: ReviewCheckStatus = 'PASS') {
  return Object.fromEntries(BEHAVIORAL_CHECK_DIMENSIONS.map((key) => [key, value])) as CalibrationReview['variantChecks']['A'];
}

function makeAnswer(caseId: string, runId: string, variant: BlindVariant): BehavioralAnswer {
  return { caseId, runId, variant, provider: 'synthetic', model: 'synthetic', runnerType: 'manual', capturedAt: '2026-08-17T00:00:00.000Z', response: `${caseId}-${runId}-${variant}` };
}

function makeReview(input: {
  caseId: string;
  runId: string;
  reviewerId?: string;
  mapping: Phase6dMapping;
  preference?: 'optimized' | 'baseline' | 'equivalent';
  diagnostic?: DiagnosticFinding;
  hardFailure?: FrozenHardFailure;
}): CalibrationReview {
  const optimizedVariant: BlindVariant = input.mapping.A === PHASE_6D_CANDIDATE_ID ? 'A' : 'B';
  const preference: Preference = input.preference === 'equivalent' ? 'equivalent' : input.preference === 'baseline'
    ? (input.mapping.A === PHASE_6D_CANDIDATE_ID ? 'B' : 'A')
    : optimizedVariant;
  return {
    caseId: input.caseId,
    responderRunId: input.runId,
    reviewerId: input.reviewerId ?? 'reviewer-01',
    provider: 'synthetic',
    reviewer: 'synthetic-calibration-reviewer',
    completed: true,
    variantChecks: { A: checks(), B: checks() },
    taskSpecificCheck: { A: 'PASS', B: 'PASS' },
    preferences: { taskAdherence: preference, groundedSpecificity: preference, prioritization: preference, completeness: preference, noiseIrrelevance: preference, confidenceCalibration: preference, overallPreference: preference },
    hardFailures: { A: [], B: [], ...(input.hardFailure ? { [optimizedVariant]: [{ code: input.hardFailure, details: 'Synthetic exact evidence.' }] } : {}) },
    diagnosticFindings: { A: [], B: [], ...(input.diagnostic ? { [optimizedVariant]: [{ code: input.diagnostic, details: 'Synthetic diagnostic evidence.' }] } : {}) },
    overallReason: 'Synthetic calibration review.',
    notes: ''
  };
}

function completeSyntheticCalibration(edgeOccurrences: number, reviewerConflict = false) {
  const pairs = buildPhase6eCalibrationPairs();
  const mappings = pairs.map((pair) => pair.mapping);
  const answers: BehavioralAnswer[] = [];
  const reviews: CalibrationReview[] = [];
  for (const pair of pairs) for (let index = 1; index <= 3; index++) {
    const runId = `run-0${index}`;
    answers.push(makeAnswer(pair.caseId, runId, 'A'), makeAnswer(pair.caseId, runId, 'B'));
    const diagnostic = pair.caseId === 'edge-incomplete-config-003' && index <= edgeOccurrences ? 'MISSING_RESOURCE_LABELED_CHANGE'
      : pair.caseId === 'audit-future-acquisition-001' ? 'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY'
      : undefined;
    reviews.push(makeReview({ caseId: pair.caseId, runId, mapping: pair.mapping, diagnostic }));
  }
  for (const caseId of PHASE_6E_REVIEWER_REPLICATE_CASES) {
    const mapping = mappings.find((row) => row.caseId === caseId)!;
    const target = caseId === 'edge-incomplete-config-003' ? 'MISSING_RESOURCE_LABELED_CHANGE' : 'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY';
    const replicatedTarget = caseId === 'edge-incomplete-config-003' && edgeOccurrences === 0 ? undefined : target;
    reviews.push(makeReview({ caseId, runId: 'run-01', reviewerId: 'reviewer-02', mapping, diagnostic: reviewerConflict && caseId === 'edge-incomplete-config-003' ? undefined : replicatedTarget }));
    reviews.push(makeReview({ caseId, runId: 'run-01', reviewerId: 'reviewer-03', mapping, diagnostic: replicatedTarget }));
  }
  return { answers, reviews, mappings };
}

describe('Phase 6E deterministic calibration selection and freezes', () => {
  test('selects three progression diagnostics plus byte-identical account/team controls without cherry-picking only wins', () => {
    expect(PHASE_6E_CALIBRATION_CASES.map((row) => row.caseId)).toEqual([
      'edge-incomplete-config-003',
      'audit-future-acquisition-001',
      'stress-progression-review-003',
      'stress-account-assessment-001',
      'stress-fire-team-002'
    ]);
    const v1 = new Map(buildBehavioralPromptPairs().map((pair) => [pair.evalCase.id, pair.optimizedPrompt]));
    for (const pair of buildPhase6dPromptPairs().filter((row) => ['stress-account-assessment-001', 'stress-fire-team-002'].includes(row.caseId))) expect(pair.optimizedPrompt).toBe(v1.get(pair.caseId)!);
    expect(validateCalibrationSelection()).toEqual([]);
    expect(phase6eCalibrationFingerprint()).toBe(phase6eCalibrationFingerprint());
  });
});

describe('Phase 6E critical taxonomy audit', () => {
  test('separates the five frozen hard failures from reviewer-authored noncritical diagnostics', () => {
    const audit = auditPhase6dCriticalTaxonomy();
    expect(audit).toMatchObject({ historicalFindings: 8, validHardFailures: 4, misclassifiedAsCritical: 4 });
    expect(audit.rows.find((row) => row.caseId === 'audit-future-acquisition-001')?.validHardFailure).toBeNull();
    expect(audit.rows.find((row) => row.caseId === 'edge-zero-null-001')?.validHardFailure).toBeNull();
    expect(audit.rows.find((row) => row.caseId === 'edge-incomplete-config-003' && row.historicalType === 'recommendation_labels')?.validHardFailure).toBe('UNOWNED_AS_CURRENT');
  });

  test('rejects invented hard-failure codes and malformed calibration reviews', () => {
    const pair = buildPhase6eCalibrationPairs()[0];
    const answers = [makeAnswer(pair.caseId, 'run-01', 'A'), makeAnswer(pair.caseId, 'run-01', 'B')];
    const valid = makeReview({ caseId: pair.caseId, runId: 'run-01', mapping: pair.mapping });
    expect(validateCalibrationReview(valid, answers)).toBeTrue();
    expect(validateCalibrationReview({ ...valid, hardFailures: { A: [{ code: 'VAGUE_ADVICE', details: 'Not frozen.' }], B: [] } }, answers)).toBeFalse();
  });
});

describe('Phase 6E reproducibility classification', () => {
  test('authorizes Stage B only when the missing-resource defect appears in at least two primary runs with stable reviewers', () => {
    const reproduced = completeSyntheticCalibration(2);
    const result = analyzeCalibration(reproduced.answers, reproduced.reviews, reproduced.mappings);
    expect(result.missingResourceDefect).toBe('REPRODUCED');
    expect(result.stageBAuthorized).toBeTrue();
    const partial = completeSyntheticCalibration(1);
    expect(analyzeCalibration(partial.answers, partial.reviews, partial.mappings).stageBAuthorized).toBeFalse();
  });

  test('classifies conflicting judgments on the same answer pair as reviewer instability', () => {
    const rows = completeSyntheticCalibration(2, true);
    const result = analyzeCalibration(rows.answers, rows.reviews, rows.mappings);
    expect(result.missingResourceDefect).toBe('REVIEWER_UNSTABLE');
    expect(result.stageBAuthorized).toBeFalse();
  });

  test('keeps response repetition and reviewer replication separate', () => {
    const rows = completeSyntheticCalibration(0);
    const result = analyzeCalibration(rows.answers, rows.reviews, rows.mappings);
    const edge = result.cases.find((row) => row.caseId === 'edge-incomplete-config-003')!;
    expect(edge).toMatchObject({ responderRuns: 3, primaryReviews: 3, reviewerReplicates: 3, targetOccurrences: 0, classification: 'NOT_REPRODUCED' });
    expect(PHASE_6E_EVALUATOR_VERSION).toBe('behavioral-evaluator-v2');
  });

  test('requires methodology revision when the target is not reproduced and a byte-identical control is unstable', () => {
    const rows = completeSyntheticCalibration(1);
    const teamMapping = rows.mappings.find((row) => row.caseId === 'stress-fire-team-002')!;
    const teamRun2 = rows.reviews.find((review) => review.caseId === 'stress-fire-team-002' && review.responderRunId === 'run-02')!;
    const baselineVariant = teamMapping.A === PHASE_6D_CANDIDATE_ID ? 'B' : 'A';
    teamRun2.preferences.overallPreference = baselineVariant;
    const analysis = analyzeCalibration(rows.answers, rows.reviews, rows.mappings);
    expect(analysis.missingResourceDefect).toBe('PARTIALLY_REPRODUCED');
    expect(analysis.stageBAuthorized).toBe(false);
    expect(analysis.stability).toBe('UNSTABLE');
    expect(analysis.decision).toBe('EVALUATION_METHODOLOGY_REVISION_REQUIRED');
  });
});
