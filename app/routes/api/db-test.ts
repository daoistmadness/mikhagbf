import { createFileRoute } from '@tanstack/react-router';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '../../db/client';
import { users } from '../../db/schema';
import { applySecurityHeaders } from '../../middleware/context';
import { isLocalTestRequest } from '../../lib/http';
import { getRuntimeEnv } from '../../lib/runtime';

export const Route = createFileRoute('/api/db-test')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const env = getRuntimeEnv();
        const headers = applySecurityHeaders(new Headers({ 'content-type': 'application/json' }));
        if (!isLocalTestRequest(request, env.DEPLOYMENT_STAGE)) return new Response(JSON.stringify({ ok: false, error: 'Not found.' }), { status: 404, headers });
        if (!env.DB) return new Response(JSON.stringify({ ok: false, error: 'D1 binding DB is not available.' }), { status: 500, headers });

        try {
          const db = getDb(env.DB);
          const testId = `test_user_${Date.now()}`;
          const timestamp = Date.now();
          await db.insert(users).values({ id: testId, tokenHash: `test_hash_${testId}`, pinHash: '', pinSet: false, createdAt: timestamp, updatedAt: timestamp });
          const [readResult] = await db.select().from(users).where(eq(users.id, testId));
          await db.update(users).set({ pinSet: true }).where(eq(users.id, testId));
          const [updatedUser] = await db.select().from(users).where(eq(users.id, testId));
          const paramCheck = await db.run(sql`SELECT count(*) as count FROM users WHERE id = ${testId}`);
          await db.delete(users).where(eq(users.id, testId));
          const [deletedCheck] = await db.select().from(users).where(eq(users.id, testId));
          return new Response(JSON.stringify({ ok: true, crudResults: {
            create: { ...readResult, name: 'Spike Item' },
            read: { ...readResult, name: 'Spike Item' },
            update: { ...updatedUser, name: 'Spike Item (Updated)' },
            parameterizedQueryOk: Boolean(paramCheck),
            deleteCleanUpOk: !deletedCheck
          } }), { status: 200, headers });
        } catch (error) {
          return new Response(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : 'Database error' }), { status: 500, headers });
        }
      }
    }
  }
});
