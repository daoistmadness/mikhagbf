import { json, type RequestHandler } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { getDb } from '$lib/db';
import { apiError } from '$lib/server/api-response';
import { parseJsonBody } from '$lib/server/http/json';
import { seedRecurringTaskTemplates } from '$lib/server/recurring-tasks';
import { recurringTaskCustomizeSchema } from '$lib/server/validation/recurring-tasks';
import { recurringTaskCustomizations, recurringTaskTemplates } from '../../../../../../schema';

export const PUT: RequestHandler = async ({ platform, params, request, locals }) => {
  const env = platform?.env;
  if (!env?.DB) return apiError(500, 'INTERNAL_ERROR', 'D1 binding "DB" is not configured.');
  const db = getDb(env);
  await seedRecurringTaskTemplates(db);
  const templateId = Number(params.template_id);
  const [template] = await db.select().from(recurringTaskTemplates).where(eq(recurringTaskTemplates.id, templateId)).limit(1);
  if (!template) return apiError(404, 'NOT_FOUND', 'Task template not found.');

  const parsedBody = await parseJsonBody(request, recurringTaskCustomizeSchema);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;
  const userId = locals.user!.id;

  const now = Date.now();
  const [data] = await db.insert(recurringTaskCustomizations).values({
    userId,
    templateId,
    isEnabled: body.is_enabled ?? true,
    customPriority: (body.custom_priority as any) ?? null,
    customNotes: body.custom_notes?.trim() || null,
    createdAt: now,
    updatedAt: now
  }).onConflictDoUpdate({
    target: [recurringTaskCustomizations.userId, recurringTaskCustomizations.templateId],
    set: {
      isEnabled: body.is_enabled ?? true,
      customPriority: (body.custom_priority as any) ?? null,
      customNotes: body.custom_notes?.trim() || null,
      updatedAt: now
    }
  }).returning();

  return json({ data });
};
