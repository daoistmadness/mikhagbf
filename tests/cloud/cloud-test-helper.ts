import { expect } from 'bun:test';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  assertEphemeralCloudTestSafety,
  databaseLogicalResource,
  PRODUCTION_DATABASE_ID,
  PRODUCTION_DATABASE_NAME,
  PRODUCTION_WORKER_NAME,
} from '../../alchemy.run';

export const CLOUD_TEST_STAGE_ENV = 'ALCHEMY_CLOUD_TEST_STAGE';

export function requireCloudTestStage() {
  const stage = Bun.env[CLOUD_TEST_STAGE_ENV] ?? '';
  const names = assertEphemeralCloudTestSafety(stage);
  expect(databaseLogicalResource(stage)).toBe('StageDatabase');
  expect(names.database).not.toBe(PRODUCTION_DATABASE_NAME);
  expect(names.worker).not.toBe(PRODUCTION_WORKER_NAME);
  return { stage, names };
}

export async function repositoryMigrationNames() {
  return (await readdir(resolve(import.meta.dir, '../../migrations'), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && /^\d{14}_.+$/.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

async function runWrangler(args: string[]) {
  const inheritedEnvironment = Object.fromEntries(
    Object.entries(Bun.env).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
  const child = Bun.spawn(['bun', 'x', 'wrangler', ...args], {
    cwd: resolve(import.meta.dir, '../..'),
    env: { ...inheritedEnvironment, CI: '1' },
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { stdout, stderr, exitCode };
}

export async function listD1Databases() {
  const result = await runWrangler(['d1', 'list', '--json']);
  if (result.exitCode !== 0)
    throw new Error(`Wrangler D1 inspection failed: ${result.stderr.trim()}`);
  return JSON.parse(result.stdout) as Array<{ uuid: string; name: string }>;
}

export async function workerExists(name: string) {
  const result = await runWrangler(['deployments', 'list', '--name', name, '--json']);
  return result.exitCode === 0;
}

export async function verifyCloudResourceIsolation(
  testWorker: string,
  testDatabase: string,
  expectedPresent: boolean,
) {
  const databases = await listD1Databases();
  const testD1 = databases.find((database) => database.name === testDatabase);
  const productionD1 = databases.find((database) => database.name === PRODUCTION_DATABASE_NAME);
  const testWorkerPresent = await workerExists(testWorker);
  const productionWorkerPresent = await workerExists(PRODUCTION_WORKER_NAME);

  expect(Boolean(testD1)).toBe(expectedPresent);
  expect(testWorkerPresent).toBe(expectedPresent);
  expect(productionD1?.uuid).toBe(PRODUCTION_DATABASE_ID);
  expect(productionWorkerPresent).toBe(true);
}

export async function eventuallyVerifyCleanup(worker: string, database: string) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    try {
      await verifyCloudResourceIsolation(worker, database, false);
      return;
    } catch (error) {
      lastError = error;
      await Bun.sleep(2_000);
    }
  }
  throw lastError;
}

export async function fetchWithReadiness(url: string, init?: RequestInit) {
  let lastResponse: Response | undefined;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const response = await fetch(url, { ...init, redirect: init?.redirect ?? 'manual' });
    lastResponse = response;
    if (response.status !== 404 && response.status < 500) return response;
    await Bun.sleep(Math.min(500 * 2 ** attempt, 4_000));
  }
  throw new Error(
    `Worker did not become ready; last status was ${lastResponse?.status ?? 'none'}.`,
  );
}

export function logCloudTestIdentity(
  stage: string,
  worker: string,
  database: string,
  url?: string,
) {
  console.info(
    `[cloud-test] stage=${stage} worker=${worker} d1=${database}${url ? ` url=${url}` : ''}`,
  );
}
