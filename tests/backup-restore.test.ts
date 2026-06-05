import { describe, expect, test } from 'bun:test';
import {
	BACKUP_SCHEMA_VERSION,
	BACKUP_TABLES,
	BACKUP_TYPE,
	RESTORE_CONFIRMATION,
	buildDatabaseBackup,
	restoreDatabaseBackup,
	type BackupPayload
} from '../src/lib/server/services/backup-service';
import { TEST_USER_ID } from './helpers/test-db';

type FakeStatement = {
	sql: string;
	args: unknown[];
	bind: (...args: unknown[]) => FakeStatement;
	all: () => Promise<{ results: Record<string, unknown>[] }>;
	first: () => Promise<Record<string, unknown> | null>;
	run: () => Promise<{ success: true }>;
};

function emptyBackupRows() {
	return Object.fromEntries(BACKUP_TABLES.map((table) => [table.name, []])) as unknown as BackupPayload['tables'];
}

function createBackup(rows: Partial<BackupPayload['tables']> = {}): BackupPayload {
	const tables = { ...emptyBackupRows(), ...rows };
	const table_counts = Object.fromEntries(
		BACKUP_TABLES.map((table) => [table.name, tables[table.name].length])
	) as BackupPayload['summary']['table_counts'];

	return {
		meta: {
			backup_type: BACKUP_TYPE,
			schema_version: BACKUP_SCHEMA_VERSION,
			user_id: TEST_USER_ID,
			generated_at: '2026-05-18T00:00:00.000Z',
			source: 'cloudflare-d1',
			table_order: BACKUP_TABLES.map((table) => table.name)
		},
		summary: {
			total_rows: Object.values(table_counts).reduce((total, count) => total + count, 0),
			table_counts
		},
		tables
	};
}

function createFakeD1(tableRows: Partial<Record<string, Record<string, unknown>[]>> = {}) {
	const batchCalls: FakeStatement[][] = [];
	const db = {
		prepare(sql: string): FakeStatement {
			const statement: FakeStatement = {
				sql,
				args: [],
				bind(...args: unknown[]) {
					statement.args = args;
					return statement;
				},
				async all() {
					const tableName = BACKUP_TABLES.find((table) => sql.includes(`"${table.name}"`))?.name;
					return { results: tableName ? tableRows[tableName] ?? [] : [] };
				},
				async first() {
					const tableName = BACKUP_TABLES.find((table) => sql.includes(`"${table.name}"`))?.name;
					return { count: tableName ? tableRows[tableName]?.length ?? 0 : 0 };
				},
				async run() {
					return { success: true };
				}
			};
			return statement;
		},
		async batch(statements: FakeStatement[]) {
			batchCalls.push(statements);
			return statements.map(() => ({ success: true }));
		}
	};

	return { env: { DB: db as any }, batchCalls };
}

describe('backup export', () => {
	test('includes all managed tables and schema metadata', async () => {
		const weaponCopyRow = {
			id: 1,
			user_id: TEST_USER_ID,
			weapon_id: 1,
			stars: 5,
			awakening_type: 'Attack',
			awakening_level: 4,
			transcendence_level: 3,
			quantity: 1,
			notes: '',
			plus_marks: 0,
			ax_skills: '',
			skill_level: 1,
			is_favorite: false,
			created_at: 1,
			updated_at: 1
		};
		const { env } = createFakeD1({ weapon_copies: [weaponCopyRow] });

		const backup = await buildDatabaseBackup(env, TEST_USER_ID);

		expect(backup.meta.backup_type).toBe(BACKUP_TYPE);
		expect(backup.meta.schema_version).toBe(BACKUP_SCHEMA_VERSION);
		expect(backup.meta.user_id).toBe(TEST_USER_ID);
		expect(backup.meta.table_order).toEqual(BACKUP_TABLES.map((table) => table.name));
		expect(Object.keys(backup.tables).sort()).toEqual(BACKUP_TABLES.map((table) => table.name).sort());
		expect(backup.summary.table_counts.weapon_copies).toBe(1);
		expect(backup.tables.weapon_copies[0]).toEqual(weaponCopyRow);
		expect(BACKUP_TABLES.find((table) => table.name === 'weapon_copies')?.columns).toContain('transcendence_level');
		expect(BACKUP_TABLES.find((table) => table.name === 'weapon_copies')?.columns).toContain('plus_marks');
		expect(BACKUP_TABLES.find((table) => table.name === 'weapon_copies')?.columns).toContain('ax_skills');
		expect(BACKUP_TABLES.find((table) => table.name === 'weapon_copies')?.columns).toContain('skill_level');
		expect(BACKUP_TABLES.find((table) => table.name === 'weapon_copies')?.columns).toContain('is_favorite');
		expect(BACKUP_TABLES.find((table) => table.name === 'summon_copies')?.columns).toContain('transcendence_level');
		expect(BACKUP_TABLES.find((table) => table.name === 'summon_copies')?.columns).toContain('plus_marks');
		expect(BACKUP_TABLES.find((table) => table.name === 'summon_copies')?.columns).toContain('sub_aura_relevance');
		expect(BACKUP_TABLES.find((table) => table.name === 'summon_copies')?.columns).toContain('is_favorite');
		expect(BACKUP_TABLES.find((table) => table.name === 'character_ownership')?.columns).toContain('is_owned');
		expect(BACKUP_TABLES.find((table) => table.name === 'character_ownership')?.columns).toContain('level');
		expect(BACKUP_TABLES.find((table) => table.name === 'character_ownership')?.columns).toContain('awakening_type');
		expect(BACKUP_TABLES.find((table) => table.name === 'character_ownership')?.columns).toContain('emp_notes');
		expect(BACKUP_TABLES.find((table) => table.name === 'character_ownership')?.columns).toContain('is_favorite');
		expect(BACKUP_TABLES.find((table) => table.name === 'grid_weapons')?.columns).toContain('transcendence_level');
		expect(BACKUP_TABLES.find((table) => table.name === 'grid_weapons')?.columns).toContain('augmentation');
		expect(BACKUP_TABLES.find((table) => table.name === 'grid_weapons')?.columns).toContain('weapon_copy_id');
		expect(BACKUP_TABLES.find((table) => table.name === 'grid_weapons')?.columns).toContain('key_skill_2');
		expect(BACKUP_TABLES.find((table) => table.name === 'grid_weapons')?.columns).toContain('key_skill_3');
		expect(BACKUP_TABLES.find((table) => table.name === 'grid_summons')?.columns).toContain('transcendence_level');
		expect(BACKUP_TABLES.find((table) => table.name === 'grid_summons')?.columns).toContain('summon_copy_id');
		expect(BACKUP_TABLES.find((table) => table.name === 'team_characters')?.columns).toContain('slot_role');
		expect(BACKUP_TABLES.find((table) => table.name === 'eternals')?.columns).toContain('revenant_weapon');
		expect(BACKUP_TABLES.find((table) => table.name === 'eternals')?.columns).toContain('revenant_weapon_flb');
		expect(BACKUP_TABLES.find((table) => table.name === 'evokers')?.columns).toContain('sephira_domain');
		expect(BACKUP_TABLES.find((table) => table.name === 'evokers')?.columns).toContain('nwf_weapon_stage');
		expect(BACKUP_TABLES.find((table) => table.name === 'eternals')?.columns).not.toContain('domain_weapon');
		expect(BACKUP_TABLES.find((table) => table.name === 'evokers')?.columns).not.toContain('providence_key_stage');
	});
});

describe('backup restore safety', () => {
	test('requires exact confirmation phrase and destructive restore opt-in', async () => {
		const { env, batchCalls } = createFakeD1();
		const result = await restoreDatabaseBackup(env, TEST_USER_ID, {
			confirmation: 'RESTORE',
			allow_destructive_restore: true,
			backup: createBackup()
		});

		expect(result.status).toBe(400);
		expect(result.body.success).toBe(false);
		expect(batchCalls).toHaveLength(0);
	});

	test('rejects invalid backup type and unsupported schema version', async () => {
		const { env } = createFakeD1();
		const badType = createBackup();
		(badType.meta as any).backup_type = 'other_backup';

		expect(
			await restoreDatabaseBackup(env, TEST_USER_ID, {
				confirmation: RESTORE_CONFIRMATION,
				allow_destructive_restore: true,
				backup: badType
			})
		).toMatchObject({ status: 400, body: { success: false } });

		const badVersion = createBackup();
		(badVersion.meta as any).schema_version = BACKUP_SCHEMA_VERSION + 1;
		const result = await restoreDatabaseBackup(env, TEST_USER_ID, {
			confirmation: RESTORE_CONFIRMATION,
			allow_destructive_restore: true,
			backup: badVersion
		});
		expect(result.status).toBe(400);
		expect(result.body.error).toContain('schema version');

		const previousVersion = createBackup();
		(previousVersion.meta as any).schema_version = 4;
		const previousVersionResult = await restoreDatabaseBackup(env, TEST_USER_ID, {
			confirmation: RESTORE_CONFIRMATION,
			allow_destructive_restore: true,
			backup: previousVersion
		});
		expect(previousVersionResult.status).toBe(400);
		expect(previousVersionResult.body.error).toContain('schema version');
	});

	test('rejects missing required tables and unexpected row columns', async () => {
		const { env } = createFakeD1();
		const missingTable = createBackup();
		delete (missingTable.tables as any).weapon_copies;

		const missingResult = await restoreDatabaseBackup(env, TEST_USER_ID, {
			confirmation: RESTORE_CONFIRMATION,
			allow_destructive_restore: true,
			backup: missingTable
		});
		expect(missingResult.status).toBe(400);
		expect(missingResult.body.error).toContain('tables');

		const unexpectedColumn = createBackup({
			weapon_copies: [
				{
					id: 1,
					user_id: TEST_USER_ID,
					weapon_id: 1,
					stars: 5,
					awakening_type: 'Attack',
					awakening_level: 4,
					transcendence_level: 3,
					quantity: 1,
					notes: '',
					plus_marks: 0,
					ax_skills: '',
					skill_level: 1,
					is_favorite: false,
					created_at: 1,
					updated_at: 1,
					unexpected: 'nope'
				} as any
			]
		});
		const columnResult = await restoreDatabaseBackup(env, TEST_USER_ID, {
			confirmation: RESTORE_CONFIRMATION,
			allow_destructive_restore: true,
			backup: unexpectedColumn
		});
		expect(columnResult.status).toBe(400);
		expect(columnResult.body.error).toContain('columns');
	});

	test('successful restore generates destructive delete and insert batch statements', async () => {
		const backup = createBackup({
			weapon_copies: [
				{
					id: 1,
					user_id: TEST_USER_ID,
					weapon_id: 1,
					stars: 5,
					awakening_type: 'Attack',
					awakening_level: 4,
					transcendence_level: 3,
					quantity: 1,
					notes: '',
					plus_marks: 0,
					ax_skills: '',
					skill_level: 1,
					is_favorite: false,
					created_at: 1,
					updated_at: 1
				}
			]
		});
		const { env, batchCalls } = createFakeD1();

		const result = await restoreDatabaseBackup(env, TEST_USER_ID, {
			confirmation: RESTORE_CONFIRMATION,
			allow_destructive_restore: true,
			backup
		});

		expect(result.status).toBe(200);
		expect(result.body).toMatchObject({
			success: true,
			backup_generated_at: backup.meta.generated_at,
			total_rows: 1
		});
		expect(batchCalls).toHaveLength(1);
		expect(batchCalls[0].some((statement) => statement.sql.includes('DELETE FROM "weapon_copies"'))).toBe(true);
		expect(batchCalls[0].some((statement) => statement.sql.includes('INSERT INTO "weapon_copies"'))).toBe(true);
	});

	test('current schema backup round-trips copy bindings, key fields, transcendence_level, augmentation, and new QoL columns', async () => {
		const backup = createBackup({
			weapon_copies: [
				{
					id: 1,
					user_id: TEST_USER_ID,
					weapon_id: 1,
					stars: 5,
					awakening_type: 'Attack',
					awakening_level: 4,
					transcendence_level: 3,
					quantity: 1,
					notes: '',
					plus_marks: 3,
					ax_skills: 'Skill Cap Up',
					skill_level: 15,
					is_favorite: true,
					created_at: 1,
					updated_at: 1
				}
			],
			summon_copies: [
				{
					id: 1,
					user_id: TEST_USER_ID,
					summon_id: 1,
					stars: 5,
					quantity: 1,
					transcendence_level: 2,
					notes: '',
					plus_marks: 1,
					sub_aura_relevance: true,
					is_favorite: false,
					created_at: 1,
					updated_at: 1
				}
			],
			grid_weapons: [
				{
					id: 1,
					grid_id: 1,
					slot_type: 'mainhand',
					slot_index: 0,
					weapon_id: 1,
					weapon_copy_id: 1,
					stars: 5,
					transcendence_level: 3,
					augmentation: 'Pendulum of Strength',
					key_skill_2: 'Skill Cap',
					key_skill_3: 'Stamina'
				}
			],
			grid_summons: [
				{
					id: 1,
					grid_id: 1,
					slot_type: 'main',
					slot_index: 0,
					summon_id: 1,
					summon_copy_id: 1,
					stars: 5,
					transcendence_level: 2
				}
			]
		});
		const { env, batchCalls } = createFakeD1();

		const result = await restoreDatabaseBackup(env, TEST_USER_ID, {
			confirmation: RESTORE_CONFIRMATION,
			allow_destructive_restore: true,
			backup
		});

		expect(result.status).toBe(200);
		const weaponCopyInsert = batchCalls[0].find((statement) => statement.sql.includes('INSERT INTO "weapon_copies"'));
		const summonCopyInsert = batchCalls[0].find((statement) => statement.sql.includes('INSERT INTO "summon_copies"'));
		const gridWeaponInsert = batchCalls[0].find((statement) => statement.sql.includes('INSERT INTO "grid_weapons"'));
		const gridSummonInsert = batchCalls[0].find((statement) => statement.sql.includes('INSERT INTO "grid_summons"'));

		expect(weaponCopyInsert?.sql).toContain('"transcendence_level"');
		expect(weaponCopyInsert?.sql).toContain('"plus_marks"');
		expect(weaponCopyInsert?.sql).toContain('"ax_skills"');
		expect(weaponCopyInsert?.sql).toContain('"skill_level"');
		expect(weaponCopyInsert?.sql).toContain('"is_favorite"');
		expect(summonCopyInsert?.sql).toContain('"transcendence_level"');
		expect(summonCopyInsert?.sql).toContain('"plus_marks"');
		expect(summonCopyInsert?.sql).toContain('"sub_aura_relevance"');
		expect(summonCopyInsert?.sql).toContain('"is_favorite"');
		expect(gridWeaponInsert?.sql).toContain('"transcendence_level"');
		expect(gridWeaponInsert?.sql).toContain('"augmentation"');
		expect(gridWeaponInsert?.sql).toContain('"weapon_copy_id"');
		expect(gridWeaponInsert?.sql).toContain('"key_skill_2"');
		expect(gridWeaponInsert?.sql).toContain('"key_skill_3"');
		expect(gridSummonInsert?.sql).toContain('"transcendence_level"');
		expect(gridSummonInsert?.sql).toContain('"summon_copy_id"');
		// Verify new QoL column values round-trip
		expect(weaponCopyInsert?.args).toContain(3); // transcendence_level
		expect(weaponCopyInsert?.args).toContain(3); // plus_marks
		expect(weaponCopyInsert?.args).toContain('Skill Cap Up'); // ax_skills
		expect(weaponCopyInsert?.args).toContain(15); // skill_level
		expect(weaponCopyInsert?.args).toContain(1); // is_favorite=true -> 1 (SQLite int)
		expect(summonCopyInsert?.args).toContain(2); // transcendence_level
		expect(summonCopyInsert?.args).toContain(1); // plus_marks
		expect(summonCopyInsert?.args).toContain(1); // sub_aura_relevance=true -> 1 (SQLite int)
		expect(gridWeaponInsert?.args).toContain(3);
		expect(gridWeaponInsert?.args).toContain('Pendulum of Strength');
		expect(gridWeaponInsert?.args).toContain('Skill Cap');
		expect(gridWeaponInsert?.args).toContain('Stamina');
		expect(gridSummonInsert?.args).toContain(2);
	});

	test('schema version 8 backup restores with default QoL column values (v8->v9 migration)', async () => {
		const backup = createBackup({
			weapon_copies: [
				{
					id: 1,
					user_id: TEST_USER_ID,
					weapon_id: 1,
					stars: 5,
					awakening_type: 'Attack',
					awakening_level: 4,
					transcendence_level: 3,
					quantity: 1,
					notes: '',
					created_at: 1,
					updated_at: 1
				} as any
			],
			summon_copies: [
				{
					id: 1,
					user_id: TEST_USER_ID,
					summon_id: 1,
					stars: 5,
					quantity: 1,
					transcendence_level: 2,
					notes: '',
					created_at: 1,
					updated_at: 1
				} as any
			]
		});
		// Simulate a v8 backup by omitting character_ownership key and setting version to 8
		delete (backup.tables as any).character_ownership;
		(backup.meta as any).schema_version = 8;
		const { env, batchCalls } = createFakeD1();

		const result = await restoreDatabaseBackup(env, TEST_USER_ID, {
			confirmation: RESTORE_CONFIRMATION,
			allow_destructive_restore: true,
			backup
		});

		expect(result.status).toBe(200);
		const weaponCopyInsert = batchCalls[0].find((statement) => statement.sql.includes('INSERT INTO "weapon_copies"'));
		const summonCopyInsert = batchCalls[0].find((statement) => statement.sql.includes('INSERT INTO "summon_copies"'));
		const characterOwnershipInsert = batchCalls[0].find((statement) => statement.sql.includes('INSERT INTO "character_ownership"'));

		// weapon_copies should have defaults for new columns
		expect(weaponCopyInsert?.sql).toContain('"plus_marks"');
		expect(weaponCopyInsert?.sql).toContain('"ax_skills"');
		expect(weaponCopyInsert?.sql).toContain('"skill_level"');
		expect(weaponCopyInsert?.sql).toContain('"is_favorite"');
		expect(weaponCopyInsert?.args).toContain(0); // plus_marks default
		expect(weaponCopyInsert?.args).toContain(''); // ax_skills default
		expect(weaponCopyInsert?.args).toContain(1); // skill_level default
		expect(weaponCopyInsert?.args).toContain(0); // is_favorite default=false -> 0 (SQLite int)
		// summon_copies should have defaults for new columns
		expect(summonCopyInsert?.sql).toContain('"plus_marks"');
		expect(summonCopyInsert?.sql).toContain('"sub_aura_relevance"');
		expect(summonCopyInsert?.sql).toContain('"is_favorite"');
		expect(summonCopyInsert?.args).toContain(0); // plus_marks default
		expect(summonCopyInsert?.args).toContain(0); // sub_aura_relevance default=false -> 0 (SQLite int)
		// character_ownership should not have been inserted (not in v8)
		expect(characterOwnershipInsert).toBeUndefined();
	});

	test('schema version 7 backup maps deprecated progression columns during restore', async () => {
		const backup = createBackup({
			eternals: [
				{
					id: 1,
					user_id: TEST_USER_ID,
					name: 'Seox',
					obtained: 1,
					uncap_stage: 5,
					domain_weapon: 1,
					domain_weapon_flb: 1,
					transcendence_stage: 535,
					updated_at: 1
				} as any
			],
			evokers: [
				{
					id: 1,
					user_id: TEST_USER_ID,
					name: 'Caim',
					obtained: 1,
					uncap_stage: 5,
					domain_summon: 1,
					providence_key_stage: 3,
					updated_at: 1
				} as any
			]
		});
		(backup.meta as any).schema_version = 7;
		const { env, batchCalls } = createFakeD1();

		const result = await restoreDatabaseBackup(env, TEST_USER_ID, {
			confirmation: RESTORE_CONFIRMATION,
			allow_destructive_restore: true,
			backup
		});

		expect(result.status).toBe(200);
		const eternalInsert = batchCalls[0].find((statement) => statement.sql.includes('INSERT INTO "eternals"'));
		const evokerInsert = batchCalls[0].find((statement) => statement.sql.includes('INSERT INTO "evokers"'));
		expect(eternalInsert?.sql).toContain('"revenant_weapon"');
		expect(eternalInsert?.sql).toContain('"revenant_weapon_flb"');
		expect(eternalInsert?.sql).not.toContain('"domain_weapon"');
		expect(evokerInsert?.sql).toContain('"sephira_domain"');
		expect(evokerInsert?.sql).toContain('"nwf_weapon_stage"');
		expect(evokerInsert?.sql).not.toContain('"providence_key_stage"');
		expect(eternalInsert?.args).toContain(535);
		expect(evokerInsert?.args).toContain(3);
	});
});
