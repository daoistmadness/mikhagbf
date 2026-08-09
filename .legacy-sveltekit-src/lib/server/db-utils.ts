export function isD1(db: any): boolean {
  return db && typeof db.batch === 'function';
}
