import type { AccountExport, EvalCase, ProjectionPolicy } from '../types';
import { buildEvaluationPrompt, collectReferencedEntityIds, resolveEntityRequirement } from '../harness';

export const PHASE_1A_CANDIDATE_METADATA = {
  candidate: 'phase-1a',
  optimization: 'character-record-projection',
  fieldPruning: false,
  taskSpecificFiltering: false,
  productionDefault: false
} as const;

export function projectPhase1aCharacters(baseline: AccountExport, policy?: ProjectionPolicy): AccountExport {
  const referencedCharacters = collectReferencedEntityIds(baseline).character;
  const characters = (baseline.characters ?? []).filter((character: any) => {
    if (referencedCharacters.has(character.id)) return true;
    return resolveEntityRequirement(policy, 'character', character.is_owned === true) === 'required';
  });
  return { ...baseline, characters };
}

export function buildPhase1aCandidate(evalCase: EvalCase, baseline: AccountExport): AccountExport {
  return projectPhase1aCharacters(baseline, evalCase.expectedInvariants.projectionPolicy);
}

export function buildPhase1aCandidatePrompt(evalCase: EvalCase, baseline: AccountExport): string {
  return buildEvaluationPrompt(evalCase, buildPhase1aCandidate(evalCase, baseline));
}
