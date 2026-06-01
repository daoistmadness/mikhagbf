import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { getRecurringTasks, type RecurringFrequency } from '$lib/server/recurring-tasks';

export const GET: RequestHandler = async ({ platform, url, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');

  const frequency = url.searchParams.get('frequency') ?? 'all';
  if (!['daily', 'weekly', 'monthly', 'all'].includes(frequency)) {
    return apiError(400, 'VALIDATION_ERROR', 'Invalid frequency.');
  }

  const data = await getRecurringTasks(getDb(env), {
    userId: locals.user!.id,
    frequency: frequency as RecurringFrequency | 'all',
    periodKey: url.searchParams.get('period_key') ?? undefined,
    includeDisabled: ['1', 'true', 'yes'].includes(url.searchParams.get('include_disabled') ?? '')
  });

  return json({ data });
};
