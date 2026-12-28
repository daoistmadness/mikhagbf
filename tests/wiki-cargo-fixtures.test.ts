import { describe, expect, test } from 'bun:test';
import './wiki-test-guard';
import failingResponse from './fixtures/wiki-cargo/failing-response.json';
import failingCurrentFixResponse from './fixtures/wiki-cargo/failing-response-current-fix.json';
import pageTitleOffset0Response from './fixtures/wiki-cargo/page-title-offset0-response.json';
import imageAloneOffset0Response from './fixtures/wiki-cargo/image-alone-offset0-response.json';
import imageAloneOffset1Response from './fixtures/wiki-cargo/image-alone-offset1-response.json';
import fileNamingCandidatesResponse from './fixtures/wiki-cargo/file-naming-candidates-response.json';
import {
  buildCargoQueryParams,
  canonicalCargoName,
  chunkWikiImportRows,
  fetchAllCargoRows,
  requestWikiJson,
  resolveImagesForImport,
  transformCargoToImportPayload
} from '../app/lib/wiki-sync';

function fixtureJson(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('Cargo captured fixtures and offline guard', () => {
  test('hard-blocks accidental live gbf.wiki access', async () => {
    await expect(globalThis.fetch('https://gbf.wiki/api.php?action=cargoquery')).rejects.toThrow('Live gbf.wiki access is forbidden');
  });

  test('preserves the captured HTTP 200 MediaWiki exception as a failed request', async () => {
    const result = await requestWikiJson(
      async () => new Response(JSON.stringify(failingResponse), {
        status: 200,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'MediaWiki-API-Error': 'internal_api_error_MediaWiki\\Exception\\MWException'
        }
      }),
      'https://fixture.test/api.php?action=cargoquery',
      { maxAttempts: 1 }
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure.status).toBe(200);
    expect(result.failure.apiError).toBe('internal_api_error_MediaWiki\\Exception\\MWException');
    expect(result.failure.message).toContain('Caught exception of type MediaWiki\\Exception\\MWException');
  });

  test('preserves the exact current-fix failure fixture', async () => {
    const result = await requestWikiJson(
      async () => new Response(JSON.stringify(failingCurrentFixResponse), {
        status: 200,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'MediaWiki-API-Error': 'internal_api_error_MediaWiki\\Exception\\MWException'
        }
      }),
      'https://fixture.test/api.php?action=cargoquery',
      { maxAttempts: 1 }
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure.status).toBe(200);
    expect(result.failure.bodyPreview).toContain('internal_api_error_MediaWiki');
  });

  test('builds the fixed Cargo expression separately from URL encoding', () => {
    const params = buildCargoQueryParams('characters', 0, 100);
    expect(params.get('fields')).toBe('id,name,element,rarity,series,_pageName=link');
    expect(params.get('where')).toBe("rarity='SSR'");
    expect(params.toString()).toContain('fields=id%2Cname%2Celement%2Crarity%2Cseries%2C_pageName%3Dlink');
    expect(params.toString()).toContain('where=rarity%3D%27SSR%27');
  });

  test('chunks import rows below the API request limit', () => {
    expect(chunkWikiImportRows([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(() => chunkWikiImportRows([1], 0)).toThrow('Invalid import batch size');
  });

  test('replays systemic character image-field failures at multiple offsets', async () => {
    for (const body of [imageAloneOffset0Response, imageAloneOffset1Response]) {
      const result = await requestWikiJson(
        async () => new Response(JSON.stringify(body), {
          status: 200,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'MediaWiki-API-Error': 'internal_api_error_MediaWiki\\Exception\\MWException'
          }
        }),
        'https://fixture.test/api.php?action=cargoquery',
        { maxAttempts: 1 }
      );

      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.failure.status).toBe(200);
      expect(result.failure.apiError).toBe('internal_api_error_MediaWiki\\Exception\\MWException');
    }
  });

  test('replays the successful comparison fixture and continues pagination offline', async () => {
    const requests: URL[] = [];
    const rows = await fetchAllCargoRows('characters', {
      limit: 1,
      directEndpoint: 'https://fixture.test/api.php',
      proxyEndpoint: '',
      maxAttempts: 1,
      interPageDelayMs: 0,
      fetchFn: async (input) => {
        const url = new URL(input);
        requests.push(url);
        if (url.searchParams.get('fields') === 'id,name,element,rarity,series,_pageName=link') return new Response(JSON.stringify(failingCurrentFixResponse), { status: 200, headers: { 'content-type': 'application/json', 'MediaWiki-API-Error': 'internal_api_error_MediaWiki\\Exception\\MWException' } });
        return url.searchParams.get('offset') === '0' ? fixtureJson(pageTitleOffset0Response) : fixtureJson({ cargoquery: [] });
      }
    });

    expect(rows).toHaveLength(1);
    expect(requests.map((url) => `${url.searchParams.get('fields')}@${url.searchParams.get('offset')}`)).toEqual([
      'id,name,element,rarity,series,_pageName=link@0',
      'id,name,element,rarity,series@0',
      'id,name,element,rarity,series@1'
    ]);
    expect(canonicalCargoName('characters', rows[0])).toBe('Gawain');
    expect(transformCargoToImportPayload('characters', rows).rows).toHaveLength(1);
  });

  test('falls back for weapon and summon image-field failures', async () => {
    for (const type of ['weapons', 'summons'] as const) {
      const requests: URL[] = [];
      const rows = await fetchAllCargoRows(type, {
        limit: 1,
        directEndpoint: 'https://fixture.test/api.php',
        proxyEndpoint: '',
        maxAttempts: 1,
        interPageDelayMs: 0,
        fetchFn: async (input) => {
          const url = new URL(input);
          requests.push(url);
          const primaryFields = type === 'weapons' ? 'id,name,element,rarity,type,series,awakening' : 'id,name,element,rarity,series';
          if (url.searchParams.get('fields') === primaryFields) return new Response(JSON.stringify(failingCurrentFixResponse), { status: 200, headers: { 'content-type': 'application/json' } });
          return url.searchParams.get('offset') === '0' ? fixtureJson({ cargoquery: [{ title: { name: type === 'weapons' ? 'Test Sword' : 'Bahamut', link: type === 'weapons' ? 'Test Sword' : 'Bahamut' } }] }) : fixtureJson({ cargoquery: [] });
        }
      });

      const fallbackFields = type === 'weapons' ? 'id,name,element,type,series' : 'id,name,element,series';
      const primaryFields = type === 'weapons' ? 'id,name,element,rarity,type,series,awakening' : 'id,name,element,rarity,series';
      expect(rows).toHaveLength(1);
      expect(requests.map((url) => `${url.searchParams.get('fields')}@${url.searchParams.get('offset')}`)).toEqual([
        `${primaryFields}@0`,
        `${fallbackFields}@0`,
        `${fallbackFields}@1`
      ]);
    }
  });

  test('does not guess weapon or summon filenames when Cargo image is unavailable', async () => {
    for (const type of ['weapons', 'summons'] as const) {
      const name = type === 'weapons' ? 'Test Sword' : 'Bahamut';
      const result = await resolveImagesForImport(
        type,
        [{ title: { name } }],
        [],
        {
          directEndpoint: 'https://fixture.test/api.php',
          proxyEndpoint: '',
          maxAttempts: 1,
          fetchFn: async () => {
            throw new Error(`Unexpected image lookup for ${name}`);
          }
        }
      );

      expect(result.progress.missing).toBe(1);
      expect(result.rows[0]?.image_file).toBeUndefined();
    }
  });

  test('resolves a page-title filename fallback through core imageinfo', async () => {
    const result = await resolveImagesForImport(
      'characters',
      [{ title: { name: 'Gawain', link: 'Gawain', element: 'Wind', rarity: 'SSR', series: '' } }],
      [],
      {
        directEndpoint: 'https://fixture.test/api.php',
        proxyEndpoint: '',
        maxAttempts: 1,
        fetchFn: async () => fixtureJson(fileNamingCandidatesResponse)
      }
    );

    expect(result.progress.synced).toBe(1);
    expect(result.rows[0]?.image_file).toBe('Gawain.png');
    expect(result.rows[0]?.image_url).toBe('https://gbf.wiki/Special:Redirect/file/Gawain.png');
  });
});
