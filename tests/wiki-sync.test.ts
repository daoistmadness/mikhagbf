import { describe, expect, test } from 'bun:test';
import './wiki-test-guard';
import {
  buildWikiImageRedirectUrl,
  chunkWikiImportRows,
  fetchAllCargoRows,
  fetchCargoWindow,
  requestWikiJson,
  resolveImagesForImport,
  transformCargoToImportPayload,
  validateWikiImageUrl
} from '../app/lib/wiki-sync';
import { syncImportSchemas } from '../app/lib/validation/wiki-sync';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

async function fetchFallbackPayload(type: 'weapons' | 'summons', values: Record<string, string>) {
  let attempts = 0;
  const errorCode = 'internal_api_error_MediaWiki\\Exception\\MWException';
  const cargoRows = await fetchAllCargoRows(type, {
    limit: 10,
    directEndpoint: 'https://wiki.test/api.php',
    proxyEndpoint: '',
    sleep: async () => {},
    interPageDelayMs: 0,
    fetchFn: async (input) => {
      attempts++;
      if (attempts === 1) {
        return new Response(JSON.stringify({ error: { code: errorCode } }), {
          headers: { 'content-type': 'application/json', 'MediaWiki-API-Error': errorCode }
        });
      }

      const fields = new URL(input).searchParams.get('fields')?.split(',') ?? [];
      const title = Object.fromEntries(fields.map((field) => [field, values[field]]).filter(([, value]) => value !== undefined));
      return jsonResponse({ cargoquery: [{ title }] });
    }
  });
  return transformCargoToImportPayload(type, cargoRows);
}

describe('browser-first wiki sync', () => {
  test('chunks large import payloads into bounded requests', () => {
    expect(chunkWikiImportRows([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
  });

  test('transforms Cargo rows, deduplicates names, and preserves character variants', () => {
    const result = transformCargoToImportPayload('characters', [
      { title: { name: 'Alexiel', series: 'Grand', style_name: 'Grand', element: 'Earth' } },
      { title: { name: 'Alexiel', series: 'Grand', style_name: 'Grand', element: 'Earth' } },
      { title: { name: 'Alexiel', series: 'Summer', style_name: 'Summer', element: 'Earth' } }
    ]);

    expect(result.rows).toHaveLength(2);
    expect(result.rows.map((row) => row.title?.name)).toEqual(['Alexiel', 'Alexiel']);
    expect(result.rows.map((row) => row.title?.style_name)).toEqual(['Grand', 'Summer']);
  });

  test('retries transient responses and returns parsed JSON', async () => {
    let calls = 0;
    const result = await requestWikiJson(async () => {
      calls += 1;
      return calls === 1 ? jsonResponse({ error: 'temporary' }, 503) : jsonResponse({ cargoquery: [] });
    }, 'https://wiki.test/api.php', { sleep: async () => {}, backoffMs: 0 });

    expect(result.ok).toBe(true);
    expect(calls).toBe(2);
  });

  test('does not expose HTML access-challenge bodies to sync-tool users', async () => {
    let failure: unknown;
    try {
      await fetchCargoWindow('characters', 0, 1, {
        directEndpoint: 'https://wiki.test/api.php',
        proxyEndpoint: '',
        fetchFn: async () => new Response('<html><title>Denied</title><body>challenge page</body></html>', {
          status: 403,
          headers: { 'content-type': 'text/html' }
        })
      });
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toContain('Manual JSON Fallback');
    expect((failure as Error).message).not.toContain('<html');
    expect((failure as Error).message).not.toContain('challenge page');
  });

  test('fetches multiple bounded Cargo pages and reports progress', async () => {
    const requests: string[] = [];
    const progress: number[] = [];
    const rows = await fetchAllCargoRows('weapons', {
      limit: 2,
      directEndpoint: 'https://wiki.test/api.php',
      proxyEndpoint: '',
      sleep: async () => {},
      interPageDelayMs: 0,
      fetchFn: async (input) => {
        requests.push(input);
        const offset = new URL(input).searchParams.get('offset');
        return jsonResponse({ cargoquery: offset === '0' ? [{ title: { name: 'A' } }, { title: { name: 'B' } }] : [{ title: { name: 'C' } }] });
      },
      onProgress: (value) => progress.push(value.rows)
    });

    expect(rows).toHaveLength(3);
    expect(requests).toHaveLength(2);
    expect(progress).toEqual([2, 3]);
  });

  test.each([
    { pages: [['A', 'B'], ['C', 'D'], []], maxRows: 4, accepted: true },
    { pages: [['A', 'B', 'C'], ['D', 'E']], maxRows: 4, accepted: false },
    { pages: [['A', 'B'], ['A', 'B'], []], maxRows: 10, accepted: false }
  ])('stages only complete Cargo pagination: %j', async ({ pages, maxRows, accepted }) => {
    let index = 0;
    const result = fetchAllCargoRows('weapons', {
      limit: pages[0].length,
      maxRows,
      interPageDelayMs: 0,
      directEndpoint: 'https://wiki.test/api.php',
      proxyEndpoint: '',
      fetchFn: async () => jsonResponse({ cargoquery: pages[index++].map((name) => ({ title: { name } })) })
    });

    if (accepted) expect(await result).toHaveLength(maxRows);
    else await expect(result).rejects.toThrow(/pagination/);
  });

  test('weapon fallback preserves the fields required for a valid import', async () => {
    const payload = await fetchFallbackPayload('weapons', { id: '201', name: 'Spatha', element: 'Fire', type: 'Sword', series: 'Omega' });
    expect(syncImportSchemas.weapons.safeParse(payload).success).toBe(true);
    expect(payload.rows[0]?.title).toMatchObject({ name: 'Spatha', element: 'Fire', type: 'Sword', series: 'Omega' });
  });

  test('summon fallback preserves element and series', async () => {
    const payload = await fetchFallbackPayload('summons', { id: '301', name: 'Colossus', element: 'Fire', series: 'Beast' });
    expect(syncImportSchemas.summons.safeParse(payload).success).toBe(true);
    expect(payload.rows[0]?.title).toMatchObject({ name: 'Colossus', element: 'Fire', series: 'Beast' });
  });

  test('falls back to the same-origin proxy after a direct security challenge', async () => {
    const sources: string[] = [];
    const result = await fetchAllCargoRows('summons', {
      limit: 10,
      directEndpoint: 'https://direct.test/api.php',
      proxyEndpoint: 'https://proxy.test/api/wiki',
      sleep: async () => {},
      fetchFn: async (input) => {
        sources.push(input);
        return input.startsWith('https://direct.test') ? new Response('<html>challenge</html>', { status: 403, headers: { 'content-type': 'text/html' } }) : jsonResponse({ cargoquery: [] });
      }
    });

    expect(result).toEqual([]);
    expect(sources).toHaveLength(2);
    expect(sources[1]).toStartWith('https://proxy.test/api/wiki');
  });

  test('validates image URLs and constructs canonical redirects', () => {
    expect(validateWikiImageUrl('https://gbf.wiki/images/a.png')).toBe(true);
    expect(validateWikiImageUrl('https://gbf.wiki/Special:Redirect/file/a.png')).toBe(true);
    expect(validateWikiImageUrl('http://gbf.wiki/images/a.png')).toBe(false);
    expect(validateWikiImageUrl('https://evil.example/a.png')).toBe(false);
    expect(validateWikiImageUrl('https://gbf.wiki/images/a.png?x=1')).toBe(true);
    expect(buildWikiImageRedirectUrl('Npc zoom.png')).toBe('https://gbf.wiki/Special:Redirect/file/Npc_zoom.png');
  });

  test('resolves image metadata without replacing valid cached rows', async () => {
    const result = await resolveImagesForImport(
      'characters',
      [
        { title: { name: 'Cached', image: 'cached.png' } },
        { title: { name: 'Fresh', image: 'fresh.png' } }
      ],
      [{ name: 'Cached', imageFile: 'cached.png', imageUrl: 'https://gbf.wiki/images/cached.png', imageSyncedAt: Date.now() }],
      {
        directEndpoint: 'https://wiki.test/api.php',
        proxyEndpoint: '',
        sleep: async () => {},
        fetchFn: async () => jsonResponse({ query: { pages: { '1': { title: 'File:fresh.png', imageinfo: [{ url: 'https://gbf.wiki/images/fresh.png' }] } } } })
      }
    );

    expect(result.progress.reused).toBe(1);
    expect(result.progress.synced).toBe(1);
    expect(result.rows[0].image_url).toBeUndefined();
    expect(result.rows[1].image_url).toBe('https://gbf.wiki/Special:Redirect/file/fresh.png');
  });
});
