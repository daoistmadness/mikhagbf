import { isDedicatedCloudTestStage } from '../app/lib/runtime-identity';

const suppliedStage = Bun.env.ALCHEMY_CLOUD_TEST_STAGE;
const generatedStage = `alchemy-test-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
const stage = suppliedStage || generatedStage;

if (!isDedicatedCloudTestStage(stage)) {
  console.error(`Invalid ALCHEMY_CLOUD_TEST_STAGE: ${stage || '<empty>'}`);
  process.exit(2);
}

console.info(`[cloud-test] starting disposable real-cloud cycle for stage=${stage}`);
console.info(
  '[cloud-test] this creates a real Worker and D1 database and destroys them after the suite',
);

const inheritedEnvironment = Object.fromEntries(
  Object.entries(Bun.env).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  ),
);
const child = Bun.spawn(['bun', 'test', 'tests/cloud/cloud-stack.test.ts'], {
  cwd: import.meta.dir + '/..',
  env: {
    ...inheritedEnvironment,
    CI: '1',
    ALCHEMY_CLOUD_TEST_STAGE: stage,
  },
  stdin: 'inherit',
  stdout: 'inherit',
  stderr: 'inherit',
});

process.exit(await child.exited);
