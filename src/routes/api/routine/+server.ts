import { json, type RequestHandler } from '@sveltejs/kit';

function gone() {
  return json(
    {
      success: false,
      error: 'The legacy /api/routine endpoint has been retired. Use /api/recurring-tasks instead.'
    },
    { status: 410 }
  );
}

export const GET: RequestHandler = async () => gone();
export const PUT: RequestHandler = async () => gone();
