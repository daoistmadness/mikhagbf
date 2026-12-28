import type { AppDb } from './auth';

export class AtomicBatchUnsupportedError extends Error {
  constructor() {
    super('Atomic batch execution requires a D1 batch or SQLite transaction-capable adapter.');
    this.name = 'AtomicBatchUnsupportedError';
  }
}

type D1BatchCapable = {
  batch?: (statements: unknown[]) => Promise<unknown[]>;
};

type CompilableStatement = {
  toSQL?: () => { sql: string; params?: unknown[] };
};

type BunSqliteCapable = {
  transaction?: <T>(fn: () => T) => () => T;
  prepare?: (sql: string) => {
    all: (...params: unknown[]) => unknown[];
    run: (...params: unknown[]) => unknown;
  };
};

/**
 * Execute a set of mutation statements atomically.
 *
 * - D1 (production): delegates to D1's atomic `db.batch()`.
 * - Bun SQLite (tests): runs the statements inside a synchronous SQLite
 *   transaction using the Drizzle Bun client.
 * - Any other adapter: throws before executing any statement, so callers
 *   cannot silently fall back to partial sequential writes.
 */
export async function executeAtomicBatch<T = unknown>(
  db: AppDb,
  statements: readonly unknown[]
): Promise<T[]> {
  const batch = (db as unknown as D1BatchCapable).batch;
  if (typeof batch === 'function') {
    const results = await batch.call(db, [...statements]);
    return (results ?? []) as T[];
  }

  const client = (db as unknown as { $client?: BunSqliteCapable }).$client;
  if (client && typeof client.transaction === 'function' && typeof client.prepare === 'function') {
    const compiled = statements.map((statement, index) => {
      const compile = (statement as CompilableStatement).toSQL;
      if (typeof compile !== 'function') {
        throw new AtomicBatchUnsupportedError();
      }
      const query = compile.call(statement);
      if (typeof query?.sql !== 'string') throw new AtomicBatchUnsupportedError();
      return { index, sql: query.sql, params: query.params ?? [] };
    });
    const run = client.transaction(() => {
      return compiled.map(({ sql, params }) => {
        const prepared = client.prepare!(sql);
        const returnsRows = /^\s*(select|pragma|with)\b/i.test(sql) || /\breturning\b/i.test(sql);
        return returnsRows ? prepared.all(...params) : prepared.run(...params);
      });
    });
    return run() as T[];
  }

  throw new AtomicBatchUnsupportedError();
}
