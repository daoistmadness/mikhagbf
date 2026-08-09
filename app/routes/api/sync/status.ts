import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/sync/status')({ server: { handlers: { GET: async () => Response.json({ success: false, error: 'The /api/sync/status endpoint is retired. Sync status is no longer tracked server-side.' }, { status: 410 }) } } });
