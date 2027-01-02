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

  test('accepts dedicated cloud-test stages and rejects PR preview namespaces', () => {
    for (const stage of ['alchemy-test-abc12345', 'ci-run123456']) {
      expect(assertEphemeralCloudTestSafety(stage)).toEqual({
        worker: `gbf-account-manager-${stage}`,
        database: `gbf-account-db-${stage}`
      });
    }

    for (const stage of ['pr-12', 'pr-143', 'pr-12-run123456', 'pr-1-anything123']) {
      expect(() => assertEphemeralCloudTestSafety(stage)).toThrow();
    }
  });

  test('rejects fixed, shared, malformed, and production-like stages before lifecycle operations', () => {
    for (const stage of ['', 'test', 'shared', 'prod', 'production', 'staging', 'local', 'e2e', 'alchemy-test-bad/path']) {
      expect(() => assertEphemeralCloudTestSafety(stage)).toThrow('Unsafe cloud-test stage');
    }
  });
});
