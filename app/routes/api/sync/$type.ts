import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/sync/$type')({ server: { handlers: { POST: async () => Response.json({ success: false, error: 'Server-side Cargo sync is disabled. Use /sync-tool with /api/sync/import/{type} instead.' }, { status: 410 }) } } });
