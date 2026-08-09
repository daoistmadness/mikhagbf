import { gbfPages } from '$lib/pseo/gbf-pages';

export const setupGuideElements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const;
export const setupGuideTeamTypes = ['FA', 'Manual', 'Burst', 'OTK'] as const;

export type SetupGuideElement = (typeof setupGuideElements)[number];
export type SetupGuideTeamType = (typeof setupGuideTeamTypes)[number] | string;

export interface PublicSetupPayload {
	mcClass?: string;
	mcSkills?: string[];
	characters?: Array<{ slot: string; name: string; role?: string; notes?: string }>;
	weapons?: Array<{ slot: string; name: string; notes?: string }>;
	summons?: Array<{ slot: string; name: string; notes?: string }>;
	notes?: string[];
}

export interface SetupGuideSection {
	title: string;
	body: string;
}

export interface RelatedGbfPage {
	slug: string;
	title: string;
}

export interface SetupGuide {
	slug: string;
	title: string;
	summary: string;
	element: SetupGuideElement;
	contentType: string;
	difficulty: string;
	teamType: SetupGuideTeamType;
	tags: string[];
	published: boolean;
	publishedAt: string;
	updatedAt: string;
	sections: SetupGuideSection[];
	setup?: PublicSetupPayload;
	relatedGbfSlugs?: string[];
}

export const setupGuides: Record<string, SetupGuide> = {
	'water-nm200-full-auto-2026': {
		slug: 'water-nm200-full-auto-2026',
		title: 'Water NM200 Full Auto Setup',
		summary: 'Stable Full Auto notes for a Water Unite and Fight NM200 setup with defensive buffers, clear grid assumptions, and substitution guidance.',
		element: 'Water',
		contentType: 'Unite and Fight',
		difficulty: 'NM200',
		teamType: 'FA',
		tags: ['Water', 'Full Auto', 'Unite and Fight'],
		published: true,
		publishedAt: '2026-06-15',
		updatedAt: '2026-06-15',
		relatedGbfSlugs: ['team-planner', 'weapon-grid-planner', 'unite-and-fight-planner'],
		sections: [
			{
				title: 'Context',
				body: 'This guide captures a conservative Water Full Auto planning shape for long Unite and Fight NM200 attempts. It is written as a setup note, not a promise that the exact party clears every boss pattern. Treat the sections as a checklist for your own testing.'
			},
			{
				title: 'Setup',
				body: 'The core idea is to keep the party stable through long turns: a defensive MC class, one sustain slot, one debuff or dispel slot, and one damage slot. The guide assumes the grid has enough HP to survive late fight pressure and enough multiattack or charge support to avoid stalled turns.'
			},
			{
				title: 'Characters',
				body: 'Frontline slots should prioritize consistency over peak damage. Use a defensive anchor, a sustain or cleanse option, and a damage dealer that does not require manual timing. Backline slots should provide passive support or insurance for failed turns.'
			},
			{
				title: 'Weapon Grid',
				body: 'Mainhand should support the MC role instead of only maximizing raw damage. Basic slots should be checked for HP, cap, and sustain balance. If the grid uses an Opus, Draconic, or Ultima weapon, record key skills explicitly so the setup can be rebuilt later without guesswork.'
			},
			{
				title: 'Summons',
				body: 'Use a main and friend summon pairing that matches the grid. Sub summons should prioritize defensive value, dispel or delay utility, and passive stat support. Record sub-aura assumptions separately from callable summon assumptions.'
			},
			{
				title: 'Substitutions',
				body: 'If the defensive anchor is missing, replace with a unit that provides comparable mitigation or emergency sustain. If damage is too low, swap the flex slot first before weakening the defensive core. If debuffs miss, prioritize stable debuff coverage over another damage button.'
			},
			{
				title: 'Failure Points',
				body: 'Watch for late-turn wipe patterns, missed dispels, depleted sustain, and grid HP shortfalls. If the setup fails only after a specific HP trigger, note the trigger and test one defensive substitution before rebuilding the entire party.'
			},
			{
				title: 'Changelog',
				body: '2026-06-15: Initial published guide for the admin-authored setup library v1.'
			}
		],
		setup: {
			mcClass: 'Paladin',
			mcSkills: ['Mist', 'Dispel', 'Defensive Flex'],
			characters: [
				{ slot: 'Front 1', name: 'Defensive Anchor', role: 'Mitigation', notes: 'Protects the party through late triggers.' },
				{ slot: 'Front 2', name: 'Sustain Slot', role: 'Healing or cleanse', notes: 'Keeps Full Auto stable.' },
				{ slot: 'Front 3', name: 'Damage Flex', role: 'Damage', notes: 'Swap first if clear speed is too low.' },
				{ slot: 'Back 1', name: 'Passive Support', role: 'Backline', notes: 'Use passive value or insurance.' }
			],
			weapons: [
				{ slot: 'Mainhand', name: 'Defensive mainhand', notes: 'Choose for class compatibility and ougi utility.' },
				{ slot: 'Opus or Draconic', name: 'Keyed defensive weapon', notes: 'Record key skills before the event.' },
				{ slot: 'Core slots', name: 'Water grid core', notes: 'Balance HP, cap, and sustain.' }
			],
			summons: [
				{ slot: 'Main', name: 'Grid-matching main summon', notes: 'Match the weapon grid assumption.' },
				{ slot: 'Friend', name: 'Grid-matching friend summon', notes: 'Do not mix aura assumptions without retesting.' },
				{ slot: 'Sub', name: 'Defensive or utility summons', notes: 'Prefer tools that rescue failed turns.' }
			],
			notes: [
				'This public payload is manually authored and contains no private roster data.',
				'Replace placeholder slots with account-specific options in private notes, not in public guide content.'
			]
		}
	}
};

export function listPublishedSetupGuidesFromRegistry(registry: Record<string, SetupGuide>): SetupGuide[] {
	return Object.values(registry)
		.filter((guide) => guide.published)
		.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.title.localeCompare(b.title));
}

export function listPublishedSetupGuides(): SetupGuide[] {
	return listPublishedSetupGuidesFromRegistry(setupGuides);
}

export function getPublishedSetupGuideFromRegistry(registry: Record<string, SetupGuide>, slug: string): SetupGuide | null {
	const guide = registry[slug];
	return guide?.published ? guide : null;
}

export function getPublishedSetupGuide(slug: string): SetupGuide | null {
	return getPublishedSetupGuideFromRegistry(setupGuides, slug);
}

export function getRelatedGbfPages(guide: SetupGuide): RelatedGbfPage[] {
	return (guide.relatedGbfSlugs ?? [])
		.map((slug) => {
			const page = gbfPages[slug];
			if (!page) return null;
			return {
				slug,
				title: page.hubTitle || page.title
			};
		})
		.filter((page): page is RelatedGbfPage => Boolean(page));
}
