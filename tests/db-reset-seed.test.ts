import { describe, expect, test } from 'bun:test';
import {
	resetDatabaseCopyState,
	seedDatabaseDummyData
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

function createFakeD1() {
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
					return { results: [] };
				},
				async first() {
					return { count: 0 };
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

describe('database reset copy-state service', () => {
	test('clears user copy-state tables while preserving canonical registries and task templates', async () => {
		const { env, batchCalls } = createFakeD1();

		await resetDatabaseCopyState(env, TEST_USER_ID);

		expect(batchCalls).toHaveLength(1);
		const sql = batchCalls[0].map((statement) => statement.sql);

		expect(sql.some((statement) => statement.includes('DELETE FROM "weapon_copies"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('DELETE FROM "summon_copies"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('DELETE FROM "grids"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('DELETE FROM "grid_weapons"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('DELETE FROM "grid_summons"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('DELETE FROM "teams"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('DELETE FROM "team_characters"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('DELETE FROM "recurring_task_statuses"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('DELETE FROM "recurring_task_customizations"'))).toBe(true);
		expect(sql).not.toContain('DELETE FROM "characters"');
		expect(sql).not.toContain('DELETE FROM "weapons"');
		expect(sql).not.toContain('DELETE FROM "summons"');
		expect(sql).not.toContain('DELETE FROM "recurring_task_templates"');
		expect(sql.some((statement) => statement.includes('UPDATE "characters" SET "is_owned" = 0'))).toBe(false);
		expect(sql.some((statement) => statement.includes('UPDATE "eternals" SET "obtained" = 0'))).toBe(true);
		expect(sql.some((statement) => statement.includes('UPDATE "evokers" SET "obtained" = 0'))).toBe(true);
		expect(sql.some((statement) => statement.includes('UPDATE "sandbox_zones" SET "unlocked" = 0'))).toBe(true);
		expect(sql.some((statement) => statement.includes('UPDATE "proud_quests" SET "cleared" = 0'))).toBe(true);
		expect(sql.some((statement) => statement.includes('UPDATE "account_profile" SET "rank" = NULL'))).toBe(true);
	});

	test('seeds deterministic Wind Omega dummy data after clearing copy-state tables', async () => {
		const { env, batchCalls } = createFakeD1();

		const result = await seedDatabaseDummyData(env, TEST_USER_ID);

		expect(result).toMatchObject({
			success: true,
			action: 'seed',
			seeded: {
				grid: 'Wind Omega Test Grid',
				team: 'Wind FA Siete Team'
			}
		});
		expect(batchCalls).toHaveLength(1);
		const sql = batchCalls[0].map((statement) => statement.sql);
		const args = batchCalls[0].flatMap((statement) => statement.args);

		expect(sql[0]).toContain('DELETE FROM "team_characters"');
		expect(sql.some((statement) => statement.includes('INSERT INTO "weapon_copies"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('INSERT INTO "summon_copies"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('INSERT INTO "grids"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('INSERT INTO "teams"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('INSERT INTO "team_characters"'))).toBe(true);
		expect(sql.some((statement) => statement.includes('ON CONFLICT("id") DO UPDATE'))).toBe(true);
		expect(args).toContain('Wind Omega Test Grid');
		expect(args).toContain('Wind FA Siete Team');
		expect(args).toContain('Tiamat Omega 250');
		expect(args).toContain('Yamato');
		expect(args).toContain('Swap Target');
	});
});
