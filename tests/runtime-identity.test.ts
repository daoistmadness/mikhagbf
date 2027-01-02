import { describe, expect, test } from 'bun:test';
import { classifyRuntimeStage, isDedicatedCloudTestStage, isEphemeralCloudTestStage, isRuntimeIdentityValid, resolveDeploymentStage, shouldUseLocalAlchemyState, STAGE_PUBLIC_SITE_URLS } from '../app/lib/runtime-identity';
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

  test('limits real cloud-test stages to dedicated test namespaces', () => {
    for (const stage of ['alchemy-test-abc12345', 'ci-run123456']) {
      expect(isDedicatedCloudTestStage(stage)).toBe(true);
    }

    for (const stage of ['pr-12', 'pr-143', 'pr-12-run123456', 'pr-1-anything123']) {
      expect(isDedicatedCloudTestStage(stage)).toBe(false);
    }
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

describe('Alchemy state backend selection', () => {
  test('staging uses the remote state store without an API token env', () => {
    expect(shouldUseLocalAlchemyState('staging', undefined, undefined)).toBe(false);
  });

  test('local and ephemeral cloud test stages keep isolated local state', () => {
    expect(shouldUseLocalAlchemyState('local', undefined, 'token')).toBe(true);
    expect(shouldUseLocalAlchemyState('e2e', undefined, 'token')).toBe(true);
    expect(shouldUseLocalAlchemyState(undefined, 'ci-run123456', 'token')).toBe(true);
  });

  test('ephemeral cloud test state takes precedence over an inherited staging stage', () => {
    expect(shouldUseLocalAlchemyState('staging', 'ci-run123456', undefined)).toBe(true);
  });

  test('other remote stages still require an explicit Cloudflare API token', () => {
    expect(shouldUseLocalAlchemyState('production', undefined, undefined)).toBe(true);
    expect(shouldUseLocalAlchemyState('production', undefined, 'token')).toBe(false);
    expect(shouldUseLocalAlchemyState('production', undefined, 'local-placeholder')).toBe(true);
  });
});
