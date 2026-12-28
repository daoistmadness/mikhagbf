import { drizzle } from 'drizzle-orm/d1';

export function getDb(d1Binding: D1Database) {
  return drizzle(d1Binding);
}
