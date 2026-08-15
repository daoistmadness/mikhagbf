// [app/lib/stage-safety.ts]
// [Pure stage resolution and safety guards for Alchemy environments and CI/CD]
// [Tech Stack: TypeScript / Bun / Alchemy v2]

import { isEphemeralCloudTestStage, STAGE_PUBLIC_SITE_URLS } from './runtime-identity';

export const PRODUCTION_DATABASE_NAME = 'gbf-account-db';
export const PRODUCTION_DATABASE_ID = '4208d1ff-4b33-43b3-a8e5-900b43ee37cf';
export const PRODUCTION_WORKER_NAME = 'gbf-account-manager-production';
export const PRODUCTION_SITE_URL = STAGE_PUBLIC_SITE_URLS.production;
export const STAGING_SITE_URL = STAGE_PUBLIC_SITE_URLS.staging;

export const PROTECTED_STAGES = ['production', 'prod', 'staging', 'local', 'e2e'] as const;

export type LogicalDatabaseResource = 'ProductionDatabase' | 'StageDatabase';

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
 * Checks if a stage matches the PR preview format: pr-<pr_number>
 */
export function isPrStage(stage: string): boolean {
  return /^pr-[1-9][0-9]*$/.test(stage);
}

/**
 * Extracts PR number from a PR preview stage string.
 */
export function parsePrNumber(stage: string): number | undefined {
  const match = stage.match(/^pr-([1-9][0-9]*)$/);
  return match ? parseInt(match[1], 10) : undefined;
}

/**
 * Validates that an ephemeral PR stage is completely isolated and cannot collide with production.
 */
export function assertSafePreviewStage(stage: string) {
  const normalized = (stage || '').trim();
  if (!normalized) {
    throw new Error('Refusing to continue: stage is empty.');
  }

  if (PROTECTED_STAGES.includes(normalized.toLowerCase() as (typeof PROTECTED_STAGES)[number])) {
    throw new Error(`Refusing preview action on protected stage: ${normalized}`);
  }

  if (!isPrStage(normalized)) {
    throw new Error(`Invalid PR preview stage format: ${normalized}. Must match ^pr-[1-9][0-9]*$`);
  }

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
  if (!isEphemeralCloudTestStage(stage)) {
    throw new Error(`Unsafe cloud-test stage: ${stage || '<empty>'}`);
  }
  const names = cloudResourceNames(stage);
  if (names.worker === PRODUCTION_WORKER_NAME || names.database === PRODUCTION_DATABASE_NAME) {
    throw new Error('Cloud-test resource identity collides with production.');
  }
  if (databaseLogicalResource(stage) === 'ProductionDatabase') {
    throw new Error('Cloud-test stage selected the production logical database.');
  }
  return names;
}
