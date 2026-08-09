import { afterEach, describe, expect, test } from 'bun:test';
import { apiFetch } from '../app/lib/api-fetch';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('apiFetch request-context forwarding', () => {
  test('resolves server-relative URLs and forwards the request cookie', async () => {
    let seenInput: RequestInfo | URL | undefined;
    let seenInit: RequestInit | undefined;
    globalThis.fetch = (async (input, init) => {
      seenInput = input;
      seenInit = init;
      return new Response('{}');
    }) as typeof fetch;

    await apiFetch('/api/grids', undefined, { request: new Request('https://example.test/dashboard', { headers: { cookie: 'auth_session=test-session' } }) });

    expect(String(seenInput)).toBe('https://example.test/api/grids');
    expect(new Headers(seenInit?.headers).get('cookie')).toBe('auth_session=test-session');
  });

  test('keeps browser-relative URLs without a server request', async () => {
    let seenInput: RequestInfo | URL | undefined;
    globalThis.fetch = (async (input) => {
      seenInput = input;
      return new Response('{}');
    }) as typeof fetch;

    await apiFetch('/api/health');

    expect(String(seenInput)).toBe('/api/health');
  });
});
