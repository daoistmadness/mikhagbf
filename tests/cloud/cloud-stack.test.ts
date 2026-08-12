import { expect } from 'bun:test';
import * as Axiom from 'alchemy/Axiom';
import * as Cloudflare from 'alchemy/Cloudflare';
import * as Test from 'alchemy/Test/Bun';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import Stack from '../../alchemy.run';
import {
  eventuallyVerifyCleanup,
  fetchWithReadiness,
  logCloudTestIdentity,
  repositoryMigrationNames,
  requireCloudTestStage,
  verifyCloudResourceIsolation
} from './cloud-test-helper';

const { stage, names } = requireCloudTestStage();
const harness = Test.make({
  stage,
  adopt: false,
  dev: false,
  providers: Layer.mergeAll(Cloudflare.providers(), Axiom.providers()),
  state: Cloudflare.state()
});

const deployed = harness.beforeAll(harness.deploy(Stack), { timeout: 600_000 });

harness.test('deploys the isolated Worker and D1 stack', Effect.gen(function* () {
  const output = yield* deployed;
  logCloudTestIdentity(stage, names.worker, names.database, output.websiteUrl);
  expect(output.stage).toBe(stage);
  expect(output.databaseName).toBe(names.database);
  expect(output.expectedProductionDatabaseId).toBeUndefined();
  expect(new URL(output.websiteUrl).hostname).toBe(`gbf-account-manager-${stage}.mikhailryu.workers.dev`);
  yield* Effect.promise(() => verifyCloudResourceIsolation(names.worker, names.database, true));
}), { timeout: 120_000 });

harness.test('serves health, routes, migrations, and the unauthenticated admin boundary', Effect.gen(function* () {
  const output = yield* deployed;
  const healthResponse = yield* Effect.promise(() => fetchWithReadiness(`${output.websiteUrl}/api/health`));
  expect(healthResponse.status).toBe(200);
  const health = yield* Effect.promise(() => healthResponse.json() as Promise<any>);
  const expectedMigrations = yield* Effect.promise(repositoryMigrationNames);

  expect(health.status).toBe('healthy');
  expect(health.environment).toBe(stage);
  expect(health.runtime_config_valid).toBe(true);
  expect(health.d1_binding_exists).toBe(true);
  expect(health.db_query_succeeds).toBe(true);
  expect(health.versions.export_schema_version).toBe('2.2.0');
  expect(health.versions.backup_schema_version).toBe(9);
  expect(health.migrations.names).toEqual(expectedMigrations);
  expect(health.migrations.count).toBe(expectedMigrations.length);
  expect(health.migrations.latest).toBe('0012_tidy_timeslip.sql');
  expect(new Set(health.migrations.names).size).toBe(health.migrations.names.length);

  const root = yield* Effect.promise(() => fetchWithReadiness(output.websiteUrl));
  expect(root.status).toBeGreaterThanOrEqual(300);
  expect(root.status).toBeLessThan(400);
  expect(root.headers.get('location')).toContain('/landing');

  const login = yield* Effect.promise(() => fetchWithReadiness(`${output.websiteUrl}/login`));
  expect(login.status).toBe(200);

  const adminBoundary = yield* Effect.promise(() => fetchWithReadiness(`${output.websiteUrl}/api/wiki?title=Main_Page`));
  expect([401, 403]).toContain(adminBoundary.status);
}), { timeout: 240_000 });

harness.afterAll(Effect.gen(function* () {
  requireCloudTestStage();
  yield* harness.destroy(Stack);
  yield* Effect.promise(() => eventuallyVerifyCleanup(names.worker, names.database));
  console.info(`[cloud-test] cleanup verified for stage=${stage}`);
}), { timeout: 600_000 });
