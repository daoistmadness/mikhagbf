import { describe, expect, test } from 'bun:test';
import {
  compareDiagnostics,
  normalizeFilePath,
  sourceContextHash,
  type BaselineDiagnostic,
} from '../scripts/lib/bun-lint-baseline';

function diagnostic(contextHash: string, line = 2, column = 9): BaselineDiagnostic {
  return {
    file: 'app/example.ts',
    ruleId: '@typescript-eslint/no-explicit-any',
    severity: 1,
    line,
    column,
    message: 'Unexpected any. Specify a different type.',
    contextHash,
  };
}

describe('Bun lint baseline identity', () => {
  test('keeps the same source finding stable across line movement and whitespace formatting', () => {
    const original = 'function example(){\n  const value:any=input;\n  return value;\n}\n';
    const formatted =
      'function example() {\n\n    const value: any = input;\n    return value;\n}\n';

    const originalHash = sourceContextHash(original, 2, 15);
    const formattedHash = sourceContextHash(formatted, 3, 18);

    expect(formattedHash).toBe(originalHash);
    expect(
      compareDiagnostics([diagnostic(originalHash)], [diagnostic(formattedHash, 3, 18)]).added,
    ).toHaveLength(0);
  });

  test('preserves duplicate diagnostic multiplicity', () => {
    const known = diagnostic('a'.repeat(64));
    const result = compareDiagnostics([known, known], [known, known, known]);

    expect(result.added).toHaveLength(1);
    expect(result.resolvedCount).toBe(0);
  });

  test('does not substitute an unrelated warning with the same rule and message', () => {
    const result = compareDiagnostics([diagnostic('a'.repeat(64))], [diagnostic('b'.repeat(64))]);

    expect(result.added).toHaveLength(1);
    expect(result.resolvedCount).toBe(1);
  });

  test('normalizes an absolute runner path to a repository-relative path', () => {
    expect(
      normalizeFilePath('/tmp/runner/work/project/app/example.ts', '/tmp/runner/work/project'),
    ).toBe('app/example.ts');
  });

  test('rejects diagnostics outside the repository root', () => {
    expect(() =>
      normalizeFilePath('/tmp/runner/work/other/app/example.ts', '/tmp/runner/work/project'),
    ).toThrow('outside the project root');
  });
});
