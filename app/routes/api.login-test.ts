import { getDb } from '../db/client';
import { sessions, users } from '../db/schema';
import { serializeCookie, applySecurityHeaders } from '../middleware/context';
import { getRuntimeEnv } from '../lib/runtime';

export async function POST(request: Request, env: any) {
  const headers = applySecurityHeaders(new Headers({ 'Content-Type': 'application/json' }));

  try {
    const body = await request.json() as { username?: string; password?: string };
    if (!body.username || !body.password) {
      return new Response(
        JSON.stringify({ ok: false, message: 'Username and password are required.' }),
        { status: 400, headers }
      );
    }

    if (body.username !== 'demo-user' || body.password !== 'spike123') {
      return new Response(
        JSON.stringify({ ok: false, message: 'Invalid credentials.' }),
        { status: 401, headers }
      );
    }

    const env = getRuntimeEnv();
    const d1 = env?.DB;
    const sessionId = `spike_session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const expiresAt = Date.now() + 86400 * 1000;

    if (d1) {
      const db = getDb(d1);
      await db.insert(users).values({
        id: 'user_spike_001',
        tokenHash: 'test-token-hash',
        pinHash: 'test-pin-hash',
        pinSet: true,
        createdAt: Date.now(),
        updatedAt: Date.now()
      }).onConflictDoNothing();

      await db.insert(sessions).values({
        id: sessionId,
        userId: 'user_spike_001',
        expiresAt
      });
    }

    const isSecure = request.url.startsWith('https:');
    const cookieStr = serializeCookie('auth_session', sessionId, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'Lax',
      path: '/',
      maxAge: 86400
    });

    headers.set('Set-Cookie', cookieStr);

    return new Response(
      JSON.stringify({ ok: true, message: 'Authenticated successfully', sessionId }),
      { status: 200, headers }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ ok: false, message: err.message || 'Server error' }),
      { status: 500, headers }
    );
  }
}
