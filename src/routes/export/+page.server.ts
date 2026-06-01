import { error } from '@sveltejs/kit';
import { count, eq } from 'drizzle-orm';
import { getDb } from '$lib/db';
import { getPublicExportStatus } from '$lib/server/services/public-export-service';
import {
	characters,
	characterOwnership,
	grids,
	summons,
	summonCopies,
	teams,
	weaponCopies,
	weapons
} from '../../../schema';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { platform, locals } = event;
	const env = platform?.env;
	if (!env?.DB) {
		throw error(500, 'D1 binding "DB" is not configured.');
	}

	const db = getDb(env);
	const userId = locals.user!.id;

	const [
		registryCharacters,
		registryWeapons,
		registrySummons,
		ownedCharacters,
		weaponCopyRows,
		summonCopyRows,
		gridRows,
		teamRows,
		publicExportStatus
	] = await Promise.all([
		db.select({ count: count() }).from(characters).get(),
		db.select({ count: count() }).from(weapons).get(),
		db.select({ count: count() }).from(summons).get(),
		db.select({ count: count() }).from(characterOwnership).where(eq(characterOwnership.userId, userId)).get(),
		db.select({ count: count() }).from(weaponCopies).where(eq(weaponCopies.userId, userId)).get(),
		db.select({ count: count() }).from(summonCopies).where(eq(summonCopies.userId, userId)).get(),
		db.select({ count: count() }).from(grids).where(eq(grids.userId, userId)).get(),
		db.select({ count: count() }).from(teams).where(eq(teams.userId, userId)).get(),
		getPublicExportStatus(db, userId, event.url.origin)
	]);

	return {
		exportReadiness: {
			registry_synced: Boolean(
				(registryCharacters?.count ?? 0) > 0 &&
				(registryWeapons?.count ?? 0) > 0 &&
				(registrySummons?.count ?? 0) > 0
			),
			registry_counts: {
				characters: registryCharacters?.count ?? 0,
				weapons: registryWeapons?.count ?? 0,
				summons: registrySummons?.count ?? 0
			},
			owned_characters_marked: (ownedCharacters?.count ?? 0) > 0,
			weapon_summon_copies_added: ((weaponCopyRows?.count ?? 0) + (summonCopyRows?.count ?? 0)) > 0,
			grids_created: (gridRows?.count ?? 0) > 0,
			teams_created: (teamRows?.count ?? 0) > 0
		},
		publicExportStatus
	};
};
