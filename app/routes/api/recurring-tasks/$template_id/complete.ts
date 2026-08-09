import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { apiError, apiOk } from '../../../../lib/api-response';
import { authenticateRequest } from '../../../../lib/route-auth';
import { getPeriodKey, upsertRecurringStatus } from '../../../../lib/services/recurring-tasks';
import { recurringTaskTemplates } from '../../../../db/schema';

const bodySchema = z.object({ period_key: z.string().optional() });

export const Route = createFileRoute('/api/recurring-tasks/$template_id/complete')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;
        const templateId = Number(params.template_id);
        if (!Number.isInteger(templateId) || templateId <= 0) return apiError(400, 'VALIDATION_ERROR', 'Invalid task template id.');
        const template = (await auth.db.select().from(recurringTaskTemplates).where(eq(recurringTaskTemplates.id, templateId)).limit(1))[0];
        if (!template) return apiError(404, 'NOT_FOUND', 'Task template not found.');
        const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
        if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
        const data = await upsertRecurringStatus(auth.db, auth.user.id, templateId, parsed.data.period_key ?? getPeriodKey(template.frequency), { isCompleted: true, completedAt: Date.now(), skipped: false, skipReason: null });
        return apiOk({ data });
      }
    }
  }
});
