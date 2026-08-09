import { json, type RequestHandler } from '@sveltejs/kit';

export const POST: RequestHandler = async () => {
  return json(
    {
      success: false,
      error: 'Server-side Cargo sync is disabled. Use /sync-tool with /api/sync/import/characters instead.'
    },
    { status: 410 }
  );
};
