import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { getRecurringTasks, type RecurringFrequency } from '$lib/server/recurring-tasks';

export const GET: RequestHandler = async ({ platform, url }) => {
  const env = platform?.env;
  if (!env?.DB) return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });

  const frequency = url.searchParams.get('frequency') ?? 'all';
  if (!['daily', 'weekly', 'monthly', 'all'].includes(frequency)) {
    return json({ error: 'Invalid frequency.' }, { status: 400 });
  }

  const data = await getRecurringTasks(getDb(env), {
    frequency: frequency as RecurringFrequency | 'all',
    periodKey: url.searchParams.get('period_key') ?? undefined,
    includeDisabled: ['1', 'true', 'yes'].includes(url.searchParams.get('include_disabled') ?? '')
  });

  return json({ data });
};
