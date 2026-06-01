import { json, type RequestHandler } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { parseJsonBody } from '$lib/server/http/json';
import { getPeriodKey, seedRecurringTaskTemplates, upsertRecurringStatus } from '$lib/server/recurring-tasks';
import { recurringTaskSkipSchema } from '$lib/server/validation/recurring-tasks';
import { recurringTaskTemplates } from '../../../../../../schema';

export const POST: RequestHandler = async ({ platform, params, request, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  const db = getDb(env);
  await seedRecurringTaskTemplates(db);
  const templateId = Number(params.template_id);
  const [template] = await db.select().from(recurringTaskTemplates).where(eq(recurringTaskTemplates.id, templateId)).limit(1);
  if (!template) return apiError(404, 'NOT_FOUND', 'Task template not found.');
  const parsedBody = await parseJsonBody(request, recurringTaskSkipSchema, { emptyBody: {} });
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;
  const periodKey = body.period_key ?? getPeriodKey(template.frequency);
  const data = await upsertRecurringStatus(db, locals.user!.id, templateId, periodKey, { skipped: true, skipReason: body.skip_reason?.trim() || null, isCompleted: false, completedAt: null });
  return json({ data });
};
