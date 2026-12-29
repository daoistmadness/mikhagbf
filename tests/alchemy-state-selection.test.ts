import { expect, test } from 'bun:test';
import { BunServices } from '@effect/platform-bun';
import { resolveStage } from 'alchemy/Cli/commands/flags';
import { Stage } from 'alchemy/Stage';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Option from 'effect/Option';

test('CLI staging selects the Cloudflare state layer without ALCHEMY_STAGE', async () => {
  const previousStage = process.env.ALCHEMY_STAGE;
  const previousCloudTestStage = process.env.ALCHEMY_CLOUD_TEST_STAGE;
  const previousToken = process.env.CLOUDFLARE_API_TOKEN;
  delete process.env.ALCHEMY_STAGE;
  delete process.env.ALCHEMY_CLOUD_TEST_STAGE;
  delete process.env.CLOUDFLARE_API_TOKEN;

  try {
    const { default: stack } = await import('../alchemy.run');
    const stage = await Effect.runPromise(resolveStage('live', 'staging', Option.none()).pipe(Effect.provide(BunServices.layer)));
    const build = Layer.build(stack.state).pipe(
      Effect.provideService(Stage, stage),
      Effect.provide(BunServices.layer),
      Effect.scoped
    );
    // The remote layer requires an HTTP client; the local layer builds without one.
    const result = await Effect.runPromiseExit(build as Effect.Effect<unknown>);
    expect(String(result)).toContain('Service not found: effect/HttpClient');
  } finally {
    if (previousStage === undefined) delete process.env.ALCHEMY_STAGE;
    else process.env.ALCHEMY_STAGE = previousStage;
    if (previousCloudTestStage === undefined) delete process.env.ALCHEMY_CLOUD_TEST_STAGE;
    else process.env.ALCHEMY_CLOUD_TEST_STAGE = previousCloudTestStage;
    if (previousToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = previousToken;
  }
});

test('configured state commands use ALCHEMY_STAGE when Alchemy provides its placeholder stage', async () => {
  const previousStage = process.env.ALCHEMY_STAGE;
  const previousCloudTestStage = process.env.ALCHEMY_CLOUD_TEST_STAGE;
  const previousToken = process.env.CLOUDFLARE_API_TOKEN;
  process.env.ALCHEMY_STAGE = 'staging';
  delete process.env.ALCHEMY_CLOUD_TEST_STAGE;
  delete process.env.CLOUDFLARE_API_TOKEN;

  try {
    const { default: stack } = await import('../alchemy.run');
    const build = Layer.build(stack.state).pipe(
      Effect.provideService(Stage, 'placeholder'),
      Effect.provide(BunServices.layer),
      Effect.scoped
    );
    const result = await Effect.runPromiseExit(build as Effect.Effect<unknown>);
    expect(String(result)).toContain('Service not found: effect/HttpClient');

    process.env.ALCHEMY_STAGE = 'local';
    process.env.CLOUDFLARE_API_TOKEN = 'configured-test-token';
    const localBuild = Layer.build(stack.state).pipe(
      Effect.provideService(Stage, 'placeholder'),
      Effect.provide(BunServices.layer),
      Effect.scoped
    );
    const localResult = await Effect.runPromiseExit(localBuild as Effect.Effect<unknown>);
    expect(localResult._tag).toBe('Success');
  } finally {
    if (previousStage === undefined) delete process.env.ALCHEMY_STAGE;
    else process.env.ALCHEMY_STAGE = previousStage;
    if (previousCloudTestStage === undefined) delete process.env.ALCHEMY_CLOUD_TEST_STAGE;
    else process.env.ALCHEMY_CLOUD_TEST_STAGE = previousCloudTestStage;
    if (previousToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = previousToken;
  }
});
