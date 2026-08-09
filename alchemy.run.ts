import * as Alchemy from 'alchemy';
import * as Cloudflare from 'alchemy/Cloudflare';
import { adopt } from 'alchemy/AdoptPolicy';
import { Stage } from 'alchemy/Stage';
import * as Config from 'effect/Config';
import * as Effect from 'effect/Effect';

const PRODUCTION_DATABASE_NAME = 'gbf-account-db';
const PRODUCTION_DATABASE_ID = '4208d1ff-4b33-43b3-a8e5-900b43ee37cf';
const PRODUCTION_SITE_URL = 'https://gbfroster.mikuy.my.id';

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
      env: {
        DB: yield* Database,
        ADMIN_USER_ID: Config.redacted('ADMIN_USER_ID'),
        PUBLIC_SITE_URL: stage === 'production' ? PRODUCTION_SITE_URL : Config.string('PUBLIC_SITE_URL')
      }
    };
  })
);

export type WebsiteEnv = Cloudflare.InferEnv<typeof Website>;

export default Alchemy.Stack(
  'GbfAccountManager',
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state()
  },
  Effect.gen(function* () {
    const stage = yield* Stage;
    const website = yield* Website;
    const database = yield* Database;

    return {
      stage,
      websiteUrl: website.url.as<string>(),
      databaseName: database.databaseName.as<string>(),
      expectedProductionDatabaseId: stage === 'production' ? PRODUCTION_DATABASE_ID : undefined
    };
  })
);
