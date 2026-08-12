import * as Alchemy from 'alchemy';
import * as Axiom from 'alchemy/Axiom';
import * as Cloudflare from 'alchemy/Cloudflare';
import { adopt } from 'alchemy/AdoptPolicy';
import { Stage } from 'alchemy/Stage';
import * as Config from 'effect/Config';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Output from 'alchemy/Output';
import * as Redacted from 'effect/Redacted';

import { Ingest, Logs, Traces } from './src/observability';
import { isEphemeralCloudTestStage, STAGE_PUBLIC_SITE_URLS } from './app/lib/runtime-identity';

export const PRODUCTION_DATABASE_NAME = 'gbf-account-db';
export const PRODUCTION_DATABASE_ID = '4208d1ff-4b33-43b3-a8e5-900b43ee37cf';
export const PRODUCTION_WORKER_NAME = 'gbf-account-manager-production';
const PRODUCTION_SITE_URL = STAGE_PUBLIC_SITE_URLS.production;
const STAGING_SITE_URL = STAGE_PUBLIC_SITE_URLS.staging;

const ProductionDatabase = Cloudflare.D1.Database(
  'ProductionDatabase',
  Effect.gen(function* () {
    return {
      name: PRODUCTION_DATABASE_NAME
    };
  })
).pipe(adopt(true));

const StageDatabase = Cloudflare.D1.Database(
  'StageDatabase',
  Effect.gen(function* () {
    const stage = yield* Stage;
    return {
      name: `gbf-account-db-${stage}`,
      migrationsDir: 'migrations'
    };
  })
);

const Database = Effect.gen(function* () {
  const stage = yield* Stage;
  return stage === 'production' ? yield* ProductionDatabase : yield* StageDatabase;
});

export function cloudResourceNames(stage: string) {
  return {
    worker: `gbf-account-manager-${stage}`,
    database: `gbf-account-db-${stage}`
  };
}

export function databaseLogicalResource(stage: string) {
  return stage === 'production' ? 'ProductionDatabase' : 'StageDatabase';
}

export function assertEphemeralCloudTestSafety(stage: string) {
  if (!isEphemeralCloudTestStage(stage)) throw new Error(`Unsafe cloud-test stage: ${stage || '<empty>'}`);
  const names = cloudResourceNames(stage);
  if (names.worker === PRODUCTION_WORKER_NAME || names.database === PRODUCTION_DATABASE_NAME) {
    throw new Error('Cloud-test resource identity collides with production.');
  }
  if (databaseLogicalResource(stage) === 'ProductionDatabase') {
    throw new Error('Cloud-test stage selected the production logical database.');
  }
  return names;
}

export const Website = Cloudflare.Website.Vite(
  'TanStackStart',
  Effect.gen(function* () {
    const stage = yield* Stage;
    return {
      name: cloudResourceNames(stage).worker,
      compatibility: {
        date: '2025-07-19',
        flags: ['nodejs_compat']
      },
      dev: { port: 3000 },
      workersDev: true,
      assets: { runWorkerFirst: true },
      observability: { enabled: true, traces: { enabled: true } },
      env: {
        DB: yield* Database,
        DEPLOYMENT_STAGE: stage,
        PUBLIC_SITE_URL: stage === 'production'
          ? PRODUCTION_SITE_URL
          : stage === 'staging'
            ? STAGING_SITE_URL
            : isEphemeralCloudTestStage(stage)
              ? ''
              : Config.string('PUBLIC_SITE_URL')
      }
    };
  })
);

export type WebsiteEnv = Cloudflare.InferEnv<typeof Website>;

export default Alchemy.Stack(
  'GbfAccountManager',
  {
    providers: Layer.mergeAll(Cloudflare.providers(), Axiom.providers()),
    state: Cloudflare.state()
  },
  Effect.gen(function* () {
    const stage = yield* Stage;
    const website = yield* Website;
    const database = yield* Database;

    const observability =
      stage !== 'staging'
        ? undefined
        : yield* Effect.gen(function* () {
            const traces = yield* Traces;
            const logs = yield* Logs;
            const ingest = yield* Ingest;

            yield* Cloudflare.Workers.ObservabilityDestination('TracesExport', {
              name: `gbf-${stage}-traces-export`,
              url: traces.otelTracesEndpoint,
              headers: {
                authorization: Output.map(ingest.token, (token) => `Bearer ${Redacted.value(token)}`),
                'x-axiom-dataset': traces.name
              },
              logpushDataset: 'opentelemetry-traces'
            });

            yield* Cloudflare.Workers.ObservabilityDestination('LogsExport', {
              name: `gbf-${stage}-logs-export`,
              url: logs.otelLogsEndpoint,
              headers: {
                authorization: Output.map(ingest.token, (token) => `Bearer ${Redacted.value(token)}`),
                'x-axiom-dataset': logs.name
              },
              logpushDataset: 'opentelemetry-logs'
            });

            return {
              tracesDataset: traces.name,
              logsDataset: logs.name
            };
          });

    return {
      stage,
      websiteUrl: website.url.as<string>(),
      databaseName: database.databaseName.as<string>(),
      expectedProductionDatabaseId: stage === 'production' ? PRODUCTION_DATABASE_ID : undefined,
      observability
    };
  })
);
