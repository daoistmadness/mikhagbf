import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HISTORICAL_MIGRATION_COUNT,
  inspectLocalMigrationLedger,
  inspectProductionMigrationLedger,
  MIGRATION_IDENTITIES,
  verifyLegacyProjection,
  type ReadSqlRows,
} from './d1-migration-contract';

const PROJECT_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const WRANGLER_CONFIG = resolve(PROJECT_ROOT, 'wrangler.toml');
const WRANGLER_ENTRY = resolve(PROJECT_ROOT, 'node_modules/wrangler/bin/wrangler.js');
const MIGRATIONS_ROOT = resolve(PROJECT_ROOT, 'migrations');
const PROJECTION_DIR = resolve(PROJECT_ROOT, 'd1-migrations');
const DATABASE_NAME = 'gbf-account-db';
const DATABASE_ID = '4208d1ff-4b33-43b3-a8e5-900b43ee37cf';

export interface MigrationCommandArgs {
  mode: 'local' | 'remote';
  apply: boolean;
  targetId?: string;
  persistTo?: string;
}

export function parseMigrationCommandArgs(argv: string[]): MigrationCommandArgs {
  let mode: MigrationCommandArgs['mode'] | undefined;
  let apply = false;
  let targetId: string | undefined;
  let persistTo: string | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--local' || arg === '--remote') {
      if (mode) throw new Error('Choose exactly one migration target: --local or --remote.');
      mode = arg === '--local' ? 'local' : 'remote';
    } else if (arg === '--apply') {
      apply = true;
    } else if (arg === '--target-id') {
      targetId = argv[++index];
      if (!targetId) throw new Error('--target-id requires a value.');
    } else if (arg === '--persist-to') {
      persistTo = argv[++index];
      if (!persistTo) throw new Error('--persist-to requires a value.');
    } else {
      throw new Error(`Unknown migration command argument: ${arg}`);
    }
  }

  if (!mode)
    throw new Error(
      'Usage: bun scripts/run-d1-migrations.ts --local [--persist-to <path>] | --remote --target-id <configured-database-id> [--apply]',
    );
  if (mode === 'remote' && !targetId)
    throw new Error('Remote preflight requires an explicit --target-id matching wrangler.toml.');
  if (mode === 'local' && (apply || targetId))
    throw new Error('--apply and --target-id are production-only options.');
  if (mode === 'remote' && persistTo) throw new Error('--persist-to is only valid with --local.');

  return { mode, apply, targetId, persistTo };
}

export function assertProductionTargetConfig(configText: string, targetId: string): void {
  if (targetId !== DATABASE_ID)
    throw new Error('Requested target ID does not match the reviewed production D1 identity.');
  const blocks = configText
    .split(/(?=^\[\[d1_databases\]\]\s*$)/m)
    .filter((section) => section.startsWith('[[d1_databases]]'));
  if (blocks.length !== 1)
    throw new Error(
      'wrangler.toml must define exactly one D1 target for the production migration command.',
    );
  const block = blocks[0];
  const readField = (name: string): string | undefined => {
    const match = block.match(new RegExp(`^\\s*${name}\\s*=\\s*"([^"]*)"\\s*$`, 'm'));
    return match?.[1];
  };
  if (
    readField('binding') !== 'DB' ||
    readField('database_name') !== DATABASE_NAME ||
    readField('database_id') !== DATABASE_ID
  ) {
    throw new Error(
      'wrangler.toml D1 binding/name/id do not match the reviewed production target.',
    );
  }
  if (readField('migrations_dir') !== 'd1-migrations') {
    throw new Error(
      'wrangler.toml migration directory does not point to the checked-in legacy identity projection.',
    );
  }
}

export function parseWranglerJsonRows(output: string): unknown[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    throw new Error('Wrangler D1 query did not return valid JSON.');
  }
  if (!Array.isArray(parsed))
    throw new Error('Wrangler D1 query returned an unsupported JSON shape.');
  const outputRows: unknown[] = [];
  for (const item of parsed) {
    if (typeof item !== 'object' || item === null || Array.isArray(item))
      throw new Error('Wrangler D1 query returned a malformed result set.');
    const resultSet = item as Record<string, unknown>;
    if (resultSet.success !== true || !Array.isArray(resultSet.results))
      throw new Error('Wrangler D1 query reported failure or omitted result rows.');
    outputRows.push(...resultSet.results);
  }
  return outputRows;
}

function runWrangler(
  args: string[],
  stdio: 'inherit' | 'pipe',
): { status: number; stdout: string; stderr: string } {
  if (!existsSync(WRANGLER_ENTRY))
    throw new Error(`Installed Wrangler entry is missing: ${WRANGLER_ENTRY}`);
  const result = spawnSync('node', [WRANGLER_ENTRY, ...args], {
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: stdio === 'inherit' ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  });
  if (result.error) throw result.error;
  return {
    status: result.status ?? 1,
    stdout: typeof result.stdout === 'string' ? result.stdout : '',
    stderr: typeof result.stderr === 'string' ? result.stderr : '',
  };
}

function createRemoteQuery(configPath: string): ReadSqlRows {
  return (sql) => {
    const result = runWrangler(
      [
        'd1',
        'execute',
        DATABASE_NAME,
        '--remote',
        '--json',
        '--command',
        sql,
        '--config',
        configPath,
      ],
      'pipe',
    );
    if (result.status !== 0)
      throw new Error(
        `Read-only D1 preflight query failed: ${result.stderr.trim() || `Wrangler exited ${result.status}`}`,
      );
    return parseWranglerJsonRows(result.stdout);
  };
}

function createLocalQuery(configPath: string, persistTo: string): ReadSqlRows {
  return (sql) => {
    const result = runWrangler(
      [
        'd1',
        'execute',
        DATABASE_NAME,
        '--local',
        '--persist-to',
        persistTo,
        '--json',
        '--command',
        sql,
        '--config',
        configPath,
      ],
      'pipe',
    );
    if (result.status !== 0)
      throw new Error(
        `Local D1 preflight query failed: ${result.stderr.trim() || `Wrangler exited ${result.status}`}`,
      );
    return parseWranglerJsonRows(result.stdout);
  };
}

async function confirmRecoveryAndApply(targetId: string): Promise<boolean> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      'Production apply requires an interactive terminal so the target and verified recovery state can be confirmed.',
    );
  }
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const expected = `APPLY ${targetId} AFTER BACKUP VERIFIED`;
    const answer = await prompt.question(
      `Type exactly "${expected}" after verifying the target and recovery path: `,
    );
    return answer === expected;
  } finally {
    prompt.close();
  }
}

async function main(): Promise<void> {
  const args = parseMigrationCommandArgs(process.argv.slice(2));
  if (!existsSync(WRANGLER_CONFIG))
    throw new Error(`Wrangler config is missing: ${WRANGLER_CONFIG}`);
  const sourceFiles = verifyLegacyProjection(MIGRATIONS_ROOT, PROJECTION_DIR);
  if (
    sourceFiles.length !== MIGRATION_IDENTITIES.length ||
    sourceFiles.length < HISTORICAL_MIGRATION_COUNT
  ) {
    throw new Error(
      'Generated migration identity projection is empty, incomplete, or unexpectedly sized.',
    );
  }

  if (args.mode === 'local') {
    const persistTo = resolve(args.persistTo ?? 'wrangler-state');
    const assessment = inspectLocalMigrationLedger(createLocalQuery(WRANGLER_CONFIG, persistTo));
    console.log(`Local migration preflight: ${assessment.status} (${assessment.state})`);
    console.log(`Migration 0009: ${assessment.migration0009}`);
    if (assessment.weaponReferences !== null || assessment.summonReferences !== null) {
      console.log(`Grid weapon-copy references: ${assessment.weaponReferences ?? 'unknown'}`);
      console.log(`Grid summon-copy references: ${assessment.summonReferences ?? 'unknown'}`);
    }
    if (assessment.reasons.length > 0) {
      for (const reason of assessment.reasons) console.error(`BLOCKED: ${reason}`);
      throw new Error('Local migration preflight failed before migration application.');
    }
    if (assessment.pendingMigrations.length === 0) {
      console.log('No pending migration identities. No Wrangler apply command was run.');
      return;
    }
    const localArgs = [
      'd1',
      'migrations',
      'apply',
      DATABASE_NAME,
      '--local',
      '--force',
      '--config',
      WRANGLER_CONFIG,
      '--persist-to',
      persistTo,
    ];
    const result = runWrangler(localArgs, 'inherit');
    if (result.status !== 0)
      throw new Error(`Local Wrangler migration apply failed with exit code ${result.status}.`);
    return;
  }

  const configText = readFileSync(WRANGLER_CONFIG, 'utf8');
  assertProductionTargetConfig(configText, args.targetId!);
  const assessment = inspectProductionMigrationLedger(createRemoteQuery(WRANGLER_CONFIG));
  console.log(`Production migration preflight: ${assessment.status}`);
  console.log(
    `Historical migrations applied: ${assessment.appliedMigrations}/${HISTORICAL_MIGRATION_COUNT}`,
  );
  console.log(`Migration 0009: ${assessment.migration0009}`);
  if (assessment.weaponReferences !== null || assessment.summonReferences !== null) {
    console.log(`Grid weapon-copy references: ${assessment.weaponReferences ?? 'unknown'}`);
    console.log(`Grid summon-copy references: ${assessment.summonReferences ?? 'unknown'}`);
  }
  if (assessment.reasons.length > 0) {
    for (const reason of assessment.reasons) console.error(`BLOCKED: ${reason}`);
    throw new Error('Production migration preflight failed before migration application.');
  }
  if (assessment.pendingMigrations.length === 0) {
    console.log('No pending migration identities. No remote migration command was run.');
    return;
  }

  console.log(`Pending reviewed migration: ${assessment.pendingMigrations[0]}`);
  if (!args.apply) {
    console.log(
      'Preflight only. No remote migration command was run. Use --apply only after the target and recovery path have been verified.',
    );
    return;
  }
  if (!(await confirmRecoveryAndApply(args.targetId!)))
    throw new Error(
      'Production migration confirmation did not match; no migration command was run.',
    );

  const applyResult = runWrangler(
    ['d1', 'migrations', 'apply', DATABASE_NAME, '--remote', '--config', WRANGLER_CONFIG],
    'inherit',
  );
  if (applyResult.status !== 0)
    throw new Error(`Remote Wrangler migration apply failed with exit code ${applyResult.status}.`);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(
      `D1 migration command stopped safely: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  });
}
