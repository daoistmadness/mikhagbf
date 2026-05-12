import { json, type RequestHandler } from '@sveltejs/kit';

export const GET: RequestHandler = async () => {
  return json(
    {
      success: false,
      error: 'The /api/sync/status endpoint is retired. Sync status is no longer tracked server-side.'
    },
    { status: 410 }
  );
};
