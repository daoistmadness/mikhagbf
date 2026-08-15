import { describe, expect, test } from 'bun:test';
import {
  assertOperationSafety,
  assertSafePreviewStage,
  classifyStage,
  cloudResourceNames,
  databaseLogicalResource,
  evaluateStageOperation,
  isPrStage,
  parsePrNumber,
  PRODUCTION_DATABASE_ID,
  PRODUCTION_DATABASE_NAME,
  PRODUCTION_WORKER_NAME,
  PROTECTED_STAGES,
  type StageOperation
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

  test('identifies and parses valid PR preview stages matching ^pr-[0-9]+$', () => {
    expect(isPrStage('pr-0')).toBe(true);
    expect(isPrStage('pr-1')).toBe(true);
    expect(isPrStage('pr-12')).toBe(true);
    expect(isPrStage('pr-42')).toBe(true);
    expect(isPrStage('pr-143')).toBe(true);
    expect(isPrStage('pr-9999')).toBe(true);

    expect(parsePrNumber('pr-0')).toBe(0);
    expect(parsePrNumber('pr-1')).toBe(1);
    expect(parsePrNumber('pr-12')).toBe(12);
    expect(parsePrNumber('pr-42')).toBe(42);
    expect(parsePrNumber('pr-143')).toBe(143);

    expect(isPrStage('pr-')).toBe(false);
    expect(isPrStage('pr-main')).toBe(false);
    expect(isPrStage('pr-12-test')).toBe(false);
    expect(isPrStage('preview-12')).toBe(false);
    expect(isPrStage('pr-../../production')).toBe(false);
    expect(isPrStage('PR-12')).toBe(false);
    expect(isPrStage('pr-abc')).toBe(false);
    expect(isPrStage('production')).toBe(false);
    expect(isPrStage('prod')).toBe(false);
    expect(isPrStage('staging')).toBe(false);
    expect(isPrStage('local')).toBe(false);
    expect(isPrStage('e2e')).toBe(false);
  });

  test('classifies stages deterministically into StageKind', () => {
    expect(classifyStage('production')).toBe('production');
    expect(classifyStage('prod')).toBe('prod-alias');
    expect(classifyStage('local')).toBe('local');
    expect(classifyStage('e2e')).toBe('e2e');
    expect(classifyStage('staging')).toBe('staging');
    expect(classifyStage('pr-1')).toBe('preview');
    expect(classifyStage('pr-42')).toBe('preview');
    expect(classifyStage('alchemy-test-abc12345')).toBe('cloud-test');
    expect(classifyStage('unknown')).toBe('unknown');
    expect(classifyStage('dev')).toBe('unknown');
    expect(classifyStage('test')).toBe('unknown');
    expect(classifyStage('main')).toBe('unknown');
    expect(classifyStage('')).toBe('unknown');
  });

  test('enforces comprehensive operation safety matrix', () => {
    // preview-deploy and preview-destroy on valid pr-<number> -> ALLOW
    expect(evaluateStageOperation('preview-deploy', 'pr-1').allowed).toBe(true);
    expect(evaluateStageOperation('preview-destroy', 'pr-42').allowed).toBe(true);

    // preview operations on production and prod alias -> DENY
    expect(evaluateStageOperation('preview-deploy', 'production').allowed).toBe(false);
    expect(evaluateStageOperation('preview-destroy', 'production').allowed).toBe(false);
    expect(evaluateStageOperation('preview-deploy', 'prod').allowed).toBe(false);
    expect(evaluateStageOperation('preview-destroy', 'prod').allowed).toBe(false);

    // preview operations on staging -> DENY
    expect(evaluateStageOperation('preview-deploy', 'staging').allowed).toBe(false);
    expect(evaluateStageOperation('preview-destroy', 'staging').allowed).toBe(false);

    // local-runtime on local and e2e -> ALLOW
    expect(evaluateStageOperation('local-runtime', 'local').allowed).toBe(true);
    expect(evaluateStageOperation('local-runtime', 'e2e').allowed).toBe(true);

    // preview operations on local and e2e -> DENY
    expect(evaluateStageOperation('preview-deploy', 'local').allowed).toBe(false);
    expect(evaluateStageOperation('preview-destroy', 'local').allowed).toBe(false);
    expect(evaluateStageOperation('preview-deploy', 'e2e').allowed).toBe(false);
    expect(evaluateStageOperation('preview-destroy', 'e2e').allowed).toBe(false);

    // malformed pr stages for preview -> DENY
    expect(evaluateStageOperation('preview-deploy', 'pr-main').allowed).toBe(false);
    expect(evaluateStageOperation('preview-destroy', 'pr-1-test').allowed).toBe(false);

    // unknown stages for any operation -> DENY
    const ops: StageOperation[] = ['local-runtime', 'preview-deploy', 'preview-destroy', 'cloud-test', 'staging-operation'];
    for (const op of ops) {
      expect(evaluateStageOperation(op, 'dev').allowed).toBe(false);
      expect(evaluateStageOperation(op, 'test').allowed).toBe(false);
      expect(evaluateStageOperation(op, 'foobar').allowed).toBe(false);
      expect(evaluateStageOperation(op, 'main').allowed).toBe(false);
      expect(evaluateStageOperation(op, '').allowed).toBe(false);
    }
  });

  test('assertOperationSafety throws informative errors upon denial', () => {
    expect(() => assertOperationSafety('preview-deploy', 'production')).toThrow(
      'Refusing preview-deploy for protected stage: production'
    );
    expect(() => assertOperationSafety('preview-destroy', 'prod')).toThrow(
      'Refusing preview-destroy for protected stage: prod'
    );
    expect(() => assertOperationSafety('local-runtime', 'staging')).toThrow(
      'Refusing local-runtime for non-local stage: staging'
    );
    expect(() => assertOperationSafety('preview-deploy', 'pr-main')).toThrow(
      'Refusing preview-deploy for invalid preview stage: pr-main'
    );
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

  test('refuses preview actions on all non-preview stages and malformed stages', () => {
    for (const stage of ['production', 'prod', 'staging', 'local', 'e2e']) {
      expect(() => assertSafePreviewStage(stage, 'preview-deploy')).toThrow();
      expect(() => assertSafePreviewStage(stage, 'preview-destroy')).toThrow();
    }

    for (const invalid of ['', '   ', 'pr-', 'pr-abc', 'pr-12-bad/slash', 'main', 'release', 'pr-main']) {
      expect(() => assertSafePreviewStage(invalid, 'preview-deploy')).toThrow();
      expect(() => assertSafePreviewStage(invalid, 'preview-destroy')).toThrow();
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
