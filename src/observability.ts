import * as Axiom from '@alchemy.run/axiom';
import { Stage } from 'alchemy/Stage';
import * as Effect from 'effect/Effect';

const stageResourceProps = (stage: string) => ({
  stage,
  prefix: `gbf-${stage}`
});

export const Traces = Axiom.Dataset(
  'Traces',
  Effect.gen(function* () {
    const stage = yield* Stage;
    const { prefix } = stageResourceProps(stage);

    return {
      name: `${prefix}-traces`,
      kind: 'otel:traces:v1' as const,
      description: `Worker traces for the '${stage}' stage`,
      retentionDays: 30,
      useRetentionPeriod: true
    };
  })
);

export const Logs = Axiom.Dataset(
  'Logs',
  Effect.gen(function* () {
    const stage = yield* Stage;
    const { prefix } = stageResourceProps(stage);

    return {
      name: `${prefix}-logs`,
      kind: 'otel:logs:v1' as const,
      description: `Application logs for the '${stage}' stage`,
      retentionDays: 30,
      useRetentionPeriod: true
    };
  })
);

export const Ingest = Axiom.ApiToken(
  'Ingest',
  Effect.gen(function* () {
    const stage = yield* Stage;
    const { prefix } = stageResourceProps(stage);
    const datasetCapabilities: Axiom.ApiTokenProps['datasetCapabilities'] = {
      [`${prefix}-traces`]: { ingest: ['create'] },
      [`${prefix}-logs`]: { ingest: ['create'] }
    };

    return {
      name: `${prefix}-worker-ingest`,
      description: `Worker OTEL ingest for the '${stage}' stage — traces and logs only`,
      datasetCapabilities
    };
  })
);
