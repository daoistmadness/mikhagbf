import { describe, expect, test } from 'bun:test';
import { createRequire } from 'node:module';

const { load } = createRequire(import.meta.url)('js-yaml') as { load: (source: string) => unknown };

const workflow = load(await Bun.file(`${import.meta.dir}/../.github/workflows/ci.yml`).text()) as {
  on?: {
    workflow_dispatch?: {
      inputs?: { deploy_production?: { default?: boolean; required?: boolean; type?: string } };
    };
  };
  jobs?: Record<
    string,
    {
      if?: string;
      permissions?: Record<string, string>;
      steps?: Array<{ id?: string; name?: string; if?: string; run?: string }>;
    }
  >;
};

describe('CI deployment boundaries', () => {
  test('PR preview deployment and cleanup require opt-in, and cleanup verifies the current closed PR', () => {
    expect(workflow.jobs?.['preview-deploy']?.if).toContain(
      "vars.ENABLE_PR_PREVIEW_DEPLOYMENTS == 'true'",
    );
    const cleanup = workflow.jobs?.['preview-cleanup'];
    expect(cleanup?.if).toBe(
      "github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository && github.event.action == 'closed' && vars.ENABLE_PR_PREVIEW_DEPLOYMENTS == 'true'",
    );
    const steps = cleanup?.steps ?? [];
    const safetyIndex = steps.findIndex(
      (step) => step.name === 'Verify preview stage safety for destruction',
    );
    const freshnessIndex = steps.findIndex((step) => step.id === 'verify-current-pr');
    const destroyIndex = steps.findIndex(
      (step) => step.name === 'Destroy Alchemy PR preview stage',
    );
    expect(safetyIndex).toBeGreaterThanOrEqual(0);
    expect(freshnessIndex).toBeGreaterThan(safetyIndex);
    expect(destroyIndex).toBeGreaterThan(freshnessIndex);
    expect(steps[freshnessIndex]).toMatchObject({
      name: 'Verify PR is still closed at the event revision',
      run: 'bun scripts/assert-ci-current.ts preview-cleanup',
      env: {
        GITHUB_TOKEN: '${{ secrets.GITHUB_TOKEN }}',
        PR_NUMBER: '${{ github.event.pull_request.number }}',
        EXPECTED_PR_HEAD_SHA: '${{ github.event.pull_request.head.sha }}',
      },
    });
    expect(steps[destroyIndex]?.if).toBe(
      "success() && steps.verify-current-pr.outputs.allow_cleanup == 'true'",
    );
    expect(cleanup?.permissions).toMatchObject({
      contents: 'read',
      'pull-requests': 'write',
      issues: 'write',
    });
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
