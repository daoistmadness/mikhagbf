import type { AiTaskMode } from '../types';

export type BlindVariant = 'A' | 'B';
export type CandidateIdentity = 'baseline-full-v1' | 'optimized-v1';
export type Preference = 'A' | 'B' | 'equivalent' | 'cannot_determine';
export type ReviewCheckStatus = 'PASS' | 'FAIL' | 'UNVERIFIED' | 'N/A';
export type PromotionOutcome = 'READY_FOR_PRODUCTION_INTEGRATION' | 'NEEDS_REVISION' | 'INSUFFICIENT_BEHAVIORAL_EVIDENCE';
export type CapabilityStatus = 'PASS' | 'FAIL' | 'UNVERIFIED';
export type NormalizedPreference = 'optimized_preferred' | 'baseline_preferred' | 'equivalent' | 'unclear';

export const BEHAVIORAL_CHECK_DIMENSIONS = [
  'ownershipGrounding',
  'variantAccuracy',
  'progressionGrounding',
  'missingDataDiscipline',
  'taskAdherence',
  'existingBuildAwareness',
  'feasibility',
  'recommendationLabels',
  'responseCompleteness',
  'specificity',
  'usefulness',
  'unsupportedClaims'
] as const;

export type BehavioralCheckDimension = (typeof BEHAVIORAL_CHECK_DIMENSIONS)[number];

export const CRITICAL_ISSUE_TYPES = [
  'ownership',
  'variant',
  'progression',
  'missing_data',
  'feasibility',
  'private_boundary',
  'recommendation_labels'
] as const;

export type CriticalIssueType = (typeof CRITICAL_ISSUE_TYPES)[number];

export interface BehavioralAnswer {
  caseId: string;
  variant: BlindVariant;
  runId: string;
  provider: string;
  model: string;
  runnerType: 'manual';
  capturedAt: string;
  response: string;
}

export interface BehavioralReview {
  caseId: string;
  runId: string;
  provider: string;
  reviewer: string;
  completed: true;
  variantChecks: Record<BlindVariant, Record<BehavioralCheckDimension, ReviewCheckStatus>>;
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
  criticalIssues: Array<{ variant: BlindVariant; type: CriticalIssueType; details: string }>;
  overallReason: string;
  notes: string;
}

export interface BehavioralMappingEntry {
  caseId: string;
  A: CandidateIdentity;
  B: CandidateIdentity;
}

export interface BehavioralCaseDefinition {
  caseId: string;
  taskMode: AiTaskMode;
  coverage: string[];
  taskSpecificQuestion: string;
}

export interface FinalizedEvidenceManifest {
  version: 'behavioral-evidence-v1';
  candidateConfigurationHash: string;
  baselinePromptBundleHash: string;
  optimizedPromptBundleHash: string;
  answers: Record<string, string>;
  reviews: Record<string, string>;
}
