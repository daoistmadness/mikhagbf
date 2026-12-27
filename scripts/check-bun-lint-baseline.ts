import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import {
  compareDiagnostics,
  normalizeFilePath,
  sourceContextHash,
  type BaselineDiagnostic,
} from './lib/bun-lint-baseline';

const lintMessageSchema = z.object({
  ruleId: z.string().nullable().optional(),
  severity: z.number(),
  line: z.number().optional(),
  column: z.number().optional(),
  message: z.string(),
});

const lintFileSchema = z.object({
  filePath: z.string(),
  source: z.string().optional(),
  messages: z.array(lintMessageSchema),
});

const lintResultsSchema = z.array(lintFileSchema);
const baselineDiagnosticSchema = lintMessageSchema.extend({
  file: z.string(),
  contextHash: z.string().regex(/^[a-f0-9]{64}$/),
});
const baselineSchema = z.object({
  bunVersion: z.string(),
  diagnosticCount: z.number().int().nonnegative(),
  diagnostics: z.array(baselineDiagnosticSchema),
});

type LintFile = z.infer<typeof lintFileSchema>;
type Baseline = z.infer<typeof baselineSchema>;

function parseLintResults(output: string): LintFile[] {
  const start = output.indexOf('[');
  if (start < 0) throw new Error('Bun lint did not return JSON results');

  let depth = 0;
  let insideString = false;
  let escaped = false;
  for (let index = start; index < output.length; index += 1) {
    const character = output[index];
    if (insideString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') insideString = false;
      continue;
    }
    if (character === '"') insideString = true;
    else if (character === '[') depth += 1;
    else if (character === ']') {
      depth -= 1;
      if (depth === 0) {
        const parsed: unknown = JSON.parse(output.slice(start, index + 1));
        return lintResultsSchema.parse(parsed);
      }
    }
  }
  throw new Error('Bun lint returned incomplete JSON results');
}

const root = resolve(import.meta.dir, '..');
const baselinePath = resolve(import.meta.dir, 'bun-lint-baseline.json');
const baselineValue: unknown = JSON.parse(readFileSync(baselinePath, 'utf8'));
const baseline: Baseline = baselineSchema.parse(baselineValue);
if (baseline.diagnosticCount !== baseline.diagnostics.length) {
  throw new Error('The Bun lint baseline diagnostic count does not match its entries');
}
for (const diagnostic of baseline.diagnostics) {
  if (normalizeFilePath(diagnostic.file, root) !== diagnostic.file) {
    throw new Error(`The Bun lint baseline path is not repository-relative: ${diagnostic.file}`);
  }
}
if (Bun.version !== baseline.bunVersion) {
  throw new Error(`Bun lint baseline requires Bun ${baseline.bunVersion}; found ${Bun.version}`);
}
const child = Bun.spawn(['bun', 'lint', '--no-script', '--format', 'json'], {
  cwd: root,
  stdout: 'pipe',
  stderr: 'pipe',
});
const [stdout, stderr, exitCode] = await Promise.all([
  new Response(child.stdout).text(),
  new Response(child.stderr).text(),
  child.exited,
]);
const current = parseLintResults(`${stdout}\n${stderr}`);
const currentDiagnostics: BaselineDiagnostic[] = [];
for (const result of current) {
  const file = normalizeFilePath(result.filePath, root);
  if (result.messages.length > 0 && result.source === undefined) {
    throw new Error(`Bun lint omitted source text needed to anchor diagnostics in ${file}`);
  }
  for (const message of result.messages) {
    if (message.line === undefined || message.column === undefined || result.source === undefined) {
      throw new Error(`Bun lint diagnostic in ${file} omitted its source location`);
    }
    currentDiagnostics.push({
      file,
      ...message,
      contextHash: sourceContextHash(result.source, message.line, message.column),
    });
  }
}
const { added, resolvedCount } = compareDiagnostics(baseline.diagnostics, currentDiagnostics);

console.log(
  `Bun lint baseline: ${baseline.diagnosticCount} known; ${currentDiagnostics.length} current; ${added.length} new; ${resolvedCount} resolved.`,
);
if (added.length > 0) {
  for (const item of added.slice(0, 50)) {
    console.error(
      `${item.file}:${item.line ?? 0}:${item.column ?? 0} ${item.ruleId ?? 'parse'}: ${item.message}`,
    );
  }
}
if (exitCode !== 0 || added.length > 0) {
  throw new Error('Native Bun lint failed or reported new diagnostics');
}
