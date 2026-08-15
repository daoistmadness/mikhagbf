import { describe, expect, test } from 'bun:test';
import {
  assertSafePreviewStage,
  cloudResourceNames,
  databaseLogicalResource,
  isPrStage,
  parsePrNumber,
  PRODUCTION_DATABASE_ID,
  PRODUCTION_DATABASE_NAME,
  PRODUCTION_WORKER_NAME,
  PROTECTED_STAGES
} from '../app/lib/stage-safety';
import { classifyRuntimeStage, isEphemeralCloudTestStage, isRuntimeIdentityValid, resolveDeploymentStage } from '../app/lib/runtime-identity';

describe('PR preview stage isolation and safety invariants', () => {
  test('strictly maps only exact production to ProductionDatabase', () => {
    expect(databaseLogicalResource('production')).toBe('ProductionDatabase');
    expect(databaseLogicalResource('staging')).toBe('StageDatabase');
    expect(databaseLogicalResource('local')).toBe('StageDatabase');
    expect(databaseLogicalResource('e2e')).toBe('StageDatabase');
    expect(databaseLogicalResource('pr-12')).toBe('StageDatabase');
    expect(databaseLogicalResource('pr-143')).toBe('StageDatabase');
    expect(databaseLogicalResource('pr-1')).toBe('StageDatabase');
  });

  test('identifies and parses valid PR preview stages', () => {
    expect(isPrStage('pr-1')).toBe(true);
    expect(isPrStage('pr-12')).toBe(true);
    expect(isPrStage('pr-143')).toBe(true);
    expect(isPrStage('pr-9999')).toBe(true);

    expect(parsePrNumber('pr-1')).toBe(1);
    expect(parsePrNumber('pr-12')).toBe(12);
    expect(parsePrNumber('pr-143')).toBe(143);

    expect(isPrStage('pr-0')).toBe(false);
    expect(isPrStage('pr-')).toBe(false);
    expect(isPrStage('pr-abc')).toBe(false);
    expect(isPrStage('production')).toBe(false);
    expect(isPrStage('staging')).toBe(false);
  });

  test('derives completely isolated disposable resource names for PR previews', () => {
    for (const prNum of [1, 12, 143, 888]) {
      const stage = `pr-${prNum}`;
      const names = assertSafePreviewStage(stage);

      expect(names.worker).toBe(`gbf-account-manager-pr-${prNum}`);
      expect(names.database).toBe(`gbf-account-db-pr-${prNum}`);

      // Ensure never equals production
      expect(names.worker).not.toBe(PRODUCTION_WORKER_NAME);
      expect(names.database).not.toBe(PRODUCTION_DATABASE_NAME);
      expect(databaseLogicalResource(stage)).toBe('StageDatabase');
    }
  });

  test('refuses preview actions on all protected and malformed stages', () => {
    for (const stage of PROTECTED_STAGES) {
      expect(() => assertSafePreviewStage(stage)).toThrow('Refusing preview action on protected stage');
    }

    for (const invalid of ['', '   ', 'pr-0', 'pr-', 'pr-abc', 'pr-12-bad/slash', 'main', 'release']) {
      expect(() => assertSafePreviewStage(invalid)).toThrow();
    }
  });

  test('classifies PR preview stage in runtime identity without production exposure', () => {
    const stage = 'pr-12';
    expect(isEphemeralCloudTestStage(stage)).toBe(true);

    const classification = classifyRuntimeStage(stage);
    expect(classification.isEphemeralCloudTest).toBe(true);
    expect(classification.isProduction).toBe(false);
    expect(classification.isStaging).toBe(false);
    expect(classification.isLocal).toBe(false);

    expect(resolveDeploymentStage(stage, undefined)).toBe(stage);

    // Valid URL matches worker domain
    expect(isRuntimeIdentityValid(stage, undefined, `https://gbf-account-manager-${stage}.mikhailryu.workers.dev/api/health`)).toBe(true);

    // Never valid for production URL
    expect(isRuntimeIdentityValid(stage, undefined, 'https://gbfroster.mikuy.my.id/api/health')).toBe(false);
    expect(isRuntimeIdentityValid(stage, undefined, 'https://gbf-account-manager-production.mikhailryu.workers.dev/api/health')).toBe(false);
  });
});
