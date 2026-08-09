import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest } from '../../lib/route-auth';
import { listProgression } from '../../lib/services/progression';
export const Route = createFileRoute('/api/evokers')({ server: { handlers: { GET: async ({ request }) => { const auth = await authenticateRequest(request); if (auth instanceof Response) return auth; try { return apiOk(await listProgression(auth.db, auth.user.id, 'evokers')); } catch (error) { console.error('[evokers] request failed', error); return apiError(500, 'INTERNAL_ERROR', 'Evokers request failed.'); } } } } });
