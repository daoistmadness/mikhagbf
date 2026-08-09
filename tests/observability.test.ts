import { describe, expect, test } from 'bun:test';
import { inferStage } from '../app/lib/observability';

describe('safe observability metadata', () => {
  test('infers the configured stage without exposing binding values', () => {
    expect(inferStage('https://gbfroster.mikuy.my.id')).toBe('production');
    expect(inferStage('https://gbf-account-manager-staging.example.workers.dev')).toBe('staging');
    expect(inferStage('http://localhost:3000')).toBe('local');
    expect(inferStage(undefined)).toBe('unknown');
  });

  test('does not treat malformed public configuration as a stage', () => {
    expect(inferStage('not-a-url')).toBe('unknown');
  });
});
