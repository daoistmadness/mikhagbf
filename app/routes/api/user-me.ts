import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { getDb } from '../../db/client';
import { sessions, users } from '../../db/schema';
import { applySecurityHeaders, parseCookies } from '../../middleware/context';
import { isLoopbackRequest } from '../../lib/http';
import { getRuntimeEnv } from '../../lib/runtime';

export const Route = createFileRoute('/api/user-me')({
  server: { handlers: { GET: async ({ request }) => {
    const headers = applySecurityHeaders(new Headers({ 'content-type': 'application/json' }));
    if (!isLoopbackRequest(request)) return new Response(JSON.stringify({ ok: false, error: 'Not found.' }), { status: 404, headers });
    const sessionId = parseCookies(request.headers.get('Cookie')).spike_session;
    const env = getRuntimeEnv();
    if (!sessionId || !env.DB) return new Response(JSON.stringify({ ok: false, error: 'Unauthorized: missing session cookie.' }), { status: 401, headers });
    const [session] = await getDb(env.DB).select({ sessionId: sessions.id, userId: sessions.userId, expiresAt: sessions.expiresAt, role: users.role }).from(sessions).innerJoin(users, eq(sessions.userId, users.id)).where(eq(sessions.id, sessionId));
    if (!session || session.expiresAt < Date.now()) return new Response(JSON.stringify({ ok: false, error: 'Unauthorized: invalid or expired session.' }), { status: 401, headers });
    return new Response(JSON.stringify({ ok: true, user: { id: session.userId, name: 'demo-user', role: session.role } }), { status: 200, headers });
  } } }
});
