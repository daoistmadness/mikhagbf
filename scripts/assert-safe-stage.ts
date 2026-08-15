import { assertSafePreviewStage, PROTECTED_STAGES } from '../app/lib/stage-safety';

const stage = (process.argv[2] ?? process.env.ALCHEMY_STAGE ?? '').trim();

if (!stage) {
  console.error('Refusing to continue: an explicit stage argument is required.');
  process.exit(1);
}

if (PROTECTED_STAGES.includes(stage.toLowerCase() as (typeof PROTECTED_STAGES)[number])) {
  console.error(`Refusing destructive/preview CI action for protected stage: ${stage}`);
  process.exit(1);
}

try {
  const names = assertSafePreviewStage(stage);
  console.log(`Verified safe isolated preview stage: ${stage} (Worker: ${names.worker}, DB: ${names.database})`);
} catch (error) {
  console.error(`Stage safety verification failed: ${(error as Error).message}`);
  process.exit(1);
}
