import { expect, test } from 'bun:test';
import {
  getDailyPeriodKey,
  getMonthlyPeriodKey,
  getWeeklyPeriodKey
} from '../src/lib/server/recurring-tasks';

test('builds a local daily recurring period key', () => {
  expect(getDailyPeriodKey(new Date(2026, 4, 12))).toBe('2026-05-12');
});

test('builds an ISO weekly recurring period key', () => {
  expect(getWeeklyPeriodKey(new Date(2026, 4, 12))).toBe('2026-W20');
});

test('builds a local monthly recurring period key', () => {
  expect(getMonthlyPeriodKey(new Date(2026, 4, 12))).toBe('2026-05');
});
