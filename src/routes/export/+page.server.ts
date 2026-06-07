import { error } from '@sveltejs/kit';
import { count, eq } from 'drizzle-orm';
import { getDb } from '$lib/db';
import { isD1 } from '$lib/server/db-utils';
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

	const characterQuery = db.select({ count: count() }).from(characters);
	const weaponsQuery = db.select({ count: count() }).from(weapons);
	const summonsQuery = db.select({ count: count() }).from(summons);
	const ownedCharactersQuery = db.select({ count: count() }).from(characterOwnership).where(eq(characterOwnership.userId, userId));
	const weaponCopyRowsQuery = db.select({ count: count() }).from(weaponCopies).where(eq(weaponCopies.userId, userId));
	const summonCopyRowsQuery = db.select({ count: count() }).from(summonCopies).where(eq(summonCopies.userId, userId));
	const gridRowsQuery = db.select({ count: count() }).from(grids).where(eq(grids.userId, userId));
	const teamRowsQuery = db.select({ count: count() }).from(teams).where(eq(teams.userId, userId));

	const queries = [
		characterQuery,
		weaponsQuery,
		summonsQuery,
		ownedCharactersQuery,
		weaponCopyRowsQuery,
		summonCopyRowsQuery,
		gridRowsQuery,
		teamRowsQuery
	] as const;

	let countsResults: any[];
	if (isD1(db)) {
		countsResults = await (db as any).batch(queries);
	} else {
		countsResults = await Promise.all(queries);
	}

	const registryCharacters = countsResults[0][0] ?? null;
	const registryWeapons = countsResults[1][0] ?? null;
	const registrySummons = countsResults[2][0] ?? null;
	const ownedCharacters = countsResults[3][0] ?? null;
	const weaponCopyRows = countsResults[4][0] ?? null;
	const summonCopyRows = countsResults[5][0] ?? null;
	const gridRows = countsResults[6][0] ?? null;
	const teamRows = countsResults[7][0] ?? null;

	const publicExportStatus = await getPublicExportStatus(db, userId, event.url.origin);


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
