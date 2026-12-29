import { appendFile } from 'node:fs/promises';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function assertCurrentPullRequestHead(expectedSha: string, value: unknown) {
  if (!isRecord(value) || !isRecord(value.head) || typeof value.head.sha !== 'string') {
    throw new Error('GitHub returned an invalid pull request head.');
  }
  if (value.state !== 'open') throw new Error('Pull request is no longer open.');
  if (value.head.sha !== expectedSha) throw new Error('Pull request head was superseded.');
}

export function assertCurrentMainHead(expectedSha: string, value: unknown) {
  if (!isRecord(value) || typeof value.sha !== 'string') {
    throw new Error('GitHub returned an invalid main commit.');
  }
  if (value.sha !== expectedSha) throw new Error('Main revision was superseded.');
}

async function readGitHubJson(path: string) {
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  const apiUrl = process.env.GITHUB_API_URL ?? 'https://api.github.com';
  if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository))
    throw new Error('GITHUB_REPOSITORY is missing or invalid.');
  if (!token) throw new Error('GITHUB_TOKEN is required for deployment freshness checks.');

  const response = await fetch(`${apiUrl}/repos/${repository}/${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`GitHub freshness check failed with HTTP ${response.status}.`);
  try {
    return (await response.json()) as unknown;
  } catch {
    throw new Error('GitHub freshness check returned invalid JSON.');
  }
}

async function main() {
  const mode = Bun.argv[2];
  if (mode === 'preview-cleanup') {
    const number = process.env.PR_NUMBER;
    const expectedSha = process.env.EXPECTED_PR_HEAD_SHA;
    const repository = process.env.GITHUB_REPOSITORY;
    const output = process.env.GITHUB_OUTPUT;
    if (
      !number ||
      !/^[1-9]\d*$/.test(number) ||
      !Number.isSafeInteger(Number(number)) ||
      !expectedSha ||
      !/^[a-f\d]{40}$/i.test(expectedSha) ||
      !output
    ) {
      throw new Error(
        'PR_NUMBER, EXPECTED_PR_HEAD_SHA, and GITHUB_OUTPUT are required for cleanup.',
      );
    }
    const current = await readGitHubJson(`pulls/${number}`);
    if (
      !isRecord(current) ||
      current.number !== Number(number) ||
      !isRecord(current.base) ||
      !isRecord(current.base.repo) ||
      typeof current.base.repo.full_name !== 'string' ||
      current.base.repo.full_name.toLowerCase() !== repository?.toLowerCase() ||
      (current.state !== 'open' && current.state !== 'closed') ||
      !isRecord(current.head) ||
      typeof current.head.sha !== 'string' ||
      !/^[a-f\d]{40}$/i.test(current.head.sha)
    ) {
      throw new Error('GitHub returned invalid pull request state or identity.');
    }
    const allowed =
      current.state === 'closed' && current.head.sha.toLowerCase() === expectedSha.toLowerCase();
    await appendFile(output, `allow_cleanup=${allowed}\n`);
    console.log(
      allowed
        ? 'Current closed PR matches; cleanup allowed.'
        : 'Stale close event; cleanup skipped.',
    );
    return;
  }
  if (mode === 'pull-request') {
    const number = process.env.PR_NUMBER;
    const expectedSha = process.env.EXPECTED_PR_HEAD_SHA;
    if (!number || !/^\d+$/.test(number) || !expectedSha || !/^[a-f\d]{40}$/i.test(expectedSha)) {
      throw new Error(
        'PR_NUMBER and EXPECTED_PR_HEAD_SHA are required for preview freshness checks.',
      );
    }
    const current = await readGitHubJson(`pulls/${number}`);
    assertCurrentPullRequestHead(expectedSha, current);
    console.log(`Verified current open PR head ${expectedSha.slice(0, 12)}.`);
    return;
  }

  if (mode === 'main') {
    const expectedSha = process.env.GITHUB_SHA;
    if (!expectedSha || !/^[a-f\d]{40}$/i.test(expectedSha))
      throw new Error('GITHUB_SHA is required for production freshness checks.');
    const current = await readGitHubJson('commits/main');
    assertCurrentMainHead(expectedSha, current);
    console.log(`Verified current main head ${expectedSha.slice(0, 12)}.`);
    return;
  }

  throw new Error('Usage: bun scripts/assert-ci-current.ts <pull-request|preview-cleanup|main>');
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'CI freshness check failed.');
    process.exitCode = 1;
  }
}
