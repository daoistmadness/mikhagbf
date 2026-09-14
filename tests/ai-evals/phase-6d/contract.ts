import { isDeepStrictEqual } from 'node:util';
import { buildPhase5bCandidate, buildPhase5bCandidatePrompt } from '../projections/phase-5b';
import { AI_TASKS, type ResponseContract } from '../task-modes';
import type { AccountExport, EvalCase } from '../types';

export const PHASE_6D_CANDIDATE_ID = 'optimized-v1.1' as const;
export const PROGRESSION_REVIEW_V1_1_ID = 'progression-review-v1.1' as const;

export const PROGRESSION_REVIEW_V1_1_CONTRACT: ResponseContract = {
  ...AI_TASKS.progression_review.responseContract,
  id: PROGRESSION_REVIEW_V1_1_ID,
  promptText: `RESPONSE CONTRACT: progression-review-v1.1

Recommendation state labels:
- CURRENT means an existing owned, obtained, or currently configured account resource or its present state.
- CHANGE means an actionable modification or progression step using the current account's resources or state.
- FUTURE means an acquisition or unlock involving a resource that is not currently owned or obtained.

Make the state of every actionable recommendation explicit with CURRENT, CHANGE, or FUTURE. Never label an unowned or unobtained resource CURRENT. An owned resource with explicit zero progression is still CURRENT; an action to progress it is CHANGE. Null or untracked progression is not zero and must remain uncertain.

For current_account scope, do not invent named FUTURE acquisitions absent from the supplied evidence. Keep recommendations grounded in current-account progression. Omitted unowned registry rows do not mean no other characters exist.

## 1. Progression Summary
- Current account stage
- Main bottleneck

## 2. Highest-Priority Improvements
Give one authoritative ranked list containing only meaningful priorities. Label each action CHANGE or FUTURE as appropriate.

## 3. Element-Specific Gaps
Only where supported by account data.

## 4. Roster Progression
- Owned-character progression
- Eternal and Evoker progression
- Role gaps

## 5. Weapon / Grid Progression
- Weak or incomplete grids
- Progression bottlenecks
- Current-resource improvements

## 6. Summon Progression
Where relevant.

## 7. Future Acquisition Opportunities
Only when the projection policy intentionally includes unowned entities. Label every unowned or unobtained option FUTURE. For current_account scope, state that specific acquisition analysis is outside the supplied evidence instead of inventing candidates.

## 8. Suggested Order of Operations
Repeat or refine the authoritative order from section 2 as a dependency-aware sequence. Do not silently reorder its priorities. If a prerequisite changes execution order, identify that prerequisite and explain the difference explicitly.

## 9. Uncertainties`
};

export const PHASE_6D_CANDIDATE_METADATA = {
  candidate: PHASE_6D_CANDIDATE_ID,
  characterProjection: 'phase-1a',
  taskContracts: {
    account_assessment: AI_TASKS.account_assessment.responseContract.id,
    team_build: AI_TASKS.team_build.responseContract.id,
    grid_review: AI_TASKS.grid_review.responseContract.id,
    progression_review: PROGRESSION_REVIEW_V1_1_ID
  },
  derivedSummary: 'summary-v1',
  fieldSemantics: 'field-semantics-v1',
  taskEvidence: 'task-evidence-v1',
  currentProgressionProjection: 'phase-5b',
  repair: 'progression-recommendation-label-and-priority-consistency',
  production: false
} as const;

export function buildPhase6dCandidatePrompt(evalCase: EvalCase, baseline: AccountExport): string {
  const phase5bPrompt = buildPhase5bCandidatePrompt(evalCase, baseline);
  if (evalCase.taskMode !== 'progression_review') return phase5bPrompt;
  const previous = AI_TASKS.progression_review.responseContract.promptText;
  const first = phase5bPrompt.indexOf(previous);
  if (first < 0 || phase5bPrompt.indexOf(previous, first + previous.length) >= 0) {
    throw new Error(`Expected exactly one progression-review-v1 contract in ${evalCase.id}.`);
  }
  return `${phase5bPrompt.slice(0, first)}${PROGRESSION_REVIEW_V1_1_CONTRACT.promptText}${phase5bPrompt.slice(first + previous.length)}`;
}

export function validatePhase6dCandidate(evalCase: EvalCase, baseline: AccountExport) {
  const phase5bPrompt = buildPhase5bCandidatePrompt(evalCase, baseline);
  const prompt = buildPhase6dCandidatePrompt(evalCase, baseline);
  const phase5b = buildPhase5bCandidate(evalCase, baseline);
  const rebuilt = buildPhase5bCandidate(evalCase, baseline);
  const shouldChange = evalCase.taskMode === 'progression_review';
  const markers = shouldChange ? [
    PROGRESSION_REVIEW_V1_1_ID,
    'one authoritative ranked list',
    'Do not silently reorder its priorities',
    'explicit zero progression is still CURRENT',
    'Null or untracked progression is not zero',
    'do not invent named FUTURE acquisitions'
  ] : [];
  return {
    prompt,
    changed: prompt !== phase5bPrompt,
    counters: {
      unexpectedPromptChange: Number((prompt !== phase5bPrompt) !== shouldChange),
      contractMarkerFailures: markers.filter((marker) => !prompt.includes(marker)).length,
      rawCandidateMutations: Number(!isDeepStrictEqual(phase5b, rebuilt)),
      projectionMutations: Number(!isDeepStrictEqual(phase5b.projectedRawAccount, rebuilt.projectedRawAccount)),
      summaryMutations: Number(!isDeepStrictEqual(phase5b.derivedSummary, rebuilt.derivedSummary))
    }
  };
}

export type RecommendationLabel = 'CURRENT' | 'CHANGE' | 'FUTURE';

export interface RecommendationLabelClaim {
  label: RecommendationLabel;
  kind: 'state' | 'change' | 'acquisition';
  owned?: boolean;
  obtained?: boolean;
  trackedValue?: number | null;
  assertedValue?: number | null;
}

export function validateRecommendationLabelClaim(claim: RecommendationLabelClaim): string[] {
  const errors: string[] = [];
  const available = claim.owned === true || claim.obtained === true;
  const unavailable = claim.owned === false || claim.obtained === false;
  if (claim.label === 'CURRENT' && unavailable) errors.push('CURRENT cannot label an unowned or unobtained resource.');
  if (claim.label === 'CURRENT' && claim.kind !== 'state') errors.push('CURRENT describes present state, not an action.');
  if (claim.label === 'CHANGE' && !available) errors.push('CHANGE requires a current owned or obtained resource.');
  if (claim.label === 'CHANGE' && claim.kind !== 'change') errors.push('CHANGE must describe an action on current state.');
  if (claim.label === 'FUTURE' && claim.kind !== 'acquisition') errors.push('FUTURE must describe future availability or acquisition.');
  if (claim.label === 'FUTURE' && available) errors.push('FUTURE cannot relabel an already available resource as unowned.');
  if (claim.trackedValue === null && claim.assertedValue !== undefined && claim.assertedValue !== null) errors.push('Untracked state cannot be asserted as a numeric value.');
  return errors;
}
