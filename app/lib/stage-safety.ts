// [app/lib/stage-safety.ts]
// [Pure stage resolution and operation-aware safety guards for Alchemy environments and CI/CD]
// [Tech Stack: TypeScript / Bun / Alchemy v2]

import { isDedicatedCloudTestStage, isEphemeralCloudTestStage, STAGE_PUBLIC_SITE_URLS } from './runtime-identity';

export const PRODUCTION_DATABASE_NAME = 'gbf-account-db';
export const PRODUCTION_DATABASE_ID = '4208d1ff-4b33-43b3-a8e5-900b43ee37cf';
export const PRODUCTION_WORKER_NAME = 'gbf-account-manager-production';
export const PRODUCTION_SITE_URL = STAGE_PUBLIC_SITE_URLS.production;
export const STAGING_SITE_URL = STAGE_PUBLIC_SITE_URLS.staging;

export const PROTECTED_STAGES = ['production', 'prod', 'staging', 'local', 'e2e'] as const;

export type LogicalDatabaseResource = 'ProductionDatabase' | 'StageDatabase';

export type StageOperation =
  | 'local-runtime'
  | 'preview-deploy'
  | 'preview-destroy'
  | 'cloud-test'
  | 'staging-operation';

export type StageKind =
  | 'production'
  | 'prod-alias'
  | 'preview'
  | 'local'
  | 'e2e'
  | 'staging'
  | 'cloud-test'
  | 'unknown';

/**
 * Returns the logical Alchemy resource identity for the database.
 * Only the exact 'production' stage may ever use 'ProductionDatabase'.
 */
export function databaseLogicalResource(stage: string): LogicalDatabaseResource {
  return stage === 'production' ? 'ProductionDatabase' : 'StageDatabase';
}

/**
 * Returns physical resource names for a given stage.
 */
export function cloudResourceNames(stage: string) {
  return {
    worker: `gbf-account-manager-${stage}`,
    database: `gbf-account-db-${stage}`
  };
}

/**
 * Checks if a stage matches the PR preview format: pr-[0-9]+
 */
export function isPrStage(stage: string): boolean {
  return /^pr-[0-9]+$/.test(stage);
}

/**
 * Extracts PR number from a PR preview stage string.
 */
export function parsePrNumber(stage: string): number | undefined {
  const match = stage.match(/^pr-([0-9]+)$/);
  return match ? parseInt(match[1], 10) : undefined;
}

/**
 * Classifies any stage string into its specific StageKind.
 */
export function classifyStage(stage: string): StageKind {
  const normalized = (stage || '').trim().toLowerCase();
  if (!normalized) return 'unknown';
  if (normalized === 'production') return 'production';
  if (normalized === 'prod') return 'prod-alias';
  if (normalized === 'local') return 'local';
  if (normalized === 'e2e') return 'e2e';
  if (normalized === 'staging') return 'staging';
  if (isPrStage(normalized)) return 'preview';
  if (isEphemeralCloudTestStage(stage.trim())) return 'cloud-test';
  return 'unknown';
}

export type OperationSafetyResult =
  | { allowed: true; kind: StageKind; stage: string }
  | { allowed: false; kind: StageKind; stage: string; reason: string };

/**
 * Pure helper to verify whether an operation is allowed on a given stage.
 */
export function evaluateStageOperation(operation: StageOperation, stage: string): OperationSafetyResult {
  const normalized = (stage || '').trim();
  const kind = classifyStage(normalized);

  if (kind === 'production' || kind === 'prod-alias') {
    return {
      allowed: false,
      kind,
      stage: normalized,
      reason: `Refusing ${operation} for protected stage: ${normalized}`
    };
  }

  switch (operation) {
    case 'local-runtime':
      if (kind === 'local' || kind === 'e2e') {
        return { allowed: true, kind, stage: normalized };
      }
      return {
        allowed: false,
        kind,
        stage: normalized,
        reason: `Refusing local-runtime for non-local stage: ${normalized}`
      };

    case 'preview-deploy':
    case 'preview-destroy':
      if (kind === 'preview') {
        return { allowed: true, kind, stage: normalized };
      }
      return {
        allowed: false,
        kind,
        stage: normalized,
        reason: `Refusing ${operation} for invalid preview stage: ${normalized}. Must match ^pr-[0-9]+$`
      };

    case 'cloud-test':
      if (kind === 'cloud-test') {
        return { allowed: true, kind, stage: normalized };
      }
      return {
        allowed: false,
        kind,
        stage: normalized,
        reason: `Refusing cloud-test for non-cloud-test stage: ${normalized}`
      };

    case 'staging-operation':
      if (kind === 'staging') {
        return { allowed: true, kind, stage: normalized };
      }
      return {
        allowed: false,
        kind,
        stage: normalized,
        reason: `Refusing staging-operation for non-staging stage: ${normalized}`
      };

    default:
      return {
        allowed: false,
        kind,
        stage: normalized,
        reason: `Refusing unknown operation: ${String(operation)} for stage: ${normalized}`
      };
  }
}

/**
 * Asserts operation safety, throwing an Error with clear explanation if rejected.
 */
export function assertOperationSafety(operation: StageOperation, stage: string) {
  const result = evaluateStageOperation(operation, stage);
  if (!result.allowed) {
    throw new Error(result.reason);
  }
  return result;
}

/**
 * Validates that an ephemeral PR stage is completely isolated and cannot collide with production.
 */
export function assertSafePreviewStage(stage: string, operation: 'preview-deploy' | 'preview-destroy' = 'preview-deploy') {
  assertOperationSafety(operation, stage);

  const normalized = stage.trim();
  const names = cloudResourceNames(normalized);
  if (names.worker === PRODUCTION_WORKER_NAME || names.database === PRODUCTION_DATABASE_NAME) {
    throw new Error(`PR preview resource identity collides with production: worker=${names.worker}, db=${names.database}`);
  }

  if (databaseLogicalResource(normalized) !== 'StageDatabase') {
    throw new Error(`PR preview stage ${normalized} must resolve to StageDatabase, got ${databaseLogicalResource(normalized)}`);
  }

  return names;
}

/**
 * Defensive check for ephemeral cloud-test stages.
 */
export function assertEphemeralCloudTestSafety(stage: string) {
  if (!isDedicatedCloudTestStage(stage)) {
    throw new Error(`Unsafe cloud-test stage: ${stage || '<empty>'}`);
  }
  assertOperationSafety('cloud-test', stage);
  const names = cloudResourceNames(stage);
  if (names.worker === PRODUCTION_WORKER_NAME || names.database === PRODUCTION_DATABASE_NAME) {
    throw new Error('Cloud-test resource identity collides with production.');
  }
  if (databaseLogicalResource(stage) === 'ProductionDatabase') {
    throw new Error('Cloud-test stage selected the production logical database.');
  }
  return names;
}
