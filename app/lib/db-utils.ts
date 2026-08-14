export function isD1(db: unknown): boolean {
  return Boolean(db && typeof (db as { batch?: unknown }).batch === 'function');
}

/** Keep one bind-variable slot free below D1's 100-parameter statement limit. */
export const D1_IN_QUERY_BATCH_SIZE = 99;

export async function queryInBatches<T, R>(
  values: readonly T[],
  query: (batch: T[]) => Promise<readonly R[]>
): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < values.length; start += D1_IN_QUERY_BATCH_SIZE) {
    results.push(...await query(values.slice(start, start + D1_IN_QUERY_BATCH_SIZE)));
  }
  return results;
}
