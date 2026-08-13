import { describe, expect, test } from 'bun:test';
import { findGridSlot } from '../app/lib/grid-slot';

describe('grid slot identity', () => {
  test('resolves a sparse basic slot by canonical slotIndex', () => {
    const slots = [{ slotIndex: 1, weapon: 'Weapon B' }];

    expect(findGridSlot(slots, 0)).toBeUndefined();
    expect(findGridSlot(slots, 1)).toEqual({ slotIndex: 1, weapon: 'Weapon B' });
  });

  test('uses the same canonical lookup for extra weapons and summon groups', () => {
    const extra = [{ slotIndex: 1, weapon: 'Weapon X' }];
    const sub = [{ slotIndex: 1, summon: 'Summon Y' }];
    const subAura = [{ slotIndex: 1, summon: 'Summon Z' }];

    expect(findGridSlot(extra, 0)).toBeUndefined();
    expect(findGridSlot(extra, 1)?.weapon).toBe('Weapon X');
    expect(findGridSlot(sub, 0)).toBeUndefined();
    expect(findGridSlot(sub, 1)?.summon).toBe('Summon Y');
    expect(findGridSlot(subAura, 0)).toBeUndefined();
    expect(findGridSlot(subAura, 1)?.summon).toBe('Summon Z');
  });
});
