import { createFileRoute } from '@tanstack/react-router';
import { applySecurityHeaders, serializeCookie } from '../../middleware/context';
import { isLocalTestRequest } from '../../lib/http';

import { getRuntimeEnv } from '../../lib/runtime';

export const Route = createFileRoute('/api/logout-test')({
  server: { handlers: { POST: async ({ request }) => {
    const headers = applySecurityHeaders(new Headers({ 'content-type': 'application/json' }));
    if (!isLocalTestRequest(request, getRuntimeEnv().DEPLOYMENT_STAGE)) return new Response(JSON.stringify({ ok: false, message: 'Not found.' }), { status: 404, headers });
    headers.append('Set-Cookie', serializeCookie('spike_session', '', { httpOnly: true, secure: new URL(request.url).protocol === 'https:', sameSite: 'Strict', path: '/', maxAge: 0 }));
    return new Response(JSON.stringify({ ok: true, message: 'Logged out' }), { status: 200, headers });
  } } }
});
