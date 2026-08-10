import { describe, expect, test } from 'bun:test';
import { isRuntimeIdentityValid, resolveDeploymentStage, STAGE_PUBLIC_SITE_URLS } from '../app/lib/runtime-identity';

describe('runtime deployment identity', () => {
  test('resolves every supported stage without using NODE_ENV', () => {
    for (const stage of ['local', 'e2e', 'staging', 'production'] as const) {
      expect(resolveDeploymentStage(stage, STAGE_PUBLIC_SITE_URLS[stage])).toBe(stage);
      expect(isRuntimeIdentityValid(stage, STAGE_PUBLIC_SITE_URLS[stage])).toBe(true);
    }
  });

  test('does not accept impossible remote stage and URL combinations', () => {
    expect(isRuntimeIdentityValid('staging', 'http://localhost:3000')).toBe(false);
    expect(isRuntimeIdentityValid('production', 'http://localhost:3000')).toBe(false);
    expect(resolveDeploymentStage(undefined, 'https://gbf-account-manager-staging.mikhailryu.workers.dev')).toBe('staging');
  });
});
