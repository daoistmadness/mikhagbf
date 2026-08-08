export interface AlchemyStageConfig {
  name: string;
  stage: 'local' | 'staging';
  provider: 'cloudflare';
  resources: {
    d1: {
      binding: string;
      databaseName: string;
      databaseId: string;
    };
    worker: {
      name: string;
      framework: 'tanstack-start';
      ssr: true;
      bindings: Record<string, string>;
    };
  };
}

export const alchemyStagingConfig: AlchemyStageConfig = {
  name: 'gbf-account-manager-staging',
  stage: 'staging',
  provider: 'cloudflare',
  resources: {
    d1: {
      binding: 'DB',
      databaseName: 'gbf-staging-db',
      databaseId: 'staging-d1-db-id'
    },
    worker: {
      name: 'gbf-account-manager-staging',
      framework: 'tanstack-start',
      ssr: true,
      bindings: {
        DB: 'gbf-staging-db'
      }
    }
  }
};

export default alchemyStagingConfig;
