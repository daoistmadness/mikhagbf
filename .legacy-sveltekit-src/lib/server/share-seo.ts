type ShareProfileSeo = {
	rank: number | null;
	defaultMcClass: string | null;
};

type ShareSummarySeo = {
	ownedCharacters: number;
	weaponsTracked: number;
	summonsTracked: number;
};

export function buildShareTitle(profile: ShareProfileSeo) {
	const parts: string[] = [];

	if (profile.rank != null) parts.push(`Rank ${profile.rank}`);
	if (profile.defaultMcClass) parts.push(profile.defaultMcClass);

	if (parts.length === 0) {
		return 'Shared GBF Profile';
	}

	return `${parts.join(' - ')} GBF Profile`;
}

export function buildShareDescription(profile: ShareProfileSeo, summary: ShareSummarySeo) {
	const parts: string[] = [];

	if (profile.rank != null) parts.push(`Rank ${profile.rank}`);
	if (profile.defaultMcClass) parts.push(profile.defaultMcClass);
	if (summary.ownedCharacters > 0) parts.push(`${summary.ownedCharacters} characters`);
	if (summary.weaponsTracked > 0) parts.push(`${summary.weaponsTracked} weapons`);
	if (summary.summonsTracked > 0) parts.push(`${summary.summonsTracked} summons`);

	if (parts.length === 0) {
		return 'View this player\'s Granblue Fantasy roster on Mikhagbf.';
	}

	return `GBF roster: ${parts.join(' - ')}. View grids, teams, and progression on Mikhagbf.`;
}
