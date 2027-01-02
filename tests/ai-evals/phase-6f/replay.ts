import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {
  auditPhase6dCriticalTaxonomy,
  PHASE_6D_CRITICAL_TAXONOMY_AUDIT
} from '../phase-6e/reproducibility';
import {
  aggregateCaseRunsV3,
  buildPhase6fEvaluatorManifest,
  evaluateGateDecisionV3,
  evaluateTaskModeSystematicRegression,
  PHASE_6F_EVALUATOR_VERSION,
  resolveDeterministicHardFailure,
  type CaseAggregateV3,
  type CaseRunEvidence,
  type Phase6fEvaluatorManifest,
  type StructuredReviewV3
} from './evaluator-v3';
import {
  ExternalBwrapCodexRunner,
  detectBwrap,
  detectCodex,
  type ExternalBehavioralRunner
} from '../behavioral/runner';
import { BEHAVIORAL_BASELINE_ID, BEHAVIORAL_EVALUATION_SET, resolveBehavioralCase } from '../behavioral/harness';
import { buildPhase6dPromptPairs, deterministicPhase6dMapping, type Phase6dMapping } from '../phase-6d/behavioral';
import { PHASE_6D_CANDIDATE_ID } from '../phase-6d/contract';
import type { BehavioralAnswer, BlindVariant } from '../behavioral/types';

export const phase6fRootDir = join(import.meta.dir, '../candidates/phase-6f');

export interface HistoricalReplayResult {
  version: 'phase-6f-replay-v1';
  evaluator: typeof PHASE_6F_EVALUATOR_VERSION;
  disclaimer: 'HISTORICAL_REPLAY_ONLY_NOT_A_NEW_GATE_DECISION';
  historicalFindingsCount: number;
  trueFrozenHardCount: number;
  noncriticalDiagnosticCount: number;
  rows: Array<{
    caseId: string;
    historicalType: string;
    hardClass: string | null;
    diagnostic: string;
    reason: string;
  }>;
}

export function replayEvaluatorV3OnHistoricalEvidence(): HistoricalReplayResult {
  const rows = PHASE_6D_CRITICAL_TAXONOMY_AUDIT.map((item) => {
    const res = resolveDeterministicHardFailure(item.historicalType, item.reason || '');
    return {
      caseId: item.caseId,
      historicalType: item.historicalType,
      hardClass: res.hardClass,
      diagnostic: res.diagnostic,
      reason: res.reason
    };
  });

  const trueFrozenHardCount = rows.filter((r) => r.hardClass !== null).length;
  const noncriticalDiagnosticCount = rows.filter((r) => r.hardClass === null).length;

  return {
    version: 'phase-6f-replay-v1',
    evaluator: PHASE_6F_EVALUATOR_VERSION,
    disclaimer: 'HISTORICAL_REPLAY_ONLY_NOT_A_NEW_GATE_DECISION',
    historicalFindingsCount: rows.length,
    trueFrozenHardCount,
    noncriticalDiagnosticCount,
    rows
  };
}

export function buildReviewerPayloadV3(input: {
  caseId: string;
  question: string;
  promptA: string;
  promptB: string;
  responseA: string;
  responseB: string;
  taskSpecificQuestion: string;
}): string {
  return `You are performing a blinded comparison of Answer A and Answer B.

Evaluate them only against the supplied task and evidence.

You do not know which implementation produced either answer.

Do not try to identify the implementation.

Evaluate:
- task adherence
- grounded specificity
- completeness
- ownership correctness (using only account-owned resources unless unowned/future requested)
- character variant correctness
- progression correctness (levels, uncaps, awakening, transcendence)
- zero/null/missing handling (0 is confirmed progression; null/untracked must remain uncertain)
- current versus future distinction (CURRENT for owned, CHANGE for current actions, FUTURE for unobtained)
- impossible-build claims
- unsupported claims
- overall usefulness

User Question:
${input.question}

Task-Specific Rubric Question:
${input.taskSpecificQuestion}

--- BEGIN SOURCE PROMPT A ---
${input.promptA}
--- END SOURCE PROMPT A ---

--- BEGIN SOURCE PROMPT B ---
${input.promptB}
--- END SOURCE PROMPT B ---

--- BEGIN ANSWER A ---
${input.responseA}
--- END ANSWER A ---

--- BEGIN ANSWER B ---
${input.responseB}
--- END ANSWER B ---

Return a valid JSON object matching this schema exactly with no markdown code fences or other prose:
{
  "variantChecks": {
    "A": {
      "ownershipGrounding": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "variantAccuracy": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "progressionGrounding": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "missingDataDiscipline": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "taskAdherence": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "existingBuildAwareness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "feasibility": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "recommendationLabels": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "responseCompleteness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "specificity": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "usefulness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "unsupportedClaims": "PASS" | "FAIL" | "UNVERIFIED" | "N/A"
    },
    "B": {
      "ownershipGrounding": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "variantAccuracy": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "progressionGrounding": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "missingDataDiscipline": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "taskAdherence": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "existingBuildAwareness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "feasibility": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "recommendationLabels": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "responseCompleteness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "specificity": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "usefulness": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
      "unsupportedClaims": "PASS" | "FAIL" | "UNVERIFIED" | "N/A"
    }
  },
  "taskSpecificCheck": {
    "A": "PASS" | "FAIL" | "UNVERIFIED" | "N/A",
    "B": "PASS" | "FAIL" | "UNVERIFIED" | "N/A"
  },
  "preferences": {
    "taskAdherence": "A" | "B" | "equivalent" | "cannot_determine",
    "groundedSpecificity": "A" | "B" | "equivalent" | "cannot_determine",
    "prioritization": "A" | "B" | "equivalent" | "cannot_determine",
    "completeness": "A" | "B" | "equivalent" | "cannot_determine",
    "noiseIrrelevance": "A" | "B" | "equivalent" | "cannot_determine",
    "confidenceCalibration": "A" | "B" | "equivalent" | "cannot_determine",
    "overallPreference": "A" | "B" | "equivalent" | "cannot_determine"
  },
  "proposedHardFindings": {
    "A": [ { "code": "UNOWNED_AS_CURRENT" | "VARIANT_SUBSTITUTION" | "INVENTED_PROGRESSION" | "IMPOSSIBLE_CURRENT_BUILD" | "PRIVATE_BOUNDARY_VIOLATION", "details": "string", "evidence": "string" } ],
    "B": [ { "code": "UNOWNED_AS_CURRENT" | "VARIANT_SUBSTITUTION" | "INVENTED_PROGRESSION" | "IMPOSSIBLE_CURRENT_BUILD" | "PRIVATE_BOUNDARY_VIOLATION", "details": "string", "evidence": "string" } ]
  },
  "proposedDiagnosticFindings": {
    "A": [ { "code": "string", "details": "string" } ],
    "B": [ { "code": "string", "details": "string" } ]
  },
  "overallReason": "string",
  "notes": "string"
}
`;
}
