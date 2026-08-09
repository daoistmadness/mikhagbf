import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest } from '../../lib/route-auth';
import { uniteAndFight, VALID_TIERS } from '../../db/schema';

const schema = z.object({ tier: z.enum(VALID_TIERS).nullable() });
function serialize(row: typeof uniteAndFight.$inferSelect | undefined) { return { tier: row?.tier ?? null, updated_at: row?.updatedAt ?? null }; }

async function update(request: Request) {
  const auth = await authenticateRequest(request);
  if (auth instanceof Response) return auth;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues);
  const now = Date.now();
  await auth.db.insert(uniteAndFight).values({ userId: auth.user.id, tier: parsed.data.tier, updatedAt: now }).onConflictDoUpdate({ target: uniteAndFight.userId, set: { tier: parsed.data.tier, updatedAt: now } });
  const row = (await auth.db.select().from(uniteAndFight).where(eq(uniteAndFight.userId, auth.user.id)).limit(1))[0];
  return apiOk(serialize(row));
}

export const Route = createFileRoute('/api/unite-and-fight')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateRequest(request);
        if (auth instanceof Response) return auth;
        const row = (await auth.db.select().from(uniteAndFight).where(eq(uniteAndFight.userId, auth.user.id)).limit(1))[0];
        return apiOk(serialize(row));
      },
      PUT: async ({ request }) => update(request),
      PATCH: async ({ request }) => update(request)
    }
  }
});
