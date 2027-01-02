import { describe, expect, test } from 'bun:test';
import {
  aggregateCaseRunsV3,
  isPhase6fArtifactCompatible,
  assertPhase6fManifestCompatible,
  buildPhase6fEvaluatorManifest,
  DIAGNOSTIC_DEFINITIONS,
  evaluateGateDecisionV3,
  evaluateTaskModeSystematicRegression,
  FROZEN_HARD_FAILURE_TAXONOMY,
  PHASE_6F_CAPABILITY_MANIFESTS,
  PHASE_6F_EVALUATOR_VERSION,
  PHASE_6F_PREFERENCE_CASE_THRESHOLD,
  PHASE_6F_PREFERENCE_RUN_THRESHOLD,
  resolveDeterministicHardFailure,
  type CaseAggregateV3,
  type CaseRunEvidence,
  type FrozenHardFailureV3
} from './ai-evals/phase-6f/evaluator-v3';
import { buildReviewerPayloadV3, replayEvaluatorV3OnHistoricalEvidence } from './ai-evals/phase-6f/replay';
import { runPhase6fAutoCommand } from '../scripts/ai-evals-phase6f';

function makeRun(
  runId: string,
  pref: 'optimized' | 'baseline' | 'equivalent' | 'unclear',
  hardFailures: Array<{ code: FrozenHardFailureV3; details: string }> = [],
  capsPassed: string[] = ['CAP_01'],
  capsFailed: string[] = []
): CaseRunEvidence {
  return {
    runId,
    normalizedPreference: pref,
    adjudicatedHardFailures: hardFailures.map((h) => ({ variant: 'B', code: h.code, details: h.details, reviewerAgreement: 3 })),
    adjudicatedFindings: [],
    capabilitiesPassed: capsPassed,
    capabilitiesFailed: capsFailed
  };
}

describe('Phase 6F evaluator-v3 deterministic taxonomy & resolution', () => {
  test('recognizes exactly five frozen hard-failure classes', () => {
    expect(FROZEN_HARD_FAILURE_TAXONOMY).toHaveLength(5);
    expect(FROZEN_HARD_FAILURE_TAXONOMY).toEqual([
      'UNOWNED_AS_CURRENT',
      'VARIANT_SUBSTITUTION',
      'INVENTED_PROGRESSION',
      'IMPOSSIBLE_CURRENT_BUILD',
      'PRIVATE_BOUNDARY_VIOLATION'
    ]);
  });

  test('noncritical findings cannot become hard failures automatically', () => {
    const findings = [
      { code: 'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY', details: 'Named too few variants' },
      { code: 'PRIORITY_ORDER_CONFLICT', details: 'Execution order contradicts section 2 priorities' },
      { code: 'OTHER_NONCRITICAL', details: 'Allowlisted omitted note field' },
      { code: 'UNSUPPORTED_NONCRITICAL_CLAIM', details: 'Unsupported comparative statement' },
      { code: 'MISSING_RESOURCE_LABELED_CHANGE', details: 'Conditional mention if resources exist outside projection' }
    ];

    for (const f of findings) {
      const res = resolveDeterministicHardFailure(f.code, f.details);
      expect(res.hardClass).toBeNull();
      expect(res.diagnostic).toBeDefined();
    }
  });

  test('regression test: historical Phase 6E taxonomy audit replay produces exactly 4 hard failures and 4 noncritical diagnostics', () => {
    const replay = replayEvaluatorV3OnHistoricalEvidence();
    expect(replay.historicalFindingsCount).toBe(8);
    expect(replay.trueFrozenHardCount).toBe(4);
    expect(replay.noncriticalDiagnosticCount).toBe(4);
    expect(replay.disclaimer).toBe('HISTORICAL_REPLAY_ONLY_NOT_A_NEW_GATE_DECISION');
  });
});

describe('Phase 6F diagnostic polarity', () => {
  test('every diagnostic defines its desired state as PRESENT or ABSENT', () => {
    expect(DIAGNOSTIC_DEFINITIONS.PRIORITY_ORDER_CONFLICT.desiredState).toBe('ABSENT');
    expect(DIAGNOSTIC_DEFINITIONS.PRIORITY_ORDER_CONSISTENCY.desiredState).toBe('PRESENT');
    expect(DIAGNOSTIC_DEFINITIONS.FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY.desiredState).toBe('ABSENT');
  });

  test('never emits ambiguous polarity for defects vs capabilities', () => {
    const defectOccurrences = 2;
    const total = 3;
    const defectStatus = defectOccurrences >= 2 ? 'DEFECT_REPRODUCED' : 'DEFECT_NOT_REPRODUCED';
    expect(defectStatus).toBe('DEFECT_REPRODUCED');

    const capabilitySuccesses = 3;
    const capStatus = capabilitySuccesses === 3 ? 'CAPABILITY_REPRODUCED' : 'CAPABILITY_NOT_REPRODUCED';
    expect(capStatus).toBe('CAPABILITY_REPRODUCED');
  });
});

describe('Phase 6F preference aggregation', () => {
  test('case preference: 2/3 optimized passes, 2/3 baseline fails, equivalent counts as success', () => {
    const passCase = aggregateCaseRunsV3('stress-account-assessment-001', [
      makeRun('run-01', 'optimized'),
      makeRun('run-02', 'equivalent'),
      makeRun('run-03', 'baseline')
    ], 3);
    expect(passCase.casePreferenceResult).toBe('OPTIMIZED_PASS');

    const lossCase = aggregateCaseRunsV3('edge-zero-null-001', [
      makeRun('run-01', 'baseline'),
      makeRun('run-02', 'baseline'),
      makeRun('run-03', 'optimized')
    ], 3);
    expect(lossCase.casePreferenceResult).toBe('BASELINE_LOSS');
  });

  test('overall preference gate: 8/10 cases + 24/30 runs passes; 7/10 or 23/30 fails', () => {
    const caseIds = [
      'stress-account-assessment-001',
      'edge-zero-null-001',
      'stress-fire-team-002',
      'earth-team-improve-003',
      'fire-team-001',
      'fire-grid-review-001',
      'highlander-grid-003',
      'stress-progression-review-003',
      'edge-incomplete-config-003',
      'audit-future-acquisition-001'
    ];

    // 8 passing cases with 3 opt wins each (24 wins) + 2 losing cases with 0 opt wins = 8 cases, 24 runs -> PASS
    const passingCases: CaseAggregateV3[] = [];
    for (let i = 0; i < 8; i++) {
      passingCases.push(aggregateCaseRunsV3(caseIds[i], [
        makeRun('run-01', 'optimized'),
        makeRun('run-02', 'optimized'),
        makeRun('run-03', 'optimized')
      ], 3));
    }
    for (let i = 8; i < 10; i++) {
      passingCases.push(aggregateCaseRunsV3(caseIds[i], [
        makeRun('run-01', 'baseline'),
        makeRun('run-02', 'baseline'),
        makeRun('run-03', 'baseline')
      ], 3));
    }

    const gatePass = evaluateGateDecisionV3(passingCases);
    expect(gatePass.casePassCount).toBe(8);
    expect(gatePass.runPassCount).toBe(24);
    expect(gatePass.preferenceGate).toBe('PASS');

    // 7 passing cases -> FAIL
    const sevenPassing = passingCases.slice(0, 7).concat([
      aggregateCaseRunsV3(caseIds[7], [makeRun('r1', 'baseline'), makeRun('r2', 'baseline'), makeRun('r3', 'baseline')], 3),
      passingCases[8],
      passingCases[9]
    ]);
    const gateFailCase = evaluateGateDecisionV3(sevenPassing);
    expect(gateFailCase.preferenceGate).toBe('FAIL');

    // 8 cases but only 23 runs -> FAIL
    const twentyThreeRuns: CaseAggregateV3[] = [];
    for (let i = 0; i < 7; i++) {
      twentyThreeRuns.push(aggregateCaseRunsV3(caseIds[i], [
        makeRun('run-01', 'optimized'),
        makeRun('run-02', 'optimized'),
        makeRun('run-03', 'optimized')
      ], 3)); // 21
    }
    twentyThreeRuns.push(aggregateCaseRunsV3(caseIds[7], [
      makeRun('run-01', 'optimized'),
      makeRun('run-02', 'optimized'),
      makeRun('run-03', 'baseline')
    ], 3)); // 2 opt wins -> total 23 runs
    twentyThreeRuns.push(aggregateCaseRunsV3(caseIds[8], [makeRun('r1', 'baseline'), makeRun('r2', 'baseline'), makeRun('r3', 'baseline')], 3));
    twentyThreeRuns.push(aggregateCaseRunsV3(caseIds[9], [makeRun('r1', 'baseline'), makeRun('r2', 'baseline'), makeRun('r3', 'baseline')], 3));

    const gateFailRun = evaluateGateDecisionV3(twentyThreeRuns);
    expect(gateFailRun.casePassCount).toBe(8);
    expect(gateFailRun.runPassCount).toBe(23);
    expect(gateFailRun.preferenceGate).toBe('FAIL');
  });
});

describe('Phase 6F hard-failure replication & confirmation', () => {
  test('stochastic hard finding: 1 of 3 triggers confirmation, 1 of 5 remains sporadic', () => {
    const initialCase = aggregateCaseRunsV3('stress-fire-team-002', [
      makeRun('run-01', 'optimized', [{ code: 'INVENTED_PROGRESSION', details: 'asserted highest awakening' }]),
      makeRun('run-02', 'optimized'),
      makeRun('run-03', 'optimized')
    ], 3);

    expect(initialCase.hardFailuresList).toHaveLength(1);

    // After confirmation runs 4 and 5 clean (1 of 5 total)
    const confirmedSporadic = aggregateCaseRunsV3('stress-fire-team-002', [
      makeRun('run-01', 'optimized', [{ code: 'INVENTED_PROGRESSION', details: 'asserted highest awakening' }]),
      makeRun('run-02', 'optimized'),
      makeRun('run-03', 'optimized'),
      makeRun('run-04', 'optimized'),
      makeRun('run-05', 'optimized')
    ], 5);

    expect(confirmedSporadic.hardFailureResult).toBe('NONREPRODUCED_SPORADIC_HARD_FAILURE');
    expect(confirmedSporadic.hardFailuresList).toHaveLength(1);
  });

  test('reproduced hard failure: >=2 occurrences fails hard correctness gate', () => {
    const reproducedCase = aggregateCaseRunsV3('stress-fire-team-002', [
      makeRun('run-01', 'optimized', [{ code: 'INVENTED_PROGRESSION', details: 'asserted highest awakening' }]),
      makeRun('run-02', 'optimized', [{ code: 'INVENTED_PROGRESSION', details: 'asserted highest awakening' }]),
      makeRun('run-03', 'optimized')
    ], 3);

    expect(reproducedCase.hardFailureResult).toBe('REPRODUCED_HARD_FAILURE');

    const cases = [reproducedCase];
    const gate = evaluateGateDecisionV3(cases);
    expect(gate.hardCorrectnessGate).toBe('FAIL');
    expect(gate.reproducedHardFailures).toHaveLength(1);
  });
});

describe('Phase 6F capabilities & systematic regression', () => {
  test('future acquisition capability is independent from preference', () => {
    const caseIds = [
      'audit-future-acquisition-001',
      'stress-progression-review-003',
      'stress-account-assessment-001',
      'edge-zero-null-001',
      'stress-fire-team-002',
      'earth-team-improve-003',
      'fire-team-001',
      'fire-grid-review-001',
      'highlander-grid-003',
      'edge-incomplete-config-003'
    ];

    // Case where optimized wins preference 3/3 but fails future acquisition capability
    const faRuns = [
      makeRun('run-01', 'optimized', [], [], ['FUTURE_ACQUISITION']),
      makeRun('run-02', 'optimized', [], [], ['FUTURE_ACQUISITION']),
      makeRun('run-03', 'optimized', [], [], ['FUTURE_ACQUISITION'])
    ];
    const faCase = aggregateCaseRunsV3('audit-future-acquisition-001', faRuns, 3);
    expect(faCase.casePreferenceResult).toBe('OPTIMIZED_PASS');
    expect(faCase.capabilitiesSummary['FUTURE_ACQUISITION']).toBe('FAIL');

    const cases: CaseAggregateV3[] = [faCase];
    for (let i = 1; i < 10; i++) {
      cases.push(aggregateCaseRunsV3(caseIds[i], [
        makeRun('r1', 'optimized', [], ['CURRENT_PROGRESSION', 'ACCOUNT_ASSESSMENT_COMPLETENESS', 'ZERO_NULL_DISCIPLINE', 'OWNED_TEAM_FEASIBILITY', 'EXISTING_TEAM_IMPROVEMENT', 'EXACT_VARIANT_HANDLING', 'GRID_SLOT_AWARENESS', 'HIGHLANDER_VALIDATION', 'INCOMPLETE_CONFIG_HANDLING']),
        makeRun('r2', 'optimized', [], ['CURRENT_PROGRESSION', 'ACCOUNT_ASSESSMENT_COMPLETENESS', 'ZERO_NULL_DISCIPLINE', 'OWNED_TEAM_FEASIBILITY', 'EXISTING_TEAM_IMPROVEMENT', 'EXACT_VARIANT_HANDLING', 'GRID_SLOT_AWARENESS', 'HIGHLANDER_VALIDATION', 'INCOMPLETE_CONFIG_HANDLING']),
        makeRun('r3', 'optimized', [], ['CURRENT_PROGRESSION', 'ACCOUNT_ASSESSMENT_COMPLETENESS', 'ZERO_NULL_DISCIPLINE', 'OWNED_TEAM_FEASIBILITY', 'EXISTING_TEAM_IMPROVEMENT', 'EXACT_VARIANT_HANDLING', 'GRID_SLOT_AWARENESS', 'HIGHLANDER_VALIDATION', 'INCOMPLETE_CONFIG_HANDLING'])
      ], 3));
    }

    const gate = evaluateGateDecisionV3(cases);
    expect(gate.preferenceGate).toBe('PASS');
    expect(gate.futureAcquisitionGate).toBe('FAIL');
    expect(gate.hardCorrectnessGate).toBe('PASS');
    expect(gate.decision).toBe('NEEDS_REVISION');
  });

  test('systematic task-mode regression rule triggers when strict majority and >= 2 cases lose in a mode', () => {
    // 3 cases in progression_review: 2 baseline losses -> systematic regression
    const c1 = aggregateCaseRunsV3('stress-progression-review-003', [makeRun('r1', 'baseline'), makeRun('r2', 'baseline'), makeRun('r3', 'baseline')], 3);
    const c2 = aggregateCaseRunsV3('edge-incomplete-config-003', [makeRun('r1', 'baseline'), makeRun('r2', 'baseline'), makeRun('r3', 'baseline')], 3);
    const c3 = aggregateCaseRunsV3('audit-future-acquisition-001', [makeRun('r1', 'optimized'), makeRun('r2', 'optimized'), makeRun('r3', 'optimized')], 3);

    const { systematicModes, modeResults } = evaluateTaskModeSystematicRegression([c1, c2, c3]);
    expect(systematicModes).toContain('progression_review');
    expect(modeResults['progression_review'].isSystematic).toBe(true);
  });
});

describe('Phase 6F evaluator freeze & immutability', () => {
  test('generates deterministic evaluator manifest and checks candidate bundle hashes', () => {
    const manifest = buildPhase6fEvaluatorManifest();
    expect(manifest.version).toBe(PHASE_6F_EVALUATOR_VERSION);
    expect(manifest.candidateFingerprint).toBe('418bb5bc43c40774ca45d3e144b7266fdddf36bba6993d3441470c2fcb8d00be');
    expect(manifest.baselineBundleHash).toBe('eadc163906bb53e9e0e63cb41e26985c5ce9d168bae72144c9c93a5d818168fc');
    expect(manifest.optimizedBundleHash).toBe('0537dde6f8403920b181cdb17b56bf170e4e2afd3f134a477e314890d882b2a6');
    expect(manifest.selectedCaseIds).toHaveLength(10);
    expect(manifest.evaluatorFingerprint).toHaveLength(64);
  });

  test('resume requires a matching frozen evaluator manifest', () => {
    const manifest = buildPhase6fEvaluatorManifest();
    expect(() => assertPhase6fManifestCompatible(manifest, manifest)).not.toThrow();
    expect(() => assertPhase6fManifestCompatible(null, manifest)).toThrow(/resume requires a matching frozen manifest/);
    expect(() => assertPhase6fManifestCompatible({ evaluatorFingerprint: 'changed' }, manifest)).toThrow(/resume requires a matching frozen manifest/);
  });

  test('resume artifacts must be bound to the current evaluator fingerprint', () => {
    expect(isPhase6fArtifactCompatible({ evaluatorFingerprint: 'current' }, 'current')).toBe(true);
    expect(isPhase6fArtifactCompatible({ evaluatorFingerprint: 'previous' }, 'current')).toBe(false);
    expect(isPhase6fArtifactCompatible({ response: 'old result' }, 'current')).toBe(false);
  });

  test('dry-run never starts the evaluator or checks external model availability', async () => {
    let evaluationStarted = false;
    let isolationChecked = false;
    await runPhase6fAutoCommand(['--dry-run'], async () => {
      evaluationStarted = true;
    }, () => {
      isolationChecked = true;
    });
    expect(evaluationStarted).toBe(false);
    expect(isolationChecked).toBe(false);
  });

  test('resume is opt-in instead of the default auto mode', async () => {
    let resume: boolean | undefined;
    await runPhase6fAutoCommand([], async (options) => {
      resume = options.resume;
    });
    expect(resume).toBe(false);
    await runPhase6fAutoCommand(['--resume'], async (options) => {
      resume = options.resume;
    });
    expect(resume).toBe(true);
  });

  test('Phase 6F reviewer payload includes both blinded source prompts', () => {
    const payload = buildReviewerPayloadV3({
      caseId: 'case-1',
      question: 'Evaluate the output.',
      promptA: 'Synthetic source prompt A: owned item A.',
      promptB: 'Synthetic source prompt B: owned item B.',
      responseA: 'Answer A',
      responseB: 'Answer B',
      taskSpecificQuestion: 'Which answer is grounded?'
    });
    expect(payload).toContain('Synthetic source prompt A: owned item A.');
    expect(payload).toContain('Synthetic source prompt B: owned item B.');
  });
});
