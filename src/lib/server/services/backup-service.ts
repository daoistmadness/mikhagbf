export const BACKUP_TYPE = 'mikhagbf_d1_full_backup';
export const BACKUP_SCHEMA_VERSION = 6;
export const RESTORE_CONFIRMATION = 'RESTORE FULL DATABASE BACKUP';
export const CLEAR_COPY_STATE_CONFIRMATION = 'DELETE ALL ACCOUNT COPY STATE';
export const SEED_DUMMY_DATA_CONFIRMATION = 'SEED DUMMY TEST DATA';

type TableDefinition = {
	name: string;
	columns: readonly string[];
};

export const BACKUP_TABLES = [
	{
		name: 'characters',
		columns: [
			'id',
			'name',
			'element',
			'version',
			'notes',
			'is_owned',
			'wiki_details',
			'created_at',
			'updated_at'
		]
	},
	{
		name: 'weapons',
		columns: [
			'id',
			'name',
			'element',
			'type',
			'series',
			'is_highlander_eligible',
			'created_at',
			'updated_at'
		]
	},
	{
		name: 'summons',
		columns: ['id', 'name', 'element', 'series', 'created_at', 'updated_at']
	},
	{
		name: 'weapon_copies',
		columns: [
			'id',
			'weapon_id',
			'stars',
			'awakening_type',
			'awakening_level',
			'transcendence_level',
			'quantity',
			'notes',
			'created_at',
			'updated_at'
		]
	},
	{
		name: 'summon_copies',
		columns: ['id', 'summon_id', 'stars', 'quantity', 'transcendence_level', 'notes', 'created_at', 'updated_at']
	},
	{
		name: 'grids',
		columns: [
			'id',
			'name',
			'element',
			'category',
			'highlander_enabled',
			'highlander_reason',
			'created_at',
			'updated_at'
		]
	},
	{
		name: 'grid_weapons',
		columns: [
			'id',
			'grid_id',
			'slot_type',
			'slot_index',
			'weapon_id',
			'weapon_copy_id',
			'stars',
			'transcendence_level',
			'augmentation',
			'key_skill_2',
			'key_skill_3'
		]
	},
	{
		name: 'grid_summons',
		columns: ['id', 'grid_id', 'slot_type', 'slot_index', 'summon_id', 'summon_copy_id', 'stars', 'transcendence_level']
	},
	{
		name: 'teams',
		columns: [
			'id',
			'name',
			'element',
			'type',
			'mc_class',
			'mc_skills',
			'mc_notes',
			'mainhand_note',
			'grid_id',
			'notes',
			'created_at',
			'updated_at'
		]
	},
	{
		name: 'team_characters',
		columns: ['team_id', 'character_id', 'slot_index', 'is_essential', 'slot_role']
	},
	{
		name: 'recurring_task_templates',
		columns: [
			'id',
			'slug',
			'title',
			'description',
			'frequency',
			'category',
			'priority',
			'min_rank',
			'source_url',
			'is_default',
			'sort_order',
			'created_at',
			'updated_at'
		]
	},
	{
		name: 'recurring_task_statuses',
		columns: [
			'id',
			'template_id',
			'period_key',
			'is_completed',
			'completed_at',
			'notes',
			'skipped',
			'skip_reason',
			'created_at',
			'updated_at'
		]
	},
	{
		name: 'recurring_task_customizations',
		columns: [
			'id',
			'template_id',
			'is_enabled',
			'custom_priority',
			'custom_notes',
			'created_at',
			'updated_at'
		]
	}
] as const satisfies readonly TableDefinition[];

const DELETE_ORDER = [
	'team_characters',
	'grid_summons',
	'grid_weapons',
	'recurring_task_statuses',
	'recurring_task_customizations',
	'weapon_copies',
	'summon_copies',
	'teams',
	'grids',
	'recurring_task_templates',
	'characters',
	'weapons',
	'summons'
] as const;

const INSERT_ORDER = [
	'characters',
	'weapons',
	'summons',
	'weapon_copies',
	'summon_copies',
	'grids',
	'grid_weapons',
	'grid_summons',
	'teams',
	'team_characters',
	'recurring_task_templates',
	'recurring_task_statuses',
	'recurring_task_customizations'
] as const;

const MAX_BIND_PARAMETERS = 90;

type BackupTableName = (typeof BACKUP_TABLES)[number]['name'];
type BackupScalar = string | number | boolean | null;
type BackupRow = Record<string, BackupScalar>;
type BackupTables = Record<BackupTableName, BackupRow[]>;

export type ResetAction = 'clear' | 'seed';

export type ResetRequest = {
	action?: unknown;
	confirmation?: unknown;
};

export type BackupPayload = {
	meta: {
		backup_type: typeof BACKUP_TYPE;
		schema_version: typeof BACKUP_SCHEMA_VERSION;
		generated_at: string;
		source: 'cloudflare-d1';
		table_order: BackupTableName[];
	};
	summary: {
		total_rows: number;
		table_counts: Record<BackupTableName, number>;
	};
	tables: BackupTables;
};

export type RestoreRequest = {
	confirmation?: unknown;
	allow_destructive_restore?: unknown;
	backup?: unknown;
};

type ValidationResult =
	| { ok: true; backup: BackupPayload }
	| { ok: false; status: number; error: string };

function quotedIdentifier(identifier: string) {
	return `"${identifier}"`;
}

function tableDefinition(name: BackupTableName) {
	return BACKUP_TABLES.find((table) => table.name === name);
}

function emptyTables(): BackupTables {
	return Object.fromEntries(BACKUP_TABLES.map((table) => [table.name, []])) as unknown as BackupTables;
}

function emptyCounts() {
	return Object.fromEntries(BACKUP_TABLES.map((table) => [table.name, 0])) as Record<BackupTableName, number>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isBackupScalar(value: unknown): value is BackupScalar {
	return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

async function selectTableRows(env: { DB: D1Database }, table: TableDefinition) {
	const columns = table.columns.map(quotedIdentifier).join(', ');
	const result = await env.DB.prepare(`SELECT ${columns} FROM ${quotedIdentifier(table.name)}`).all<BackupRow>();
	return (result.results ?? []).map((row) => {
		const normalized: BackupRow = {};
		for (const column of table.columns) {
			const value = row[column];
			normalized[column] = isBackupScalar(value) ? value : null;
		}
		return normalized;
	});
}

export async function getBackupStatus(env: { DB: D1Database }) {
	const table_counts = emptyCounts();

	for (const table of BACKUP_TABLES) {
		const result = await env.DB.prepare(
			`SELECT COUNT(*) AS count FROM ${quotedIdentifier(table.name)}`
		).first<{ count: number }>();
		table_counts[table.name] = Number(result?.count ?? 0);
	}

	const total_rows = Object.values(table_counts).reduce((total, count) => total + count, 0);

	return {
		data: {
			backup_type: BACKUP_TYPE,
			schema_version: BACKUP_SCHEMA_VERSION,
			generated_at: new Date().toISOString(),
			total_rows,
			table_counts,
			tables: BACKUP_TABLES.map((table) => ({
				name: table.name,
				columns: table.columns,
				rows: table_counts[table.name]
			}))
		}
	};
}

export async function buildDatabaseBackup(env: { DB: D1Database }): Promise<BackupPayload> {
	const tables = emptyTables();
	const table_counts = emptyCounts();

	for (const table of BACKUP_TABLES) {
		const rows = await selectTableRows(env, table);
		tables[table.name] = rows;
		table_counts[table.name] = rows.length;
	}

	const total_rows = Object.values(table_counts).reduce((total, count) => total + count, 0);

	return {
		meta: {
			backup_type: BACKUP_TYPE,
			schema_version: BACKUP_SCHEMA_VERSION,
			generated_at: new Date().toISOString(),
			source: 'cloudflare-d1',
			table_order: BACKUP_TABLES.map((table) => table.name)
		},
		summary: {
			total_rows,
			table_counts
		},
		tables
	};
}

function validateBackupPayload(value: unknown): ValidationResult {
	if (!isPlainObject(value)) {
		return { ok: false, status: 400, error: 'Backup payload must be an object.' };
	}

	const meta = value.meta;
	const tables = value.tables;

	if (!isPlainObject(meta) || !isPlainObject(tables)) {
		return { ok: false, status: 400, error: 'Backup is missing required meta or tables objects.' };
	}

	if (meta.backup_type !== BACKUP_TYPE) {
		return { ok: false, status: 400, error: 'Backup type does not match this database restore format.' };
	}

	if (meta.schema_version !== BACKUP_SCHEMA_VERSION) {
		return { ok: false, status: 400, error: 'Backup schema version is not supported by this application.' };
	}

	const expectedNames = BACKUP_TABLES.map((table) => table.name);
	const actualNames = Object.keys(tables).sort();
	if (actualNames.join('|') !== [...expectedNames].sort().join('|')) {
		return { ok: false, status: 400, error: 'Backup tables do not match the current database schema.' };
	}

	const normalizedTables = emptyTables();

	for (const table of BACKUP_TABLES) {
		const rows = tables[table.name];
		if (!Array.isArray(rows)) {
			return { ok: false, status: 400, error: `Backup table ${table.name} must be an array.` };
		}

		const expectedColumns = [...table.columns].sort().join('|');
		const normalizedRows: BackupRow[] = [];

		for (const row of rows) {
			if (!isPlainObject(row)) {
				return { ok: false, status: 400, error: `Backup table ${table.name} contains an invalid row.` };
			}

			const actualColumns = Object.keys(row).sort().join('|');
			if (actualColumns !== expectedColumns) {
				return {
					ok: false,
					status: 400,
					error: `Backup table ${table.name} has columns that do not match the current schema.`
				};
			}

			const normalizedRow: BackupRow = {};
			for (const column of table.columns) {
				const cell = row[column];
				if (!isBackupScalar(cell)) {
					return {
						ok: false,
						status: 400,
						error: `Backup table ${table.name} contains unsupported JSON values.`
					};
				}
				normalizedRow[column] = cell;
			}
			normalizedRows.push(normalizedRow);
		}

		normalizedTables[table.name] = normalizedRows;
	}

	const table_counts = emptyCounts();
	for (const table of BACKUP_TABLES) table_counts[table.name] = normalizedTables[table.name].length;
	const total_rows = Object.values(table_counts).reduce((total, count) => total + count, 0);

	return {
		ok: true,
		backup: {
			meta: {
				backup_type: BACKUP_TYPE,
				schema_version: BACKUP_SCHEMA_VERSION,
				generated_at: typeof meta.generated_at === 'string' ? meta.generated_at : '',
				source: 'cloudflare-d1',
				table_order: BACKUP_TABLES.map((table) => table.name)
			},
			summary: { total_rows, table_counts },
			tables: normalizedTables
		}
	};
}

function buildDeleteStatements(env: { DB: D1Database }) {
	const statements = DELETE_ORDER.map((tableName) =>
		env.DB.prepare(`DELETE FROM ${quotedIdentifier(tableName)}`)
	);
	const sequenceTables = BACKUP_TABLES.filter((table) => table.columns.some((column) => column === 'id')).map(
		(table) => table.name
	);
	const sequencePlaceholders = sequenceTables.map(() => '?').join(', ');

	statements.push(
		env.DB.prepare(`DELETE FROM sqlite_sequence WHERE name IN (${sequencePlaceholders})`).bind(
			...sequenceTables
		)
	);

	return statements;
}

function buildInsertStatements(env: { DB: D1Database }, backup: BackupPayload) {
	const statements: D1PreparedStatement[] = [];

	for (const tableName of INSERT_ORDER) {
		const table = tableDefinition(tableName);
		if (!table) continue;

		const rows = backup.tables[tableName];
		if (rows.length === 0) continue;

		const chunkSize = Math.max(1, Math.floor(MAX_BIND_PARAMETERS / table.columns.length));
		for (let index = 0; index < rows.length; index += chunkSize) {
			const chunk = rows.slice(index, index + chunkSize);
			const columnList = table.columns.map(quotedIdentifier).join(', ');
			const rowPlaceholders = `(${table.columns.map(() => '?').join(', ')})`;
			const valuesSql = chunk.map(() => rowPlaceholders).join(', ');
			const values = chunk.flatMap((row) =>
				table.columns.map((column) => {
					const value = row[column];
					return typeof value === 'boolean' ? Number(value) : value;
				})
			);

			statements.push(
				env.DB.prepare(
					`INSERT INTO ${quotedIdentifier(table.name)} (${columnList}) VALUES ${valuesSql}`
				).bind(...values)
			);
		}
	}

	return statements;
}

const COPY_STATE_DELETE_ORDER = [
	'team_characters',
	'grid_summons',
	'grid_weapons',
	'recurring_task_statuses',
	'recurring_task_customizations',
	'teams',
	'grids',
	'weapon_copies',
	'summon_copies',
	'account_profile'
] as const;

const COPY_STATE_SEQUENCE_TABLES = [
	'weapon_copies',
	'summon_copies',
	'grids',
	'grid_weapons',
	'grid_summons',
	'teams',
	'recurring_task_statuses',
	'recurring_task_customizations',
	'account_profile'
] as const;

function buildResetCopyStateStatements(env: { DB: D1Database }) {
	const now = Date.now();
	const statements: D1PreparedStatement[] = COPY_STATE_DELETE_ORDER.map((tableName) =>
		env.DB.prepare(`DELETE FROM ${quotedIdentifier(tableName)}`)
	);

	statements.push(
		env.DB.prepare('UPDATE "characters" SET "is_owned" = 0, "wiki_details" = NULL, "updated_at" = ?').bind(now),
		env.DB.prepare('UPDATE "unite_and_fight" SET "tier" = NULL, "updated_at" = ?').bind(now),
		env.DB.prepare(
			'UPDATE "eternals" SET "obtained" = 0, "uncap_stage" = 0, "domain_weapon" = 0, "domain_weapon_flb" = 0, "transcendence_stage" = 0, "updated_at" = ?'
		).bind(now),
		env.DB.prepare(
			'UPDATE "evokers" SET "obtained" = 0, "uncap_stage" = 0, "domain_summon" = 0, "providence_key_stage" = 0, "updated_at" = ?'
		).bind(now),
		env.DB.prepare(
			'UPDATE "sandbox_zones" SET "unlocked" = 0, "boss_cleared" = 0, "host_materials_farmed" = 0, "updated_at" = ?'
		).bind(now),
		env.DB.prepare('UPDATE "proud_quests" SET "cleared" = 0, "updated_at" = ?').bind(now),
		env.DB.prepare(`DELETE FROM sqlite_sequence WHERE name IN (${COPY_STATE_SEQUENCE_TABLES.map(() => '?').join(', ')})`).bind(
			...COPY_STATE_SEQUENCE_TABLES
		)
	);

	return statements;
}

function buildSeedDummyDataStatements(env: { DB: D1Database }) {
	const now = Date.now();
	const wikiDetails = {
		yurius: JSON.stringify({
			charge_attack: { description: 'Deals massive Wind damage.' },
			skills: [
				{
					name: 'Research',
					description: 'Apply cumulative ATK down, cumulative DEF down, poison, blind, delay, slow, and random debuffs. Consumes 10% charge bar.'
				}
			]
		}),
		narmaya: JSON.stringify({
			charge_attack: { description: 'Deals massive Wind damage.' },
			skills: [
				{
					name: 'Butterfly Effect',
					description: 'Deals 8-hit skill damage. Attacks 3 times. Grant triple strike.'
				}
			]
		}),
		seofon: JSON.stringify({
			charge_attack: { description: 'Deals massive Wind damage.' },
			skills: [
				{
					name: 'Cuore di Leone',
					description: "Instantly fully charges all allies' charge attacks. Boost CA specs."
				}
			]
		}),
		estarriola: JSON.stringify({
			charge_attack: { description: 'Deals massive Wind damage.' },
			skills: [],
			support_skills: [
				{
					name: "Hermit's Slumber",
					description: 'At end of turn when enemy acts: Auto-dispel 1 enemy buff. Heal all allies.'
				}
			]
		}),
		katzelia: JSON.stringify({
			charge_attack: { description: 'Deals massive Wind damage.' },
			skills: [
				{
					name: 'Earth Shield',
					description: 'Grant wind defense, mitigation, and debuff immunity.'
				}
			]
		})
	};

	return [
		env.DB.prepare(
			`INSERT INTO "characters" ("id", "name", "element", "version", "notes", "is_owned", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, '', 0, NULL, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "version" = excluded."version", "updated_at" = excluded."updated_at"`
		).bind(37, 'Seofon', 'Wind', 'Eternal', now, now),
		env.DB.prepare(
			`INSERT INTO "characters" ("id", "name", "element", "version", "notes", "is_owned", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, '', 0, NULL, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "version" = excluded."version", "updated_at" = excluded."updated_at"`
		).bind(163, 'Estarriola', 'Wind', 'Evoker', now, now),
		env.DB.prepare(
			`INSERT INTO "characters" ("id", "name", "element", "version", "notes", "is_owned", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, '', 0, NULL, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "version" = excluded."version", "updated_at" = excluded."updated_at"`
		).bind(166, 'Katzelia', 'Wind', 'Evoker', now, now),
		env.DB.prepare(
			`INSERT INTO "characters" ("id", "name", "element", "version", "notes", "is_owned", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, '', 0, NULL, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "version" = excluded."version", "updated_at" = excluded."updated_at"`
		).bind(199, 'Yurius', 'Wind', 'Standard', now, now),
		env.DB.prepare(
			`INSERT INTO "characters" ("id", "name", "element", "version", "notes", "is_owned", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, '', 0, NULL, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "version" = excluded."version", "updated_at" = excluded."updated_at"`
		).bind(335, 'Narmaya (Grand)', 'Wind', 'Grand', now, now),
		env.DB.prepare(
			`INSERT INTO "weapons" ("id", "name", "element", "type", "series", "is_highlander_eligible", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, ?, 1, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "type" = excluded."type", "series" = excluded."series", "updated_at" = excluded."updated_at"`
		).bind(844, 'Staff of Repudiation', 'Water', 'Staff', 'Dark Opus', now, now),
		env.DB.prepare(
			`INSERT INTO "weapons" ("id", "name", "element", "type", "series", "is_highlander_eligible", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, ?, 1, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "type" = excluded."type", "series" = excluded."series", "updated_at" = excluded."updated_at"`
		).bind(7, 'Joyeuse', 'Wind', 'Sword', 'Other', now, now),
		env.DB.prepare(
			`INSERT INTO "weapons" ("id", "name", "element", "type", "series", "is_highlander_eligible", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, ?, 1, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "type" = excluded."type", "series" = excluded."series", "updated_at" = excluded."updated_at"`
		).bind(20, 'Seven-Star Sword Ventus', 'Wind', 'Sword', 'Other', now, now),
		env.DB.prepare(
			`INSERT INTO "summons" ("id", "name", "element", "series", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "series" = excluded."series", "updated_at" = excluded."updated_at"`
		).bind(20, 'Tiamat Omega', 'Wind', 'Omega', now, now),
		env.DB.prepare(
			'UPDATE "characters" SET "is_owned" = 1, "wiki_details" = CASE "id" WHEN 199 THEN ? WHEN 335 THEN ? WHEN 37 THEN ? WHEN 163 THEN ? WHEN 166 THEN ? ELSE "wiki_details" END, "updated_at" = ? WHERE "id" IN (37, 163, 166, 199, 335)'
		).bind(wikiDetails.yurius, wikiDetails.narmaya, wikiDetails.seofon, wikiDetails.estarriola, wikiDetails.katzelia, now),
		env.DB.prepare(
			'INSERT INTO "weapon_copies" ("id", "weapon_id", "stars", "transcendence_level", "quantity", "awakening_type", "awakening_level", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(1, 844, 5, 5, 1, 'Attack', 9, 'Wind Opus Staff 250', now, now),
		env.DB.prepare(
			'INSERT INTO "weapon_copies" ("id", "weapon_id", "stars", "transcendence_level", "quantity", "awakening_type", "awakening_level", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(2, 7, 3, 0, 1, 'None', 0, 'Joyeuse', now, now),
		env.DB.prepare(
			'INSERT INTO "weapon_copies" ("id", "weapon_id", "stars", "transcendence_level", "quantity", "awakening_type", "awakening_level", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(3, 20, 3, 0, 1, 'None', 0, 'Seven-Star Sword', now, now),
		env.DB.prepare(
			'INSERT INTO "summon_copies" ("id", "summon_id", "stars", "transcendence_level", "quantity", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(1, 20, 5, 5, 1, 'Tiamat Omega 250', now, now),
		env.DB.prepare(
			'INSERT INTO "grids" ("id", "name", "element", "category", "highlander_enabled", "highlander_reason", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(1, 'Wind Omega Test Grid', 'Wind', 'FA', 0, '', now, now),
		env.DB.prepare(
			'INSERT INTO "grid_weapons" ("grid_id", "slot_type", "slot_index", "weapon_id", "weapon_copy_id", "stars", "transcendence_level", "augmentation", "key_skill_2", "key_skill_3") VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)'
		).bind(1, 'mainhand', 0, 7, 2, 3, 0, null, null),
		env.DB.prepare(
			'INSERT INTO "grid_weapons" ("grid_id", "slot_type", "slot_index", "weapon_id", "weapon_copy_id", "stars", "transcendence_level", "augmentation", "key_skill_2", "key_skill_3") VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)'
		).bind(1, 'basic', 0, 844, 1, 5, 5, 'α Pendulum (Gamma Cap Up)', 'Stamina'),
		env.DB.prepare(
			'INSERT INTO "grid_weapons" ("grid_id", "slot_type", "slot_index", "weapon_id", "weapon_copy_id", "stars", "transcendence_level", "augmentation", "key_skill_2", "key_skill_3") VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)'
		).bind(1, 'basic', 1, 20, 3, 3, 0, null, null),
		env.DB.prepare(
			'INSERT INTO "grid_summons" ("grid_id", "slot_type", "slot_index", "summon_id", "summon_copy_id", "stars", "transcendence_level") VALUES (?, ?, ?, ?, ?, ?, ?)'
		).bind(1, 'main', 0, 20, 1, 5, 5),
		env.DB.prepare(
			'INSERT INTO "grid_summons" ("grid_id", "slot_type", "slot_index", "summon_id", "summon_copy_id", "stars", "transcendence_level") VALUES (?, ?, ?, ?, ?, ?, ?)'
		).bind(1, 'friend', 0, 20, null, 5, 0),
		env.DB.prepare(
			'INSERT INTO "teams" ("id", "name", "element", "type", "mc_class", "mc_skills", "mc_notes", "mainhand_note", "grid_id", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(1, 'Wind FA Siete Team', 'Wind', 'FA', 'Yamato', '["Twin Blade Burst", "Abyssal Blade", "Iaido"]', 'Simulated Yamato setup', 'Joyeuse mainhand', 1, 'Siete HL Omen Check Team', now, now),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(1, 199, 0, 1, 'Standard'),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(1, 335, 1, 1, 'Standard'),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(1, 37, 2, 1, 'Standard'),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(1, 163, 3, 0, 'Swap Target'),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(1, 166, 4, 0, 'Standard')
	];
}

export async function resetDatabaseCopyState(env: { DB: D1Database }) {
	await env.DB.batch(buildResetCopyStateStatements(env));
	return {
		success: true,
		action: 'clear' as const,
		completed_at: new Date().toISOString()
	};
}

export async function seedDatabaseDummyData(env: { DB: D1Database }) {
	const statements = [...buildResetCopyStateStatements(env), ...buildSeedDummyDataStatements(env)];
	await env.DB.batch(statements);
	return {
		success: true,
		action: 'seed' as const,
		completed_at: new Date().toISOString(),
		seeded: {
			grid: 'Wind Omega Test Grid',
			team: 'Wind FA Siete Team',
			owned_characters: ['Yurius', 'Narmaya (Grand)', 'Seofon', 'Estarriola', 'Katzelia'],
			weapon_copies: ['Staff of Repudiation', 'Joyeuse', 'Seven-Star Sword Ventus'],
			summon_copies: ['Tiamat Omega']
		}
	};
}

export async function restoreDatabaseBackup(env: { DB: D1Database }, body: RestoreRequest) {
	if (body.confirmation !== RESTORE_CONFIRMATION || body.allow_destructive_restore !== true) {
		return {
			status: 400,
			body: {
				success: false,
				error: `Type ${RESTORE_CONFIRMATION} and enable destructive restore to continue.`
			}
		};
	}

	const validation = validateBackupPayload(body.backup);
	if (!validation.ok) {
		return { status: validation.status, body: { success: false, error: validation.error } };
	}

	const backup = validation.backup;
	const statements = [...buildDeleteStatements(env), ...buildInsertStatements(env, backup)];
	await env.DB.batch(statements);

	return {
		status: 200,
		body: {
			success: true,
			restored_at: new Date().toISOString(),
			backup_generated_at: backup.meta.generated_at,
			table_counts: backup.summary.table_counts,
			total_rows: backup.summary.total_rows
		}
	};
}
