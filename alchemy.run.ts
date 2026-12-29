import * as Alchemy from 'alchemy';
import * as Axiom from '@alchemy.run/axiom';
import * as Cloudflare from '@alchemy.run/cloudflare';
import * as GitHub from '@alchemy.run/github';
import { adopt } from 'alchemy/AdoptPolicy';
import { Stage } from 'alchemy/Stage';
import * as Config from 'effect/Config';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Output from 'alchemy/Output';
import * as Redacted from 'effect/Redacted';

import { Ingest, Logs, Traces } from './src/observability';
import { isEphemeralCloudTestStage, shouldUseLocalAlchemyState } from './app/lib/runtime-identity';
import {
  assertEphemeralCloudTestSafety,
  assertSafePreviewStage,
  cloudResourceNames,
  databaseLogicalResource,
  isPrStage,
  parsePrNumber,
  PRODUCTION_DATABASE_ID,
  PRODUCTION_DATABASE_NAME,
  PRODUCTION_SITE_URL,
  PRODUCTION_WORKER_NAME,
  STAGING_SITE_URL,
  assertOperationSafety,
  classifyStage,
  evaluateStageOperation,
  type StageKind,
  type StageOperation
} from './app/lib/stage-safety';

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyLegacyProjection } from './scripts/d1-migration-contract';

const projectRoot = dirname(fileURLToPath(import.meta.url));
verifyLegacyProjection(resolve(projectRoot, 'migrations'), resolve(projectRoot, 'd1-migrations'));

export {
  assertEphemeralCloudTestSafety,
  assertOperationSafety,
  assertSafePreviewStage,
  classifyStage,
  cloudResourceNames,
  databaseLogicalResource,
  evaluateStageOperation,
  isPrStage,
  parsePrNumber,
  PRODUCTION_DATABASE_ID,
  PRODUCTION_DATABASE_NAME,
  PRODUCTION_WORKER_NAME,
  type StageKind,
  type StageOperation
};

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
    if (isPrStage(stage)) {
      assertSafePreviewStage(stage);
    }
    return {
      name: `gbf-account-db-${stage}`,
      migrations: './d1-migrations'
    };
  })
);

function resolveDevPort() {
  const raw = process.env.ALCHEMY_DEV_PORT;
  if (!raw) return 3000;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(`Invalid ALCHEMY_DEV_PORT: ${raw}`);
  }
  return port;
}

const devPort = resolveDevPort();

const Database = Effect.gen(function* () {
  const stage = yield* Stage;
  if (isPrStage(stage)) {
    assertSafePreviewStage(stage);
  }
  return stage === 'production' ? yield* ProductionDatabase : yield* StageDatabase;
});

export const Website = Cloudflare.Website.Vite(
  'TanStackStart',
  Effect.gen(function* () {
    const stage = yield* Stage;
    if (isPrStage(stage)) {
      assertSafePreviewStage(stage);
    }
    return {
      name: cloudResourceNames(stage).worker,
      compatibility: {
        date: '2025-07-19',
        flags: ['nodejs_compat']
      },
      dev: { port: devPort },
      workersDev: true,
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
              : Config.String('PUBLIC_SITE_URL'),
        WIKI_SYNC_IMPORT_TOKEN: Config.Redacted('WIKI_SYNC_IMPORT_TOKEN').pipe(Config.withDefault(''))
      }
    };
  })
);

export type WebsiteEnv = Cloudflare.InferEnv<typeof Website>;

export default Alchemy.Stack(
  'GbfAccountManager',
  {
    providers: Layer.mergeAll(
      Cloudflare.providers(),
      Axiom.providers(),
      GitHub.providers()
    ),
    state: Layer.unwrap(Effect.gen(function* () {
      const stage = yield* Stage;
      return shouldUseLocalAlchemyState(stage === 'placeholder' ? process.env.ALCHEMY_STAGE : stage, process.env.ALCHEMY_CLOUD_TEST_STAGE, process.env.CLOUDFLARE_API_TOKEN)
        ? Alchemy.localState()
        : Cloudflare.state();
    }))
  },
  Effect.gen(function* () {
    const stage = yield* Stage;
    const website = yield* Website;
    const database = yield* Database;

    const prNumber = parsePrNumber(stage) ?? (process.env.PR_NUMBER ? parseInt(process.env.PR_NUMBER, 10) : undefined);
    const hasGitHubAuth = Boolean(process.env.GITHUB_TOKEN || process.env.GITHUB_ACCESS_TOKEN);

    if (prNumber && hasGitHubAuth) {
      const [defaultOwner, defaultRepo] = (process.env.GITHUB_REPOSITORY ?? 'mikhailryu/mikhagbf').split('/');
      const owner = process.env.GITHUB_REPOSITORY_OWNER ?? defaultOwner ?? 'mikhailryu';
      const repository = process.env.GITHUB_REPOSITORY_NAME ?? defaultRepo ?? 'mikhagbf';
      const commitSha = process.env.GITHUB_SHA ? process.env.GITHUB_SHA.slice(0, 7) : 'preview';

      yield* GitHub.Comment('preview-comment', {
        owner,
        repository,
        issueNumber: prNumber,
        allowDelete: true,
        body: Output.interpolate`## 🚀 Preview Deployed

| Parameter | Value |
|---|---|
| **Stage** | \`${stage}\` |
| **Preview URL** | ${website.url} |
| **Commit** | \`${commitSha}\` |

*This isolated preview environment runs with a disposable D1 database and Worker. This comment updates automatically on subsequent pushes.*`
      });
    }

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
