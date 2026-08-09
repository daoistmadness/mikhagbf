import { createFileRoute } from '@tanstack/react-router';
import { applySecurityHeaders, serializeCookie } from '../../middleware/context';

export const Route = createFileRoute('/api/logout-test')({
  server: { handlers: { POST: async ({ request }) => {
    const headers = applySecurityHeaders(new Headers({ 'content-type': 'application/json' }));
    headers.append('Set-Cookie', serializeCookie('spike_session', '', { httpOnly: true, secure: new URL(request.url).protocol === 'https:', sameSite: 'Strict', path: '/', maxAge: 0 }));
    return new Response(JSON.stringify({ ok: true, message: 'Logged out' }), { status: 200, headers });
  } } }
});
