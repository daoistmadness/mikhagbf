import { Database } from 'bun:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import * as schema from '../../app/db/schema';

export function createTestDb(logger?: { logQuery: (query: string, params: unknown[]) => void }) {
  const sqlite = new Database(':memory:');
  sqlite.run('PRAGMA foreign_keys = ON');
  const migrationsDir = join(import.meta.dir, '../../migrations');
  for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
    for (const statement of readFileSync(join(migrationsDir, file), 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) sqlite.run(statement);
    }
  }
  return drizzle(sqlite, { schema, logger });
}

export function createCountingTestDb() {
  let queryCount = 0;
  const db = createTestDb({ logQuery: () => { queryCount += 1; } });
  return {
    db,
    getQueryCount: () => queryCount,
    resetQueryCount: () => { queryCount = 0; }
  };
}

export function createD1BatchTestDb() {
  const db = createTestDb();
  const state = { batchCount: 0, batchSizes: [] as number[], failAfterWrites: false };
  (db as any).batch = (statements: any[]) => db.transaction(() => {
    state.batchCount += 1;
    state.batchSizes.push(statements.length);
    const results = statements.map((statement: any) => statement.run());
    if (state.failAfterWrites) throw new Error('synthetic D1 batch failure');
    return results;
  });
  return { db, state };
}

export async function seedUser(db: ReturnType<typeof createTestDb>, id: string) {
  await db.insert(schema.users).values({
    id,
    tokenHash: `hash-${id}`,
    pinHash: `pin-${id}`,
    pinSet: true,
    createdAt: Date.now(),
    updatedAt: Date.now()
  });
}
