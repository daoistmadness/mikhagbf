import { describe, expect, test } from 'bun:test';
import { transformCargoToImportPayload } from '../scripts/sync-wiki';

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
});
