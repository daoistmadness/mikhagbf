import { getDb } from '../db/client';
import { sessions } from '../db/schema';
import { serializeCookie, applySecurityHeaders } from '../middleware/context';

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

    const d1 = env?.DB;
    const sessionId = `spike_session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const expiresAt = Date.now() + 86400 * 1000;

    if (d1) {
      const db = getDb(d1);
      await db.insert(sessions).values({
        id: sessionId,
        userId: 'user_spike_001',
        expiresAt
      });
    }

    const cookieStr = serializeCookie('spike_session', sessionId, {
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      path: '/',
      maxAge: 86400
    });

    headers.append('Set-Cookie', cookieStr);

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
