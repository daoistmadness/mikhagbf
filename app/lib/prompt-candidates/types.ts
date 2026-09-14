// [app/lib/prompt-candidates/types.ts]
// [AI Prompt Candidate Registry — Phase 7B: evaluation-only candidate comparison]
// [Tech Stack: TanStack Start / Cloudflare Workers]

// ---------------------------------------------------------------------------
// Evaluation waiver note (Phase 7B)
//
// optimized-v1.1 remains an evaluation-only candidate under explicit operator
// evaluation authorization. Phase 6F.1 behavioral evaluation remains
// incomplete due to external provider quota exhaustion; the behavioral gate
// status has NOT been changed to READY_FOR_PRODUCTION_INTEGRATION. This waiver
// does not authorize production selection. The production resolver fails closed
// to baseline-full-v1. Candidate bytes are unchanged.
// ---------------------------------------------------------------------------

export const AI_PROMPT_CANDIDATE_IDS = [
  'baseline-full-v1',
  'optimized-v1.1'
] as const;

export type AiPromptCandidateId = (typeof AI_PROMPT_CANDIDATE_IDS)[number];

/**
 * Code-default evaluation candidate. This is not the production default.
 * Evaluation comparison can select baseline-full-v1 explicitly.
 */
export const DEFAULT_AI_PROMPT_CANDIDATE: AiPromptCandidateId = 'optimized-v1.1';

export type CandidateEligibility = 'production' | 'evaluation-only' | 'disabled';

export type BehavioralGateStatus =
  | 'READY_FOR_PRODUCTION_INTEGRATION'
  | 'INSUFFICIENT_BEHAVIORAL_EVIDENCE'
  | 'NEEDS_REVISION'
  | 'EVALUATION_METHODOLOGY_UNSTABLE';

export type PromotionAuthorization =
  | 'STANDARD_BEHAVIORAL_GATE'
  | 'OPERATOR_EVALUATION_WAIVER';

export interface AiPromptCandidateDescriptor {
  id: AiPromptCandidateId;
  version: string;
  eligibility: CandidateEligibility;
  default: boolean;
  runtimeSelectable: boolean;
  /**
   * Truthful behavioral gate status — NOT changed by promotion.
   * Phase 6F.1 remains INSUFFICIENT due to provider quota exhaustion.
   */
  behavioralGate: BehavioralGateStatus;
  /**
   * Authorization metadata — separate from behavioral gate.
   * OPERATOR_EVALUATION_WAIVER records evaluation-only acceptance and does not
   * authorize production runtime selection.
   */
  promotionAuthorization: PromotionAuthorization;
  description: string;
  rollbackCandidate?: AiPromptCandidateId;
  fingerprint?: string;
  bundleHash?: string;
}

export const AI_PROMPT_CANDIDATE_REGISTRY: Record<AiPromptCandidateId, AiPromptCandidateDescriptor> = {
  'baseline-full-v1': {
    id: 'baseline-full-v1',
    version: '1.0.0',
    eligibility: 'production',
    default: false,
    runtimeSelectable: true,
    behavioralGate: 'READY_FOR_PRODUCTION_INTEGRATION',
    promotionAuthorization: 'STANDARD_BEHAVIORAL_GATE',
    description: 'Current production baseline export prompt with unprojected raw account state. Immediate rollback target.',
    bundleHash: 'eadc163906bb53e9e0e63cb41e26985c5ce9d168bae72144c9c93a5d818168fc'
  },
  'optimized-v1.1': {
    id: 'optimized-v1.1',
    version: '1.1.0',
    eligibility: 'evaluation-only',
    default: true,
    runtimeSelectable: false,
    /**
     * Behavioral gate remains INSUFFICIENT — Phase 6F.1 prospective runs
     * were halted by external provider quota exhaustion after 2 of 3 cases.
     * Do NOT change this to READY_FOR_PRODUCTION_INTEGRATION until
     * Phase 6F.1 is resumed and passes the frozen evaluator-v3 gate.
     */
    behavioralGate: 'INSUFFICIENT_BEHAVIORAL_EVIDENCE',
    /**
     * Evaluation is authorized by an explicit operator waiver, NOT by
     * behavioral gate passage. This does not authorize production selection.
     */
    promotionAuthorization: 'OPERATOR_EVALUATION_WAIVER',
    description: 'Evaluation-only optimized candidate with character projection, derived summary, sparse field semantics, task evidence projection, and repaired progression contract.',
    rollbackCandidate: 'baseline-full-v1',
    fingerprint: '418bb5bc43c40774ca45d3e144b7266fdddf36bba6993d3441470c2fcb8d00be',
    bundleHash: '0537dde6f8403920b181cdb17b56bf170e4e2afd3f134a477e314890d882b2a6'
  }
};

export interface CandidateResolutionContext {
  environment?: 'production' | 'development' | 'test';
  allowTestCandidates?: boolean;
}

/**
 * Resolves a candidate for evaluation/comparison (tests / CLI).
 * Does NOT read environment variables — use resolveRuntimeCandidate for the
 * production-safe resolver.
 *
 * Invalid values throw loudly; they never silently select an unknown pipeline.
 */
export function resolveAiPromptCandidate(
  requestedCandidate?: string | null,
  context?: CandidateResolutionContext
): AiPromptCandidateId {
  if (!requestedCandidate) {
    return DEFAULT_AI_PROMPT_CANDIDATE;
  }

  if (!AI_PROMPT_CANDIDATE_IDS.includes(requestedCandidate as AiPromptCandidateId)) {
    throw new Error(`Unknown AI prompt candidate: "${requestedCandidate}". Available: ${AI_PROMPT_CANDIDATE_IDS.join(', ')}`);
  }

  const candidateId = requestedCandidate as AiPromptCandidateId;
  const descriptor = AI_PROMPT_CANDIDATE_REGISTRY[candidateId];

  if (descriptor.eligibility === 'disabled') {
    throw new Error(`Candidate "${candidateId}" is disabled (gate: ${descriptor.behavioralGate}).`);
  }

  if (descriptor.eligibility === 'evaluation-only' && context?.environment === 'production') {
    throw new Error(`Candidate "${candidateId}" is evaluation-only and cannot be selected in production.`);
  }

  return candidateId;
}

/**
 * Resolves the active candidate for production runtime use.
 *
 * Precedence (Phase 7B):
 *   1. AI_PROMPT_CANDIDATE env var, but only for production-eligible candidates
 *   2. Safe production fallback: baseline-full-v1
 *
 * Invalid env var: fail closed to baseline-full-v1 with a structured diagnostic
 * log. Never silently select an unknown pipeline.
 *
 * Security: candidate selection affects prompt transformation only.
 * It does not influence user identity, D1 scoping, or authorization.
 *
 * @param envOverride - Value of AI_PROMPT_CANDIDATE env var. Pass explicitly
 *   to keep this function testable without global env mutation.
 */
export function resolveRuntimeCandidate(envOverride?: string | null): AiPromptCandidateId {
  if (!envOverride) {
    return 'baseline-full-v1';
  }

  if (AI_PROMPT_CANDIDATE_IDS.includes(envOverride as AiPromptCandidateId)) {
    const candidateId = envOverride as AiPromptCandidateId;
    const descriptor = AI_PROMPT_CANDIDATE_REGISTRY[candidateId];
    if (descriptor.runtimeSelectable && descriptor.eligibility === 'production') {
      return candidateId;
    }
    // Configured candidate exists but is not runtime-selectable: fail closed.
    console.error(
      JSON.stringify({
        event: 'ai_prompt_candidate_config_invalid',
        reason: 'candidate_not_production_eligible',
        configured: envOverride,
        fallback: 'baseline-full-v1'
      })
    );
    return 'baseline-full-v1';
  }

  // Unknown value: fail closed to baseline with explicit diagnostic.
  console.error(
    JSON.stringify({
      event: 'ai_prompt_candidate_config_invalid',
      reason: 'unknown_candidate',
      configured: envOverride,
      fallback: 'baseline-full-v1'
    })
  );
  return 'baseline-full-v1';
}

export function assertCandidateAllowed(
  candidateId: AiPromptCandidateId,
  context?: CandidateResolutionContext
): void {
  const descriptor = AI_PROMPT_CANDIDATE_REGISTRY[candidateId];
  if (!descriptor) {
    throw new Error(`Unknown AI prompt candidate: "${candidateId}".`);
  }

  if (descriptor.eligibility !== 'production' || !descriptor.runtimeSelectable) {
    const isEvaluationContext = context?.allowTestCandidates === true
      || context?.environment === 'test'
      || context?.environment === 'development';
    if (!isEvaluationContext) {
      throw new Error(
        `Candidate "${candidateId}" is blocked from production runtime selection (eligibility: ${descriptor.eligibility}, gate: ${descriptor.behavioralGate}).`
      );
    }
  }
}
