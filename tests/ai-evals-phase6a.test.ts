import { describe, expect, test } from 'bun:test';
import {
  BEHAVIORAL_BASELINE_ID,
  BEHAVIORAL_CANDIDATE_ID,
  BEHAVIORAL_EVALUATION_SET,
  BEHAVIORAL_PROMOTION_GATE,
  OPTIMIZED_V1_CONFIGURATION,
  buildBehavioralFreeze,
  buildBehavioralPromptPairs,
  buildBehavioralResults,
  buildBlankReviewTemplate,
  buildReviewerPacket,
  deterministicAnswerChecks,
  deterministicBlindMapping,
  promptMetrics,
  validateAnswerCollection,
  validateBehavioralAnswer,
  validateBehavioralFreeze,
  validateBehavioralReview,
  validatePriorBehavioralStructuralGates
} from './ai-evals/behavioral/harness';
import { BEHAVIORAL_CHECK_DIMENSIONS, type BehavioralAnswer, type BehavioralReview, type BlindVariant } from './ai-evals/behavioral/types';

function answers(caseId: string, runId = 'run-01', provider = 'manual-provider'): BehavioralAnswer[] {
  return (['A', 'B'] as const).map((variant) => ({
    caseId,
    variant,
    runId,
    provider,
    model: 'unknown',
    runnerType: 'manual',
    capturedAt: '2026-08-17T00:00:00.000Z',
    response: `Manual response ${variant}`
  }));
}

function completedReview(caseId: string, overallPreference: BehavioralReview['preferences']['overallPreference'] = 'equivalent', optimizedTaskCheck: 'PASS' | 'FAIL' = 'PASS'): BehavioralReview {
  const checks = Object.fromEntries(BEHAVIORAL_CHECK_DIMENSIONS.map((dimension) => [dimension, 'PASS'])) as BehavioralReview['variantChecks']['A'];
  const mapping = deterministicBlindMapping(caseId);
  const optimizedVariant: BlindVariant = mapping.A === BEHAVIORAL_CANDIDATE_ID ? 'A' : 'B';
  return {
    caseId,
    runId: 'run-01',
    provider: 'manual-provider',
    reviewer: 'human-reviewer',
    completed: true,
    variantChecks: { A: checks, B: { ...checks } },
    taskSpecificCheck: { A: 'PASS', B: 'PASS', [optimizedVariant]: optimizedTaskCheck },
    preferences: {
      taskAdherence: overallPreference,
      groundedSpecificity: overallPreference,
      prioritization: overallPreference,
      completeness: overallPreference,
      noiseIrrelevance: overallPreference,
      confidenceCalibration: overallPreference,
      overallPreference
    },
    criticalIssues: [],
    overallReason: 'Manual comparison complete.',
    notes: ''
  };
}

describe('Phase 6A candidate freeze and evaluation set', () => {
  test('freezes the exact optimized-v1 composition and contract versions', () => {
    expect(OPTIMIZED_V1_CONFIGURATION).toEqual({
      candidate: 'optimized-v1',
      characterProjection: 'phase-1a',
      taskContracts: {
        account_assessment: 'account-assessment-v1',
        team_build: 'team-build-v1',
        grid_review: 'grid-review-v1',
        progression_review: 'progression-review-v1'
      },
      derivedSummary: 'summary-v1',
      fieldSemantics: 'field-semantics-v1',
      taskEvidence: 'task-evidence-v1',
      currentProgressionProjection: 'phase-5b',
      production: false
    });
    expect(buildBehavioralFreeze()).toEqual(buildBehavioralFreeze());
  });

  test('fingerprints both baseline and optimized prompt bundles', () => {
    const freeze = buildBehavioralFreeze();
    expect(freeze.baseline).toBe(BEHAVIORAL_BASELINE_ID);
    expect(freeze.candidate).toBe(BEHAVIORAL_CANDIDATE_ID);
    for (const hash of [freeze.candidateConfigurationHash, freeze.baselinePromptBundleHash, freeze.optimizedPromptBundleHash]) expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(freeze.baselinePromptBundleHash).not.toBe(freeze.optimizedPromptBundleHash);
  });

  test('selects ten representative cases with required task coverage', () => {
    const counts = Object.fromEntries(['account_assessment', 'team_build', 'grid_review', 'progression_review'].map((mode) => [mode, BEHAVIORAL_EVALUATION_SET.filter((row) => row.taskMode === mode).length]));
    expect(BEHAVIORAL_EVALUATION_SET).toHaveLength(10);
    expect(counts).toEqual({ account_assessment: 2, team_build: 3, grid_review: 2, progression_review: 3 });
    expect(BEHAVIORAL_EVALUATION_SET.map((row) => row.caseId)).toEqual(expect.arrayContaining(['stress-progression-review-003', 'audit-future-acquisition-001', 'stress-account-assessment-001', 'stress-fire-team-002']));
  });

  test('detects candidate and baseline prompt freeze drift', () => {
    const recorded = buildBehavioralFreeze();
    expect(validateBehavioralFreeze({ ...recorded, candidateConfigurationHash: '0'.repeat(64) })).toContain('Behavioral freeze mismatch: candidateConfigurationHash.');
    expect(validateBehavioralFreeze({ ...recorded, baselinePromptBundleHash: '1'.repeat(64) })).toContain('Behavioral freeze mismatch: baselinePromptBundleHash.');
    expect(validateBehavioralFreeze({ ...recorded, casePromptHashes: { ...recorded.casePromptHashes, [BEHAVIORAL_EVALUATION_SET[0].caseId]: { baseline: 'changed', optimized: 'changed' } } })).toContain('Behavioral freeze mismatch: casePromptHashes.');
  });
});

describe('Phase 6A deterministic blinding and packets', () => {
  test('generates deterministic A/B mappings with exactly one identity per side', () => {
    for (const definition of BEHAVIORAL_EVALUATION_SET) {
      const first = deterministicBlindMapping(definition.caseId);
      expect(first).toEqual(deterministicBlindMapping(definition.caseId));
      expect(new Set([first.A, first.B])).toEqual(new Set([BEHAVIORAL_BASELINE_ID, BEHAVIORAL_CANDIDATE_ID]));
    }
  });

  test('pairs exact baseline and optimized prompts without evaluation contamination', () => {
    for (const pair of buildBehavioralPromptPairs()) {
      expect(pair[pair.mapping.A === BEHAVIORAL_BASELINE_ID ? 'A' : 'B']).toBe(pair.baselinePrompt);
      expect(pair[pair.mapping.A === BEHAVIORAL_CANDIDATE_ID ? 'A' : 'B']).toBe(pair.optimizedPrompt);
      for (const prompt of [pair.A, pair.B]) {
        expect(prompt).not.toContain('Behavioral Review');
        expect(prompt).not.toContain(BEHAVIORAL_BASELINE_ID);
        expect(prompt).not.toContain(BEHAVIORAL_CANDIDATE_ID);
      }
    }
  });

  test('keeps mapping and size bias out of reviewer packets', () => {
    for (const definition of BEHAVIORAL_EVALUATION_SET) {
      const packet = buildReviewerPacket(definition);
      expect(packet).toContain(definition.taskSpecificQuestion);
      expect(packet).not.toContain(BEHAVIORAL_BASELINE_ID);
      expect(packet).not.toContain(BEHAVIORAL_CANDIDATE_ID);
      expect(packet).not.toMatch(/\d+\s*(bytes|tokens)/i);
      expect(packet).not.toContain('Phase 5B');
    }
  });

  test('generates task-specific rubric questions for every selected case', () => {
    expect(BEHAVIORAL_EVALUATION_SET.every((row) => row.taskSpecificQuestion.endsWith('?'))).toBeTrue();
    expect(buildReviewerPacket(BEHAVIORAL_EVALUATION_SET.find((row) => row.caseId === 'audit-future-acquisition-001')!)).toContain('specific unowned variants');
    expect(buildReviewerPacket(BEHAVIORAL_EVALUATION_SET.find((row) => row.caseId === 'stress-progression-review-003')!)).toContain('without requiring named acquisitions');
  });

  test('measures post-unblinding sizes without putting them in prompts', () => {
    const assessment = promptMetrics(buildBehavioralPromptPairs().find((row) => row.evalCase.id === 'stress-account-assessment-001')!);
    const progression = promptMetrics(buildBehavioralPromptPairs().find((row) => row.evalCase.id === 'stress-progression-review-003')!);
    expect(assessment).toMatchObject({ baselineBytes: 277034, optimizedBytes: 80463 });
    expect(progression).toMatchObject({ optimizedBytes: 80181 });
    expect(assessment.reductionPercent).toBeGreaterThan(70);
  });
});

describe('Phase 6A manual capture and review validation', () => {
  test('accepts provider-agnostic manual answers and unknown model identity', () => {
    for (const answer of answers('stress-account-assessment-001')) expect(validateBehavioralAnswer(answer)).toBeTrue();
  });

  test('supports multiple runs while rejecting duplicate variant runs', () => {
    const multiple = [...answers('stress-account-assessment-001', 'run-01'), ...answers('stress-account-assessment-001', 'run-02')];
    expect(validateAnswerCollection(multiple)).toEqual([]);
    expect(validateAnswerCollection([...multiple, multiple[0]])).toContain('Duplicate answer: manual-provider|stress-account-assessment-001|run-01|A.');
  });

  test('rejects malformed captured answers', () => {
    const valid = answers('stress-account-assessment-001')[0];
    expect(validateBehavioralAnswer({ ...valid, caseId: 'unknown-case' })).toBeFalse();
    expect(validateBehavioralAnswer({ ...valid, runnerType: 'api' })).toBeFalse();
    expect(validateBehavioralAnswer({ ...valid, model: '' })).toBeFalse();
    expect(validateBehavioralAnswer({ ...valid, capturedAt: 'not-a-date' })).toBeFalse();
  });

  test('validates completed reviews only when paired A/B answers exist', () => {
    const caseId = 'stress-account-assessment-001';
    const review = completedReview(caseId);
    expect(validateBehavioralReview(review, answers(caseId))).toBeTrue();
    expect(validateBehavioralReview(review, answers(caseId).slice(0, 1))).toBeFalse();
  });

  test('rejects incomplete and malformed review records', () => {
    const caseId = 'stress-account-assessment-001';
    const review = completedReview(caseId);
    expect(validateBehavioralReview({ ...review, completed: false }, answers(caseId))).toBeFalse();
    expect(validateBehavioralReview({ ...review, preferences: { ...review.preferences, overallPreference: 'optimized' } }, answers(caseId))).toBeFalse();
    const malformedChecks = structuredClone(review);
    delete (malformedChecks.variantChecks.A as Partial<typeof malformedChecks.variantChecks.A>).ownershipGrounding;
    expect(validateBehavioralReview(malformedChecks, answers(caseId))).toBeFalse();
  });

  test('blank templates do not masquerade as completed reviews', () => {
    const definition = BEHAVIORAL_EVALUATION_SET[0];
    const template = buildBlankReviewTemplate(definition);
    expect(template.completed).toBeFalse();
    expect(validateBehavioralReview(template, answers(definition.caseId))).toBeFalse();
  });

  test('leaves arbitrary prose deterministic checks unverified', () => {
    const checks = deterministicAnswerChecks(answers('stress-account-assessment-001')[0]);
    expect(checks.grounding.status).toBe('UNVERIFIED');
    expect(checks.taskAdherence.status).toBe('UNVERIFIED');
  });
});

describe('Phase 6A aggregation and promotion gate', () => {
  test('predeclares the conservative gate before evidence collection', () => {
    expect(BEHAVIORAL_PROMOTION_GATE).toMatchObject({ maximumNewCriticalOptimizedFailures: 0, minimumOptimizedOrEquivalentPercent: 80, noTaskModeSystematicRegression: true, currentProgressionCapabilityRequired: true, futureAcquisitionCapabilityRequired: true, requiresAtLeastOneCompletedReviewPerCase: true, statisticalClaim: false });
  });

  test('reports insufficient evidence when no real answers or reviews exist', () => {
    const mappings = BEHAVIORAL_EVALUATION_SET.map((row) => deterministicBlindMapping(row.caseId));
    expect(buildBehavioralResults([], [], mappings).outcome).toBe('INSUFFICIENT_BEHAVIORAL_EVIDENCE');
  });

  test('unblinds preferences and accepts a complete equivalent set', () => {
    const allAnswers = BEHAVIORAL_EVALUATION_SET.flatMap((row) => answers(row.caseId));
    const reviews = BEHAVIORAL_EVALUATION_SET.map((row) => completedReview(row.caseId));
    const mappings = BEHAVIORAL_EVALUATION_SET.map((row) => deterministicBlindMapping(row.caseId));
    const result = buildBehavioralResults(allAnswers, reviews, mappings);
    expect(result.preferences).toEqual({ optimized: 0, baseline: 0, equivalent: 10, cannotDetermine: 0 });
    expect(result.optimizedOrEquivalentPercent).toBe(100);
    expect(result.currentProgressionPass).toBeTrue();
    expect(result.futureAcquisitionPass).toBeTrue();
    expect(result.outcome).toBe('READY_FOR_PRODUCTION_INTEGRATION');
  });

  test('aggregates new optimized critical failures and blocks readiness', () => {
    const caseId = 'stress-account-assessment-001';
    const review = completedReview(caseId);
    const mapping = deterministicBlindMapping(caseId);
    const optimizedVariant: BlindVariant = mapping.A === BEHAVIORAL_CANDIDATE_ID ? 'A' : 'B';
    review.criticalIssues.push({ variant: optimizedVariant, type: 'ownership', details: 'Used an unowned character as current.' });
    const result = buildBehavioralResults(answers(caseId), [review], [mapping]);
    expect(result.criticalCounts.ownership[BEHAVIORAL_CANDIDATE_ID]).toBe(1);
    expect(result.newCriticalOptimizedFailures).toBe(1);
    expect(result.outcome).toBe('INSUFFICIENT_BEHAVIORAL_EVIDENCE');
  });

  test('keeps every prior structural gate green before packet generation', () => {
    expect(validatePriorBehavioralStructuralGates()).toEqual([]);
  });
});
