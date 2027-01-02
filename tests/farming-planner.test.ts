import { describe, expect, test } from 'bun:test';
import { calculateFarmingPlan } from '../app/lib/farming-planner';
import { upgradeRecipes } from '../app/lib/material-db';

describe('material upgrade recipe catalog', () => {
  test('uses verified Sette di Spade 4-star materials', () => {
    const setteRecipe = upgradeRecipes.find((recipe) => recipe.weaponName === 'Sette di Spade');

    expect(setteRecipe).toBeDefined();
    expect(setteRecipe?.materials).toEqual([
      {
        item: 'Sword Stone',
        quantity: 200,
        source: 'Sword weapon reduction / Sette Valor Badge pack',
        confidence: 'verified',
      },
      {
        item: 'Ventus Luster',
        quantity: 10,
        source: 'Seofon Impossible / Sette Valor Badge pack',
        linkedTaskSlug: 'host-revans-raids',
        confidence: 'verified',
      },
      {
        item: 'Wind Quartz',
        quantity: 200,
        source: 'Wind summon or weapon reduction / Sette Valor Badge pack',
        confidence: 'verified',
      },
      {
        item: "Remnants of the Star-Sea's Edge",
        quantity: 50,
        source: 'Seofon Impossible / Sette Valor Badge pack',
        linkedTaskSlug: 'host-revans-raids',
        confidence: 'verified',
      },
      { item: 'Rupies', quantity: 10000, source: 'General rupie farming', confidence: 'verified' },
    ]);
  });
});

describe('calculateFarmingPlan', () => {
  const activeTasks = [
    {
      slug: 'host-revans-raids',
      is_enabled: true,
      status: { is_completed: false, skipped: false },
    },
    {
      slug: 'host-proto-bahamut-impossible',
      is_enabled: true,
      status: { is_completed: true, skipped: false },
    },
    {
      slug: 'host-ultimate-bahamut-impossible',
      is_enabled: false,
      status: { is_completed: false, skipped: false },
    },
  ];

  test('calculates Sette di Spade duplicate copies and 4-star material delta', () => {
    const plan = calculateFarmingPlan(
      {
        id: 4,
        stars: 0,
        quantity: 1,
        transcendenceLevel: 0,
        weapon: {
          id: 176,
          name: 'Sette di Spade',
          series: 'Revans',
          element: 'Wind',
          type: 'Sword',
        },
      },
      4,
      0,
      activeTasks,
    );

    expect(plan).toMatchObject({
      weaponId: 176,
      weaponName: 'Sette di Spade',
      fromStars: 0,
      toStars: 4,
      fromTrans: 0,
      toTrans: 0,
      unsupportedSteps: [],
    });
    expect(plan.materialsNeeded.map((material) => [material.item, material.totalRequired])).toEqual(
      [
        ['Sette di Spade duplicate copy', 3],
        ['Sword Stone', 200],
        ['Ventus Luster', 10],
        ['Wind Quartz', 200],
        ["Remnants of the Star-Sea's Edge", 50],
        ['Rupies', 10000],
      ],
    );
    expect(
      plan.materialsNeeded.find((material) => material.item === 'Ventus Luster'),
    ).toMatchObject({
      linkedTaskSlug: 'host-revans-raids',
      taskActiveInChores: true,
      taskStatus: 'enabled_incomplete',
    });
  });

  test('applies grouped duplicate copies before reporting copy deficits', () => {
    const plan = calculateFarmingPlan(
      {
        stars: 0,
        quantity: 4,
        transcendence_level: 0,
        weapon: {
          id: 176,
          name: 'Sette di Spade',
          series: 'Revans',
        },
      },
      4,
      0,
      activeTasks,
    );

    expect(
      plan.materialsNeeded.some((material) => material.item === 'Sette di Spade duplicate copy'),
    ).toBe(false);
    expect(
      plan.materialsNeeded.find((material) => material.item === 'Ventus Luster')?.totalRequired,
    ).toBe(10);
  });

  test('marks linked tasks as disabled or absent', () => {
    const plan = calculateFarmingPlan(
      {
        stars: 4,
        quantity: 1,
        transcendenceLevel: 0,
        weapon: {
          id: 500,
          name: 'Staff of Repudiation',
          series: 'Dark Opus',
        },
      },
      5,
      0,
      activeTasks,
    );

    expect(plan.materialsNeeded.find((material) => material.item === 'Gold Brick')).toMatchObject({
      taskStatus: 'enabled_completed',
      taskActiveInChores: true,
    });
    expect(plan.materialsNeeded.find((material) => material.item === 'Ultima Unit')).toMatchObject({
      taskStatus: 'disabled',
      taskActiveInChores: false,
    });
    expect(
      plan.materialsNeeded.find((material) => material.item === 'Tears of the Apocalypse'),
    ).toMatchObject({
      taskStatus: 'absent',
      taskActiveInChores: false,
    });
  });

  test('returns unsupported steps instead of inventing missing transcendence recipes', () => {
    const plan = calculateFarmingPlan(
      {
        stars: 5,
        quantity: 1,
        transcendenceLevel: 0,
        weapon: {
          id: 500,
          name: 'Staff of Repudiation',
          series: 'Dark Opus',
        },
      },
      5,
      5,
      activeTasks,
    );

    expect(plan.materialsNeeded).toEqual([]);
    expect(plan.unsupportedSteps).toEqual([
      'Dark Opus Staff of Repudiation Transcendence 0→5 has no verified recipe in the catalog.',
    ]);
  });
});
