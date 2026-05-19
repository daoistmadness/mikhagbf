export const BACKUP_TYPE = 'mikhagbf_d1_full_backup';
export const BACKUP_SCHEMA_VERSION = 5;
export const RESTORE_CONFIRMATION = 'RESTORE FULL DATABASE BACKUP';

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
		columns: ['id', 'grid_id', 'slot_type', 'slot_index', 'weapon_id', 'stars', 'transcendence_level', 'augmentation']
	},
	{
		name: 'grid_summons',
		columns: ['id', 'grid_id', 'slot_type', 'slot_index', 'summon_id', 'stars', 'transcendence_level']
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
		columns: ['team_id', 'character_id', 'slot_index', 'is_essential']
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
