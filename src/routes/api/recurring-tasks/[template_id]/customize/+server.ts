import { json, type RequestHandler } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { getDb } from '$lib/db';
import { seedRecurringTaskTemplates } from '$lib/server/recurring-tasks';
import { recurringTaskCustomizations, recurringTaskPriorities, recurringTaskTemplates } from '../../../../../../schema';

export const PUT: RequestHandler = async ({ platform, params, request }) => {
  const env = platform?.env;
  if (!env?.DB) return json({ error: 'D1 binding "DB" is not configured.' }, { status: 500 });
  const db = getDb(env);
  await seedRecurringTaskTemplates(db);
  const templateId = Number(params.template_id);
  const [template] = await db.select().from(recurringTaskTemplates).where(eq(recurringTaskTemplates.id, templateId)).limit(1);
  if (!template) return json({ error: 'Task template not found.' }, { status: 404 });

  const body = await request.json() as { is_enabled?: boolean; custom_priority?: string | null; custom_notes?: string | null };
  if (body.custom_priority && !recurringTaskPriorities.includes(body.custom_priority as never)) {
    return json({ error: 'Invalid custom priority.' }, { status: 400 });
  }

  const now = Date.now();
  const [data] = await db.insert(recurringTaskCustomizations).values({
    templateId,
    isEnabled: body.is_enabled ?? true,
    customPriority: (body.custom_priority as any) ?? null,
    customNotes: body.custom_notes?.trim() || null,
    createdAt: now,
    updatedAt: now
  }).onConflictDoUpdate({
    target: recurringTaskCustomizations.templateId,
    set: {
      isEnabled: body.is_enabled ?? true,
      customPriority: (body.custom_priority as any) ?? null,
      customNotes: body.custom_notes?.trim() || null,
      updatedAt: now
    }
  }).returning();

  return json({ data });
};
