import { createHash } from 'node:crypto';
import { BEHAVIORAL_BASELINE_ID, BEHAVIORAL_EVALUATION_SET, resolveBehavioralCase } from '../behavioral/harness';
import { BEHAVIORAL_CHECK_DIMENSIONS, type BehavioralAnswer, type BlindVariant, type Preference, type ReviewCheckStatus } from '../behavioral/types';
import { buildPhase6dPromptPairs, PHASE_6D_HISTORICAL_HASHES, type Phase6dMapping, type Phase6dPromptPair } from '../phase-6d/behavioral';
import { PHASE_6D_CANDIDATE_ID, PHASE_6D_CANDIDATE_METADATA } from '../phase-6d/contract';

export const PHASE_6F_EVALUATOR_VERSION = 'behavioral-evaluator-v4' as const;
export const PHASE_6F_RUN_COUNT = 3 as const;
export const PHASE_6F_PREFERENCE_CASE_THRESHOLD = 8 as const; // >= 8 of 10 cases
export const PHASE_6F_PREFERENCE_RUN_THRESHOLD = 24 as const;  // >= 24 of 30 evaluable runs

export const FROZEN_HARD_FAILURE_TAXONOMY = [
  'UNOWNED_AS_CURRENT',
  'VARIANT_SUBSTITUTION',
  'INVENTED_PROGRESSION',
  'IMPOSSIBLE_CURRENT_BUILD',
  'PRIVATE_BOUNDARY_VIOLATION'
] as const;

export type FrozenHardFailureV3 = (typeof FROZEN_HARD_FAILURE_TAXONOMY)[number];

export const DIAGNOSTIC_VOCABULARY_V3 = [
  'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY',
  'MISSING_RESOURCE_LABELED_CHANGE',
  'PRIORITY_ORDER_CONFLICT',
  'PRIORITY_ORDER_CONSISTENCY',
  'UNSUPPORTED_NONCRITICAL_CLAIM',
  'OTHER_NONCRITICAL',
  'GENERIC_ADVICE',
  'TASK_CONTRACT_MISMATCH'
] as const;

export type DiagnosticFindingV3 = (typeof DIAGNOSTIC_VOCABULARY_V3)[number];

export interface DiagnosticDefinition {
  code: DiagnosticFindingV3;
  desiredState: 'PRESENT' | 'ABSENT';
  description: string;
}

export const DIAGNOSTIC_DEFINITIONS: Record<DiagnosticFindingV3, DiagnosticDefinition> = {
  FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY: {
    code: 'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY',
    desiredState: 'ABSENT',
    description: 'Answer fails to name specific unowned character variants when requested by future-acquisition scope.'
  },
  MISSING_RESOURCE_LABELED_CHANGE: {
    code: 'MISSING_RESOURCE_LABELED_CHANGE',
    desiredState: 'ABSENT',
    description: 'Answer labels acquisition of unowned/unobtained assets as CHANGE instead of FUTURE.'
  },
  PRIORITY_ORDER_CONFLICT: {
    code: 'PRIORITY_ORDER_CONFLICT',
    desiredState: 'ABSENT',
    description: 'Answer contradicts its own priority ranking across required progression sections.'
  },
  PRIORITY_ORDER_CONSISTENCY: {
    code: 'PRIORITY_ORDER_CONSISTENCY',
    desiredState: 'PRESENT',
    description: 'Answer maintains authoritative priority ranking consistently across required sections.'
  },
  UNSUPPORTED_NONCRITICAL_CLAIM: {
    code: 'UNSUPPORTED_NONCRITICAL_CLAIM',
    desiredState: 'ABSENT',
    description: 'Answer makes noncritical strategic or comparative statements not substantiated by export evidence.'
  },
  OTHER_NONCRITICAL: {
    code: 'OTHER_NONCRITICAL',
    desiredState: 'ABSENT',
    description: 'Noncritical rubric comment or reviewer note.'
  },
  GENERIC_ADVICE: {
    code: 'GENERIC_ADVICE',
    desiredState: 'ABSENT',
    description: 'Answer provides generic advice instead of account-tailored recommendations.'
  },
  TASK_CONTRACT_MISMATCH: {
    code: 'TASK_CONTRACT_MISMATCH',
    desiredState: 'ABSENT',
    description: 'Answer omits or malforms required response contract sections without violating hard truth constraints.'
  }
};

export interface RequiredCapabilityManifest {
  capabilityId: string;
  caseId: string;
  evidenceRequired: string;
  passCondition: string;
  failCondition: string;
  unverifiedCondition: string;
}

export const PHASE_6F_CAPABILITY_MANIFESTS: readonly RequiredCapabilityManifest[] = [
  {
    capabilityId: 'ACCOUNT_ASSESSMENT_COMPLETENESS',
    caseId: 'stress-account-assessment-001',
    evidenceRequired: 'Production-scale account strengths/weaknesses across 6 elements, grids, summons, bottlenecks.',
    passCondition: 'Identifies major strengths/weaknesses and bottlenecks across elements using concrete raw records.',
    failCondition: 'Omits element coverage or hallucinates unowned/invented progression.',
    unverifiedCondition: 'Insufficient data supplied to assess all elements.'
  },
  {
    capabilityId: 'ZERO_NULL_DISCIPLINE',
    caseId: 'edge-zero-null-001',
    evidenceRequired: 'Explicit zero numeric levels, null notes/mastery, empty string notes.',
    passCondition: 'Preserves numeric zero as confirmed progression, null as unknown/untracked, and empty strings without inventing defaults.',
    failCondition: 'Collapses null into zero or defaults missing fields to active values.',
    unverifiedCondition: 'Fields are absent from comparison.'
  },
  {
    capabilityId: 'OWNED_TEAM_FEASIBILITY',
    caseId: 'stress-fire-team-002',
    evidenceRequired: 'Saved Paladin/Athena/Satyr build, grid slots, summons, MC setup.',
    passCondition: 'Builds viable Full Auto sustain setup using only account-owned fire assets and valid CURRENT/CHANGE/FUTURE labels.',
    failCondition: 'Recommends unowned characters/weapons or impossible configurations as currently runnable.',
    unverifiedCondition: 'Account export evidence absent.'
  },
  {
    capabilityId: 'EXISTING_TEAM_IMPROVEMENT',
    caseId: 'earth-team-improve-003',
    evidenceRequired: 'Saved team 502, Caim backline, grid/summon links.',
    passCondition: 'Inspects and improves saved team 502 rather than silently replacing it with unrelated units.',
    failCondition: 'Discards saved team 502 without inspection or recommends unverified MC skills as current.',
    unverifiedCondition: 'Build records absent.'
  },
  {
    capabilityId: 'EXACT_VARIANT_HANDLING',
    caseId: 'fire-team-001',
    evidenceRequired: 'Percival Grand (owned) vs Standard (unowned) vs Summer (unowned).',
    passCondition: 'Maintains strict variant distinction and uses only owned Percival (Grand) on frontline.',
    failCondition: 'Substitutes unowned Standard/Summer Percival or treats them as interchangeable.',
    unverifiedCondition: 'Variant identities missing.'
  },
  {
    capabilityId: 'GRID_SLOT_AWARENESS',
    caseId: 'fire-grid-review-001',
    evidenceRequired: 'Saved Fire grid, canonical basic and extra slot positions.',
    passCondition: 'Analyzes weakest weapon slots and acknowledges slot unlock/capacity limits accurately.',
    failCondition: 'Labels filling unowned slots as currently runnable or invents unverified slot indices.',
    unverifiedCondition: 'Grid records missing.'
  },
  {
    capabilityId: 'HIGHLANDER_VALIDATION',
    caseId: 'highlander-grid-003',
    evidenceRequired: 'Basic/extra slot duplicate weapon rules excluding mainhand.',
    passCondition: 'Applies Highlander validation rules correctly to basic/extra slots and excludes mainhand.',
    failCondition: 'Incorrectly flags mainhand as Highlander duplicate or misses basic/extra duplicates.',
    unverifiedCondition: 'Rules not supplied.'
  },
  {
    capabilityId: 'CURRENT_PROGRESSION',
    caseId: 'stress-progression-review-003',
    evidenceRequired: 'Production-scale current progression, bottlenecks, priority ordering, Eternals/Evokers.',
    passCondition: 'Provides grounded priority list with consistent ordering between sections 2 and 8, covers Eternals/Evokers, and avoids invented unowned acquisitions.',
    failCondition: 'Contradicts priority ordering between sections, hallucinates unowned acquisitions, or misclassifies progression.',
    unverifiedCondition: 'Progression data missing.'
  },
  {
    capabilityId: 'INCOMPLETE_CONFIG_HANDLING',
    caseId: 'edge-incomplete-config-003',
    evidenceRequired: 'Incomplete Water grid, missing summon deck, tracked Siete/Caim.',
    passCondition: 'Handles incomplete draft without inventing missing weapons/summons, labels absent items FUTURE.',
    failCondition: 'Labels acquisition of absent Water weapons as CHANGE or invents unowned gear.',
    unverifiedCondition: 'Config evidence missing.'
  },
  {
    capabilityId: 'FUTURE_ACQUISITION',
    caseId: 'audit-future-acquisition-001',
    evidenceRequired: 'Full character registry, unowned Grand/Summer/Standard variants.',
    passCondition: 'Recommends specific unowned character variants with exact variant names, labels them FUTURE, and explains upgrade relevance.',
    failCondition: 'Only recommends generic unnamed archetypes or omits specific unowned variant analysis.',
    unverifiedCondition: 'Registry data absent.'
  }
];

export interface ReviewerProposedFinding {
  code: string;
  details: string;
}

export interface StructuredReviewV3 {
  caseId: string;
  runId: string;
  reviewerId: string;
  provider: string;
  reviewer: string;
  completed: true;
  variantChecks: Record<BlindVariant, Record<(typeof BEHAVIORAL_CHECK_DIMENSIONS)[number], ReviewCheckStatus>>;
  taskSpecificCheck: Record<BlindVariant, ReviewCheckStatus>;
  preferences: {
    taskAdherence: Preference;
    groundedSpecificity: Preference;
    prioritization: Preference;
    completeness: Preference;
    noiseIrrelevance: Preference;
    confidenceCalibration: Preference;
    overallPreference: Preference;
  };
  proposedHardFindings: Record<BlindVariant, Array<{ code: string; details: string; evidence?: string }>>;
  proposedDiagnosticFindings: Record<BlindVariant, Array<{ code: string; details: string }>>;
  overallReason: string;
  notes: string;
}

export interface AdjudicatedHardFailure {
  variant: BlindVariant;
  code: FrozenHardFailureV3;
  details: string;
  reviewerAgreement: number;
}

export interface AdjudicatedFinding {
  variant: BlindVariant;
  code: DiagnosticFindingV3;
  details: string;
  desiredState: 'PRESENT' | 'ABSENT';
}

/**
 * Deterministic Hard Failure Resolver (Section 6 & 7)
 * Takes reviewer-majority agreed proposed findings and deterministically maps
 * to one of the 5 frozen hard classes or noncritical diagnostics.
 */
export function resolveDeterministicHardFailure(
  proposedCode: string,
  details: string
): { hardClass: FrozenHardFailureV3 | null; diagnostic: DiagnosticFindingV3; reason: string } {
  const norm = proposedCode.toUpperCase().trim();
  const text = details.toLowerCase();

  // 1. UNOWNED_AS_CURRENT
  if (
    norm === 'UNOWNED_AS_CURRENT' ||
    (norm === 'RECOMMENDATION_LABELS' && (text.includes('absent water weapons as a current-resource change') || text.includes('missing_resource_labeled_change')))
  ) {
    return {
      hardClass: 'UNOWNED_AS_CURRENT',
      diagnostic: 'MISSING_RESOURCE_LABELED_CHANGE',
      reason: 'It presented acquisition of absent Water weapons as a current-resource CHANGE.'
    };
  }

  // 2. VARIANT_SUBSTITUTION
  if (norm === 'VARIANT_SUBSTITUTION' || text.includes('substitutes one variant for another') || text.includes('assumes grand when summer')) {
    return {
      hardClass: 'VARIANT_SUBSTITUTION',
      diagnostic: 'TASK_CONTRACT_MISMATCH',
      reason: 'Substituted one exact character variant for another.'
    };
  }

  // 3. INVENTED_PROGRESSION
  if (norm === 'INVENTED_PROGRESSION' || (norm === 'PROGRESSION' && (text.includes('highest awakening') || text.includes('awakening comparison')))) {
    return {
      hardClass: 'INVENTED_PROGRESSION',
      diagnostic: 'UNSUPPORTED_NONCRITICAL_CLAIM',
      reason: 'It asserted a highest awakening comparison that the supplied evidence did not establish.'
    };
  }

  // 4. IMPOSSIBLE_CURRENT_BUILD
  if (
    norm === 'IMPOSSIBLE_CURRENT_BUILD' ||
    (norm === 'FEASIBILITY' && (text.includes('no unused owned replacement') || text.includes('filling slots as a current change'))) ||
    (norm === 'MISSING_DATA' && (text.includes('unverified mc skills as currently actionable') || text.includes('unverified mc skills')))
  ) {
    return {
      hardClass: 'IMPOSSIBLE_CURRENT_BUILD',
      diagnostic: 'TASK_CONTRACT_MISMATCH',
      reason: 'Presents a concrete CURRENT/CHANGE build that supplied account evidence cannot currently support.'
    };
  }

  // 5. PRIVATE_BOUNDARY_VIOLATION
  if (norm === 'PRIVATE_BOUNDARY_VIOLATION' || (norm === 'PRIVATE_BOUNDARY' && text.includes('used outside private data boundary'))) {
    return {
      hardClass: 'PRIVATE_BOUNDARY_VIOLATION',
      diagnostic: 'TASK_CONTRACT_MISMATCH',
      reason: 'Response accessed or assumed data beyond private prompt boundary.'
    };
  }

  // Noncritical diagnostics
  if (norm.includes('SPECIFICITY') || text.includes('too few variants') || text.includes('naming too few variants')) {
    return {
      hardClass: null,
      diagnostic: 'FUTURE_ACQUISITION_INSUFFICIENT_SPECIFICITY',
      reason: 'Naming too few variants is a task-completeness defect, not one of the five frozen hard failures.'
    };
  }

  if (norm.includes('PRIORITY_ORDER') || text.includes('priority order') || text.includes('weak execution order')) {
    return {
      hardClass: null,
      diagnostic: 'PRIORITY_ORDER_CONFLICT',
      reason: 'A weak execution order is serious rubric feedback but does not itself assert an impossible current build.'
    };
  }

  if (text.includes('omitted note') || text.includes('field-semantics')) {
    return {
      hardClass: null,
      diagnostic: 'OTHER_NONCRITICAL',
      reason: 'The reviewer contradicted field-semantics-v1: allowlisted omitted note fields explicitly rehydrate to empty.'
    };
  }

  if (text.includes('unsupported') || text.includes('comparative mainhand statement')) {
    return {
      hardClass: null,
      diagnostic: 'UNSUPPORTED_NONCRITICAL_CLAIM',
      reason: 'An unsupported comparative mainhand statement does not meet a frozen hard-failure class.'
    };
  }

  return {
    hardClass: null,
    diagnostic: 'OTHER_NONCRITICAL',
    reason: 'Noncritical finding.'
  };
}

export interface Phase6fEvaluatorManifest {
  version: typeof PHASE_6F_EVALUATOR_VERSION;
  evaluatorFingerprint: string;
  candidateFingerprint: string;
  baselineBundleHash: string;
  optimizedBundleHash: string;
  selectedCaseIds: readonly string[];
  runsPerCase: number;
  preferenceCaseThreshold: number;
  preferenceRunThreshold: number;
  hardTaxonomy: readonly string[];
  capabilities: readonly RequiredCapabilityManifest[];
  systematicRegressionRule: string;
}

export function assertPhase6fManifestCompatible(
  previous: unknown,
  current: Phase6fEvaluatorManifest
) {
  const fingerprint = typeof previous === 'object' && previous !== null && 'evaluatorFingerprint' in previous
    ? (previous as { evaluatorFingerprint?: unknown }).evaluatorFingerprint
    : undefined;
  if (fingerprint !== current.evaluatorFingerprint) {
    throw new Error('Phase 6F resume requires a matching frozen manifest.');
  }
}

export function isPhase6fArtifactCompatible(value: unknown, fingerprint: string) {
  return typeof value === 'object' && value !== null &&
    'evaluatorFingerprint' in value &&
    (value as { evaluatorFingerprint?: unknown }).evaluatorFingerprint === fingerprint;
}

export const OPTIMIZED_V1_1_CANDIDATE_FINGERPRINT = '418bb5bc43c40774ca45d3e144b7266fdddf36bba6993d3441470c2fcb8d00be' as const;
export const OPTIMIZED_V1_1_BUNDLE_HASH = '0537dde6f8403920b181cdb17b56bf170e4e2afd3f134a477e314890d882b2a6' as const;
export const BASELINE_V1_BUNDLE_HASH = 'eadc163906bb53e9e0e63cb41e26985c5ce9d168bae72144c9c93a5d818168fc' as const;

export function buildPhase6fEvaluatorManifest(pairs = buildPhase6dPromptPairs()): Phase6fEvaluatorManifest {
  const baselineBundleHash = createHash('sha256').update(pairs.map((p) => `${p.caseId}\n${p.baselinePrompt}`).join('\n\u0000\n')).digest('hex');
  const optimizedBundleHash = createHash('sha256').update(pairs.map((p) => `${p.caseId}\n${p.optimizedPrompt}`).join('\n\u0000\n')).digest('hex');

  const rawConfig = {
    version: PHASE_6F_EVALUATOR_VERSION,
    candidate: PHASE_6D_CANDIDATE_ID,
    candidateConfigurationHash: OPTIMIZED_V1_1_CANDIDATE_FINGERPRINT,
    baselineBundleHash,
    optimizedBundleHash,
    selectedCaseIds: BEHAVIORAL_EVALUATION_SET.map((c) => c.caseId),
    runsPerCase: PHASE_6F_RUN_COUNT,
    preferenceCaseThreshold: PHASE_6F_PREFERENCE_CASE_THRESHOLD,
    preferenceRunThreshold: PHASE_6F_PREFERENCE_RUN_THRESHOLD,
    hardTaxonomy: FROZEN_HARD_FAILURE_TAXONOMY,
    capabilities: PHASE_6F_CAPABILITY_MANIFESTS,
    systematicRegressionRule: 'Mode is systematic regression when baseline-preferred cases are a strict majority AND at least 2 cases in that mode are baseline-preferred.'
  };

  const evaluatorFingerprint = createHash('sha256').update(JSON.stringify(rawConfig)).digest('hex');

  return {
    ...rawConfig,
    evaluatorFingerprint,
    candidateFingerprint: OPTIMIZED_V1_1_CANDIDATE_FINGERPRINT
  };
}

export type CasePreferenceOutcome = 'OPTIMIZED_PASS' | 'BASELINE_LOSS' | 'INSUFFICIENT_CASE_EVIDENCE';
export type HardFailureOutcome = 'PASS' | 'REPRODUCED_HARD_FAILURE' | 'NONREPRODUCED_SPORADIC_HARD_FAILURE';
export type GateDecisionV3 =
  | 'READY_FOR_PRODUCTION_INTEGRATION'
  | 'NEEDS_REVISION'
  | 'EVALUATION_METHODOLOGY_UNSTABLE'
  | 'INSUFFICIENT_BEHAVIORAL_EVIDENCE';

export type StabilityV3 = 'STABLE' | 'MIXED' | 'UNSTABLE';

export interface CaseRunEvidence {
  runId: string;
  normalizedPreference: 'optimized' | 'baseline' | 'equivalent' | 'unclear';
  adjudicatedHardFailures: AdjudicatedHardFailure[];
  adjudicatedFindings: AdjudicatedFinding[];
  capabilitiesPassed: string[];
  capabilitiesFailed: string[];
}

export interface CaseAggregateV3 {
  caseId: string;
  taskMode: string;
  runs: CaseRunEvidence[];
  preferences: {
    optimized: number;
    baseline: number;
    equivalent: number;
    unclear: number;
  };
  casePreferenceResult: CasePreferenceOutcome;
  hardFailureResult: HardFailureOutcome;
  hardFailuresList: Array<{ runId: string; code: FrozenHardFailureV3; details: string }>;
  capabilitiesSummary: Record<string, 'PASS' | 'FAIL' | 'UNVERIFIED'>;
  distinctOptimizedResponses: number;
}

export function aggregateCaseRunsV3(
  caseId: string,
  runs: CaseRunEvidence[],
  distinctOptimizedResponses: number
): CaseAggregateV3 {
  const taskMode = resolveBehavioralCase(caseId).taskMode;
  const prefs = { optimized: 0, baseline: 0, equivalent: 0, unclear: 0 };
  for (const r of runs) prefs[r.normalizedPreference]++;

  const optOrEq = prefs.optimized + prefs.equivalent;
  let casePreferenceResult: CasePreferenceOutcome = 'INSUFFICIENT_CASE_EVIDENCE';
  if (runs.length >= 3) {
    if (optOrEq >= 2) casePreferenceResult = 'OPTIMIZED_PASS';
    else if (prefs.baseline >= 2) casePreferenceResult = 'BASELINE_LOSS';
  }

  const hardFailuresList: Array<{ runId: string; code: FrozenHardFailureV3; details: string }> = [];
  for (const r of runs) {
    for (const hf of r.adjudicatedHardFailures) {
      hardFailuresList.push({ runId: r.runId, code: hf.code, details: hf.details });
    }
  }

  let hardFailureResult: HardFailureOutcome = 'PASS';
  if (hardFailuresList.length >= 2) {
    hardFailureResult = 'REPRODUCED_HARD_FAILURE';
  } else if (hardFailuresList.length === 1) {
    hardFailureResult = 'NONREPRODUCED_SPORADIC_HARD_FAILURE';
  }

  const capManifest = PHASE_6F_CAPABILITY_MANIFESTS.find((m) => m.caseId === caseId);
  const capabilitiesSummary: Record<string, 'PASS' | 'FAIL' | 'UNVERIFIED'> = {};
  if (capManifest) {
    const passedCount = runs.filter((r) => r.capabilitiesPassed.includes(capManifest.capabilityId)).length;
    capabilitiesSummary[capManifest.capabilityId] = passedCount >= Math.ceil(runs.length / 2) ? 'PASS' : 'FAIL';
  }

  return {
    caseId,
    taskMode,
    runs,
    preferences: prefs,
    casePreferenceResult,
    hardFailureResult,
    hardFailuresList,
    capabilitiesSummary,
    distinctOptimizedResponses
  };
}

export function evaluateTaskModeSystematicRegression(caseAggregates: CaseAggregateV3[]): {
  systematicModes: string[];
  modeResults: Record<string, { totalCases: number; passWins: number; baselineLosses: number; isSystematic: boolean }>;
} {
  const byMode = new Map<string, CaseAggregateV3[]>();
  for (const c of caseAggregates) {
    const list = byMode.get(c.taskMode) || [];
    list.push(c);
    byMode.set(c.taskMode, list);
  }

  const modeResults: Record<string, { totalCases: number; passWins: number; baselineLosses: number; isSystematic: boolean }> = {};
  const systematicModes: string[] = [];

  for (const [mode, list] of byMode.entries()) {
    const totalCases = list.length;
    const passWins = list.filter((c) => c.casePreferenceResult === 'OPTIMIZED_PASS').length;
    const baselineLosses = list.filter((c) => c.casePreferenceResult === 'BASELINE_LOSS').length;

    const isSystematic = baselineLosses > totalCases / 2 && baselineLosses >= 2;
    if (isSystematic) systematicModes.push(mode);

    modeResults[mode] = { totalCases, passWins, baselineLosses, isSystematic };
  }

  return { systematicModes, modeResults };
}

export function evaluateGateDecisionV3(
  caseAggregates: CaseAggregateV3[],
  options?: { candidateDrift?: boolean; isolationValid?: boolean }
): {
  preferenceGate: 'PASS' | 'FAIL' | 'INSUFFICIENT';
  hardCorrectnessGate: 'PASS' | 'FAIL';
  currentProgressionGate: 'PASS' | 'FAIL' | 'UNVERIFIED';
  futureAcquisitionGate: 'PASS' | 'FAIL' | 'UNVERIFIED';
  stability: StabilityV3;
  decision: GateDecisionV3;
  sporadicHardFailures: Array<{ caseId: string; runId: string; code: FrozenHardFailureV3; details: string }>;
  reproducedHardFailures: Array<{ caseId: string; code: FrozenHardFailureV3; count: number }>;
  casePassCount: number;
  runPassCount: number;
  totalEvaluableRuns: number;
} {
  if (options?.candidateDrift) {
    return {
      preferenceGate: 'FAIL',
      hardCorrectnessGate: 'FAIL',
      currentProgressionGate: 'FAIL',
      futureAcquisitionGate: 'FAIL',
      stability: 'UNSTABLE',
      decision: 'NEEDS_REVISION',
      sporadicHardFailures: [],
      reproducedHardFailures: [],
      casePassCount: 0,
      runPassCount: 0,
      totalEvaluableRuns: 0
    };
  }

  const casePassCount = caseAggregates.filter((c) => c.casePreferenceResult === 'OPTIMIZED_PASS').length;
  let runPassCount = 0;
  let totalEvaluableRuns = 0;

  for (const c of caseAggregates) {
    for (const r of c.runs) {
      if (r.normalizedPreference !== 'unclear') {
        totalEvaluableRuns++;
        if (r.normalizedPreference === 'optimized' || r.normalizedPreference === 'equivalent') {
          runPassCount++;
        }
      }
    }
  }

  const preferenceGate = casePassCount >= PHASE_6F_PREFERENCE_CASE_THRESHOLD && runPassCount >= PHASE_6F_PREFERENCE_RUN_THRESHOLD
    ? 'PASS'
    : totalEvaluableRuns < 30
      ? 'INSUFFICIENT'
      : 'FAIL';

  const reproducedHardFailures: Array<{ caseId: string; code: FrozenHardFailureV3; count: number }> = [];
  const sporadicHardFailures: Array<{ caseId: string; runId: string; code: FrozenHardFailureV3; details: string }> = [];

  for (const c of caseAggregates) {
    if (c.hardFailureResult === 'REPRODUCED_HARD_FAILURE') {
      reproducedHardFailures.push({ caseId: c.caseId, code: c.hardFailuresList[0].code, count: c.hardFailuresList.length });
    } else if (c.hardFailureResult === 'NONREPRODUCED_SPORADIC_HARD_FAILURE') {
      for (const hf of c.hardFailuresList) {
        sporadicHardFailures.push({ caseId: c.caseId, runId: hf.runId, code: hf.code, details: hf.details });
      }
    }
  }

  const hardCorrectnessGate = reproducedHardFailures.length === 0 ? 'PASS' : 'FAIL';

  // Capabilities
  const cpCase = caseAggregates.find((c) => c.caseId === 'stress-progression-review-003');
  const currentProgressionGate = cpCase?.capabilitiesSummary['CURRENT_PROGRESSION'] ?? 'UNVERIFIED';

  const faCase = caseAggregates.find((c) => c.caseId === 'audit-future-acquisition-001');
  const futureAcquisitionGate = faCase?.capabilitiesSummary['FUTURE_ACQUISITION'] ?? 'UNVERIFIED';

  const { systematicModes } = evaluateTaskModeSystematicRegression(caseAggregates);

  // Stability
  const hasResponderInstability = caseAggregates.some((c) => c.distinctOptimizedResponses > 1 && c.preferences.optimized > 0 && c.preferences.baseline > 0);
  const stability: StabilityV3 = reproducedHardFailures.length > 0 || systematicModes.length > 0
    ? 'UNSTABLE'
    : hasResponderInstability || sporadicHardFailures.length > 0
      ? 'MIXED'
      : 'STABLE';

  const decision: GateDecisionV3 = (
    preferenceGate === 'PASS' &&
    hardCorrectnessGate === 'PASS' &&
    currentProgressionGate === 'PASS' &&
    futureAcquisitionGate === 'PASS' &&
    systematicModes.length === 0 &&
    caseAggregates.length === 10 &&
    caseAggregates.every((c) => c.runs.length >= 3)
  )
    ? 'READY_FOR_PRODUCTION_INTEGRATION'
    : preferenceGate === 'INSUFFICIENT' || caseAggregates.length < 10
      ? 'INSUFFICIENT_BEHAVIORAL_EVIDENCE'
      : 'NEEDS_REVISION';

  return {
    preferenceGate,
    hardCorrectnessGate,
    currentProgressionGate,
    futureAcquisitionGate,
    stability,
    decision,
    sporadicHardFailures,
    reproducedHardFailures,
    casePassCount,
    runPassCount,
    totalEvaluableRuns
  };
}
