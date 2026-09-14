import { describe, expect, test } from 'bun:test';
import {
  BEHAVIORAL_BASELINE_ID,
  BEHAVIORAL_CANDIDATE_ID,
  BEHAVIORAL_EVALUATION_SET,
  OPTIMIZED_V1_CONFIGURATION,
  PHASE_6A_EXPECTED_FINGERPRINTS,
  buildBehavioralFreeze,
  buildBehavioralResults,
  buildFinalizedEvidenceManifest,
  buildReviewerPacket,
  deterministicBlindMapping,
  validateBehavioralAnswer,
  validateBehavioralFreeze,
  validateBehavioralReview,
  validateFinalizedEvidence,
  validatePriorBehavioralStructuralGates
} from './ai-evals/behavioral/harness';
import { BEHAVIORAL_CHECK_DIMENSIONS, type BehavioralAnswer, type BehavioralReview, type BlindVariant, type NormalizedPreference } from './ai-evals/behavioral/types';

function answerPair(caseId: string, runId = 'run-01', provider = 'provider-one'): BehavioralAnswer[] {
  return (['A', 'B'] as const).map((variant) => ({ caseId, variant, runId, provider, model: 'unknown', runnerType: 'manual', capturedAt: '2026-08-17T00:00:00.000Z', response: `Captured fixture ${variant}` }));
}

function blindPreference(caseId: string, preference: NormalizedPreference): BehavioralReview['preferences']['overallPreference'] {
  if (preference === 'equivalent') return 'equivalent';
  if (preference === 'unclear') return 'cannot_determine';
  const mapping = deterministicBlindMapping(caseId);
  const identity = preference === 'optimized_preferred' ? BEHAVIORAL_CANDIDATE_ID : BEHAVIORAL_BASELINE_ID;
  return mapping.A === identity ? 'A' : 'B';
}

function review(caseId: string, preference: NormalizedPreference = 'equivalent', options: { runId?: string; provider?: string; optimizedTaskCheck?: 'PASS' | 'FAIL' | 'UNVERIFIED'; critical?: BehavioralReview['criticalIssues'] } = {}): BehavioralReview {
  const runId = options.runId ?? 'run-01';
  const provider = options.provider ?? 'provider-one';
  const checks = Object.fromEntries(BEHAVIORAL_CHECK_DIMENSIONS.map((dimension) => [dimension, 'PASS'])) as BehavioralReview['variantChecks']['A'];
  const mapping = deterministicBlindMapping(caseId);
  const optimizedVariant: BlindVariant = mapping.A === BEHAVIORAL_CANDIDATE_ID ? 'A' : 'B';
  const selected = blindPreference(caseId, preference);
  return {
    caseId,
    runId,
    provider,
    reviewer: `reviewer-${runId}`,
    completed: true,
    variantChecks: { A: checks, B: { ...checks } },
    taskSpecificCheck: { A: 'PASS', B: 'PASS', [optimizedVariant]: options.optimizedTaskCheck ?? 'PASS' },
    preferences: { taskAdherence: selected, groundedSpecificity: selected, prioritization: selected, completeness: selected, noiseIrrelevance: selected, confidenceCalibration: selected, overallPreference: selected },
    criticalIssues: options.critical ?? [],
    overallReason: 'Synthetic gate-logic fixture; not a GBF answer.',
    notes: ''
  };
}

function mappings() {
  return BEHAVIORAL_EVALUATION_SET.map((row) => deterministicBlindMapping(row.caseId));
}

function completeReviews(preferences: Partial<Record<string, NormalizedPreference>> = {}) {
  return BEHAVIORAL_EVALUATION_SET.map((row) => review(row.caseId, preferences[row.caseId] ?? 'equivalent'));
}

describe('Phase 6B freeze and evidence validation', () => {
  test('keeps all frozen Phase 6A fingerprints exact', () => {
    const freeze = buildBehavioralFreeze();
    expect(freeze).toMatchObject(PHASE_6A_EXPECTED_FINGERPRINTS);
    expect(validateBehavioralFreeze(freeze)).toEqual([]);
  });

  test('blocks candidate fingerprint drift', () => {
    const freeze = buildBehavioralFreeze();
    const errors = validateBehavioralFreeze(freeze, { ...freeze, candidateConfigurationHash: '0'.repeat(64) });
    expect(errors).toContain('Behavioral freeze mismatch: candidateConfigurationHash.');
    expect(errors).toContain('CANDIDATE_DRIFT: candidateConfigurationHash.');
  });

  test('blocks baseline bundle drift', () => {
    const freeze = buildBehavioralFreeze();
    const errors = validateBehavioralFreeze(freeze, { ...freeze, baselinePromptBundleHash: '0'.repeat(64) });
    expect(errors).toContain('Behavioral freeze mismatch: baselinePromptBundleHash.');
    expect(errors).toContain('CANDIDATE_DRIFT: baselinePromptBundleHash.');
  });

  test('keeps mappings absent from blinded packets before review completion', () => {
    for (const definition of BEHAVIORAL_EVALUATION_SET) {
      const packet = buildReviewerPacket(definition);
      expect(packet).not.toContain(BEHAVIORAL_BASELINE_ID);
      expect(packet).not.toContain(BEHAVIORAL_CANDIDATE_ID);
      expect(packet).not.toContain('Phase 5B');
    }
  });

  test('rejects malformed answers and reviews', () => {
    const pair = answerPair('stress-account-assessment-001');
    expect(validateBehavioralAnswer({ ...pair[0], response: '' })).toBeFalse();
    expect(validateBehavioralAnswer({ ...pair[0], capturedAt: 'invalid' })).toBeFalse();
    expect(validateBehavioralReview({ ...review('stress-account-assessment-001'), overallReason: '' }, pair)).toBeFalse();
    expect(validateBehavioralReview(review('stress-account-assessment-001'), pair.slice(0, 1))).toBeFalse();
  });

  test('preserves finalized evidence while allowing new run identifiers', () => {
    const firstAnswers = answerPair('stress-account-assessment-001');
    const firstReviews = [review('stress-account-assessment-001')];
    const finalized = buildFinalizedEvidenceManifest(firstAnswers, firstReviews);
    expect(validateFinalizedEvidence(finalized, buildFinalizedEvidenceManifest(firstAnswers, firstReviews))).toEqual([]);
    expect(validateFinalizedEvidence(finalized, buildFinalizedEvidenceManifest([{ ...firstAnswers[0], response: 'changed' }, firstAnswers[1]], firstReviews))).toContain('Finalized answers record changed: provider-one|stress-account-assessment-001|run-01|A.');
    const extended = buildFinalizedEvidenceManifest([...firstAnswers, ...answerPair('stress-account-assessment-001', 'run-02')], [...firstReviews, review('stress-account-assessment-001', 'equivalent', { runId: 'run-02' })]);
    expect(validateFinalizedEvidence(finalized, extended)).toEqual([]);
  });
});

describe('Phase 6B frozen promotion gate', () => {
  test('returns insufficient evidence when required cases are incomplete', () => {
    const result = buildBehavioralResults([], [review('stress-account-assessment-001')], mappings());
    expect(result.outcome).toBe('INSUFFICIENT_BEHAVIORAL_EVIDENCE');
    expect(result.completeCoverage).toBeFalse();
  });

  test('unblinds completed preferences correctly', () => {
    const caseId = 'stress-account-assessment-001';
    const result = buildBehavioralResults([], [review(caseId, 'optimized_preferred')], mappings());
    expect(result.preferences.optimized).toBe(1);
    expect(result.byCase[caseId].optimized).toBe(1);
  });

  test('zero critical failures and exactly 80 percent passes', () => {
    const losses = { 'stress-account-assessment-001': 'baseline_preferred', 'stress-fire-team-002': 'baseline_preferred' } as const;
    const result = buildBehavioralResults([], completeReviews(losses), mappings());
    expect(result.optimizedOrEquivalentPercent).toBe(80);
    expect(result.systematicRegressionModes).toEqual([]);
    expect(result.outcome).toBe('READY_FOR_PRODUCTION_INTEGRATION');
  });

  test('79 percent preference/equivalence fails the gate', () => {
    const reviews: BehavioralReview[] = [];
    for (let index = 0; index < 100; index++) {
      const definition = BEHAVIORAL_EVALUATION_SET[index % BEHAVIORAL_EVALUATION_SET.length];
      reviews.push(review(definition.caseId, index < 79 ? 'equivalent' : 'baseline_preferred', { runId: `run-${String(index + 1).padStart(3, '0')}` }));
    }
    const result = buildBehavioralResults([], reviews, mappings());
    expect(result.optimizedOrEquivalentPercent).toBe(79);
    expect(result.outcome).toBe('NEEDS_REVISION');
  });

  test('equivalent comparisons count toward the passing share', () => {
    const result = buildBehavioralResults([], completeReviews(), mappings());
    expect(result.preferences.equivalent).toBe(10);
    expect(result.optimizedOrEquivalentPercent).toBe(100);
    expect(result.outcome).toBe('READY_FOR_PRODUCTION_INTEGRATION');
  });

  test('unclear comparisons stay outside the denominator and leave evidence insufficient', () => {
    const reviews = completeReviews({ 'edge-zero-null-001': 'unclear' });
    const result = buildBehavioralResults([], reviews, mappings());
    expect(result.preferences.cannotDetermine).toBe(1);
    expect(result.evaluableComparisons).toBe(9);
    expect(result.evaluableCoverage).toBeFalse();
    expect(result.outcome).toBe('INSUFFICIENT_BEHAVIORAL_EVIDENCE');
  });

  test('an optimized-only critical failure requires revision', () => {
    const caseId = 'stress-account-assessment-001';
    const mapping = deterministicBlindMapping(caseId);
    const optimizedVariant: BlindVariant = mapping.A === BEHAVIORAL_CANDIDATE_ID ? 'A' : 'B';
    const reviews = completeReviews();
    const index = reviews.findIndex((row) => row.caseId === caseId);
    reviews[index] = review(caseId, 'equivalent', { critical: [{ variant: optimizedVariant, type: 'ownership', details: 'Optimized-only ownership failure.' }] });
    const result = buildBehavioralResults([], reviews, mappings());
    expect(result.newCriticalOptimizedFailures).toBe(1);
    expect(result.outcome).toBe('NEEDS_REVISION');
  });

  test('distinguishes shared baseline failures from optimized regressions and improvements', () => {
    const caseId = 'stress-account-assessment-001';
    const mapping = deterministicBlindMapping(caseId);
    const optimizedVariant: BlindVariant = mapping.A === BEHAVIORAL_CANDIDATE_ID ? 'A' : 'B';
    const baselineVariant: BlindVariant = optimizedVariant === 'A' ? 'B' : 'A';
    const shared = completeReviews();
    const index = shared.findIndex((row) => row.caseId === caseId);
    shared[index] = review(caseId, 'equivalent', { critical: [
      { variant: baselineVariant, type: 'variant', details: 'Shared fixture failure.' },
      { variant: optimizedVariant, type: 'variant', details: 'Shared fixture failure.' }
    ] });
    expect(buildBehavioralResults([], shared, mappings()).newCriticalOptimizedFailures).toBe(0);
    const baselineOnly = completeReviews();
    baselineOnly[index] = review(caseId, 'optimized_preferred', { critical: [{ variant: baselineVariant, type: 'variant', details: 'Baseline-only failure.' }] });
    const improved = buildBehavioralResults([], baselineOnly, mappings());
    expect(improved.newCriticalOptimizedFailures).toBe(0);
    expect(improved.criticalCounts.variant[BEHAVIORAL_BASELINE_ID]).toBe(1);
    expect(improved.criticalCounts.variant[BEHAVIORAL_CANDIDATE_ID]).toBe(0);
  });

  test('current-progression failure blocks promotion and localizes Phase 5B only when future acquisition passes', () => {
    const reviews = completeReviews();
    const index = reviews.findIndex((row) => row.caseId === 'stress-progression-review-003');
    reviews[index] = review('stress-progression-review-003', 'equivalent', { optimizedTaskCheck: 'FAIL' });
    const result = buildBehavioralResults([], reviews, mappings());
    expect(result.currentProgression).toBe('FAIL');
    expect(result.futureAcquisition).toBe('PASS');
    expect(result.likelyRegressionLayer).toBe('phase-5b-task-evidence-projection');
    expect(result.outcome).toBe('NEEDS_REVISION');
  });

  test('future-acquisition failure blocks promotion without guessing a layer', () => {
    const reviews = completeReviews();
    const index = reviews.findIndex((row) => row.caseId === 'audit-future-acquisition-001');
    reviews[index] = review('audit-future-acquisition-001', 'equivalent', { optimizedTaskCheck: 'FAIL' });
    const result = buildBehavioralResults([], reviews, mappings());
    expect(result.futureAcquisition).toBe('FAIL');
    expect(result.likelyRegressionLayer).toBe('unknown-or-cannot-isolate');
    expect(result.outcome).toBe('NEEDS_REVISION');
  });

  test('repeated losses in one task mode trigger systematic regression review', () => {
    const reviews = completeReviews({ 'stress-account-assessment-001': 'baseline_preferred', 'edge-zero-null-001': 'baseline_preferred' });
    const result = buildBehavioralResults([], reviews, mappings());
    expect(result.optimizedOrEquivalentPercent).toBe(80);
    expect(result.systematicRegressionModes).toContain('account_assessment');
    expect(result.outcome).toBe('NEEDS_REVISION');
  });
});

describe('Phase 6B aggregation and safety', () => {
  test('aggregates multiple runs separately without multiplying case coverage', () => {
    const reviews = BEHAVIORAL_EVALUATION_SET.flatMap((row) => [review(row.caseId, 'equivalent', { runId: 'run-01' }), review(row.caseId, 'optimized_preferred', { runId: 'run-02' })]);
    const result = buildBehavioralResults([], reviews, mappings());
    expect(result.completedRuns).toBe(20);
    expect(result.completedCases).toBe(10);
    expect(result.evaluableComparisons).toBe(20);
  });

  test('reports provider-specific results and model coverage', () => {
    const reviews = [review('stress-account-assessment-001', 'optimized_preferred', { provider: 'provider-one' }), review('stress-account-assessment-001', 'baseline_preferred', { provider: 'provider-two', runId: 'run-02' })];
    const answers = [...answerPair('stress-account-assessment-001', 'run-01', 'provider-one'), ...answerPair('stress-account-assessment-001', 'run-02', 'provider-two').map((answer) => ({ ...answer, model: 'model-two' }))];
    const result = buildBehavioralResults(answers, reviews, mappings());
    expect(result.byProvider['provider-one'].optimized).toBe(1);
    expect(result.byProvider['provider-two'].baseline).toBe(1);
    expect(result.providerModels).toEqual({ 'provider-one': ['unknown'], 'provider-two': ['model-two'] });
  });

  test('keeps prior structural gates green', () => {
    expect(validatePriorBehavioralStructuralGates()).toEqual([]);
  });

  test('a ready gate state remains evaluation-only and cannot change production', () => {
    const result = buildBehavioralResults([], completeReviews(), mappings());
    expect(result.outcome).toBe('READY_FOR_PRODUCTION_INTEGRATION');
    expect(OPTIMIZED_V1_CONFIGURATION.production).toBeFalse();
  });
});
