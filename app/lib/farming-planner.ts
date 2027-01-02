import { upgradeRecipes, type MaterialDrop, type UpgradeStep } from './material-db';

type WeaponLike = {
  id: number;
  name: string;
  series: string;
  element?: string;
  type?: string;
};

export type WeaponCopyLike = {
  id?: number;
  weaponId?: number;
  weapon_id?: number;
  stars: number;
  quantity?: number;
  transcendenceLevel?: number;
  transcendence_level?: number;
  weapon: WeaponLike;
};

export type RecurringTaskLike = {
  slug?: string;
  isEnabled?: boolean;
  is_enabled?: boolean;
  status?: {
    is_completed?: boolean;
    skipped?: boolean;
  } | null;
};

export type PlannedMaterial = {
  item: string;
  totalRequired: number;
  source: string;
  linkedTaskSlug?: string;
  taskActiveInChores?: boolean;
  taskStatus:
    | 'no_task'
    | 'absent'
    | 'disabled'
    | 'enabled_incomplete'
    | 'enabled_completed'
    | 'enabled_skipped';
  confidence: 'verified' | 'verify';
  notes: string[];
};

export type FarmingPlan = {
  weaponId: number;
  weaponName: string;
  fromStars: number;
  toStars: number;
  fromTrans: number;
  toTrans: number;
  materialsNeeded: PlannedMaterial[];
  matchedRecipes: UpgradeStep[];
  unsupportedSteps: string[];
};

function getTranscendenceLevel(copy: WeaponCopyLike) {
  return copy.transcendenceLevel ?? copy.transcendence_level ?? 0;
}

function taskSlug(task: RecurringTaskLike) {
  return task.slug ?? '';
}

function isTaskEnabled(task: RecurringTaskLike) {
  return task.isEnabled ?? task.is_enabled ?? true;
}

function getTaskStatus(
  slug: string | undefined,
  activeTasks: RecurringTaskLike[],
): PlannedMaterial['taskStatus'] {
  if (!slug) return 'no_task';
  const task = activeTasks.find((entry) => taskSlug(entry) === slug);
  if (!task) return 'absent';
  if (!isTaskEnabled(task)) return 'disabled';
  if (task.status?.skipped) return 'enabled_skipped';
  if (task.status?.is_completed) return 'enabled_completed';
  return 'enabled_incomplete';
}

function recipeMatchesWeapon(recipe: UpgradeStep, weapon: WeaponLike) {
  if (recipe.series !== weapon.series) return false;
  if (recipe.weaponName && recipe.weaponName !== weapon.name) return false;
  return true;
}

function recipeFallsWithinTarget(
  recipe: UpgradeStep,
  currentStars: number,
  targetStars: number,
  currentTrans: number,
  targetTrans: number,
) {
  const starStepApplies =
    recipe.fromStars >= currentStars &&
    recipe.toStars <= targetStars &&
    recipe.fromStars < recipe.toStars;
  const transStepApplies =
    recipe.fromTranscendence === currentTrans &&
    recipe.toTranscendence <= targetTrans &&
    recipe.fromTranscendence < recipe.toTranscendence;
  const sameStarTransStep =
    recipe.fromStars === recipe.toStars && recipe.toStars === targetStars && transStepApplies;
  const starOnlyStep =
    recipe.fromTranscendence === recipe.toTranscendence &&
    recipe.fromTranscendence === currentTrans &&
    starStepApplies;
  return sameStarTransStep || starOnlyStep;
}

function addMaterial(
  materials: Map<string, PlannedMaterial>,
  drop: MaterialDrop,
  activeTasks: RecurringTaskLike[],
) {
  const existing = materials.get(drop.item);
  if (existing) {
    existing.totalRequired += drop.quantity;
    if (drop.note) existing.notes.push(drop.note);
    if (existing.confidence !== 'verify' && drop.confidence === 'verify')
      existing.confidence = 'verify';
    return;
  }

  const taskStatus = getTaskStatus(drop.linkedTaskSlug, activeTasks);
  materials.set(drop.item, {
    item: drop.item,
    totalRequired: drop.quantity,
    source: drop.source,
    linkedTaskSlug: drop.linkedTaskSlug,
    taskActiveInChores: drop.linkedTaskSlug ? taskStatus.startsWith('enabled_') : undefined,
    taskStatus,
    confidence: drop.confidence ?? 'verify',
    notes: drop.note ? [drop.note] : [],
  });
}

function getDuplicateCopyTaskSlug(series: string) {
  if (series === 'Revans') return 'host-revans-raids';
  if (series === 'Omega') return 'clear-magna-ii-pro';
  return undefined;
}

function addDuplicateCopyRequirement(
  materials: Map<string, PlannedMaterial>,
  copy: WeaponCopyLike,
  targetStars: number,
  activeTasks: RecurringTaskLike[],
) {
  const currentStars = copy.stars;
  const targetCopyStars = Math.min(targetStars, 3);
  const copiesNeeded = Math.max(0, targetCopyStars - currentStars);
  if (copiesNeeded === 0) return;

  const duplicateCopiesAlreadyGrouped = Math.max(0, (copy.quantity ?? 1) - 1);
  const remainingCopies = Math.max(0, copiesNeeded - duplicateCopiesAlreadyGrouped);
  if (remainingCopies === 0) return;

  addMaterial(
    materials,
    {
      item: `${copy.weapon.name} duplicate copy`,
      quantity: remainingCopies,
      source: 'Duplicate weapon copies consumed for 0★→3★ uncaps',
      linkedTaskSlug: getDuplicateCopyTaskSlug(copy.weapon.series),
      confidence: 'verified',
    },
    activeTasks,
  );
}

function describeUnsupportedSteps(
  copy: WeaponCopyLike,
  targetStars: number,
  targetTranscendence: number,
  matchedRecipes: UpgradeStep[],
) {
  const unsupported: string[] = [];
  const currentTrans = getTranscendenceLevel(copy);
  const hasStarTarget = targetStars > copy.stars;
  const maxRecipeStars = matchedRecipes.reduce(
    (max, recipe) => Math.max(max, recipe.toStars),
    copy.stars,
  );
  if (hasStarTarget && maxRecipeStars < targetStars) {
    unsupported.push(
      `${copy.weapon.series} ${copy.weapon.name} ${maxRecipeStars}★→${targetStars}★ has no verified recipe in the catalog.`,
    );
  }

  const hasTransTarget = targetTranscendence > currentTrans;
  const maxRecipeTrans = matchedRecipes.reduce(
    (max, recipe) => Math.max(max, recipe.toTranscendence),
    currentTrans,
  );
  if (hasTransTarget && maxRecipeTrans < targetTranscendence) {
    unsupported.push(
      `${copy.weapon.series} ${copy.weapon.name} Transcendence ${maxRecipeTrans}→${targetTranscendence} has no verified recipe in the catalog.`,
    );
  }
  return unsupported;
}

export function calculateFarmingPlan(
  weaponCopy: WeaponCopyLike,
  targetStars: number,
  targetTranscendence: number,
  activeTaskCustomizations: RecurringTaskLike[],
): FarmingPlan {
  const currentStars = weaponCopy.stars;
  const currentTrans = getTranscendenceLevel(weaponCopy);
  const materialsNeeded = new Map<string, PlannedMaterial>();

  const matchedRecipes = upgradeRecipes.filter(
    (recipe) =>
      recipeMatchesWeapon(recipe, weaponCopy.weapon) &&
      recipeFallsWithinTarget(recipe, currentStars, targetStars, currentTrans, targetTranscendence),
  );

  addDuplicateCopyRequirement(materialsNeeded, weaponCopy, targetStars, activeTaskCustomizations);

  for (const step of matchedRecipes) {
    for (const material of step.materials) {
      addMaterial(materialsNeeded, material, activeTaskCustomizations);
    }
  }

  return {
    weaponId: weaponCopy.weapon.id,
    weaponName: weaponCopy.weapon.name,
    fromStars: currentStars,
    toStars: targetStars,
    fromTrans: currentTrans,
    toTrans: targetTranscendence,
    materialsNeeded: Array.from(materialsNeeded.values()),
    matchedRecipes,
    unsupportedSteps: describeUnsupportedSteps(
      weaponCopy,
      targetStars,
      targetTranscendence,
      matchedRecipes,
    ),
  };
}
