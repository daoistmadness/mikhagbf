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
import { STAGE_PUBLIC_SITE_URLS } from './app/lib/runtime-identity';

const PRODUCTION_DATABASE_NAME = 'gbf-account-db';
const PRODUCTION_DATABASE_ID = '4208d1ff-4b33-43b3-a8e5-900b43ee37cf';
const PRODUCTION_SITE_URL = STAGE_PUBLIC_SITE_URLS.production;
const STAGING_SITE_URL = STAGE_PUBLIC_SITE_URLS.staging;
const E2E_ADMIN_USER_ID = 'e2e-admin-user';

const ProductionDatabase = Cloudflare.D1.Database(
  'ProductionDatabase',
  Effect.gen(function* () {
    return {
      name: PRODUCTION_DATABASE_NAME,
      migrationsDir: 'migrations'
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

export const Website = Cloudflare.Website.Vite(
  'TanStackStart',
  Effect.gen(function* () {
    const stage = yield* Stage;
    return {
      name: `gbf-account-manager-${stage}`,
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
        ADMIN_USER_ID: stage === 'e2e' ? E2E_ADMIN_USER_ID : Config.redacted('ADMIN_USER_ID'),
        DEPLOYMENT_STAGE: stage,
        PUBLIC_SITE_URL: stage === 'production' ? PRODUCTION_SITE_URL : stage === 'staging' ? STAGING_SITE_URL : Config.string('PUBLIC_SITE_URL')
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
      stage === 'local' || stage === 'e2e'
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
