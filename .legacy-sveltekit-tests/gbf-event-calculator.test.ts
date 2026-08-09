import { describe, it, expect } from 'bun:test';
import {
  calculateTokensForBoxes,
  calculateUnFRequirements,
  getJstResetMs,
  formatTimeRemaining
} from '../src/lib/gbf-event-calculator';

describe('GBF Event Calculator', () => {
  it('calculates tokens required for target boxes accurately', () => {
    expect(calculateTokensForBoxes(1)).toBe(2_000);
    expect(calculateTokensForBoxes(45)).toBe(90_000);
    expect(calculateTokensForBoxes(46)).toBe(96_000);
  });

  it('calculates Unite & Fight meat and fight requirements', () => {
    const res = calculateUnFRequirements({
      targetHonor: 1_000_000_000, // 1 Billion
      targetBoxes: 45,
      preferredNmTier: 'NM200'
    });

    expect(res.totalNmFightsRequired).toBeGreaterThan(0);
    expect(res.estimatedMeatRequired).toBeGreaterThan(0);
    expect(res.totalTokensRequired).toBe(90_000);
  });

  it('calculates JST reset time remaining', () => {
    const { dailyMs, weeklyMs } = getJstResetMs();
    expect(dailyMs).toBeGreaterThan(0);
    expect(weeklyMs).toBeGreaterThan(0);
  });

  it('formats time remaining cleanly', () => {
    expect(formatTimeRemaining(3600 * 1000 + 120 * 1000)).toBe('01h 02m');
    expect(formatTimeRemaining(0)).toBe('00h 00m');
  });
});
