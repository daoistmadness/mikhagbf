export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type CharacterWikiSkill = {
	name: string;
	effect: string;
	cooldown?: string;
	duration?: string;
	obtained_level?: string;
};

export type CharacterWikiSupportSkill = {
	name: string;
	effect: string;
	obtained_level?: string;
};

export type CharacterWikiDetails = {
	source_page?: string;
	source_url?: string;
	fetched_at?: string;
	stats?: {
		max_hp?: string;
		max_atk?: string;
		element?: string;
		race?: string;
		style?: string;
		specialty?: string;
		exp_bonus?: string;
		gender?: string;
		voice_actor?: string;
	};
	charge_attack?: {
		name?: string;
		effect?: string;
	};
	skills?: CharacterWikiSkill[];
	support_skills?: CharacterWikiSupportSkill[];
	raw?: Record<string, JsonValue>;
};

const MAX_DETAIL_BYTES = 80_000;
const MAX_JSON_DEPTH = 12;

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isJsonValue(value: unknown, depth = 0): value is JsonValue {
	if (depth > MAX_JSON_DEPTH) return false;
	if (value === null) return true;
	if (['string', 'number', 'boolean'].includes(typeof value)) {
		return typeof value !== 'number' || Number.isFinite(value);
	}
	if (Array.isArray(value)) return value.every((item) => isJsonValue(item, depth + 1));
	if (!isRecord(value)) return false;
	return Object.entries(value).every(([key, item]) => typeof key === 'string' && isJsonValue(item, depth + 1));
}

export function normalizeCharacterWikiDetailsPayload(value: unknown): CharacterWikiDetails | null {
	if (value == null) return null;
	if (!isRecord(value) || !isJsonValue(value)) return null;

	const json = JSON.stringify(value);
	if (json.length > MAX_DETAIL_BYTES) return null;

	return JSON.parse(json) as CharacterWikiDetails;
}

function cleanText(value: string | null | undefined): string {
	return (value ?? '').replace(/\[\s*\d+\s*\]/g, '').replace(/\s+/g, ' ').trim();
}

function normalizeLabel(value: string): string {
	return cleanText(value).toLowerCase().replace(/[.:]+$/g, '');
}

function tableHeaders(table: HTMLTableElement): string[] {
	const explicitHeaders = Array.from(table.querySelectorAll('tr:first-child th')).map((cell) =>
		normalizeLabel(cell.textContent ?? '')
	);
	if (explicitHeaders.length > 0) return explicitHeaders;

	return Array.from(table.querySelectorAll('tr:first-child td')).map((cell) =>
		normalizeLabel(cell.textContent ?? '')
	);
}

function tableRows(table: HTMLTableElement): Record<string, string>[] {
	const headers = tableHeaders(table);
	if (headers.length === 0) return [];

	return Array.from(table.querySelectorAll('tr')).slice(1).map((row) => {
		const cells = Array.from(row.children).map((cell) => cleanText(cell.textContent));
		return Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? '']));
	});
}

function readStats(document: Document): CharacterWikiDetails['stats'] {
	const wanted: Record<string, keyof NonNullable<CharacterWikiDetails['stats']>> = {
		'max hp': 'max_hp',
		'max atk': 'max_atk',
		element: 'element',
		race: 'race',
		style: 'style',
		specialty: 'specialty',
		'exp bonus': 'exp_bonus',
		gender: 'gender',
		'voice actor': 'voice_actor'
	};
	const stats: NonNullable<CharacterWikiDetails['stats']> = {};

	for (const row of Array.from(document.querySelectorAll('tr'))) {
		const cells = Array.from(row.children);
		if (cells.length < 2) continue;

		const label = normalizeLabel(cells[0].textContent ?? '');
		const key = wanted[label];
		if (!key || stats[key]) continue;

		const value = cleanText(cells.slice(1).map((cell) => cell.textContent ?? '').join(' '));
		if (value) stats[key] = value;
	}

	return Object.keys(stats).length > 0 ? stats : undefined;
}

function findTableByHeaders(document: Document, requiredHeaders: string[]) {
	return Array.from(document.querySelectorAll('table')).find((table) => {
		const headers = tableHeaders(table as HTMLTableElement);
		return requiredHeaders.every((header) => headers.includes(header));
	}) as HTMLTableElement | undefined;
}

function findTableAfterText(document: Document, label: string, requiredHeaders: string[]) {
	const normalizedLabel = normalizeLabel(label);
	const headings = Array.from(document.querySelectorAll('h2, h3, h4, .mw-headline'));
	const heading = headings.find((node) => normalizeLabel(node.textContent ?? '').includes(normalizedLabel));
	if (!heading) return undefined;

	let node: Element | null = heading.closest('h2, h3, h4')?.nextElementSibling ?? heading.nextElementSibling;
	while (node) {
		if (node instanceof HTMLTableElement) {
			const headers = tableHeaders(node);
			if (requiredHeaders.every((header) => headers.includes(header))) return node;
		}
		node = node.nextElementSibling;
	}

	return undefined;
}

function readChargeAttack(document: Document): CharacterWikiDetails['charge_attack'] {
	const table = findTableAfterText(document, 'Charge Attack', ['name', 'effect']) ?? findTableByHeaders(document, ['name', 'effect']);
	const row = table ? tableRows(table)[0] : undefined;
	if (!row) return undefined;

	return {
		name: row.name,
		effect: row.effect
	};
}

function readSkills(document: Document): CharacterWikiSkill[] {
	const table = findTableAfterText(document, 'Skills', ['name', 'cooldown', 'duration', 'obtained', 'effect']) ??
		findTableByHeaders(document, ['name', 'cooldown', 'duration', 'obtained', 'effect']);
	if (!table) return [];

	return tableRows(table)
		.map((row) => ({
			name: row.name,
			cooldown: row.cooldown,
			duration: row.duration,
			obtained_level: row.obtained,
			effect: row.effect
		}))
		.filter((skill) => skill.name || skill.effect);
}

function readSupportSkills(document: Document): CharacterWikiSupportSkill[] {
	const table = findTableAfterText(document, 'Support Skills', ['name', 'obtained', 'effect']);
	if (!table) return [];

	return tableRows(table)
		.map((row) => ({
			name: row.name,
			obtained_level: row.obtained,
			effect: row.effect
		}))
		.filter((skill) => skill.name || skill.effect);
}

export function parseCharacterWikiDetailsHtml(args: {
	html: string;
	sourcePage?: string;
	sourceUrl?: string;
	fetchedAt?: string;
}): CharacterWikiDetails {
	const document = new DOMParser().parseFromString(args.html, 'text/html');
	const details: CharacterWikiDetails = {
		source_page: args.sourcePage,
		source_url: args.sourceUrl,
		fetched_at: args.fetchedAt,
		stats: readStats(document),
		charge_attack: readChargeAttack(document),
		skills: readSkills(document),
		support_skills: readSupportSkills(document)
	};

	return normalizeCharacterWikiDetailsPayload(details) ?? {};
}
