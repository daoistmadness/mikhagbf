import { describe, expect, test } from 'bun:test';
import { manualCargoPageSignature, parseManualCargoPayload } from '../app/lib/manual-cargo-input';

const cargoRow = {
  title: {
    id: '3040000000',
    name: 'Cargo Character',
    element: 'Fire',
    rarity: 'SSR',
    series: 'Standard',
  },
};

describe('manual Cargo input', () => {
  test('accepts rows, root Cargo responses, and nested Cargo responses', () => {
    const rows = [cargoRow];
    expect(parseManualCargoPayload(JSON.stringify(rows), 'characters')).toEqual(rows);
    expect(parseManualCargoPayload(JSON.stringify({ rows }), 'characters')).toEqual(rows);
    expect(parseManualCargoPayload(JSON.stringify({ cargoquery: rows }), 'characters')).toEqual(
      rows,
    );
    expect(
      parseManualCargoPayload(JSON.stringify({ query: { cargoquery: rows } }), 'characters'),
    ).toEqual(rows);
  });

  test('rejects declared registry mismatches and clear weapon rows for another registry', () => {
    expect(() =>
      parseManualCargoPayload(
        JSON.stringify({ registryType: 'summons', cargoquery: [cargoRow] }),
        'characters',
      ),
    ).toThrow('not characters');
    const weapon = {
      title: {
        id: 'w1',
        name: 'Cargo Weapon',
        element: 'Fire',
        rarity: 'SSR',
        series: 'Standard',
        type: 'Sword',
      },
    };
    expect(() => parseManualCargoPayload(JSON.stringify([weapon]), 'characters')).toThrow(
      'weapon Cargo data',
    );
  });

  test('rejects raw Cargo responses whose registry IDs belong to another registry', () => {
    const character = {
      title: {
        id: '3040000000',
        name: 'Cargo Character',
        element: 'Fire',
        rarity: 'SSR',
        series: 'Standard',
      },
    };
    const summon = {
      title: {
        id: '2040000000',
        name: 'Cargo Summon',
        element: 'Fire',
        rarity: 'SSR',
        series: 'Standard',
      },
    };
    expect(() =>
      parseManualCargoPayload(JSON.stringify({ cargoquery: [character] }), 'summons'),
    ).toThrow('another registry type');
    expect(() =>
      parseManualCargoPayload(JSON.stringify({ query: { cargoquery: [summon] } }), 'characters'),
    ).toThrow('another registry type');
  });

  test('rejects malformed rows and duplicate registry names instead of dropping them', () => {
    expect(() => parseManualCargoPayload('{bad', 'characters')).toThrow('not valid JSON');
    expect(() =>
      parseManualCargoPayload(JSON.stringify([{ title: { name: '' } }]), 'characters'),
    ).toThrow('unique registry name');
    expect(() =>
      parseManualCargoPayload(JSON.stringify([cargoRow, cargoRow]), 'characters'),
    ).toThrow('unique registry name');
  });

  test('uses stable-enough signatures for repeated pasted pages', () => {
    expect(manualCargoPageSignature([cargoRow])).toBe(manualCargoPageSignature([cargoRow]));
    expect(manualCargoPageSignature([cargoRow])).not.toBe(
      manualCargoPageSignature([{ title: { name: 'Different Character' } }]),
    );
  });

  test('accepts an empty Cargo page so the UI can confirm a terminal offset', () => {
    expect(parseManualCargoPayload(JSON.stringify({ cargoquery: [] }), 'characters')).toEqual([]);
    expect(() => parseManualCargoPayload('[]', 'characters')).toThrow('empty terminal page');
  });

  test('rejects pasted JSON that exceeds the import byte limit before parsing', () => {
    expect(() => parseManualCargoPayload(' '.repeat(2 * 1024 * 1024 + 1), 'characters')).toThrow(
      '2 MiB import limit',
    );
  });
});
