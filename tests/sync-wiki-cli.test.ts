import { describe, expect, test } from 'bun:test';
import { CARGO_IMAGE_FALLBACK_FIELDS, CARGO_QUERY_PARAMS, chunkImportRows, transformCargoToImportPayload } from '../scripts/sync-wiki';

describe('Sync Wiki CLI Payload Transformation', () => {
  test('transformCargoToImportPayload formats raw cargo query rows into import payload structure', () => {
    const rawCargoRows = [
      {
        title: {
          name: 'Zeta',
          element: 'Fire',
          rarity: 'SSR',
          series: 'Standard',
          image: 'Zeta.png'
        }
      },
      {
        title: {
          name: 'Ixaba',
          element: 'Fire',
          type: 'Katana',
          rarity: 'SSR',
          series: 'Primal',
          image: 'Ixaba.png'
        }
      }
    ];

    const result = transformCargoToImportPayload('characters', rawCargoRows);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].title.name).toBe('Zeta');
    expect(result.rows[0].title.element).toBe('Fire');
    expect(result.rows[1].title.name).toBe('Ixaba');
    expect(result.rows[1].title.type).toBe('Katana');
  });

  test('keeps image-field fallback fields aligned across registry types', () => {
    expect(CARGO_IMAGE_FALLBACK_FIELDS).toEqual({
      characters: 'id,name,element,rarity,series',
      weapons: 'id,name',
      summons: 'id,name'
    });
  });

  test('uses low-volume Cargo fields and bounded import batches', () => {
    expect(CARGO_QUERY_PARAMS).toEqual({
      characters: { tables: 'characters', fields: 'id,name,element,rarity,series,_pageName=link', where: "rarity='SSR'" },
      weapons: { tables: 'weapons', fields: 'id,name,element,rarity,type,series,awakening', where: "rarity='SSR'" },
      summons: { tables: 'summons', fields: 'id,name,element,rarity,series', where: "rarity='SSR' OR rarity='SSR+'" }
    });
    expect(chunkImportRows([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
  });
});
