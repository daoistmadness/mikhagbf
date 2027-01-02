import { eq, getTableColumns, inArray, sql } from 'drizzle-orm';
import type { AnySQLiteColumn, AnySQLiteTable } from 'drizzle-orm/sqlite-core';
import type { AppDb } from '../auth';
import { executeAtomicBatch } from '../db-batch';
import {
	teamCharacters, teams, gridWeapons, gridSummons, grids,
	recurringTaskStatuses, recurringTaskCustomizations,
	weaponCopies, summonCopies, characterOwnership, accountProfile,
	uniteAndFight, eternals, evokers, sandboxZones, proudQuests,
	characters, weapons, summons
} from '../../db/schema';

export const BACKUP_TYPE = 'mikhagbf_user_backup';
export const BACKUP_SCHEMA_VERSION = 9;
const SUPPORTED_BACKUP_SCHEMA_VERSIONS = [BACKUP_SCHEMA_VERSION, 8, 7] as const;
export const RESTORE_CONFIRMATION = 'RESTORE FULL DATABASE BACKUP';
export const CLEAR_COPY_STATE_CONFIRMATION = 'DELETE ALL ACCOUNT COPY STATE';
export const SEED_DUMMY_DATA_CONFIRMATION = 'SEED DUMMY TEST DATA';

type TableDefinition = {
	name: string;
	columns: readonly string[];
};

export const BACKUP_TABLES = [
	{
		name: 'weapon_copies',
		columns: [
			'id',
			'user_id',
			'weapon_id',
			'stars',
			'awakening_type',
			'awakening_level',
			'transcendence_level',
			'quantity',
			'notes',
			'plus_marks',
			'ax_skills',
			'skill_level',
			'is_favorite',
			'created_at',
			'updated_at'
		]
	},
	{
		name: 'summon_copies',
		columns: ['id', 'user_id', 'summon_id', 'stars', 'quantity', 'transcendence_level', 'notes', 'plus_marks', 'sub_aura_relevance', 'is_favorite', 'created_at', 'updated_at']
	},
	{
		name: 'grids',
		columns: [
			'id',
			'user_id',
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
			'user_id',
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
		name: 'recurring_task_statuses',
		columns: [
			'id',
			'user_id',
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
			'user_id',
			'template_id',
			'is_enabled',
			'custom_priority',
			'custom_notes',
			'created_at',
			'updated_at'
		]
	},
	{
		name: 'account_profile',
		columns: ['user_id', 'rank', 'default_mc_class', 'master_level', 'hard_mode_unlocked', 'notes', 'updated_at']
	},
	{
		name: 'unite_and_fight',
		columns: ['user_id', 'tier', 'updated_at']
	},
	{
		name: 'eternals',
		columns: ['id', 'user_id', 'name', 'obtained', 'uncap_stage', 'revenant_weapon', 'revenant_weapon_flb', 'transcendence_stage', 'updated_at']
	},
	{
		name: 'evokers',
		columns: ['id', 'user_id', 'name', 'obtained', 'uncap_stage', 'sephira_domain', 'nwf_weapon_stage', 'updated_at']
	},
	{
		name: 'sandbox_zones',
		columns: ['id', 'user_id', 'name', 'element', 'unlocked', 'boss_cleared', 'host_materials_farmed', 'updated_at']
	},
	{
		name: 'proud_quests',
		columns: ['id', 'user_id', 'name', 'cleared', 'updated_at']
	},
	{
		name: 'character_ownership',
		columns: [
			'id',
			'user_id',
			'character_id',
			'is_owned',
			'notes',
			'level',
			'awakening_type',
			'awakening_level',
			'emp_notes',
			'ring_earring_notes',
			'role_tags',
			'is_favorite',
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
	'account_profile',
	'unite_and_fight',
	'eternals',
	'evokers',
	'sandbox_zones',
	'proud_quests',
	'character_ownership',
	'weapon_copies',
	'summon_copies',
	'teams',
	'grids'
] as const;

const INSERT_ORDER = [
	'account_profile',
	'unite_and_fight',
	'eternals',
	'evokers',
	'sandbox_zones',
	'proud_quests',
	'character_ownership',
	'weapon_copies',
	'summon_copies',
	'grids',
	'grid_weapons',
	'grid_summons',
	'teams',
	'team_characters',
	'recurring_task_statuses',
	'recurring_task_customizations'
] as const;

const MAX_BIND_PARAMETERS = 90;

type BackupTableName = (typeof BACKUP_TABLES)[number]['name'];
type BackupScalar = string | number | boolean | null;
type BackupRow = Record<string, BackupScalar>;
type BackupTables = Record<BackupTableName, BackupRow[]>;
type BackupSchemaVersion = (typeof SUPPORTED_BACKUP_SCHEMA_VERSIONS)[number];

const BACKUP_SCHEMA_TABLES: Record<BackupTableName, AnySQLiteTable> = {
	weapon_copies: weaponCopies,
	summon_copies: summonCopies,
	grids,
	grid_weapons: gridWeapons,
	grid_summons: gridSummons,
	teams,
	team_characters: teamCharacters,
	recurring_task_statuses: recurringTaskStatuses,
	recurring_task_customizations: recurringTaskCustomizations,
	account_profile: accountProfile,
	unite_and_fight: uniteAndFight,
	eternals,
	evokers,
	sandbox_zones: sandboxZones,
	proud_quests: proudQuests,
	character_ownership: characterOwnership
};

const BACKUP_COLUMN_DEFINITIONS = new Map<BackupTableName, Map<string, AnySQLiteColumn>>(
	BACKUP_TABLES.map((table) => [
		table.name,
		new Map(Object.values(getTableColumns(BACKUP_SCHEMA_TABLES[table.name])).map((column) => [column.name, column]))
	] as const)
);

export type ResetAction = 'clear' | 'seed';

export type ResetRequest = {
	action?: unknown;
	confirmation?: unknown;
};

export type BackupPayload = {
	meta: {
		backup_type: typeof BACKUP_TYPE;
		schema_version: BackupSchemaVersion;
		user_id: string;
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

function isBackupCell(tableName: BackupTableName, columnName: string, value: unknown): value is BackupScalar {
	const column = BACKUP_COLUMN_DEFINITIONS.get(tableName)?.get(columnName);
	if (!column) return false;
	if (value === null) return !column.notNull;
	if (column.dataType === 'boolean') return typeof value === 'boolean' || value === 0 || value === 1;
	if (column.dataType === 'number int53') return typeof value === 'number' && Number.isSafeInteger(value);
	if (column.dataType === 'string enum') {
		if (tableName === 'weapon_copies' && columnName === 'awakening_type') return typeof value === 'string';
		return typeof value === 'string' && column.enumValues?.includes(value) === true;
	}
	if (column.dataType === 'object json') {
		if (typeof value !== 'string') return false;
		try {
			const parsed: unknown = JSON.parse(value);
			return tableName !== 'teams' || columnName !== 'mc_skills' || (Array.isArray(parsed) && parsed.every((skill) => typeof skill === 'string'));
		} catch {
			return false;
		}
	}
	return column.dataType === 'string' && typeof value === 'string';
}

const BACKUP_V7_COLUMN_ALIASES: Partial<Record<BackupTableName, Record<string, string>>> = {
	eternals: {
		domain_weapon: 'revenant_weapon',
		domain_weapon_flb: 'revenant_weapon_flb'
	},
	evokers: {
		domain_summon: 'sephira_domain',
		providence_key_stage: 'nwf_weapon_stage'
	}
};

// Columns added in v9 that are absent in v7 and v8 backups — supply safe defaults on restore
const PRE_V9_COLUMN_DEFAULTS: Partial<Record<BackupTableName, Record<string, BackupScalar>>> = {
	weapon_copies: { plus_marks: 0, ax_skills: '', skill_level: 1, is_favorite: false },
	summon_copies: { plus_marks: 0, sub_aura_relevance: false, is_favorite: false },
	character_ownership: {} // not present in v8 at all — handled by empty rows
};

// Copy columns emitted by the v7 and v8 exporters.
const PRE_V9_COLUMN_OVERRIDES: Partial<Record<BackupTableName, readonly string[]>> = {
	weapon_copies: [
		'id', 'user_id', 'weapon_id', 'stars', 'awakening_type', 'awakening_level',
		'transcendence_level', 'quantity', 'notes', 'created_at', 'updated_at'
	],
	summon_copies: ['id', 'user_id', 'summon_id', 'stars', 'quantity', 'transcendence_level', 'notes', 'created_at', 'updated_at'],
	character_ownership: [] // not in v8 backup at all
};

function expectedColumnsForBackupVersion(table: TableDefinition, schemaVersion: BackupSchemaVersion) {
	if (schemaVersion < 9 && !(schemaVersion === 7 && table.name === 'character_ownership')) {
		const override = PRE_V9_COLUMN_OVERRIDES[table.name as BackupTableName];
		if (override !== undefined) return override;
	}
	const aliases = schemaVersion === 7 ? BACKUP_V7_COLUMN_ALIASES[table.name as BackupTableName] : undefined;
	if (!aliases) return table.columns;

	const aliasEntries = Object.entries(aliases);
	return table.columns.map((column) => aliasEntries.find(([, currentColumn]) => currentColumn === column)?.[0] ?? column);
}

function scopedSelectSql(tableName: BackupTableName) {
	if (tableName === 'grid_weapons' || tableName === 'grid_summons') {
		return ` WHERE "grid_id" IN (SELECT "id" FROM "grids" WHERE "user_id" = ?)`;
	}
	if (tableName === 'team_characters') {
		return ` WHERE "team_id" IN (SELECT "id" FROM "teams" WHERE "user_id" = ?)`;
	}
	return ` WHERE "user_id" = ?`;
}

async function selectTableRows(env: { DB: D1Database }, table: TableDefinition, userId: string) {
	const columns = table.columns.map(quotedIdentifier).join(', ');
	const result = await env.DB.prepare(`SELECT ${columns} FROM ${quotedIdentifier(table.name)}${scopedSelectSql(table.name as BackupTableName)}`).bind(userId).all<BackupRow>();
	return (result.results ?? []).map((row) => {
		const normalized: BackupRow = {};
		for (const column of table.columns) {
			const value = row[column];
			normalized[column] = isBackupScalar(value) ? value : null;
		}
		return normalized;
	});
}

export async function getBackupStatus(env: { DB: D1Database }, userId: string) {
	const table_counts = emptyCounts();

	for (const table of BACKUP_TABLES) {
		const result = await env.DB.prepare(
			`SELECT COUNT(*) AS count FROM ${quotedIdentifier(table.name)}${scopedSelectSql(table.name)}`
		).bind(userId).first<{ count: number }>();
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

export async function buildDatabaseBackup(env: { DB: D1Database }, userId: string): Promise<BackupPayload> {
	const tables = emptyTables();
	const table_counts = emptyCounts();

	for (const table of BACKUP_TABLES) {
		const rows = await selectTableRows(env, table, userId);
		tables[table.name] = rows;
		table_counts[table.name] = rows.length;
	}

	const total_rows = Object.values(table_counts).reduce((total, count) => total + count, 0);

	return {
		meta: {
			backup_type: BACKUP_TYPE,
			schema_version: BACKUP_SCHEMA_VERSION,
			user_id: userId,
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

	if (!SUPPORTED_BACKUP_SCHEMA_VERSIONS.includes(meta.schema_version as BackupSchemaVersion)) {
		return { ok: false, status: 400, error: 'Backup schema version is not supported by this application.' };
	}
	const schemaVersion = meta.schema_version as BackupSchemaVersion;

	if (typeof meta.user_id !== 'string' || !meta.user_id) {
		return { ok: false, status: 400, error: 'Backup is missing user scope metadata.' };
	}

	const expectedNames = BACKUP_TABLES.map((table) => table.name);
	const actualNames = Object.keys(tables).sort();
	// v7 and v8 backups are missing character_ownership — accept if all legacy tables present
	const legacyTablesExpected = expectedNames.filter((n) => n !== 'character_ownership');
	const isLegacyMissingOwnership = schemaVersion < 9 && actualNames.join('|') === [...legacyTablesExpected].sort().join('|');
	if (!isLegacyMissingOwnership && actualNames.join('|') !== [...expectedNames].sort().join('|')) {
		return { ok: false, status: 400, error: 'Backup tables do not match the current database schema.' };
	}

	const normalizedTables = emptyTables();

	for (const table of BACKUP_TABLES) {
		// Preserve ownership when supplied by a v7 backup that uses the extended table set.
		if (table.name === 'character_ownership' && (schemaVersion === 8 || isLegacyMissingOwnership)) {
			normalizedTables[table.name] = [];
			continue;
		}

		const rows = tables[table.name];
		if (!Array.isArray(rows)) {
			return { ok: false, status: 400, error: `Backup table ${table.name} must be an array.` };
		}

		const expectedColumns = [...expectedColumnsForBackupVersion(table, schemaVersion)].sort().join('|');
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

			const aliases = schemaVersion === 7 ? BACKUP_V7_COLUMN_ALIASES[table.name] ?? {} : {};
			const legacyDefaults = schemaVersion < 9 ? PRE_V9_COLUMN_DEFAULTS[table.name as BackupTableName] ?? {} : {};
			const normalizedRow: BackupRow = {};
			for (const column of table.columns) {
				const aliasColumn = Object.entries(aliases).find(([, currentColumn]) => currentColumn === column)?.[0];
				const hasColumn = Object.prototype.hasOwnProperty.call(row, column);
				const hasAliasColumn = aliasColumn ? Object.prototype.hasOwnProperty.call(row, aliasColumn) : false;
				const hasDefault = Object.prototype.hasOwnProperty.call(legacyDefaults, column);
				const cell = hasColumn ? row[column] : hasAliasColumn && aliasColumn ? row[aliasColumn] : hasDefault ? legacyDefaults[column] : undefined;
				if (!isBackupCell(table.name, column, cell)) {
					return {
						ok: false,
						status: 400,
						error: `Backup table ${table.name} contains values that do not match the database schema.`
					};
				}
				normalizedRow[column] = cell;
			}
			if ((table.columns as readonly string[]).includes('user_id') && normalizedRow.user_id !== meta.user_id) {
				return {
					ok: false,
					status: 400,
					error: `Backup table ${table.name} contains rows outside the backup user scope.`
				};
			}
			normalizedRows.push(normalizedRow);
		}

		normalizedTables[table.name] = normalizedRows;
	}

	// Restored relationships must resolve within the same account snapshot.
	const gridIds = new Set(normalizedTables.grids.map((row) => row.id));
	const teamIds = new Set(normalizedTables.teams.map((row) => row.id));
	const weaponCopyIds = new Set(normalizedTables.weapon_copies.map((row) => row.id));
	const summonCopyIds = new Set(normalizedTables.summon_copies.map((row) => row.id));
	const weaponCopiesById = new Map(normalizedTables.weapon_copies.map((row) => [row.id, row]));
	const summonCopiesById = new Map(normalizedTables.summon_copies.map((row) => [row.id, row]));
	if (
		normalizedTables.teams.some((row) => row.grid_id !== null && !gridIds.has(row.grid_id)) ||
		normalizedTables.team_characters.some((row) => !teamIds.has(row.team_id)) ||
		normalizedTables.grid_weapons.some((row) => !gridIds.has(row.grid_id) || (row.weapon_copy_id !== null && !weaponCopyIds.has(row.weapon_copy_id))) ||
		normalizedTables.grid_summons.some((row) => !gridIds.has(row.grid_id) || (row.summon_copy_id !== null && !summonCopyIds.has(row.summon_copy_id)))
	) {
		return { ok: false, status: 400, error: 'Backup contains relationships outside the backup user scope.' };
	}
	if (
		normalizedTables.grid_weapons.some((row) => {
			if (row.weapon_copy_id === null) return false;
			const copy = weaponCopiesById.get(row.weapon_copy_id);
			return !copy || row.weapon_id !== copy.weapon_id || row.stars !== copy.stars;
		}) ||
		normalizedTables.grid_summons.some((row) => {
			if (row.summon_copy_id === null) return false;
			const copy = summonCopiesById.get(row.summon_copy_id);
			return !copy || row.summon_id !== copy.summon_id || row.stars !== copy.stars;
		})
	) {
		return { ok: false, status: 400, error: 'Backup grid slots must match their selected copy.' };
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
				user_id: typeof meta.user_id === 'string' ? meta.user_id : '',
				generated_at: typeof meta.generated_at === 'string' ? meta.generated_at : '',
				source: 'cloudflare-d1',
				table_order: BACKUP_TABLES.map((table) => table.name)
			},
			summary: { total_rows, table_counts },
			tables: normalizedTables
		}
	};
}

function scopedDeleteSql(tableName: BackupTableName) {
	if (tableName === 'grid_weapons' || tableName === 'grid_summons') {
		return `DELETE FROM ${quotedIdentifier(tableName)} WHERE "grid_id" IN (SELECT "id" FROM "grids" WHERE "user_id" = ?)`;
	}
	if (tableName === 'team_characters') {
		return `DELETE FROM ${quotedIdentifier(tableName)} WHERE "team_id" IN (SELECT "id" FROM "teams" WHERE "user_id" = ?)`;
	}
	return `DELETE FROM ${quotedIdentifier(tableName)} WHERE "user_id" = ?`;
}

function buildDeleteStatements(env: { DB: D1Database }, userId: string) {
	return DELETE_ORDER.map((tableName) =>
		env.DB.prepare(scopedDeleteSql(tableName)).bind(userId)
	);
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
	'weapon_copies',
	'summon_copies',
	'teams',
	'grids'
] as const;

function buildResetCopyStateStatements(env: { DB: D1Database }, userId: string) {
	const statements: D1PreparedStatement[] = COPY_STATE_DELETE_ORDER.map((tableName) =>
		env.DB.prepare(scopedDeleteSql(tableName as BackupTableName)).bind(userId)
	);

	statements.push(
		env.DB.prepare(
			'UPDATE "account_profile" SET "rank" = NULL, "default_mc_class" = NULL, "master_level" = NULL, "hard_mode_unlocked" = 0, "notes" = NULL WHERE "user_id" = ?'
		).bind(userId),
		env.DB.prepare('UPDATE "unite_and_fight" SET "tier" = NULL WHERE "user_id" = ?').bind(userId),
		env.DB.prepare(
			'UPDATE "eternals" SET "obtained" = 0, "uncap_stage" = 0, "revenant_weapon" = 0, "revenant_weapon_flb" = 0, "transcendence_stage" = 0 WHERE "user_id" = ?'
		).bind(userId),
		env.DB.prepare(
			'UPDATE "evokers" SET "obtained" = 0, "uncap_stage" = 0, "sephira_domain" = 0, "nwf_weapon_stage" = 0 WHERE "user_id" = ?'
		).bind(userId),
		env.DB.prepare(
			'UPDATE "sandbox_zones" SET "unlocked" = 0, "boss_cleared" = 0, "host_materials_farmed" = 0 WHERE "user_id" = ?'
		).bind(userId),
		env.DB.prepare('UPDATE "proud_quests" SET "cleared" = 0 WHERE "user_id" = ?').bind(userId)
	);

	return statements;
}

function buildSeedDummyDataStatements(env: { DB: D1Database }, userId: string) {
	const now = Date.now();
	const idBase = Array.from(userId).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 1_000_000, 0) * 100 + 1_000_000;
	const weaponCopyIds = [idBase + 1, idBase + 2, idBase + 3];
	const summonCopyId = idBase + 4;
	const gridId = idBase + 5;
	const teamId = idBase + 6;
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
			`INSERT INTO "characters" ("id", "name", "element", "version", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, NULL, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "version" = excluded."version", "updated_at" = excluded."updated_at"`
		).bind(37, 'Seofon', 'Wind', 'Eternal', now, now),
		env.DB.prepare(
			`INSERT INTO "characters" ("id", "name", "element", "version", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, NULL, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "version" = excluded."version", "updated_at" = excluded."updated_at"`
		).bind(163, 'Estarriola', 'Wind', 'Evoker', now, now),
		env.DB.prepare(
			`INSERT INTO "characters" ("id", "name", "element", "version", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, NULL, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "version" = excluded."version", "updated_at" = excluded."updated_at"`
		).bind(166, 'Katzelia', 'Wind', 'Evoker', now, now),
		env.DB.prepare(
			`INSERT INTO "characters" ("id", "name", "element", "version", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, NULL, ?, ?)
			 ON CONFLICT("id") DO UPDATE SET "name" = excluded."name", "element" = excluded."element", "version" = excluded."version", "updated_at" = excluded."updated_at"`
		).bind(199, 'Yurius', 'Wind', 'Standard', now, now),
		env.DB.prepare(
			`INSERT INTO "characters" ("id", "name", "element", "version", "wiki_details", "created_at", "updated_at")
			 VALUES (?, ?, ?, ?, NULL, ?, ?)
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
			'UPDATE "characters" SET "wiki_details" = CASE "id" WHEN 199 THEN ? WHEN 335 THEN ? WHEN 37 THEN ? WHEN 163 THEN ? WHEN 166 THEN ? ELSE "wiki_details" END, "updated_at" = ? WHERE "id" IN (37, 163, 166, 199, 335)'
		).bind(wikiDetails.yurius, wikiDetails.narmaya, wikiDetails.seofon, wikiDetails.estarriola, wikiDetails.katzelia, now),
		env.DB.prepare(
			`INSERT INTO "character_ownership" ("user_id", "character_id", "is_owned", "notes", "updated_at")
			 VALUES (?, 37, 1, '', ?), (?, 163, 1, '', ?), (?, 166, 1, '', ?), (?, 199, 1, '', ?), (?, 335, 1, '', ?)
			 ON CONFLICT("user_id", "character_id") DO UPDATE SET "is_owned" = 1, "updated_at" = excluded."updated_at"`
		).bind(userId, now, userId, now, userId, now, userId, now, userId, now),
		env.DB.prepare(
			'INSERT INTO "weapon_copies" ("id", "user_id", "weapon_id", "stars", "transcendence_level", "quantity", "awakening_type", "awakening_level", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(weaponCopyIds[0], userId, 844, 5, 5, 1, 'Attack', 9, 'Wind Opus Staff 250', now, now),
		env.DB.prepare(
			'INSERT INTO "weapon_copies" ("id", "user_id", "weapon_id", "stars", "transcendence_level", "quantity", "awakening_type", "awakening_level", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(weaponCopyIds[1], userId, 7, 3, 0, 1, 'None', 0, 'Joyeuse', now, now),
		env.DB.prepare(
			'INSERT INTO "weapon_copies" ("id", "user_id", "weapon_id", "stars", "transcendence_level", "quantity", "awakening_type", "awakening_level", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(weaponCopyIds[2], userId, 20, 3, 0, 1, 'None', 0, 'Seven-Star Sword', now, now),
		env.DB.prepare(
			'INSERT INTO "summon_copies" ("id", "user_id", "summon_id", "stars", "transcendence_level", "quantity", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(summonCopyId, userId, 20, 5, 5, 1, 'Tiamat Omega 250', now, now),
		env.DB.prepare(
			'INSERT INTO "grids" ("id", "user_id", "name", "element", "category", "highlander_enabled", "highlander_reason", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(gridId, userId, 'Wind Omega Test Grid', 'Wind', 'FA', 0, '', now, now),
		env.DB.prepare(
			'INSERT INTO "grid_weapons" ("grid_id", "slot_type", "slot_index", "weapon_id", "weapon_copy_id", "stars", "transcendence_level", "augmentation", "key_skill_2", "key_skill_3") VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)'
		).bind(gridId, 'mainhand', 0, 7, weaponCopyIds[1], 3, 0, null, null),
		env.DB.prepare(
			'INSERT INTO "grid_weapons" ("grid_id", "slot_type", "slot_index", "weapon_id", "weapon_copy_id", "stars", "transcendence_level", "augmentation", "key_skill_2", "key_skill_3") VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)'
		).bind(gridId, 'basic', 0, 844, weaponCopyIds[0], 5, 5, 'α Pendulum (Gamma Cap Up)', 'Stamina'),
		env.DB.prepare(
			'INSERT INTO "grid_weapons" ("grid_id", "slot_type", "slot_index", "weapon_id", "weapon_copy_id", "stars", "transcendence_level", "augmentation", "key_skill_2", "key_skill_3") VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)'
		).bind(gridId, 'basic', 1, 20, weaponCopyIds[2], 3, 0, null, null),
		env.DB.prepare(
			'INSERT INTO "grid_summons" ("grid_id", "slot_type", "slot_index", "summon_id", "summon_copy_id", "stars", "transcendence_level") VALUES (?, ?, ?, ?, ?, ?, ?)'
		).bind(gridId, 'main', 0, 20, summonCopyId, 5, 5),
		env.DB.prepare(
			'INSERT INTO "grid_summons" ("grid_id", "slot_type", "slot_index", "summon_id", "summon_copy_id", "stars", "transcendence_level") VALUES (?, ?, ?, ?, ?, ?, ?)'
		).bind(gridId, 'friend', 0, 20, null, 5, 0),
		env.DB.prepare(
			'INSERT INTO "teams" ("id", "user_id", "name", "element", "type", "mc_class", "mc_skills", "mc_notes", "mainhand_note", "grid_id", "notes", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
		).bind(teamId, userId, 'Wind FA Siete Team', 'Wind', 'FA', 'Yamato', '["Twin Blade Burst", "Abyssal Blade", "Iaido"]', 'Simulated Yamato setup', 'Joyeuse mainhand', gridId, 'Siete HL Omen Check Team', now, now),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(teamId, 199, 0, 1, 'Standard'),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(teamId, 335, 1, 1, 'Standard'),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(teamId, 37, 2, 1, 'Standard'),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(teamId, 163, 3, 0, 'Swap Target'),
		env.DB.prepare(
			'INSERT INTO "team_characters" ("team_id", "character_id", "slot_index", "is_essential", "slot_role") VALUES (?, ?, ?, ?, ?)'
		).bind(teamId, 166, 4, 0, 'Standard')
	];
}

export async function resetDatabaseCopyState(env: { DB: D1Database }, userId: string): Promise<void> {
	await env.DB.batch(buildResetCopyStateStatements(env, userId));
}

export async function seedDatabaseDummyData(env: { DB: D1Database }, userId: string) {
	const now = Date.now();
	const statements = [
		...buildResetCopyStateStatements(env, userId),
		...buildSeedDummyDataStatements(env, userId),
		...buildRegistryHeadInvalidationStatements(env, ['characters', 'weapons', 'summons'], now)
	];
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

function buildRegistryHeadInvalidationStatements(
	env: { DB: D1Database },
	types: readonly string[],
	now: number
) {
	return types.map((type) => env.DB.prepare(
		`INSERT INTO "registry_sync_heads" ("registry_type", "revision", "content_checksum", "publication_id", "target_origin", "updated_at")
		 VALUES (?, 1, NULL, NULL, NULL, ?)
		 ON CONFLICT("registry_type") DO UPDATE SET
		 "revision" = "revision" + 1,
		 "content_checksum" = NULL,
		 "publication_id" = NULL,
		 "target_origin" = NULL,
		 "updated_at" = excluded."updated_at"`
	).bind(type, now));
}

export async function restoreDatabaseBackup(env: { DB: D1Database }, userId: string, body: RestoreRequest) {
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
	if (backup.meta.user_id !== userId) {
		return {
			status: 400,
			body: {
				success: false,
				error: 'Backup belongs to a different user and cannot be imported into this account.'
			}
		};
	}

	const now = Date.now();
	const statements = [
		...buildDeleteStatements(env, userId),
		...buildInsertStatements(env, backup),
		...buildRegistryHeadInvalidationStatements(env, ['characters', 'weapons', 'summons'], now)
	];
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

function buildResetUserStatements(db: AppDb, userId: string, now = Date.now()): any[] {
	return [
		db.delete(teamCharacters).where(
			inArray(
				teamCharacters.teamId,
				db.select({ id: teams.id }).from(teams).where(eq(teams.userId, userId))
			)
		),
		db.delete(gridSummons).where(
			inArray(
				gridSummons.gridId,
				db.select({ id: grids.id }).from(grids).where(eq(grids.userId, userId))
			)
		),
		db.delete(gridWeapons).where(
			inArray(
				gridWeapons.gridId,
				db.select({ id: grids.id }).from(grids).where(eq(grids.userId, userId))
			)
		),
		db.delete(recurringTaskStatuses).where(eq(recurringTaskStatuses.userId, userId)),
		db.delete(recurringTaskCustomizations).where(eq(recurringTaskCustomizations.userId, userId)),
		db.delete(weaponCopies).where(eq(weaponCopies.userId, userId)),
		db.delete(summonCopies).where(eq(summonCopies.userId, userId)),
		db.delete(characterOwnership).where(eq(characterOwnership.userId, userId)),
		db.delete(teams).where(eq(teams.userId, userId)),
		db.delete(grids).where(eq(grids.userId, userId)),
		db.update(accountProfile).set({
			rank: null,
			defaultMcClass: null,
			masterLevel: null,
			hardModeUnlocked: 0,
			notes: null,
			updatedAt: now,
		}).where(eq(accountProfile.userId, userId)),
		db.update(uniteAndFight).set({ tier: null, updatedAt: now }).where(eq(uniteAndFight.userId, userId)),
		db.update(eternals).set({
			obtained: 0,
			uncapStage: 0,
			revenantWeapon: 0,
			revenantWeaponFlb: 0,
			transcendenceStage: 0,
			updatedAt: now,
		}).where(eq(eternals.userId, userId)),
		db.update(evokers).set({
			obtained: 0,
			uncapStage: 0,
			sephiraDomain: 0,
			nwfWeaponStage: 0,
			updatedAt: now,
		}).where(eq(evokers.userId, userId)),
		db.update(sandboxZones).set({ unlocked: 0, bossCleared: 0, hostMaterialsFarmed: 0, updatedAt: now }).where(eq(sandboxZones.userId, userId)),
		db.update(proudQuests).set({ cleared: 0, updatedAt: now }).where(eq(proudQuests.userId, userId)),
	];
}

export async function resetUserData(db: AppDb, userId: string): Promise<void> {
	await executeAtomicBatch(db, buildResetUserStatements(db, userId));
}

async function getCharacterIdByName(db: AppDb, name: string): Promise<number> {
	const row = await db.select({ id: characters.id }).from(characters).where(eq(characters.name, name)).get();
	if (!row) throw new Error(`Character not found in registry: ${name}`);
	return row.id;
}

async function getWeaponIdByName(db: AppDb, name: string): Promise<number> {
	const row = await db.select({ id: weapons.id }).from(weapons).where(eq(weapons.name, name)).get();
	if (!row) throw new Error(`Weapon not found in registry: ${name}`);
	return row.id;
}

async function getSummonIdByName(db: AppDb, name: string): Promise<number> {
	const row = await db.select({ id: summons.id }).from(summons).where(eq(summons.name, name)).get();
	if (!row) throw new Error(`Summon not found in registry: ${name}`);
	return row.id;
}

export async function createSimpleAccountForUser(db: AppDb, userId: string): Promise<void> {
	const STARTER_CHARACTER_NAMES = ['Yurius', 'Narmaya (Grand)'];
	// Resolve every registry dependency before starting the destructive reset. A
	// missing starter row must fail without clearing the user's account.
	const [characterIds, joyeuseId, tiaboltId, tiasummonId] = await Promise.all([
		Promise.all(STARTER_CHARACTER_NAMES.map((name) => getCharacterIdByName(db, name))),
		getWeaponIdByName(db, 'Joyeuse'),
		getWeaponIdByName(db, 'Staff of Repudiation'),
		getSummonIdByName(db, 'Tiamat Omega')
	]);
	const now = Date.now();
	const gridName = 'Wind Omega Starter Grid';
	const teamName = 'Wind Starter Team';
	const gridId = sql<number>`(select id from grids where user_id = ${userId} and name = ${gridName} order by id desc limit 1)`;
	const teamId = sql<number>`(select id from teams where user_id = ${userId} and name = ${teamName})`;
	const joyeuseCopyId = sql<number>`(select id from weapon_copies where user_id = ${userId} and weapon_id = ${joyeuseId} and stars = 3)`;
	const tiaboltCopyId = sql<number>`(select id from weapon_copies where user_id = ${userId} and weapon_id = ${tiaboltId} and stars = 3)`;
	const tiasummonCopyId = sql<number>`(select id from summon_copies where user_id = ${userId} and summon_id = ${tiasummonId} and stars = 3)`;

	const statements = [
		...buildResetUserStatements(db, userId, now),
		db.update(accountProfile).set({
			rank: 120,
			defaultMcClass: 'Relic Buster',
			hardModeUnlocked: 1,
			updatedAt: now,
		}).where(eq(accountProfile.userId, userId)),
		db.insert(characterOwnership).values(characterIds.map((characterId) => ({
			userId,
			characterId,
			isOwned: true,
			updatedAt: now,
		}))),
		db.insert(weaponCopies).values([
			{
				userId,
				weaponId: joyeuseId,
				stars: 3,
				quantity: 1,
				notes: 'Starter Joyeuse 3★',
				updatedAt: now,
			},
			{
				userId,
				weaponId: tiaboltId,
				stars: 3,
				quantity: 1,
				notes: 'Starter Staff of Repudiation 3★',
				updatedAt: now,
			},
		]),
		db.insert(summonCopies).values({
			userId,
			summonId: tiasummonId,
			stars: 3,
			quantity: 1,
			notes: 'Starter Tiamat Omega 3★',
			updatedAt: now,
		}),
		db.insert(grids).values({
			userId,
			name: gridName,
			element: 'Wind',
			category: 'FA',
			highlanderEnabled: false,
			updatedAt: now,
		}),
		db.insert(gridWeapons).values([
			{
				gridId,
				slotType: 'mainhand',
				slotIndex: 0,
				weaponId: joyeuseId,
				weaponCopyId: joyeuseCopyId,
				stars: 3,
			},
			{
				gridId,
				slotType: 'basic',
				slotIndex: 0,
				weaponId: tiaboltId,
				weaponCopyId: tiaboltCopyId,
				stars: 3,
			},
		]),
		db.insert(gridSummons).values([
			{
				gridId,
				slotType: 'main',
				slotIndex: 0,
				summonId: tiasummonId,
				summonCopyId: tiasummonCopyId,
				stars: 3,
			},
			{
				gridId,
				slotType: 'friend',
				slotIndex: 0,
				summonId: tiasummonId,
				summonCopyId: null,
				stars: 3,
			},
		]),
		db.insert(teams).values({
			userId,
			name: teamName,
			element: 'Wind',
			type: 'FA',
			mcClass: 'Relic Buster',
			gridId,
			notes: 'Starter Wind FA Team',
			updatedAt: now,
		}),
		db.insert(teamCharacters).values(characterIds.map((characterId, index) => ({
			teamId,
			characterId,
			slotIndex: index,
			slotRole: 'Standard' as const,
		}))),
	];
	await executeAtomicBatch(db, statements);
}
