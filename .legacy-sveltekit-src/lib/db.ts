import { drizzle } from 'drizzle-orm/d1';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from '../../schema';

export type CloudflareEnv = {
  DB: D1Database;
};

export type AppDb = DrizzleD1Database<typeof schema>;

export function getDb(env: CloudflareEnv): AppDb {
  return drizzle(env.DB, { schema });
}
