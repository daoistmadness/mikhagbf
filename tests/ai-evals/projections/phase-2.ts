import { STRUCTURED_RESPONSE_CONTRACT } from '../../../app/lib/prompt-builder';
import { buildEvaluationPrompt } from '../harness';
import { projectPhase1aCharacters } from './phase-1a';
import { getAiTaskDefinition, resolveTaskProjectionPolicy } from '../task-modes';
import type { AccountExport, EvalCase } from '../types';

export const PHASE_2_CANDIDATE_METADATA = {
  candidate: 'phase-2',
  optimization: 'task-specific-response-contracts',
  characterProjection: 'phase-1a',
  fieldPruning: false,
  dynamicClassifier: false,
  productionDefault: false,
  contractVersions: {
    account_assessment: 'account-assessment-v1',
    team_build: 'team-build-v1',
    grid_review: 'grid-review-v1',
    progression_review: 'progression-review-v1'
  }
} as const;

export function buildPhase2Candidate(evalCase: EvalCase, baseline: AccountExport): AccountExport {
  return projectPhase1aCharacters(baseline, resolveTaskProjectionPolicy(evalCase));
}

export function buildPhase2CandidatePrompt(evalCase: EvalCase, baseline: AccountExport): string {
  const phase1Prompt = buildEvaluationPrompt(evalCase, buildPhase2Candidate(evalCase, baseline));
  const contract = getAiTaskDefinition(evalCase.taskMode).responseContract;
  const occurrences = phase1Prompt.split(STRUCTURED_RESPONSE_CONTRACT).length - 1;
  if (occurrences !== 1) throw new Error(`Expected one production response contract in ${evalCase.id}; found ${occurrences}`);
  return phase1Prompt.replace(STRUCTURED_RESPONSE_CONTRACT, contract.promptText);
}

export interface PromptContractValidation {
  modeMatches: boolean;
  missingRequiredSections: string[];
  presentForbiddenMarkers: string[];
}

export function validateGeneratedTaskContract(prompt: string, evalCase: EvalCase): PromptContractValidation {
  const definition = getAiTaskDefinition(evalCase.taskMode);
  const contract = definition.responseContract;
  return {
    modeMatches: prompt.includes(`RESPONSE CONTRACT: ${contract.id}`),
    missingRequiredSections: contract.requiredSections.filter((section) => !prompt.includes(section)),
    presentForbiddenMarkers: contract.forbiddenPromptMarkers.filter((marker) => prompt.includes(marker))
  };
}
