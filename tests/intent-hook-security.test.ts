import { describe, expect, test } from 'bun:test';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const repositoryRoot = join(import.meta.dir, '..');
const hooks = [
  join(repositoryRoot, '.intent/hooks/intent-codex-gate.mjs'),
  join(repositoryRoot, '.intent/hooks/intent-claude-gate.mjs')
];

function filesUnder(path: string): string[] {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const child = join(path, entry.name);
    return entry.isDirectory() ? filesUnder(child) : [child];
  });
}

function invokeHook(hook: string, event: object, env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, [hook], {
    cwd: repositoryRoot,
    input: JSON.stringify(event),
    encoding: 'utf8',
    env
  });
}

describe('Intent hook local security boundaries', () => {
  test('both hooks keep command text out of private temporary state', () => {
    for (const hook of hooks) {
      const tempRoot = mkdtempSync(join(tmpdir(), 'intent-hook-security-'));
      const marker = 'SYNTHETIC_COMMAND_MARKER_7392';
      const event = {
        tool_name: 'Bash',
        tool_input: {
          command: `echo ${marker} && bunx @tanstack/intent load @tanstack/react-table#getting-started && echo ${marker}`
        },
        session_id: 'synthetic-security-test',
        cwd: repositoryRoot
      };

      try {
        const result = invokeHook(hook, event, { ...process.env, TMPDIR: tempRoot });
        expect(result.status).toBe(0);
        const stateFiles = filesUnder(tempRoot).filter((path) => path.endsWith('.jsonl'));
        expect(stateFiles).toHaveLength(1);
        const state = readFileSync(stateFiles[0], 'utf8');
        expect(state).not.toContain(marker);
        expect(state).not.toContain('skillUse');
        expect(statSync(dirname(stateFiles[0])).mode & 0o077).toBe(0);
        expect(statSync(stateFiles[0]).mode & 0o077).toBe(0);
      } finally {
        rmSync(tempRoot, { recursive: true, force: true });
      }
    }
  });

  test('session catalog uses the repository-local Intent command', () => {
    for (const hook of hooks) {
      const tempRoot = mkdtempSync(join(tmpdir(), 'intent-hook-command-'));
      const binDir = join(tempRoot, 'bin');
      const callsFile = join(tempRoot, 'calls.json');
      const bun = join(binDir, 'bun');
      mkdirSync(binDir);
      writeFileSync(
        bun,
        `#!${process.execPath}\nconst fs = require('node:fs'); fs.writeFileSync(process.env.INTENT_HOOK_TEST_CALLS, JSON.stringify(process.argv.slice(2))); process.stdout.write(JSON.stringify({ skills: [{ use: '@test/local-skill', description: 'synthetic' }], packages: [] }));\n`
      );
      chmodSync(bun, 0o700);

      try {
        const result = invokeHook(
          hook,
          { hook_event_name: 'SessionStart', cwd: repositoryRoot },
          { ...process.env, PATH: binDir, INTENT_HOOK_TEST_CALLS: callsFile }
        );
        expect(result.status).toBe(0);
        expect(JSON.parse(readFileSync(callsFile, 'utf8'))).toEqual(['run', 'intent:list']);
        expect(result.stdout).toContain('@test/local-skill');
      } finally {
        rmSync(tempRoot, { recursive: true, force: true });
      }
    }
  });

  test('refuses preexisting temporary state-directory symlinks', () => {
    for (const hook of hooks) {
      const tempRoot = mkdtempSync(join(tmpdir(), 'intent-hook-symlink-'));
      const target = join(tempRoot, 'target');
      const userId = typeof process.getuid === 'function' ? String(process.getuid()) : process.env.USER ?? 'unknown';
      const userKey = createHash('sha256').update(userId).digest('hex').slice(0, 16);
      const stateDirectory = join(tempRoot, `tanstack-intent-hooks-${userKey}`);
      mkdirSync(target);
      symlinkSync(target, stateDirectory, 'dir');

      try {
        const load = invokeHook(hook, {
          tool_name: 'Bash',
          tool_input: { command: 'bunx @tanstack/intent load @tanstack/react-table#getting-started' },
          session_id: 'synthetic-symlink-test',
          cwd: repositoryRoot
        }, { ...process.env, TMPDIR: tempRoot });
        const edit = invokeHook(hook, {
          tool_name: hook.includes('codex') ? 'Edit' : 'Write',
          session_id: 'synthetic-symlink-test',
          cwd: repositoryRoot
        }, { ...process.env, TMPDIR: tempRoot });

        expect(load.status).toBe(0);
        expect(edit.status).toBe(0);
        expect(JSON.parse(edit.stdout).hookSpecificOutput.permissionDecision).toBe('deny');
        expect(readdirSync(target)).toEqual([]);
      } finally {
        rmSync(tempRoot, { recursive: true, force: true });
      }
    }
  });

  test('refuses state writes below an unsafe shared temporary ancestor', () => {
    for (const hook of hooks) {
      const tempRoot = mkdtempSync(join(tmpdir(), 'intent-hook-unsafe-tmp-'));
      const tempLeaf = join(tempRoot, 'private-leaf');
      mkdirSync(tempLeaf, { mode: 0o700 });
      chmodSync(tempRoot, 0o777);

      try {
        invokeHook(hook, {
          tool_name: 'Bash',
          tool_input: { command: 'bunx @tanstack/intent load @tanstack/react-table#getting-started' },
          session_id: 'synthetic-unsafe-tmp-test',
          cwd: repositoryRoot
        }, { ...process.env, TMPDIR: tempLeaf });
        const edit = invokeHook(hook, {
          tool_name: hook.includes('codex') ? 'Edit' : 'Write',
          session_id: 'synthetic-unsafe-tmp-test',
          cwd: repositoryRoot
        }, { ...process.env, TMPDIR: tempLeaf });

        expect(edit.stdout).not.toBe('');
        expect(readdirSync(tempLeaf)).toEqual([]);
      } finally {
        chmodSync(tempRoot, 0o700);
        rmSync(tempRoot, { recursive: true, force: true });
      }
    }
  });

  test('does not follow a symlink at the per-session state file', () => {
    for (const hook of hooks) {
      const tempRoot = mkdtempSync(join(tmpdir(), 'intent-hook-state-file-'));
      const sessionId = 'synthetic-state-file-symlink';
      const agent = hook.includes('codex') ? 'codex' : 'claude';
      const userId = typeof process.getuid === 'function' ? String(process.getuid()) : process.env.USER ?? 'unknown';
      const userKey = createHash('sha256').update(userId).digest('hex').slice(0, 16);
      const key = createHash('sha256').update(agent + '\0' + repositoryRoot + '\0' + sessionId).digest('hex');
      const stateDirectory = join(tempRoot, `tanstack-intent-hooks-${userKey}`);
      const target = join(tempRoot, 'outside.jsonl');
      const initialTarget = 'SYNTHETIC_STATE_TARGET\n';
      mkdirSync(stateDirectory, { mode: 0o700 });
      writeFileSync(target, initialTarget);
      symlinkSync(target, join(stateDirectory, key + '.jsonl'));

      try {
        const load = invokeHook(hook, {
          tool_name: 'Bash',
          tool_input: { command: 'bunx @tanstack/intent load @tanstack/react-table#getting-started' },
          session_id: sessionId,
          cwd: repositoryRoot
        }, { ...process.env, TMPDIR: tempRoot });
        const edit = invokeHook(hook, {
          tool_name: agent === 'codex' ? 'Edit' : 'Write',
          session_id: sessionId,
          cwd: repositoryRoot
        }, { ...process.env, TMPDIR: tempRoot });

        expect(load.status).toBe(0);
        expect(edit.status).toBe(0);
        expect(JSON.parse(edit.stdout).hookSpecificOutput.permissionDecision).toBe('deny');
        expect(readFileSync(target, 'utf8')).toBe(initialTarget);
      } finally {
        rmSync(tempRoot, { recursive: true, force: true });
      }
    }
  });
});
