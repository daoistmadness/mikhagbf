import { describe, expect, test } from 'bun:test';
import { simulateInvestment } from '../app/lib/investment-simulator';
import { sieteRaidProfile } from '../app/lib/raid-db';

const fireTeam = { element: 'Fire' };

function sampleFireGrid() {
  return {
    element: 'Fire',
    weapons: {
      mainhand: [
        {
          slot_index: 0,
          weapon_copy_id: 1,
          weapon: { id: 1, name: 'Fire Sword', element: 'Fire', series: 'Other' },
        },
      ],
      basic: [
        {
          slot_index: 0,
          weapon_copy_id: null,
          stars: 4,
          transcendence_level: 0,
          key_skill_2: null,
          key_skill_3: 'Stamina',
          weapon: { id: 2, name: 'Scythe of Repudiation', element: 'Fire', series: 'Dark Opus' },
        },
        {
          slot_index: 1,
          weapon_copy_id: null,
          stars: 3,
          weapon: { id: 3, name: 'Colossus Cane Omega', element: 'Fire', series: 'Omega' },
        },
      ],
      extra: [],
    },
    summons: {
      main: [
        {
          slot_index: 0,
          summon_copy_id: null,
          stars: 0,
          summon: { id: 10, name: 'Agni', element: 'Fire', series: 'Primal' },
        },
      ],
    },
  };
}

describe('Damascus & Gold Brick Investment Simulator', () => {
  test('applies virtual upgrades without mutating the saved grid', () => {
    const grid = sampleFireGrid();
    const before = structuredClone(grid);

    simulateInvestment(
      fireTeam,
      grid,
      [{ slotType: 'basic', slot_index: 0, targetStars: 5 }],
      sieteRaidProfile,
    );

    expect(grid).toEqual(before);
  });

  test('calculates correct Gold Brick costs for Dark Opus 5-star and transcendence uncap stages', () => {
    const grid = sampleFireGrid();

    const impact1 = simulateInvestment(
      fireTeam,
      grid,
      [
        {
          slotType: 'basic',
          slot_index: 0,
          targetStars: 5,
        },
      ],
      sieteRaidProfile,
    );

    expect(impact1.goldBricksCost).toBe(1);
    expect(impact1.damascusBarsCost).toBe(0);
    expect(impact1.sunlightStonesCost).toBe(0);

    const impact2 = simulateInvestment(
      fireTeam,
      grid,
      [
        {
          slotType: 'basic',
          slot_index: 0,
          targetStars: 5,
          targetTransLevel: 1,
        },
      ],
      sieteRaidProfile,
    );

    expect(impact2.goldBricksCost).toBe(2);
  });

  test('calculates correct Damascus Bar costs for premium Grand and other brickable weapons', () => {
    const grid = sampleFireGrid();

    const impact = simulateInvestment(
      fireTeam,
      grid,
      [
        {
          slotType: 'basic',
          slot_index: 0,
          replaceWith: {
            id: 99,
            name: 'Crimson Finger',
            element: 'Fire',
            series: 'Primal',
          },
          targetStars: 4,
        },
      ],
      sieteRaidProfile,
    );

    expect(impact.damascusBarsCost).toBe(4);
    expect(impact.goldBricksCost).toBe(0);
  });

  test('calculates correct Sunlight Stone costs for premium summons and skips Omega series summons', () => {
    const grid = sampleFireGrid();

    const impactPrimal = simulateInvestment(
      fireTeam,
      grid,
      [
        {
          slotType: 'main',
          slot_index: 0,
          targetStars: 3,
        },
      ],
      sieteRaidProfile,
    );

    expect(impactPrimal.sunlightStonesCost).toBe(3);

    const impactOmega = simulateInvestment(
      fireTeam,
      grid,
      [
        {
          slotType: 'main',
          slot_index: 0,
          replaceWith: {
            id: 100,
            name: 'Tiamat Omega',
            element: 'Wind',
            series: 'Omega',
          },
          targetStars: 3,
        },
      ],
      sieteRaidProfile,
    );

    expect(impactOmega.sunlightStonesCost).toBe(0);
  });

  test('proves that key swapping, copy binding, and uncap upgrades resolve grid diagnostics', () => {
    const grid = sampleFireGrid();

    const before = simulateInvestment(fireTeam, grid, [], sieteRaidProfile);
    expect(before.beforeDiagnostics.isValid).toBe(false);
    expect(before.beforeDiagnostics.conditionals.map((d) => d.type)).toEqual(
      expect.arrayContaining(['UNBOUND_COPY', 'MISSING_OPUS_KEY']),
    );

    const impact = simulateInvestment(
      fireTeam,
      grid,
      [
        {
          slotType: 'basic',
          slot_index: 0,
          bindCopy: true,
          key_skill_2: 'Skill Cap',
        },
        {
          slotType: 'basic',
          slot_index: 1,
          bindCopy: true,
        },
        {
          slotType: 'main',
          slot_index: 0,
          replaceWith: {
            id: 200,
            name: 'Colossus Omega',
            element: 'Fire',
            series: 'Omega',
          },
          bindCopy: true,
        },
      ],
      sieteRaidProfile,
    );

    expect(impact.afterDiagnostics.isValid).toBe(true);
    expect(impact.afterDiagnostics.diagnostics).toHaveLength(0);
    expect(impact.readinessShift).toBe('UNRESTRICTED');
  });
});
