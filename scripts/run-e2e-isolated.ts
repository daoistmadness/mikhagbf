import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { assertOperationSafety } from '../app/lib/stage-safety';

const repoRoot = resolve(import.meta.dir, '..');
const stage = 'e2e';
assertOperationSafety('local-runtime', stage);

async function assertPortAvailable(portToCheck: number) {
  await new Promise<void>((resolvePort, rejectPort) => {
    const server = createServer();
    server.once('error', (error: NodeJS.ErrnoException) => {
      rejectPort(new Error(`E2E_PORT ${portToCheck} is unavailable: ${error.code ?? error.message}`));
    });
    server.once('listening', () => {
      server.close(() => resolvePort());
    });
    server.listen(portToCheck, '127.0.0.1');
  });
}

function processUsesAlchemyDir(pid: string, alchemyDir: string) {
  try {
    const environ = readFileSync(`/proc/${pid}/environ`);
    const marker = Buffer.from(`ALCHEMY_DIR=${alchemyDir}\0`);
    return environ.includes(marker);
  } catch {
    return false;
  }
}

function findIsolatedProcesses(alchemyDir: string) {
  const pids: number[] = [];
  let entries: string[];
  try {
    entries = readdirSync('/proc');
  } catch {
    return pids;
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    if (Number(entry) === process.pid) continue;
    if (processUsesAlchemyDir(entry, alchemyDir)) pids.push(Number(entry));
  }
  return pids;
}

async function stopIsolatedProcesses(alchemyDir: string) {
  const initial = findIsolatedProcesses(alchemyDir);
  for (const pid of initial) {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {
      // Process already exited.
    }
  }
  if (initial.length === 0) return;

  const deadline = Date.now() + 3_000;
  while (Date.now() < deadline) {
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    if (findIsolatedProcesses(alchemyDir).length === 0) return;
  }
  for (const pid of findIsolatedProcesses(alchemyDir)) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // Process already exited.
    }
  }
}

export function safeRemoveIsolatedRoot(root: string, alchemyDir: string) {
  const absoluteRoot = resolve(root);
  const resolvedRoot = realpathSync(absoluteRoot);
  if (resolvedRoot !== absoluteRoot) {
    throw new Error(`Refusing cleanup through a symlinked path: ${absoluteRoot}`);
  }
  const base = resolvedRoot.split(sep).at(-1) ?? '';
  if (!base.startsWith('mikhagbf-e2e-')) {
    throw new Error(`Refusing to remove unexpected isolated root: ${resolvedRoot}`);
  }
  const resolvedRepoRoot = realpathSync(repoRoot);
  if (resolvedRoot === resolvedRepoRoot || resolvedRoot.startsWith(`${resolvedRepoRoot}${sep}`)) {
    throw new Error(`Refusing to remove a directory inside the repository: ${resolvedRoot}`);
  }
  const resolvedAlchemyDir = resolve(alchemyDir);
  if (!resolvedAlchemyDir.startsWith(`${absoluteRoot}${sep}`)) {
    throw new Error(`Refusing cleanup because ALCHEMY_DIR is outside the isolated root: ${alchemyDir}`);
  }
  rmSync(resolvedRoot, { recursive: true, force: true });
}

export function resolveIsolatedTempRoot(tempRoot: string) {
  const requestedRoot = resolve(tempRoot);
  const missingSegments: string[] = [];
  const lexicalRepoRoot = resolve(repoRoot);
  if (requestedRoot === lexicalRepoRoot || requestedRoot.startsWith(`${lexicalRepoRoot}${sep}`)) {
    throw new Error(`Refusing to create E2E state inside the repository: ${requestedRoot}`);
  }
  let existingPath = requestedRoot;
  while (!existsSync(existingPath)) {
    const parentPath = dirname(existingPath);
    if (parentPath === existingPath) {
      throw new Error(`Unable to resolve E2E temporary root: ${tempRoot}`);
    }
    missingSegments.unshift(basename(existingPath));
    existingPath = parentPath;
  }

  const resolvedRepoRoot = realpathSync(repoRoot);
  const canonicalRoot = resolve(realpathSync(existingPath), ...missingSegments);
  if (canonicalRoot === resolvedRepoRoot || canonicalRoot.startsWith(`${resolvedRepoRoot}${sep}`)) {
    throw new Error(`Refusing to create E2E state inside the repository: ${canonicalRoot}`);
  }

  mkdirSync(canonicalRoot, { recursive: true });
  const actualRoot = realpathSync(canonicalRoot);
  if (actualRoot !== canonicalRoot) {
    throw new Error(`Refusing E2E temporary root reached through a symlink: ${canonicalRoot}`);
  }
  return actualRoot;
}

async function main() {
  const port = Number(process.env.E2E_PORT ?? 3100);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(`Invalid E2E_PORT: ${process.env.E2E_PORT}`);
  }
  await assertPortAvailable(port);

  const tmpRoot = resolveIsolatedTempRoot(process.env.E2E_TMP_ROOT ?? tmpdir());
  const isolatedRoot = mkdtempSync(join(tmpRoot, 'mikhagbf-e2e-'));
  const alchemyDir = join(isolatedRoot, '.alchemy');
  try {
    const envFile = join(isolatedRoot, '.env');
    const baseUrl = `http://127.0.0.1:${port}`;
    writeFileSync(
      envFile,
      [
        `PUBLIC_SITE_URL=${baseUrl}`,
        'AXIOM_TOKEN=local-placeholder',
        'CLOUDFLARE_ACCOUNT_ID=00000000000000000000000000000000',
        'CLOUDFLARE_API_TOKEN=local-placeholder',
        ''
      ].join('\n'),
      { mode: 0o600 }
    );

    const args = process.argv.slice(2).filter((arg: string, index: number) => !(index === 0 && arg === '--'));
    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      ALCHEMY_STAGE: stage,
      ALCHEMY_DIR: alchemyDir,
      ALCHEMY_ENV_FILE: envFile,
      E2E_STAGE: stage,
      E2E_PORT: String(port),
      PORT: String(port),
      ALCHEMY_DEV_PORT: String(port),
      BASE_URL: baseUrl,
      E2E_ISOLATED_ROOT: isolatedRoot,
      E2E_TMP_ROOT: tmpRoot
    };

    const playwrightBin = join(repoRoot, 'node_modules', '.bin', 'playwright');
    if (!existsSync(playwrightBin)) {
      throw new Error(`Playwright binary not found at ${playwrightBin}. Run aube install --frozen-lockfile first.`);
    }

    console.log(`[e2e-isolated] root=${isolatedRoot} base=${baseUrl} stage=${stage}`);
    const child = spawn(playwrightBin, ['test', ...args], {
      cwd: repoRoot,
      env: childEnv,
      stdio: 'inherit'
    });

    let signalReceived: NodeJS.Signals | undefined;
    const forwardSignal = (signal: NodeJS.Signals) => {
      signalReceived = signal;
      try {
        child.kill(signal);
      } catch {
        // Child already exited.
      }
    };
    const onSigInt = () => forwardSignal('SIGINT');
    const onSigTerm = () => forwardSignal('SIGTERM');
    process.once('SIGINT', onSigInt);
    process.once('SIGTERM', onSigTerm);

    try {
      const result = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolveExit, rejectExit) => {
        child.once('error', rejectExit);
        child.once('exit', (code, signal) => resolveExit({ code, signal }));
      });
      process.exitCode = signalReceived
        ? signalReceived === 'SIGINT' ? 130 : 143
        : result.signal ? 1 : result.code ?? 1;
    } finally {
      process.removeListener('SIGINT', onSigInt);
      process.removeListener('SIGTERM', onSigTerm);
    }
  } finally {
    await stopIsolatedProcesses(alchemyDir);
    if (process.env.E2E_KEEP_ISOLATED_STATE === '1') {
      console.log(`[e2e-isolated] preserved ${isolatedRoot}`);
    } else {
      safeRemoveIsolatedRoot(isolatedRoot, alchemyDir);
      console.log(`[e2e-isolated] removed ${isolatedRoot}`);
    }
  }
}

if (import.meta.main) await main();
