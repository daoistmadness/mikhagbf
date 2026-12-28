import { describe, expect, test } from 'bun:test';
import { inferStage, logStructuredEvent } from '../app/lib/observability';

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

  test('routes structured log levels to matching console methods', () => {
    const original = { info: console.info, warn: console.warn, error: console.error };
    const captured: Record<string, string[]> = { info: [], warn: [], error: [] };
    console.info = (line?: unknown) => { captured.info.push(String(line)); };
    console.warn = (line?: unknown) => { captured.warn.push(String(line)); };
    console.error = (line?: unknown) => { captured.error.push(String(line)); };
    try {
      logStructuredEvent('request.completed', { status: 200 });
      logStructuredEvent('wiki.fallback', { route: '/sync-tool' }, 'warn');
      logStructuredEvent('health.d1_check_failed', { stage: 'local' }, 'error');
    } finally {
      console.info = original.info;
      console.warn = original.warn;
      console.error = original.error;
    }
    expect(captured.info).toHaveLength(1);
    expect(captured.warn).toHaveLength(1);
    expect(captured.error).toHaveLength(1);
    expect(JSON.parse(captured.info[0])).toMatchObject({ level: 'info', event: 'request.completed', status: 200 });
    expect(JSON.parse(captured.warn[0])).toMatchObject({ level: 'warn', event: 'wiki.fallback' });
    expect(JSON.parse(captured.error[0])).toMatchObject({ level: 'error', event: 'health.d1_check_failed' });
  });
});
