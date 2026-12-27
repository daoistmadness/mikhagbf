import { existsSync, mkdtempSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { beforeAll, describe, expect, test } from 'bun:test';

type SafeRemoveIsolatedRoot = typeof import('../scripts/run-e2e-isolated').safeRemoveIsolatedRoot;
type ResolveIsolatedTempRoot = typeof import('../scripts/run-e2e-isolated').resolveIsolatedTempRoot;
let safeRemoveIsolatedRoot: SafeRemoveIsolatedRoot;
let resolveIsolatedTempRoot: ResolveIsolatedTempRoot;

beforeAll(async () => {
  const priorPort = process.env.E2E_PORT;
  process.env.E2E_PORT = 'invalid';
  try {
    ({ safeRemoveIsolatedRoot, resolveIsolatedTempRoot } = await import('../scripts/run-e2e-isolated'));
  } finally {
    if (priorPort === undefined) delete process.env.E2E_PORT;
    else process.env.E2E_PORT = priorPort;
  }
});

describe('isolated E2E cleanup', () => {
  test('removes a test-owned root when its path is relative to the working directory', () => {
    const parent = mkdtempSync(join(tmpdir(), 'mikhagbf-e2e-cleanup-test-'));
    const root = join(parent, 'mikhagbf-e2e-relative-root');
    mkdirSync(root);

    try {
      const relativeRoot = relative(process.cwd(), root);
      safeRemoveIsolatedRoot(relativeRoot, join(relativeRoot, '.alchemy'));
      expect(existsSync(root)).toBe(false);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  test('refuses cleanup when the Alchemy directory is outside the isolated root', () => {
    const parent = mkdtempSync(join(tmpdir(), 'mikhagbf-e2e-cleanup-test-'));
    const root = join(parent, 'mikhagbf-e2e-relative-root');
    mkdirSync(root);

    try {
      expect(() => safeRemoveIsolatedRoot(root, join(parent, 'other-alchemy'))).toThrow(
        'Refusing cleanup because ALCHEMY_DIR is outside the isolated root'
      );
      expect(existsSync(root)).toBe(true);
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  test('refuses a symlink path that resolves into the repository', () => {
    const repoRoot = resolve(import.meta.dir, '..');
    const target = mkdtempSync(join(repoRoot, 'mikhagbf-e2e-cleanup-target-'));
    const aliasParent = mkdtempSync(join(tmpdir(), 'mikhagbf-e2e-cleanup-alias-'));
    const alias = join(aliasParent, 'mikhagbf-e2e-link');
    symlinkSync(target, alias, 'dir');

    try {
      expect(() => safeRemoveIsolatedRoot(alias, join(alias, '.alchemy'))).toThrow(
        'Refusing cleanup through a symlinked path'
      );
      expect(existsSync(target)).toBe(true);
    } finally {
      rmSync(target, { recursive: true, force: true });
      rmSync(aliasParent, { recursive: true, force: true });
    }
  });

  test('rejects an in-repository temporary root before creating it', () => {
    const repoRoot = resolve(import.meta.dir, '..');
    const requestedRoot = join(repoRoot, `mikhagbf-e2e-unsafe-root-${randomUUID()}`);

    expect(() => resolveIsolatedTempRoot(requestedRoot)).toThrow(
      'Refusing to create E2E state inside the repository'
    );
    expect(existsSync(requestedRoot)).toBe(false);
  });

  test('rejects an in-repository symlink before resolving its external target', () => {
    const repoRoot = resolve(import.meta.dir, '..');
    const externalTarget = mkdtempSync(join(tmpdir(), 'mikhagbf-e2e-external-target-'));
    const linkParent = mkdtempSync(join(repoRoot, 'mikhagbf-e2e-link-parent-'));
    const requestedRoot = join(linkParent, 'external-root');
    symlinkSync(externalTarget, requestedRoot, 'dir');

    try {
      expect(() => resolveIsolatedTempRoot(requestedRoot)).toThrow(
        'Refusing to create E2E state inside the repository'
      );
      expect(existsSync(externalTarget)).toBe(true);
    } finally {
      rmSync(linkParent, { recursive: true, force: true });
      rmSync(externalTarget, { recursive: true, force: true });
    }
  });
});
