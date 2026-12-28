// [stacks/github.ts]
// [Provisions least-privilege Cloudflare CI token and exports to GitHub repository secrets]
// [Tech Stack: Alchemy v2 / Cloudflare / GitHub]

import * as Alchemy from 'alchemy';
import * as Cloudflare from '@alchemy.run/cloudflare';
import * as GitHub from '@alchemy.run/github';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';

export default Alchemy.Stack(
  'GitHubBootstrap',
  {
    providers: Layer.mergeAll(
      Cloudflare.providers(),
      GitHub.providers()
    ),
    state: Alchemy.localState()
  },
  Effect.gen(function* () {
    const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;
    const [defaultOwner, defaultRepo] = (process.env.GITHUB_REPOSITORY ?? 'mikhailryu/mikhagbf').split('/');
    const owner = process.env.GITHUB_REPOSITORY_OWNER ?? defaultOwner ?? 'mikhailryu';
    const repository = process.env.GITHUB_REPOSITORY_NAME ?? defaultRepo ?? 'mikhagbf';

    // Provision least-privilege Account API token for CI deployments
    // Minimal permissions required for Mikhagbf Roster Manager:
    // - Workers Scripts Write: Deploying TanStack Start Cloudflare Worker
    // - Workers KV Storage Write: Alchemy Cloudflare.state() remote state store
    // - D1 Write: Creating and migrating ephemeral PR preview D1 databases
    // - Secrets Store Write: Reading and binding Alchemy state-store secrets
    // - Account Settings Read: Resolving Cloudflare account environment context
    // - Workers Observability Write: Configuring Worker telemetry/observability
    const token = yield* Cloudflare.ApiToken.AccountApiToken('ci-deploy-token', {
      name: 'mikhagbf-ci-deploy-token',
      accountId,
      policies: [
        {
          effect: 'allow',
          permissionGroups: [
            'Workers Scripts Write',
            'Workers KV Storage Write',
            'D1 Write',
            'Secrets Store Write',
            'Account Settings Read',
            'Workers Observability Write'
          ],
          resources: { [`com.cloudflare.api.account.${accountId}`]: '*' }
        }
      ]
    });

    // Write required credentials as secrets/variables to GitHub repository
    yield* GitHub.Secret('cf-api-token', {
      owner,
      repository,
      name: 'CLOUDFLARE_API_TOKEN',
      value: token.value
    });

    yield* GitHub.Variable('cf-account-id', {
      owner,
      repository,
      name: 'CLOUDFLARE_ACCOUNT_ID',
      value: accountId
    });

    return {
      tokenId: token.tokenId,
      owner,
      repository
    };
  })
);
