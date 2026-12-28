import { describe, expect, test } from 'bun:test';
import { createRequire } from 'node:module';

const { load } = createRequire(import.meta.url)('js-yaml') as { load: (source: string) => unknown };

const workflow = load(await Bun.file(`${import.meta.dir}/../.github/workflows/ci.yml`).text()) as {
  on?: {
    workflow_dispatch?: {
      inputs?: { deploy_production?: { default?: boolean; required?: boolean; type?: string } };
    };
  };
  jobs?: Record<string, { if?: string }>;
};

describe('CI deployment boundaries', () => {
  test('PR previews require opt-in and closed previews always clean up', () => {
    expect(workflow.jobs?.['preview-deploy']?.if).toContain(
      "vars.ENABLE_PR_PREVIEW_DEPLOYMENTS == 'true'",
    );
    expect(workflow.jobs?.['preview-cleanup']?.if).toBe(
      "github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository && github.event.action == 'closed'",
    );
  });

  test('production deploy requires an explicit workflow dispatch input', () => {
    expect(workflow.on?.workflow_dispatch?.inputs?.deploy_production).toMatchObject({
      default: false,
      required: true,
      type: 'boolean',
    });
    expect(workflow.jobs?.['production-release']?.if).toBe(
      "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.deploy_production == true",
    );
  });
});
