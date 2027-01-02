export const E2E_MIN_REGISTRY_ROWS = 121;

export function hasCompleteE2ERegistryFixture(rowCounts: readonly number[]) {
  return rowCounts.length > 0 && rowCounts.every((count) => count >= E2E_MIN_REGISTRY_ROWS);
}
