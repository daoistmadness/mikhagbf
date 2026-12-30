import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const { load } = createRequire(import.meta.url)('js-yaml') as { load: (source: string) => unknown };
const workflow = load(await Bun.file(`${import.meta.dir}/../.github/workflows/ci.yml`).text()) as {
  jobs: {
    'preview-cleanup': { steps: Array<{ id?: string; name?: string; run?: string; if?: string }> };
  };
};
const guard = workflow.jobs['preview-cleanup'].steps.find(
  (step) => step.id === 'verify-current-pr',
);
const destroy = workflow.jobs['preview-cleanup'].steps.find(
  (step) => step.name === 'Destroy Alchemy PR preview stage',
);

const head = 'a'.repeat(40);
const repository = 'example/project';
const closed = {
  number: 42,
  state: 'closed',
  head: { sha: head },
  base: { repo: { full_name: repository } },
};

async function runCleanupGuard(
  response: unknown,
  options: { status?: number; number?: string; repository?: string; invalidJson?: boolean } = {},
) {
  const directory = mkdtempSync(join(tmpdir(), 'preview-cleanup-test-'));
  const output = join(directory, 'output');
  writeFileSync(output, '');
  const paths: string[] = [];
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch(request) {
      paths.push(new URL(request.url).pathname);
      return options.invalidJson
        ? new Response('{', { status: options.status ?? 200 })
        : Response.json(response, { status: options.status ?? 200 });
    },
  });
  try {
    expect(guard?.run).toBe('bun scripts/assert-ci-current.ts preview-cleanup');
    expect(destroy?.if).toBe(
      "success() && steps.verify-current-pr.outputs.allow_cleanup == 'true'",
    );
    const child = Bun.spawn(['sh', '-c', guard!.run!], {
      cwd: join(import.meta.dir, '..'),
      env: {
        PATH: `${dirname(process.execPath)}:${process.env.PATH}`,
        GITHUB_API_URL: server.url.origin,
        GITHUB_REPOSITORY: options.repository ?? repository,
        GITHUB_TOKEN: 'synthetic-test-token',
        GITHUB_OUTPUT: output,
        PR_NUMBER: options.number ?? '42',
        EXPECTED_PR_HEAD_SHA: head,
      },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const [exitCode, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    const result = readFileSync(output, 'utf8');
    let destroyCalls = 0;
    if (exitCode === 0 && result === 'allow_cleanup=true\n') {
      const stub = Bun.spawn([process.execPath, '-e', "console.log('stub destroy')"], {
        stdout: 'pipe',
        stderr: 'pipe',
      });
      const [stubExit, stubOutput] = await Promise.all([
        stub.exited,
        new Response(stub.stdout).text(),
      ]);
      if (stubExit === 0 && stubOutput === 'stub destroy\n') destroyCalls++;
    }
    return { exitCode, stdout, stderr, result, destroyCalls, paths };
  } finally {
    server.stop(true);
    rmSync(directory, { recursive: true, force: true });
  }
}

test('matching closed PR permits the existing cleanup path on repeated events', async () => {
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await runCleanupGuard(closed);
    expect(result).toMatchObject({
      exitCode: 0,
      result: 'allow_cleanup=true\n',
      destroyCalls: 1,
      paths: ['/repos/example/project/pulls/42'],
    });
  }
});

test('reopened or superseded PR skips destruction for the historical close event', async () => {
  for (const response of [
    { ...closed, state: 'open' },
    { ...closed, head: { sha: 'b'.repeat(40) } },
  ]) {
    const result = await runCleanupGuard(response);
    expect(result).toMatchObject({ exitCode: 0, result: 'allow_cleanup=false\n', destroyCalls: 0 });
    expect(result.stdout).toContain('cleanup skipped');
  }
});

test('lookup errors, malformed state, and wrong PR identity fail closed', async () => {
  for (const [response, options] of [
    [closed, { status: 503 }],
    [closed, { invalidJson: true }],
    [{ ...closed, head: {} }, {}],
    [{ ...closed, state: 'unknown' }, {}],
    [{ ...closed, number: 43 }, {}],
    [{ ...closed, base: { repo: { full_name: 'example/other' } } }, {}],
    [closed, { number: '0' }],
    [closed, { repository: 'invalid' }],
  ] as const) {
    const result = await runCleanupGuard(response, options);
    expect(result.exitCode).toBe(1);
    expect(result.result).toBe('');
    expect(result.destroyCalls).toBe(0);
    expect(result.stderr).not.toBe('');
  }
});

test('stage safety rejects protected and non-preview targets before cleanup', async () => {
  for (const stage of ['production', 'staging', 'pr-invalid']) {
    const child = Bun.spawn(
      [process.execPath, 'scripts/assert-safe-stage.ts', 'preview-destroy', stage],
      {
        cwd: join(import.meta.dir, '..'),
        env: { PATH: process.env.PATH },
        stdout: 'pipe',
        stderr: 'pipe',
      },
    );
    expect(await child.exited).toBe(1);
  }
});
