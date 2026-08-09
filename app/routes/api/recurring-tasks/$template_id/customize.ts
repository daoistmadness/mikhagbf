import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { apiError, apiOk } from '../../../../lib/api-response';
import { authenticateRequest } from '../../../../lib/route-auth';
import { recurringTaskCustomizations, recurringTaskTemplates } from '../../../../db/schema';

const bodySchema = z.object({ is_enabled: z.boolean().optional(), custom_priority: z.enum(['high', 'medium', 'low', 'optional']).nullable().optional(), custom_notes: z.string().nullable().optional() });

export const Route = createFileRoute('/api/recurring-tasks/$template_id/customize')({
  server: { handlers: { PUT: async ({ request, params }) => {
    const auth = await authenticateRequest(request); if (auth instanceof Response) return auth;
    const templateId = Number(params.template_id);
    const template = (await auth.db.select().from(recurringTaskTemplates).where(eq(recurringTaskTemplates.id, templateId)).limit(1))[0];
    if (!template) return apiError(404, 'NOT_FOUND', 'Task template not found.');
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
    const now = Date.now();
    const [data] = await auth.db.insert(recurringTaskCustomizations).values({ userId: auth.user.id, templateId, isEnabled: parsed.data.is_enabled ?? true, customPriority: parsed.data.custom_priority ?? null, customNotes: parsed.data.custom_notes?.trim() || null, createdAt: now, updatedAt: now }).onConflictDoUpdate({ target: [recurringTaskCustomizations.userId, recurringTaskCustomizations.templateId], set: { isEnabled: parsed.data.is_enabled ?? true, customPriority: parsed.data.custom_priority ?? null, customNotes: parsed.data.custom_notes?.trim() || null, updatedAt: now } }).returning();
    return apiOk({ data });
  } } }
});
