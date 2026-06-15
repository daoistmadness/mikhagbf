import { describe, expect, test } from 'bun:test';
import {
	getPublishedSetupGuideFromRegistry,
	listPublishedSetupGuidesFromRegistry,
	setupGuides,
	type SetupGuide
} from '../src/lib/content/setup-guides';

const draftFixture: SetupGuide = {
	slug: 'draft-dark-revans-manual-notes',
	title: 'Draft Dark Revans Manual Notes',
	summary: 'Unpublished fixture used to verify draft setup guides are not public.',
	element: 'Dark',
	contentType: 'Revans',
	difficulty: 'HL',
	teamType: 'Manual',
	tags: ['Dark', 'Manual', 'Draft'],
	published: false,
	publishedAt: '2026-06-15',
	updatedAt: '2026-06-15',
	sections: [
		{
			title: 'Draft',
			body: 'This draft must never appear in the public setup guide index or detail route.'
		}
	]
};

const testRegistry: Record<string, SetupGuide> = {
	...setupGuides,
	'draft-dark-revans-manual-notes': draftFixture
};

describe('setup guide registry', () => {
	test('lists published setup guides only', () => {
		const guides = listPublishedSetupGuidesFromRegistry(testRegistry);
		const slugs = guides.map((guide) => guide.slug);

		expect(slugs).toContain('water-nm200-full-auto-2026');
		expect(slugs).not.toContain('draft-dark-revans-manual-notes');
		expect(guides.every((guide) => guide.published)).toBe(true);
	});

	test('returns null for unknown or unpublished setup guides', () => {
		expect(getPublishedSetupGuideFromRegistry(testRegistry, 'water-nm200-full-auto-2026')?.title).toBe('Water NM200 Full Auto Setup');
		expect(getPublishedSetupGuideFromRegistry(testRegistry, 'draft-dark-revans-manual-notes')).toBeNull();
		expect(getPublishedSetupGuideFromRegistry(testRegistry, 'missing-guide')).toBeNull();
	});

	test('keeps the draft fixture unpublished', () => {
		expect(testRegistry['draft-dark-revans-manual-notes'].published).toBe(false);
	});
});
