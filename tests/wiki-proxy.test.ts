import { describe, expect, test } from 'bun:test';
import { forwardWikiProxy, isWikiAdmin, validateWikiProxyQuery } from '../app/lib/wiki-proxy';
import { WIKI_CARGO_CONFIG, WIKI_CARGO_FALLBACK_CONFIG } from '../app/lib/wiki-sync';

function query(params: Record<string, string>) {
  const url = new URL('https://app.test/api/wiki');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return validateWikiProxyQuery(url);
}

describe('wiki proxy query policy', () => {
  test('admin gate requires a configured matching user id', () => {
    expect(isWikiAdmin(undefined, 'admin')).toBe(false);
    expect(isWikiAdmin('', 'admin')).toBe(false);
    expect(isWikiAdmin('admin', 'other')).toBe(false);
    expect(isWikiAdmin('admin', 'admin')).toBe(true);
  });

  test('preserves bounded upstream status/body diagnostics without caching', async () => {
    const response = await forwardWikiProxy(
      new URL('https://gbf.wiki/api.php?action=cargoquery'),
      async (input, init) => {
        expect(String(input)).toBe('https://gbf.wiki/api.php?action=cargoquery');
        expect(new Headers(init?.headers).get('Api-User-Agent')).toContain('mikhagbf-sync-tool');
        return new Response('{"error":"challenge"}', { status: 403, headers: { 'content-type': 'application/json', 'MediaWiki-API-Error': 'blocked' } });
      }
    );
    expect(response.status).toBe(403);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('MediaWiki-API-Error')).toBe('blocked');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('{"error":"challenge"}');
  });

  test('allows only the configured Cargo query shape and normalizes output', () => {
    const result = query({ action: 'cargoquery', tables: WIKI_CARGO_CONFIG.characters.tables, fields: WIKI_CARGO_CONFIG.characters.fields, where: WIKI_CARGO_CONFIG.characters.where, limit: '100', offset: '0' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.upstream.toString()).toContain('format=json');
  });

  test('allows the bounded character page-title fallback query', () => {
    const config = WIKI_CARGO_FALLBACK_CONFIG.characters;
    expect(query({ action: 'cargoquery', tables: config.tables, fields: config.fields, where: config.where, limit: '100', offset: '0' }).ok).toBe(true);
  });

  test('rejects unsupported Cargo fields and query parameters', () => {
    expect(query({ action: 'cargoquery', tables: 'characters', fields: '*', where: '1=1' }).ok).toBe(false);
    expect(query({ action: 'cargoquery', tables: 'characters', fields: WIKI_CARGO_CONFIG.characters.fields, where: WIKI_CARGO_CONFIG.characters.where, limit: '100', offset: '0', join: 'users' }).ok).toBe(false);
    expect(query({ action: 'cargoquery', tables: 'characters', fields: WIKI_CARGO_CONFIG.characters.fields, where: WIKI_CARGO_CONFIG.characters.where, limit: '501', offset: '0' }).ok).toBe(false);
  });

  test('allows bounded image lookups and rejects arbitrary API queries', () => {
    expect(query({ action: 'query', prop: 'imageinfo', iiprop: 'url', titles: 'File:A.png|File:B.png' }).ok).toBe(true);
    expect(query({ action: 'query', prop: 'revisions', rvprop: 'content', titles: 'Main Page' }).ok).toBe(false);
    expect(query({ action: 'parse', prop: 'text', redirects: '1', page: 'Alexiel' }).ok).toBe(true);
    expect(query({ action: 'parse', prop: 'text', redirects: '1', page: 'x'.repeat(201) }).ok).toBe(false);
  });
});
