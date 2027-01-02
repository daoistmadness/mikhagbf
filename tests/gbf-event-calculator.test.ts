import { describe, expect, test } from 'bun:test';
import { calculateTokensForBoxes, calculateUnFRequirements } from '../app/lib/gbf-event-calculator';

describe('Unite & Fight Event Calculator', () => {
  test('Unite & Fight calculator preserves source token and Nightmare estimates', () => {
    expect(calculateTokensForBoxes(45)).toBe(90_000);
    expect(calculateTokensForBoxes(46)).toBe(96_000);
    const result = calculateUnFRequirements({ targetHonor: 1_000_000_000, targetBoxes: 45, preferredNmTier: 'NM200' });
    expect(result.totalTokensRequired).toBe(90_000);
    expect(result.totalNmFightsRequired).toBe(Math.ceil(1_000_000_000 / 13_400_000));
    expect(result.estimatedMeatRequired).toBe(result.totalNmFightsRequired * 20);
  });

  test('negative honor targets do not produce negative resource requirements', () => {
    const result = calculateUnFRequirements({ targetHonor: -14_000_000, targetBoxes: 45, preferredNmTier: 'NM200' });

    expect(result).toEqual({
      estimatedMeatRequired: 0,
      totalTokensRequired: 90_000,
      totalNmFightsRequired: 0,
      honorFromMeat: 0,
      honorFromNm: 0,
      tokensFromMeat: 0,
      tokensFromNm: 0
    });
  });
});
