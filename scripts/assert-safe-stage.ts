import {
  assertOperationSafety,
  type StageOperation
} from '../app/lib/stage-safety';

const VALID_OPERATIONS: StageOperation[] = [
  'local-runtime',
  'preview-deploy',
  'preview-destroy',
  'cloud-test',
  'staging-operation'
];

const rawArgs = process.argv.slice(2).filter((arg: string) => arg !== '--');

if (rawArgs.length < 2) {
  console.error('Refusing to continue: both <operation> and <stage> arguments are required.');
  console.error(`Usage: bun scripts/assert-safe-stage.ts <operation> <stage>`);
  console.error(`Valid operations: ${VALID_OPERATIONS.join(', ')}`);
  process.exit(1);
}

const [opArg, stageArg] = rawArgs;

if (!VALID_OPERATIONS.includes(opArg as StageOperation)) {
  console.error(`Refusing to continue: invalid operation '${opArg}'. Must be one of: ${VALID_OPERATIONS.join(', ')}`);
  process.exit(1);
}

const operation = opArg as StageOperation;
const stage = (stageArg ?? '').trim();

if (!stage) {
  console.error('Refusing to continue: an explicit, non-empty stage argument is required.');
  process.exit(1);
}

try {
  assertOperationSafety(operation, stage);
  console.log(`Verified safe stage: ${stage} (operation: ${operation})`);
} catch (error) {
  console.error(`Stage safety verification failed: ${(error as Error).message}`);
  process.exit(1);
}
