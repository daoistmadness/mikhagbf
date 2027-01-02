import { describe, expect, test } from 'bun:test';
import { createRequire } from 'node:module';

const { load } = createRequire(import.meta.url)('js-yaml') as { load: (source: string) => unknown };

const workflow = load(await Bun.file(`${import.meta.dir}/../.github/workflows/ci.yml`).text()) as {
  on?: {
    workflow_dispatch?: {
      inputs?: {
        deploy_production?: { default?: boolean; required?: boolean; type?: string };
        plan_production_only?: { default?: boolean; required?: boolean; type?: string };
        expected_plan_sha256?: { default?: string; required?: boolean; type?: string };
        expected_plan_source_sha?: { default?: string; required?: boolean; type?: string };
      };
    };
  };
  jobs?: Record<
    string,
    {
      if?: string;
      env?: Record<string, unknown>;
      permissions?: Record<string, string>;
      steps?: Array<{
        id?: string;
        name?: string;
        if?: string;
        run?: string;
        env?: Record<string, unknown>;
      }>;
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

  test('production plan can run without opening the deploy gate', () => {
    expect(workflow.on?.workflow_dispatch?.inputs?.plan_production_only).toMatchObject({
      default: false,
      required: true,
      type: 'boolean',
    });
    expect(workflow.on?.workflow_dispatch?.inputs?.expected_plan_sha256).toMatchObject({
      default: '',
      required: false,
      type: 'string',
    });
    expect(workflow.on?.workflow_dispatch?.inputs?.expected_plan_source_sha).toMatchObject({
      default: '',
      required: false,
      type: 'string',
    });
    const plan = workflow.jobs?.['production-plan'];
    expect(plan?.if).toBe(
      "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && (inputs.deploy_production == true || inputs.plan_production_only == true)",
    );
    const planStep = plan?.steps?.find((step) => step.name === 'Run Alchemy production plan');
    expect(planStep?.run).toContain('cat "$RUNNER_TEMP/production-plan"');
    expect(planStep?.run).toContain('>> "$GITHUB_STEP_SUMMARY"');
    expect(planStep?.run).toContain('Plan SHA-256:');
    expect(planStep?.run).not.toContain('bun alchemy deploy');
    const digestGate = plan?.steps?.find(
      (step) => step.name === 'Verify reviewed plan before deployment',
    );
    expect(digestGate).toMatchObject({ if: 'inputs.deploy_production == true' });
    expect(digestGate?.run).toContain('test "$EXPECTED_PLAN_SOURCE_SHA" = "$GITHUB_SHA"');
    expect(digestGate?.run).toContain('[[ "$EXPECTED_PLAN_SHA256" =~ ^[0-9a-f]{64}$ ]]');
    expect(digestGate?.run).toContain('test "$ACTUAL_PLAN_SHA256" = "$EXPECTED_PLAN_SHA256"');
    expect(digestGate?.env).toMatchObject({
      ACTUAL_PLAN_SHA256: '${{ steps.plan.outputs.plan_sha256 }}',
      EXPECTED_PLAN_SHA256: '${{ inputs.expected_plan_sha256 }}',
      EXPECTED_PLAN_SOURCE_SHA: '${{ inputs.expected_plan_source_sha }}',
    });
    const deployStep = workflow.jobs?.['production-release']?.steps?.find(
      (step) => step.name === 'Verify approved evidence and deploy',
    );
    expect(deployStep?.run).toContain('sha256sum --check');
    expect(workflow.jobs?.['production-release']?.if).toBe(
      "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.deploy_production == true",
    );
  });

  test('production Cloudflare credentials are scoped to Alchemy steps', () => {
    for (const jobName of ['production-plan', 'production-release']) {
      const job = workflow.jobs?.[jobName];
      const cloudflareVariables = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'] as const;
      for (const variable of cloudflareVariables) expect(job?.env?.[variable]).toBeUndefined();
      expect(job?.env?.PUBLIC_SITE_URL).toBeUndefined();
      const alchemyStep = job?.steps?.find((step) => step.run?.includes('bun alchemy'));
      expect(alchemyStep?.env).toMatchObject({
        CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}',
        CLOUDFLARE_ACCOUNT_ID: '${{ vars.CLOUDFLARE_ACCOUNT_ID || secrets.CLOUDFLARE_ACCOUNT_ID }}',
        PUBLIC_SITE_URL: 'https://gbfroster.mikuy.my.id',
      });
      for (const step of job?.steps ?? []) {
        if (step !== alchemyStep) {
          for (const variable of cloudflareVariables) expect(step.env?.[variable]).toBeUndefined();
          expect(step.env?.PUBLIC_SITE_URL).toBeUndefined();
        }
      }
    }
  });
});
