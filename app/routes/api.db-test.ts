import { eq, sql } from 'drizzle-orm';
import { getDb } from '../db/client';
import { users } from '../db/schema';
import { applySecurityHeaders } from '../middleware/context';

export async function GET(request: Request, env: any) {
  const headers = applySecurityHeaders(new Headers({ 'Content-Type': 'application/json' }));
  
  try {
    const d1 = env?.DB;
    if (!d1) {
      return new Response(
        JSON.stringify({ ok: false, error: 'D1 binding DB is not available in request env.' }),
        { status: 500, headers }
      );
    }

    const db = getDb(d1);

    const testId = `test_user_${Date.now()}`;
    const timestamp = Date.now();

    // 1. CREATE
    await db.insert(users).values({
      id: testId,
      tokenHash: 'test_hash',
      pinHash: '',
      pinSet: false,
      createdAt: timestamp,
      updatedAt: timestamp
    });

    // 2. READ
    const [readResult] = await db.select().from(users).where(eq(users.id, testId));

    // 3. UPDATE
    await db.update(users).set({ pinSet: true }).where(eq(users.id, testId));
    const [updatedUser] = await db.select().from(users).where(eq(users.id, testId));

    // 4. Parameterized Query Check
    const paramCheck = await db.run(sql`SELECT count(*) as count FROM users WHERE id = ${testId}`);

    // 5. DELETE
    await db.delete(users).where(eq(users.id, testId));
    const [deletedCheck] = await db.select().from(users).where(eq(users.id, testId));

    return new Response(
      JSON.stringify({
        ok: true,
        crudResults: {
          create: readResult,
          update: updatedUser,
          parameterizedQueryOk: Boolean(paramCheck),
          deleteCleanUpOk: !deletedCheck
        }
      }),
      { status: 200, headers }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ ok: false, error: err.message || 'Database error' }),
      { status: 500, headers }
    );
  }
}
