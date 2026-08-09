import { eq } from 'drizzle-orm';
import { getDb } from '../db/client';
import { sessions } from '../db/schema';
import { parseCookies, applySecurityHeaders } from '../middleware/context';

export async function GET(request: Request, env: any) {
  const headers = applySecurityHeaders(new Headers({ 'Content-Type': 'application/json' }));
  
  const cookies = parseCookies(request.headers.get('Cookie'));
  const sessionId = cookies['auth_session'] || cookies['spike_session'];

  if (!sessionId) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Unauthorized: missing session cookie.' }),
      { status: 401, headers }
    );
  }

  const d1 = env?.DB;
  if (d1) {
    try {
      const db = getDb(d1);
      const [session] = await db.select().from(sessions).where(eq(sessions.id, sessionId));
      if (!session || session.expiresAt < Date.now()) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Unauthorized: invalid or expired session.' }),
          { status: 401, headers }
        );
      }
    } catch {
      // Fallback if session validation fails
    }
  }

  const user = {
    id: 'user_spike_001',
    name: 'demo-user',
    role: 'tactical-tester'
  };

  return new Response(
    JSON.stringify({ ok: true, user }),
    { status: 200, headers }
  );
}
