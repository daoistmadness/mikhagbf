import { error } from '@sveltejs/kit';
import { getDb } from '$lib/db';
import { buildCanonicalUrl } from '$lib/site';
import { buildRosterExport } from '$lib/server/services/export-service';
import { buildPublicExportUrl, resolvePublicExportUserId } from '$lib/server/services/public-export-service';
import { buildShareDescription, buildShareTitle } from '$lib/server/share-seo';
import type { PageServerLoad } from './$types';

const COMBAT_ELEMENTS = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;
type CombatElement = (typeof COMBAT_ELEMENTS)[number];

function countProgress<T>(rows: T[], key: keyof T) {
	return rows.reduce((count, row) => count + (Boolean(row[key]) ? 1 : 0), 0);
}

function featuredGrids(grids: Record<CombatElement, any[]>) {
	return COMBAT_ELEMENTS.flatMap((element) =>
		(grids[element] ?? []).map((grid) => ({
			id: grid.id,
			name: grid.name,
			element: grid.element,
			category: grid.category,
			highlanderEnabled: Boolean(grid.highlander?.enabled),
			highlanderReady: Boolean(grid.highlander?.enabled && grid.highlander?.ready),
			weaponSlots:
				grid.weapons.mainhand.length +
				grid.weapons.basic.length +
				grid.weapons.extra.length,
			summonSlots:
				grid.summons.main.length +
				grid.summons.friend.length +
				grid.summons.sub.length +
				grid.summons.sub_aura.length
		}))
	).slice(0, 6);
}

function featuredTeams(teams: Record<CombatElement, any[]>) {
	return COMBAT_ELEMENTS.flatMap((element) =>
		(teams[element] ?? []).map((team) => ({
			id: team.id,
			name: team.name,
			element: team.element,
			isComplete: Boolean(team.is_complete),
			linkedGridId: team.linked_grid_id ?? null,
			linkedGridName: team.linked_grid?.name ?? null,
			missingSetup: team.missing_setup ?? [],
			characterCount: team.characters?.length ?? 0
		}))
	).slice(0, 6);
}

export const load: PageServerLoad = async (event) => {
	const { platform, params } = event;
	const env = platform?.env;
	if (!env?.DB) {
		throw error(500, 'D1 binding "DB" is not configured.');
	}

	const slug = (params as Record<string, string>).slug;
	if (!slug) {
		throw error(404, 'Not found');
	}

	const db = getDb(env);
	const userId = await resolvePublicExportUserId(db, slug);
	if (!userId) {
		throw error(404, 'Not found');
	}

	const exportPayload = await buildRosterExport(db, userId, { includeUnowned: false, includeCharacterDetails: false });
	const publicShareUrl = buildPublicExportUrl(event.url.origin, slug);
	const rawExportUrl = publicShareUrl ? `${publicShareUrl}/json` : null;
	const canonicalUrl = buildCanonicalUrl(`/share/${slug}`, event.url.origin);

	const profile = exportPayload.profile;
	const summary = exportPayload.summary;
	const metaTitle = buildShareTitle({ rank: profile.rank, defaultMcClass: profile.default_mc_class });
	const metaDescription = buildShareDescription(
		{ rank: profile.rank, defaultMcClass: profile.default_mc_class },
		{
			ownedCharacters: summary.payload_stats.owned_characters,
			weaponsTracked: summary.payload_stats.weapons_exported,
			summonsTracked: summary.payload_stats.summons_exported
		}
	);
	const progression = {
		eternals: {
			obtained: countProgress(exportPayload.eternals, 'obtained'),
			total: exportPayload.eternals.length
		},
		evokers: {
			obtained: countProgress(exportPayload.evokers, 'obtained'),
			total: exportPayload.evokers.length
		},
		sandbox: {
			unlocked: countProgress(exportPayload.sandbox_zones, 'unlocked'),
			total: exportPayload.sandbox_zones.length
		},
		proudQuests: {
			cleared: countProgress(exportPayload.proud_quests, 'cleared'),
			total: exportPayload.proud_quests.length
		}
	};

	return {
		share: {
			slug,
			url: publicShareUrl,
			rawExportUrl,
			canonicalUrl,
			ogImageUrl: buildCanonicalUrl('/og-image.png', event.url.origin),
			metaTitle,
			metaDescription,
			enabled: true,
			readOnly: true
		},
		profile: {
			rank: profile.rank,
			masterLevel: profile.master_level,
			defaultMcClass: profile.default_mc_class,
			hardModeUnlocked: profile.hard_mode_unlocked,
			uniteTier: exportPayload.unite_and_fight.tier
		},
		summary: {
			ownedCharacters: summary.payload_stats.owned_characters,
			weaponsTracked: summary.payload_stats.weapons_exported,
			summonsTracked: summary.payload_stats.summons_exported,
			gridsConfigured: profile.derived.grids_configured,
			teamsComplete: profile.derived.teams_complete,
			teamsIncomplete: profile.derived.teams_incomplete
		},
		progression,
		featuredGrids: featuredGrids(exportPayload.grids as Record<CombatElement, any[]>),
		featuredTeams: featuredTeams(exportPayload.teams as Record<CombatElement, any[]>)
	};
};
