import { error } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { asc, eq } from 'drizzle-orm';
import { accountProfile, uniteAndFight, eternals, evokers, sandboxZones, proudQuests } from '../../../schema';
import { buildRosterExport } from '$lib/server/services/export-service';
import { _serializeEternalRow } from '../api/eternals/+server';
import { _serializeEvokerRow } from '../api/evokers/+server';
import { _serializeSandboxZoneRow } from '../api/sandbox-zones/+server';
import { _serializeProudQuestRow } from '../api/proud-quests/+server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ platform }) => {
	const env = platform?.env;
	if (!env?.DB) {
		throw error(500, 'D1 binding "DB" is not configured.');
	}

	const db = getDb(env);

	const [profileRow, exportPayload, uniteRow, eternalsRows, evokersRows, sandboxZoneRows, proudQuestRows] = await Promise.all([
		db.select().from(accountProfile).where(eq(accountProfile.id, 1)).get(),
		buildRosterExport(db),
		db.select().from(uniteAndFight).where(eq(uniteAndFight.id, 1)).get(),
		db.select().from(eternals).orderBy(asc(eternals.id)).all(),
		db.select().from(evokers).orderBy(asc(evokers.id)).all(),
		db.select().from(sandboxZones).orderBy(asc(sandboxZones.id)).all(),
		db.select().from(proudQuests).orderBy(asc(proudQuests.id)).all()
	]);

	const serializedProfile = {
		rank: profileRow?.rank ?? null,
		default_mc_class: profileRow?.defaultMcClass ?? null,
		master_level: profileRow?.masterLevel ?? null,
		hard_mode_unlocked: Boolean(profileRow?.hardModeUnlocked ?? 0),
		notes: profileRow?.notes ?? null,
		updated_at: profileRow?.updatedAt ?? null
	};

	return {
		profile: serializedProfile,
		derived: exportPayload.profile.derived,
		uniteTier: uniteRow?.tier ?? null,
		eternals: eternalsRows.map(_serializeEternalRow),
		evokers: evokersRows.map(_serializeEvokerRow),
		sandboxZones: sandboxZoneRows.map(_serializeSandboxZoneRow),
		proudQuests: proudQuestRows.map(_serializeProudQuestRow)
	};
};

