import { describe, expect, it } from 'bun:test';
import { buildShareDescription, buildShareTitle } from '../src/lib/server/share-seo';

describe('share SEO metadata', () => {
	it('builds a specific title and description from controlled roster fields', () => {
		const profile = { rank: 250, defaultMcClass: 'Lumberjack' };
		const summary = { ownedCharacters: 120, weaponsTracked: 42, summonsTracked: 18 };

		expect(buildShareTitle(profile)).toBe('Rank 250 - Lumberjack GBF Profile');
		expect(buildShareDescription(profile, summary)).toBe(
			'GBF roster: Rank 250 - Lumberjack - 120 characters - 42 weapons - 18 summons. View grids, teams, and progression on Mikhagbf.'
		);
	});

	it('returns fallback copy when the shared roster has no public summary values', () => {
		expect(
			buildShareDescription(
				{ rank: null, defaultMcClass: null },
				{ ownedCharacters: 0, weaponsTracked: 0, summonsTracked: 0 }
			)
		).toBe('View this player\'s Granblue Fantasy roster on Mikhagbf.');
	});

	it('does not include user-supplied notes in metadata output', () => {
		const profile = {
			rank: 175,
			defaultMcClass: 'Viking',
			notes: '<script>alert("xss")</script> private account note'
		};
		const description = buildShareDescription(profile, {
			ownedCharacters: 75,
			weaponsTracked: 12,
			summonsTracked: 8
		});

		expect(description).toContain('Rank 175');
		expect(description).not.toContain('script');
		expect(description).not.toContain('private account note');
	});
});
