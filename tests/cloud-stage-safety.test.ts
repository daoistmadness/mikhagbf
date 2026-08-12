import { describe, expect, test } from 'bun:test';
import {
  assertEphemeralCloudTestSafety,
  cloudResourceNames,
  databaseLogicalResource,
  PRODUCTION_DATABASE_NAME,
  PRODUCTION_WORKER_NAME
} from '../alchemy.run';

describe('cloud-test production collision guards', () => {
  test('maps fixed production only to ProductionDatabase', () => {
    expect(databaseLogicalResource('production')).toBe('ProductionDatabase');
    expect(databaseLogicalResource('staging')).toBe('StageDatabase');
    expect(databaseLogicalResource('alchemy-test-abc12345')).toBe('StageDatabase');
  });

  test('derives deterministic stage-qualified ephemeral resource names', () => {
    const stage = 'alchemy-test-abc12345';
    expect(assertEphemeralCloudTestSafety(stage)).toEqual({
      worker: `gbf-account-manager-${stage}`,
      database: `gbf-account-db-${stage}`
    });
    expect(cloudResourceNames(stage).worker).not.toBe(PRODUCTION_WORKER_NAME);
    expect(cloudResourceNames(stage).database).not.toBe(PRODUCTION_DATABASE_NAME);
  });

  test('rejects fixed, shared, malformed, and production-like stages before lifecycle operations', () => {
    for (const stage of ['', 'test', 'shared', 'prod', 'production', 'staging', 'local', 'e2e', 'alchemy-test-bad/path']) {
      expect(() => assertEphemeralCloudTestSafety(stage)).toThrow('Unsafe cloud-test stage');
    }
  });
});
