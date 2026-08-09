import { serializeCookie, applySecurityHeaders } from '../middleware/context';

export async function POST() {
  const headers = applySecurityHeaders(new Headers({ 'Content-Type': 'application/json' }));
  
  const cookieStr = serializeCookie('spike_session', '', {
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
    path: '/',
    maxAge: 0
  });

  headers.append('Set-Cookie', cookieStr);

  return new Response(
    JSON.stringify({ ok: true, message: 'Logged out' }),
    { status: 200, headers }
  );
}
