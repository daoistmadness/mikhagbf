import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function cliEnvironment(runtimeDir: string, lockedMarker?: string) {
  return {
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    HOME: process.env.HOME ?? runtimeDir,
    XDG_RUNTIME_DIR: runtimeDir,
    MIKHAGBF_SYNC_STATE_DIR: join(runtimeDir, 'state'),
    ...(lockedMarker ? { MIKHAGBF_WIKI_SYNC_LOCKED: lockedMarker } : {})
  };
}

async function runStatus(runtimeDir: string, lockedMarker?: string) {
  const child = Bun.spawn([process.execPath, join(import.meta.dir, '../scripts/sync-wiki.ts'), 'status'], {
    cwd: process.cwd(),
    env: cliEnvironment(runtimeDir, lockedMarker),
    stdout: 'pipe',
    stderr: 'pipe'
  });
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    child.stdout ? new Response(child.stdout).text() : Promise.resolve(''),
    child.stderr ? new Response(child.stderr).text() : Promise.resolve('')
  ]);
  return { exitCode, stdout, stderr };
}

describe('sync CLI process lock', () => {
  test('a forged inherited marker cannot bypass an already-held OS lock', async () => {
    const runtimeDir = mkdtempSync(join(tmpdir(), 'mikhagbf-sync-lock-test-'));
    const lockDir = join(runtimeDir, 'mikhagbf');
    mkdirSync(lockDir, { recursive: true });
    const holder = Bun.spawn([
      'flock', '-n', join(lockDir, 'sync-wiki.lock'), process.execPath, '-e', 'console.log("lock-held"); await Bun.sleep(30000)'
    ], {
      cwd: process.cwd(),
      env: cliEnvironment(runtimeDir),
      stdout: 'pipe',
      stderr: 'pipe'
    });
    try {
      const ready = holder.stdout ? await holder.stdout.getReader().read() : { value: undefined };
      expect(ready.value && new TextDecoder().decode(ready.value)).toContain('lock-held');

      const result = await runStatus(runtimeDir, '1');
      expect(result.exitCode).toBe(1);
      expect(result.stdout + result.stderr).toContain('sync_already_running');
    } finally {
      holder.kill();
      await holder.exited;
      rmSync(runtimeDir, { recursive: true, force: true });
    }
  });

  test('the normal flock child runs a local status command under the lock', async () => {
    const runtimeDir = mkdtempSync(join(tmpdir(), 'mikhagbf-sync-lock-test-'));
    try {
      const result = await runStatus(runtimeDir);
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain('wiki_sync.status');
    } finally {
      rmSync(runtimeDir, { recursive: true, force: true });
    }
  });
});
