import { json, type RequestHandler } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { getDb } from '$lib/db';
import { getPeriodKey, seedRecurringTaskTemplates, upsertRecurringStatus } from '$lib/server/recurring-tasks';
import { recurringTaskTemplates } from '../../../../../../schema';

export const POST: RequestHandler = async ({ platform, params, request }) => {
  const env = platform?.env;
  if (!env?.DB) return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  const db = getDb(env);
  await seedRecurringTaskTemplates(db);
  const templateId = Number(params.template_id);
  const [template] = await db.select().from(recurringTaskTemplates).where(eq(recurringTaskTemplates.id, templateId)).limit(1);
  if (!template) return json({ error: 'Task template not found.' }, { status: 404 });
  const body = await request.json().catch(() => ({})) as { period_key?: string; skip_reason?: string };
  const periodKey = body.period_key ?? getPeriodKey(template.frequency);
  const data = await upsertRecurringStatus(db, templateId, periodKey, { skipped: true, skipReason: body.skip_reason?.trim() || null, isCompleted: false, completedAt: null });
  return json({ data });
};
