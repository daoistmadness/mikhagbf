export interface UnFRequirementsInput {
  targetHonor: number; // e.g. 1_000_000_000 (1B)
  targetBoxes: number; // e.g. 45
  preferredNmTier?: 'NM90' | 'NM95' | 'NM150' | 'NM200';
}

export interface UnFRequirementsOutput {
  estimatedMeatRequired: number;
  totalTokensRequired: number;
  totalNmFightsRequired: number;
  honorFromMeat: number;
  honorFromNm: number;
  tokensFromMeat: number;
  tokensFromNm: number;
}

// Reference values for Unite and Fight (Guild War)
// EX+ gives ~88,000 honor, 56 tokens, 3 meat cost per host, yields ~1.65 meat net per fight
const EX_PLUS_HONOR = 88_000;
const EX_PLUS_TOKENS = 56;
const EX_PLUS_MEAT_YIELD = 1.65;

const NM_SPECS = {
  NM90: { honor: 260_000, tokens: 83, meatCost: 5 },
  NM95: { honor: 910_000, tokens: 142, meatCost: 10 },
  NM150: { honor: 4_100_000, tokens: 410, meatCost: 20 },
  NM200: { honor: 13_400_000, tokens: 1030, meatCost: 20 }
};

// Tokens required per box:
// Box 1-4: 2,000 tokens each (8,000 total)
// Box 5-45: 2,000 tokens each (82,000 total) -> Total for 45 boxes = 90,000 tokens
// Box 46+: 6,000 tokens each
export function calculateTokensForBoxes(targetBoxes: number): number {
  if (targetBoxes <= 0) return 0;
  if (targetBoxes <= 45) {
    return targetBoxes * 2_000;
  }
  return 45 * 2_000 + (targetBoxes - 45) * 6_000;
}

export function calculateUnFRequirements(input: UnFRequirementsInput): UnFRequirementsOutput {
  const nmTier = input.preferredNmTier || 'NM200';
  const nm = NM_SPECS[nmTier];

  const totalTokensRequired = calculateTokensForBoxes(input.targetBoxes);

  // Estimate NM fights required to reach target honor
  const fightsForHonor = Math.ceil(input.targetHonor / nm.honor);
  const meatRequiredForHonor = fightsForHonor * nm.meatCost;

  // Calculate tokens generated from those NM fights and required EX+ meat farming
  const nmTokens = fightsForHonor * nm.tokens;
  const exPlusFightsForMeat = Math.ceil(meatRequiredForHonor / EX_PLUS_MEAT_YIELD);
  const meatTokens = exPlusFightsForMeat * EX_PLUS_TOKENS;

  return {
    estimatedMeatRequired: meatRequiredForHonor,
    totalTokensRequired,
    totalNmFightsRequired: fightsForHonor,
    honorFromMeat: exPlusFightsForMeat * EX_PLUS_HONOR,
    honorFromNm: fightsForHonor * nm.honor,
    tokensFromMeat: meatTokens,
    tokensFromNm: nmTokens
  };
}

/**
 * Returns milliseconds remaining until the next 05:00 JST (20:00 UTC previous day) reset.
 */
export function getJstResetMs(nowDate = new Date()): { dailyMs: number; weeklyMs: number } {
  const now = nowDate.getTime();

  // Next daily reset at 05:00 JST (20:00 UTC)
  const nextDaily = new Date(nowDate);
  nextDaily.setUTCHours(20, 0, 0, 0);
  if (nextDaily.getTime() <= now) {
    nextDaily.setUTCDate(nextDaily.getUTCDate() + 1);
  }

  // Next weekly reset at Monday 05:00 JST (Sunday 20:00 UTC)
  const nextWeekly = new Date(nowDate);
  nextWeekly.setUTCHours(20, 0, 0, 0);
  const day = nextWeekly.getUTCDay(); // 0 is Sunday
  const daysUntilSunday = (7 - day) % 7;
  nextWeekly.setUTCDate(nextWeekly.getUTCDate() + (daysUntilSunday === 0 && nextWeekly.getTime() <= now ? 7 : daysUntilSunday));

  return {
    dailyMs: nextDaily.getTime() - now,
    weeklyMs: nextWeekly.getTime() - now
  };
}

export function formatTimeRemaining(ms: number): string {
  if (ms <= 0) return '00h 00m';
  const totalSec = Math.floor(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}
