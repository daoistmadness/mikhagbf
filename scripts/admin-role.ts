import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Database } from 'bun:sqlite';
import {
  REMOTE_DATABASES,
  assertRoleReadback,
  noAdminOverrideConfirmation,
  parseUserId,
  productionConfirmation,
  readUserSql,
  redactUserId,
  roleMutationSql,
  type AdminRoleAction,
  type AdminRoleRow,
  type SupportedAdminStage
} from './admin-role-core';

type Options = {
  action: AdminRoleAction;
  stage: SupportedAdminStage;
  userId: string;
  profile: string;
  accountId?: string;
  databasePath?: string;
  allowNoAdmin: boolean;
};

function optionValue(args: string[], name: string) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function parseOptions(args: string[]): Options {
  const [actionValue, ...rest] = args;
  if (actionValue !== 'grant' && actionValue !== 'revoke') {
    throw new Error('Usage: admin-role.ts <grant|revoke> --stage <stage> [--database-path <sqlite>] [--account-id <id>] [--profile default] [--allow-no-admin] <user-id>');
  }
  const stageValue = optionValue(rest, '--stage');
  if (!stageValue || !['local', 'e2e', 'staging', 'production'].includes(stageValue)) {
    throw new Error('An explicit stage is required: local, e2e, staging, or production. Aliases are not accepted.');
  }
  const positional: string[] = [];
  for (let index = 0; index < rest.length; index += 1) {
    const value = rest[index];
    if (['--stage', '--database-path', '--account-id', '--profile'].includes(value)) {
      index += 1;
      continue;
    }
    if (value === '--allow-no-admin') continue;
    if (value.startsWith('--')) throw new Error(`Unknown option: ${value}`);
    positional.push(value);
  }
  if (positional.length !== 1) throw new Error('Exactly one users.id UUID is required.');
  const userId = parseUserId(positional[0]);
  const stage = stageValue as SupportedAdminStage;
  const databasePath = optionValue(rest, '--database-path');
  const accountId = optionValue(rest, '--account-id');
  const profile = optionValue(rest, '--profile') ?? 'default';
  const allowNoAdmin = rest.includes('--allow-no-admin');

  if ((stage === 'local' || stage === 'e2e') && !databasePath) {
    throw new Error('Local and E2E role changes require an explicit --database-path to the intended SQLite database.');
  }
  if ((stage === 'staging' || stage === 'production') && !accountId) {
    throw new Error('Remote role changes require an explicit --account-id for identity verification.');
  }
  if (allowNoAdmin && actionValue !== 'revoke') {
    throw new Error('--allow-no-admin is valid only with revoke.');
  }
  return { action: actionValue, stage, userId, profile, accountId, databasePath, allowNoAdmin };
}

function promptExact(expected: string, message: string) {
  if (!process.stdin.isTTY) throw new Error('Interactive confirmation requires a TTY.');
  const response = prompt(`${message}\nType exactly: ${expected}`);
  if (response !== expected) throw new Error('Confirmation did not match; no role change was made.');
}

function findObject(value: unknown, predicate: (candidate: Record<string, unknown>) => boolean): Record<string, unknown> | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findObject(item, predicate);
      if (found) return found;
    }
    return undefined;
  }
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    if (predicate(object)) return object;
    for (const item of Object.values(object)) {
      const found = findObject(item, predicate);
      if (found) return found;
    }
  }
  return undefined;
}

async function wranglerJson(args: string[], userId?: string, accountId?: string) {
  const child = Bun.spawn(['bun', 'x', '--no-install', 'wrangler', ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
    env: accountId ? { ...process.env, CLOUDFLARE_ACCOUNT_ID: accountId } : process.env
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited
  ]);
  if (exitCode !== 0) {
    const safeError = userId ? stderr.replaceAll(userId, redactUserId(userId)) : stderr;
    throw new Error(`Wrangler failed without changing the requested role: ${safeError.trim() || `exit ${exitCode}`}`);
  }
  return JSON.parse(stdout) as unknown;
}

function rowFromJson(value: unknown): AdminRoleRow | undefined {
  const row = findObject(value, (candidate) => typeof candidate.id === 'string' && (candidate.role === 'user' || candidate.role === 'admin'));
  if (!row) return undefined;
  return { id: String(row.id), role: row.role as 'user' | 'admin', admin_count: Number(row.admin_count) };
}

async function runLocal(options: Options) {
  const databasePath = resolve(options.databasePath!);
  if (!existsSync(databasePath)) throw new Error('The explicit local database path does not exist.');
  const db = new Database(databasePath);
  try {
    const columns = db.query("SELECT name FROM pragma_table_info('users') WHERE name = 'role'").all();
    if (columns.length !== 1) throw new Error('The selected database does not contain the migrated users.role column.');
    const before = db.query(readUserSql(options.userId)).get() as AdminRoleRow | undefined;
    if (!before) throw new Error('The selected user does not exist in the verified database.');
    console.log(`Target: stage=${options.stage} database=${databasePath} user=${redactUserId(options.userId)} current=${before.role} requested=${options.action === 'grant' ? 'admin' : 'user'} admins=${before.admin_count}`);
    db.run(roleMutationSql(options.action, options.userId, options.allowNoAdmin));
    return assertRoleReadback(options.action, db.query(readUserSql(options.userId)).get() as AdminRoleRow | undefined, options.allowNoAdmin);
  } finally {
    db.close();
  }
}

async function runRemote(options: Options) {
  const target = REMOTE_DATABASES[options.stage as keyof typeof REMOTE_DATABASES];
  const common = ['--profile', options.profile];
  // Wrangler 4.110.0 rejects --profile for `whoami`; the active account is
  // verified here, while every D1 operation below still uses the explicit
  // requested profile and validates the reviewed database name and UUID.
  const whoami = await wranglerJson(['whoami', '--account', options.accountId!, '--json'], undefined, options.accountId);
  if (!JSON.stringify(whoami).includes(options.accountId!)) throw new Error('The active Wrangler profile did not verify the explicitly selected account.');
  const info = await wranglerJson(['d1', 'info', target.name, '--json', ...common], undefined, options.accountId);
  const serializedInfo = JSON.stringify(info);
  if (!serializedInfo.includes(target.id) || !serializedInfo.includes(target.name)) {
    throw new Error('D1 identity did not match the reviewed stage database.');
  }
  const before = rowFromJson(await wranglerJson(['d1', 'execute', target.name, '--remote', '--json', '--command', readUserSql(options.userId), ...common], options.userId, options.accountId));
  if (!before) throw new Error('The selected user does not exist in the verified database.');
  console.log(`Target: stage=${options.stage} profile=${options.profile} account=verified database=${target.name}/${target.id} user=${redactUserId(options.userId)} current=${before.role} requested=${options.action === 'grant' ? 'admin' : 'user'} admins=${before.admin_count}`);

  if (options.stage === 'production') {
    promptExact(productionConfirmation(options.action), 'Production authorization mutation requires explicit approval.');
  }
  if (options.allowNoAdmin) {
    promptExact(noAdminOverrideConfirmation(options.userId), 'This override may leave the application with no administrator.');
  }

  await wranglerJson(['d1', 'execute', target.name, '--remote', '--json', '--command', roleMutationSql(options.action, options.userId, options.allowNoAdmin), ...common], options.userId, options.accountId);
  const after = rowFromJson(await wranglerJson(['d1', 'execute', target.name, '--remote', '--json', '--command', readUserSql(options.userId), ...common], options.userId, options.accountId));
  return assertRoleReadback(options.action, after, options.allowNoAdmin);
}

try {
  const options = parseOptions(Bun.argv.slice(2));
  const row = options.stage === 'local' || options.stage === 'e2e'
    ? await runLocal(options)
    : await runRemote(options);
  console.log(`Verified: user=${redactUserId(options.userId)} role=${row.role} admins=${row.admin_count}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Administrator role command failed.');
  process.exitCode = 1;
}
