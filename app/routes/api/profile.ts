import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { accountProfile } from '../../db/schema';
import { apiError, apiOk } from '../../lib/api-response';
import { authenticateRequest } from '../../lib/route-auth';
import { getAccountProfile } from '../../lib/services/profile';

const schema = z.object({ rank: z.number().int().min(1).nullable().optional(), default_mc_class: z.string().max(64).nullable().optional(), master_level: z.number().int().min(0).max(30).nullable().optional(), hard_mode_unlocked: z.boolean().optional(), notes: z.string().max(500).nullable().optional() });

export const Route = createFileRoute('/api/profile')({ server: { handlers: {
  GET: async ({ request }) => { const auth = await authenticateRequest(request); if (auth instanceof Response) return auth; return apiOk(await getAccountProfile(auth.db, auth.user.id)); },
  PUT: async ({ request }) => { const auth = await authenticateRequest(request); if (auth instanceof Response) return auth; const parsed = schema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return apiError(400, 'VALIDATION_ERROR', 'Validation failed.', parsed.error.issues); const fields = parsed.data; await auth.db.insert(accountProfile).values({ userId: auth.user.id, rank: fields.rank ?? null, defaultMcClass: fields.default_mc_class ?? null, masterLevel: fields.master_level ?? null, hardModeUnlocked: fields.hard_mode_unlocked ? 1 : 0, notes: fields.notes ?? null, updatedAt: Date.now() }).onConflictDoUpdate({ target: accountProfile.userId, set: { ...(fields.rank !== undefined && { rank: fields.rank }), ...(fields.default_mc_class !== undefined && { defaultMcClass: fields.default_mc_class }), ...(fields.master_level !== undefined && { masterLevel: fields.master_level }), ...(fields.hard_mode_unlocked !== undefined && { hardModeUnlocked: fields.hard_mode_unlocked ? 1 : 0 }), ...(fields.notes !== undefined && { notes: fields.notes }), updatedAt: Date.now() } }); return apiOk(await getAccountProfile(auth.db, auth.user.id)); }
} } });
