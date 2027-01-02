import { describe, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '..');
const trackedPaths = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

describe('React-only application architecture', () => {
  test('keeps tracked Svelte sources, legacy archives, and Svelte configuration out of the repository', () => {
    expect(trackedPaths.filter((path) => path.endsWith('.svelte'))).toEqual([]);
    expect(trackedPaths.some((path) => path.startsWith('.legacy-sveltekit-src/'))).toBe(false);
    expect(trackedPaths.some((path) => path.startsWith('.legacy-sveltekit-tests/'))).toBe(false);
    expect(trackedPaths.some((path) => path.startsWith('.svelte-kit/'))).toBe(false);
    expect(trackedPaths.some((path) => /(?:^|\/)svelte\.config\.[^/]+$/.test(path))).toBe(false);
    expect(existsSync(join(root, '.legacy-sveltekit-src'))).toBe(false);
    expect(existsSync(join(root, '.legacy-sveltekit-tests'))).toBe(false);
    expect(existsSync(join(root, '.svelte-kit'))).toBe(false);
    expect(existsSync(join(root, 'svelte.config.js'))).toBe(false);
  });

  test('keeps direct Svelte dependencies and active framework imports out of app source', () => {
    for (const manifestPath of ['package.json', 'alchemy-app/package.json']) {
      const manifest = JSON.parse(readFileSync(join(root, manifestPath), 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const directDependencies = [
        ...Object.keys(manifest.dependencies ?? {}),
        ...Object.keys(manifest.devDependencies ?? {}),
      ];
      expect(
        directDependencies.filter((name) =>
          /^(?:svelte|@sveltejs\/|svelte-check$|svelte-preprocess$|vite-plugin-svelte$)/.test(name),
        ),
      ).toEqual([]);
    }

    for (const lockPath of ['bun.lock', 'alchemy-app/bun.lock']) {
      const lock = readFileSync(join(root, lockPath), 'utf8');
      expect(lock).not.toMatch(
        /^ {4}"(?:svelte|@sveltejs\/[^"]+|svelte-check|svelte-preprocess|vite-plugin-svelte)"\s*:/m,
      );
    }

    const sourcePaths = trackedPaths.filter(
      (path) =>
        (/^(?:app|scripts|src|alchemy-app)\//.test(path) ||
          ['alchemy.run.ts', 'vite.config.ts'].includes(path)) &&
        /\.(?:[cm]?[jt]sx?)$/.test(path),
    );
    const svelteImports = sourcePaths.flatMap((path) => {
      const source = readFileSync(join(root, path), 'utf8');
      return /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"](?:svelte(?:\/|['"])|@sveltejs\/|svelte-preprocess|vite-plugin-svelte)/.test(
        source,
      )
        ? [path]
        : [];
    });
    expect(svelteImports).toEqual([]);
  });
});
