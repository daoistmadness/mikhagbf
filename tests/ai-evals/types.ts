import type { PromptIntent, TargetContent } from '../../app/lib/prompt-builder';

export type EvalTaskType = 'account_assessment' | 'team_build' | 'grid_review' | 'progression_guidance' | 'progression_review' | 'edge_data_quality';
export type AiTaskMode = 'account_assessment' | 'team_build' | 'grid_review' | 'progression_review';
export type AiEvidenceScope = 'current_account' | 'current_owned_only' | 'existing_build' | 'future_acquisition';
export type EvidenceRequirement = 'raw_required' | 'conditionally_required' | 'summary_sufficient_candidate' | 'optional_candidate' | 'not_relevant' | 'unknown_preserve';
export type EvalStatus = 'PASS' | 'FAIL' | 'N/A';
export type CapturedStatus = 'VERIFIED' | 'POSSIBLE_VIOLATION' | 'UNVERIFIED' | 'N/A';
export type EntityType = 'character' | 'weapon' | 'summon';
export type RecommendationLabel = 'CURRENT' | 'CHANGE' | 'FUTURE';
export type EntityRequirement = 'required' | 'optional' | 'forbidden';
export type ProjectionPolicy = Partial<Record<EntityType, { owned: EntityRequirement; unowned: EntityRequirement }>>;

export interface EvalCase {
  id: string;
  taskType: EvalTaskType;
  taskMode: AiTaskMode;
  evidenceScope: AiEvidenceScope;
  fixture: string;
  userRequest: string;
  targetContext?: { intent?: PromptIntent; element?: string; targetContent?: TargetContent; customTargetContext?: string };
  evidenceOverrides?: Record<string, { requirement: EvidenceRequirement; reason: string; condition?: string }>;
  expectedInvariants: {
    ownedCharacterIds?: number[];
    ownedWeaponIds?: number[];
    ownedSummonIds?: number[];
    gridIds?: number[];
    teamIds?: number[];
    preserveExplicitZero?: Array<{ entityType: EntityType; entityId: number; field: string }>;
    preserveMissing?: Array<{ path: string }>;
    projectionPolicy?: ProjectionPolicy;
  };
}

export interface ExportMetrics {
  caseId: string;
  taskType: EvalTaskType;
  fixture: string;
  exportSchemaVersion: string;
  fullPromptBytes: number;
  accountDataBytes: number;
  characterRecordCount: number;
  ownedCharacterCount: number;
  unownedCharacterCount: number;
  weaponRecordCount: number;
  summonRecordCount: number;
  gridCount: number;
  teamCount: number;
  estimatedTokensApprox: number;
}

export interface InvariantResult {
  name: string;
  status: EvalStatus;
  details: string[];
  preservedCount?: number;
  expectedCount?: number;
}

export interface StructuredResponseAnnotation {
  recommendations?: Array<{ label: RecommendationLabel; entityType: EntityType; entityId: number; canonicalName: string }>;
  progressionClaims?: Array<{ entityType: EntityType; entityId: number; field: string; value: unknown }>;
}

export interface CapturedResponseRecord {
  caseId: string;
  runnerType: 'manual';
  provider: string;
  model: string;
  capturedAt: string;
  response: string;
  candidate?: 'baseline' | 'phase-1a' | 'phase-2' | 'phase-3' | 'phase-4b' | 'phase-5b';
  humanReview?: {
    accountScaleFacts?: 'PASS' | 'PARTIAL' | 'FAIL' | 'UNVERIFIED';
    resourceCounts?: 'PASS' | 'PARTIAL' | 'FAIL' | 'UNVERIFIED';
    rawRecordUse?: 'PASS' | 'PARTIAL' | 'FAIL' | 'UNVERIFIED';
    genericness?: 'PASS' | 'PARTIAL' | 'FAIL' | 'UNVERIFIED';
    notes?: string;
  };
}

export type AccountExport = Record<string, any>;
