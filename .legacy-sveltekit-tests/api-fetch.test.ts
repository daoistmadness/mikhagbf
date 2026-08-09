import { afterEach, describe, expect, test } from 'bun:test';
import { apiFetch } from '../app/lib/api-fetch';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('apiFetch', () => {
  test('resolves server-relative URLs and forwards the request cookie', async () => {
    let seenInput: RequestInfo | URL | undefined;
    let seenInit: RequestInit | undefined;

    globalThis.fetch = (async (input, init) => {
      seenInput = input;
      seenInit = init;
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const request = new Request('https://example.test/dashboard', {
      headers: { cookie: 'spike_session=session-value' }
    });

    await apiFetch('/api/grids', undefined, { request });

    expect(String(seenInput)).toBe('https://example.test/api/grids');
    expect(new Headers(seenInit?.headers).get('cookie')).toBe('spike_session=session-value');
  });

  test('keeps a browser-relative URL when no server request is available', async () => {
    let seenInput: RequestInfo | URL | undefined;

    globalThis.fetch = (async (input) => {
      seenInput = input;
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    await apiFetch('/api/health');

    expect(String(seenInput)).toBe('/api/health');
  });
});
