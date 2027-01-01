import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { hasCompleteE2ERegistryFixture } from './e2e-registry-fixture';

const repoRoot = resolve(import.meta.dir, '..');

function loadPlaywrightConfig(overrides: NodeJS.ProcessEnv = {}) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    E2E_STAGE: 'e2e',
    BASE_URL: 'http://127.0.0.1:3100',
    E2E_PORT: '3100',
    PORT: '3100'
  };
  for (const key of ['E2E_ISOLATED_ROOT', 'ALCHEMY_DIR', 'ALCHEMY_ENV_FILE']) delete env[key];
  Object.assign(env, overrides);

  const result = spawnSync(process.execPath, ['--eval', 'await import("./playwright.config.ts")'], {
    cwd: repoRoot,
    env,
    encoding: 'utf8'
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe('isolated E2E entrypoint', () => {
  test('routes regular, headed, and UI Playwright commands through isolated state', () => {
    const { scripts } = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };

    expect(scripts['test:e2e']).toBe('bun run test:e2e:isolated');
    expect(scripts['test:e2e:isolated']).toBe('bun scripts/run-e2e-isolated.ts');
    expect(scripts['test:e2e:headed']).toBe('bun run test:e2e:isolated -- --headed');
    expect(scripts['test:e2e:ui']).toBe('bun run test:e2e:isolated -- --ui');
    expect(scripts['test:ui']).toBe('bun run test:e2e');
    expect(scripts['test:ui:headed']).toBe('bun run test:e2e:headed');
  });

  test('rejects direct Playwright runs and the persistent local stage', () => {
    const direct = loadPlaywrightConfig();
    expect(direct.status).not.toBe(0);
    expect(direct.output).toContain('must run through `bun run test:e2e:isolated`');

    const root = join(tmpdir(), 'mikhagbf-e2e-config-test');
    const local = loadPlaywrightConfig({
      E2E_STAGE: 'local',
      E2E_ISOLATED_ROOT: root,
      ALCHEMY_DIR: join(root, '.alchemy'),
      ALCHEMY_ENV_FILE: join(root, '.env')
    });
    expect(local.status).not.toBe(0);
    expect(local.output).toContain('E2E_STAGE must be e2e');

    const sharedState = loadPlaywrightConfig({
      E2E_ISOLATED_ROOT: root,
      ALCHEMY_DIR: join(repoRoot, '.alchemy'),
      ALCHEMY_ENV_FILE: join(root, '.env')
    });
    expect(sharedState.status).not.toBe(0);
    expect(sharedState.output).toContain('ALCHEMY_DIR must stay inside E2E_ISOLATED_ROOT');
  });

  test('accepts the isolated e2e state paths', () => {
    const root = join(tmpdir(), 'mikhagbf-e2e-config-test');
    const isolated = loadPlaywrightConfig({
      E2E_ISOLATED_ROOT: root,
      ALCHEMY_DIR: `${root}/.alchemy`,
      ALCHEMY_ENV_FILE: `${root}/.env`
    });

    expect(isolated.status).toBe(0);
  });

  test('does not accept 120 rows for a fixture that reads row index 120', () => {
    expect(hasCompleteE2ERegistryFixture([])).toBe(false);
    expect(hasCompleteE2ERegistryFixture([120, 121, 121])).toBe(false);
    expect(hasCompleteE2ERegistryFixture([121, 121, 121])).toBe(true);
  });
});
