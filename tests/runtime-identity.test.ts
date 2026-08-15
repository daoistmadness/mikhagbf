import { describe, expect, test } from 'bun:test';
import { classifyRuntimeStage, isEphemeralCloudTestStage, isRuntimeIdentityValid, resolveDeploymentStage, STAGE_PUBLIC_SITE_URLS } from '../app/lib/runtime-identity';
import type { RuntimeEnv } from '../app/lib/runtime';
import type { WebsiteEnv } from '../alchemy.run';

describe('runtime deployment identity', () => {
  test('resolves every supported stage without using NODE_ENV', () => {
    for (const stage of ['local', 'e2e', 'staging', 'production'] as const) {
      expect(resolveDeploymentStage(stage, STAGE_PUBLIC_SITE_URLS[stage])).toBe(stage);
      expect(isRuntimeIdentityValid(stage, STAGE_PUBLIC_SITE_URLS[stage])).toBe(true);
    }
  });

  test('accepts only explicit unique ephemeral cloud-test stages', () => {
    const valid = ['alchemy-test-abc12345', 'ci-run123456', 'pr-42-run123456', 'pr-12', 'pr-143'];
    for (const stage of valid) expect(isEphemeralCloudTestStage(stage)).toBe(true);

    const invalid = ['', 'test', 'shared', 'prod', 'production', 'staging', 'local', 'e2e', 'alchemy-test-short', 'alchemy-test-path/escape', 'alchemy-test-UPPERCASE1'];
    for (const stage of invalid) expect(isEphemeralCloudTestStage(stage)).toBe(false);
  });

  test('classifies ephemeral stages without weakening fixed production identity', () => {
    const stage = 'alchemy-test-abc12345';
    expect(classifyRuntimeStage(stage).isEphemeralCloudTest).toBe(true);
    expect(resolveDeploymentStage(stage, undefined)).toBe(stage);
    expect(isRuntimeIdentityValid(stage, undefined, `https://gbf-account-manager-${stage}.mikhailryu.workers.dev/api/health`)).toBe(true);
    expect(isRuntimeIdentityValid(stage, undefined, 'https://gbf-account-manager-production.mikhailryu.workers.dev/api/health')).toBe(false);
    expect(isRuntimeIdentityValid('production', STAGE_PUBLIC_SITE_URLS.production, 'https://example.workers.dev/api/health')).toBe(true);
  });

  test('does not accept impossible remote stage and URL combinations', () => {
    expect(isRuntimeIdentityValid('staging', 'http://localhost:3000')).toBe(false);
    expect(isRuntimeIdentityValid('production', 'http://localhost:3000')).toBe(false);
    expect(resolveDeploymentStage(undefined, 'https://gbf-account-manager-staging.mikhailryu.workers.dev')).toBe('staging');
  });

  test('statically unifies RuntimeEnv with Alchemy WebsiteEnv bindings', () => {
    type AssertEqual<T, U> = [T] extends [U] ? ([U] extends [T] ? true : false) : false;
    type IsUnified = AssertEqual<RuntimeEnv, WebsiteEnv>;
    const unified: IsUnified = true;
    expect(unified).toBe(true);
  });
});
