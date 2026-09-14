import { buildDerivedSummary, DERIVED_SUMMARY_VERSION, validateDerivedSummary, type AiDerivedSummaryV1 } from '../derived-summary';
import { buildPhase2Candidate, buildPhase2CandidatePrompt } from './phase-2';
import { getAiTaskDefinition } from '../task-modes';
import type { AccountExport, EvalCase } from '../types';

export const PHASE_3_CANDIDATE_METADATA = {
  candidate: 'phase-3',
  optimization: 'deterministic-derived-summary-plus-raw-records',
  characterProjection: 'phase-1a',
  responseContracts: 'phase-2',
  derivedSummary: DERIVED_SUMMARY_VERSION,
  rawRecordsPreserved: true,
  fieldPruning: false,
  elementFiltering: false,
  productionDefault: false
} as const;

export const RAW_ACCOUNT_MARKER = '=== ACCOUNT DATA (EXPORT V2.2.0) ===';
export const DERIVED_SUMMARY_MARKER = `=== DETERMINISTIC DERIVED SUMMARY (${DERIVED_SUMMARY_VERSION}) ===`;

export interface Phase3Candidate {
  rawAccount: AccountExport;
  derivedSummary: AiDerivedSummaryV1;
}

export function buildPhase3Candidate(evalCase: EvalCase, baseline: AccountExport): Phase3Candidate {
  const rawAccount = buildPhase2Candidate(evalCase, baseline);
  const summaryPolicy = getAiTaskDefinition(evalCase.taskMode).summaryPolicy;
  return { rawAccount, derivedSummary: buildDerivedSummary(rawAccount, summaryPolicy) };
}

export function serializeDerivedSummary(summary: AiDerivedSummaryV1): string {
  return JSON.stringify({ derived_summary: summary });
}

export function buildPhase3CandidatePrompt(evalCase: EvalCase, baseline: AccountExport): string {
  const phase2Prompt = buildPhase2CandidatePrompt(evalCase, baseline);
  const candidate = buildPhase3Candidate(evalCase, baseline);
  const occurrences = phase2Prompt.split(RAW_ACCOUNT_MARKER).length - 1;
  if (occurrences !== 1) throw new Error(`Expected one raw account marker in ${evalCase.id}; found ${occurrences}`);
  const summaryBlock = `## Deterministic Account Orientation\n\nThe following summary is derived deterministically from the raw candidate account data. It contains factual orientation only; the raw records below remain authoritative for detailed recommendations.\n\n${DERIVED_SUMMARY_MARKER}\n${serializeDerivedSummary(candidate.derivedSummary)}\n\n## Raw Relevant Account Records`;
  return phase2Prompt.replace(RAW_ACCOUNT_MARKER, `${summaryBlock}\n\n${RAW_ACCOUNT_MARKER}`);
}

export function validatePhase3Candidate(evalCase: EvalCase, baseline: AccountExport): string[] {
  const candidate = buildPhase3Candidate(evalCase, baseline);
  const definition = getAiTaskDefinition(evalCase.taskMode);
  return validateDerivedSummary(candidate.derivedSummary, candidate.rawAccount, definition.summaryPolicy);
}
