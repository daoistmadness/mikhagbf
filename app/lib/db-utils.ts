export function isD1(db: unknown): boolean {
  return Boolean(db && typeof (db as { batch?: unknown }).batch === 'function');
}
