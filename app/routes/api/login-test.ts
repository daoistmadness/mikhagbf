import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { getDb } from '../../db/client';
import { sessions, users } from '../../db/schema';
import { applySecurityHeaders, serializeCookie } from '../../middleware/context';
import { isLocalTestRequest } from '../../lib/http';
import { getRuntimeEnv } from '../../lib/runtime';

export const Route = createFileRoute('/api/login-test')({
  server: { handlers: { POST: async ({ request }) => {
    const headers = applySecurityHeaders(new Headers({ 'content-type': 'application/json' }));
    const env = getRuntimeEnv();
    if (!isLocalTestRequest(request, env.DEPLOYMENT_STAGE)) return new Response(JSON.stringify({ ok: false, message: 'Not found.' }), { status: 404, headers });
    try {
      const body = await request.json() as { username?: string; password?: string };
      const isDemoFixture = body.username === 'demo-user' && body.password === 'spike123';
      const isAdminFixture = env.DEPLOYMENT_STAGE === 'e2e' && body.username === 'e2e-admin' && body.password === 'e2e-admin-pass';
      if (!isDemoFixture && !isAdminFixture) {
        return new Response(JSON.stringify({ ok: false, message: 'Invalid credentials.' }), { status: 401, headers });
      }
      if (!env.DB) return new Response(JSON.stringify({ ok: false, message: 'D1 binding is unavailable.' }), { status: 500, headers });
      const db = getDb(env.DB);
      const userId = isAdminFixture ? 'e2e-admin-user' : 'user_spike_001';
      const role = isAdminFixture ? 'admin' : 'user';
      const now = Date.now();
      const existing = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).get();
      if (!existing) {
        await db.insert(users).values({ id: userId, role, tokenHash: `spike-token-hash-${userId}`, pinHash: 'spike-pin-hash', pinSet: true, createdAt: now, updatedAt: now });
      } else {
        await db.update(users).set({ role, updatedAt: now }).where(eq(users.id, userId));
      }
      const sessionId = `spike_session_${now}_${crypto.randomUUID()}`;
      await db.insert(sessions).values({ id: sessionId, userId, expiresAt: now + 86_400_000 });
      headers.append('Set-Cookie', serializeCookie('spike_session', sessionId, { httpOnly: true, secure: new URL(request.url).protocol === 'https:', sameSite: 'Strict', path: '/', maxAge: 86400 }));
      return new Response(JSON.stringify({ ok: true, message: 'Authenticated successfully' }), { status: 200, headers });
    } catch (error) {
      return new Response(JSON.stringify({ ok: false, message: error instanceof Error ? error.message : 'Server error' }), { status: 500, headers });
    }
  } } }
});
