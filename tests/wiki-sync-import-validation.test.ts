import { describe, expect, test } from 'bun:test';
import { readBoundedJsonBody } from '../app/lib/http';
import { normalizeRegistryRows } from '../app/lib/registry-normalization';
import { MAX_SYNC_IMPORT_ROWS, syncImportSchemas } from '../app/lib/validation/wiki-sync';

describe('Wiki registry import validation', () => {
  test('accepts all three strict Cargo row shapes', () => {
    expect(syncImportSchemas.characters.safeParse({ rows: [{ title: { name: 'Alexiel', element: 'earth', series: 'grand,summer', rarity: 'SSR' } }] }).success).toBe(true);
    expect(syncImportSchemas.weapons.safeParse({ rows: [{ title: { id: '1', name: 'Weapon', element: 'any', type: 'sabre', series: 'omega', rarity: 'SSR' } }] }).success).toBe(true);
    expect(syncImportSchemas.summons.safeParse({ rows: [{ title: { name: 'Summon', element: 'Dark', series: 'Six Dragons', rarity: 'SSR' } }] }).success).toBe(true);
  });

  test('preserves validated nested character details without overriding row details', () => {
    const { rows } = syncImportSchemas.characters.parse({ rows: [
      { title: { name: 'Nested', wiki_details: { source: 'nested' } } },
      { title: { name: 'Top level', wiki_details: { source: 'nested' } }, wiki_details: { source: 'row' } }
    ] });
    expect(normalizeRegistryRows('characters', rows).map((row) => row.wikiDetails)).toEqual([
      { source: 'nested' }, { source: 'row' }
    ]);
  });

  test('rejects unsupported row fields, weapon types, unsafe images, and oversized row lists', () => {
    expect(syncImportSchemas.characters.safeParse({ rows: [{ title: { name: 'Character', unexpected: 'field' } }] }).success).toBe(false);
    expect(syncImportSchemas.weapons.safeParse({ rows: [{ title: { name: 'Weapon', type: 'Unknown', series: 'Omega' } }] }).success).toBe(false);
    expect(syncImportSchemas.summons.safeParse({ rows: [{ title: { name: 'Summon', series: 'Omega' }, image_url: 'https://evil.example/image.png' }] }).success).toBe(false);
    expect(syncImportSchemas.summons.safeParse({ rows: [{ title: { name: 'Summon' }, image_file: 'bad\nname.png' }] }).success).toBe(false);
    expect(syncImportSchemas.summons.safeParse({ rows: [{ title: { name: 'Summon' }, image_file: 'bad\\name.png' }] }).success).toBe(false);
    expect(syncImportSchemas.summons.safeParse({ rows: Array.from({ length: MAX_SYNC_IMPORT_ROWS + 1 }, (_, index) => ({ title: { name: `Summon ${index}` } })) }).success).toBe(false);
  });

  test('accepts catalog duplicates for deterministic canonical importer deduplication', () => {
    expect(syncImportSchemas.weapons.safeParse({ rows: [{ title: { name: 'Weapon', type: 'Sword' } }, { title: { name: ' weapon ', type: 'Sword' } }] }).success).toBe(true);
    expect(syncImportSchemas.characters.safeParse({ rows: [
      { title: { name: 'Alexiel', series: 'Grand' } },
      { title: { name: 'Alexiel (Grand)' } }
    ] }).success).toBe(true);
    expect(syncImportSchemas.characters.safeParse({ rows: [
      { title: { name: 'Alexiel', series: 'Grand' } },
      { title: { name: 'Alexiel', series: 'Summer' } }
    ] }).success).toBe(true);
  });

  test('rejects unsafe keys and deeply nested wiki details', () => {
    expect(syncImportSchemas.characters.safeParse({ rows: [{ title: { name: 'Character' }, wiki_details: JSON.parse('{"constructor":{"prototype":{"unsafe":true}}}') }] }).success).toBe(false);
    expect(syncImportSchemas.characters.safeParse({ rows: [{ title: { name: 'Character' }, wiki_details: { a: { b: { c: { d: { e: { f: 'too deep' } } } } } } }] }).success).toBe(false);
  });

  test('enforces the byte cap while reading streamed JSON', async () => {
    const result = await readBoundedJsonBody(new Request('https://app.example/api/sync/import/weapons', { method: 'POST', body: JSON.stringify({ rows: ['large'] }) }), 8);
    expect(result).toEqual({ ok: false, reason: 'too_large' });
  });
});
