import { createHash } from 'node:crypto';

export type BaselineDiagnostic = {
  file: string;
  ruleId?: string | null;
  severity: number;
  line?: number;
  column?: number;
  message: string;
  contextHash: string;
};

export type DiagnosticMessage = Omit<BaselineDiagnostic, 'file'>;

export function normalizeFilePath(filePath: string, root: string): string {
  const absolutePath = filePath.startsWith('/') ? filePath : `${root}/${filePath}`;
  const normalizedRoot = root.replaceAll('\\', '/').replace(/\/$/, '');
  const normalizedPath = absolutePath.replaceAll('\\', '/');
  const relativePath = normalizedPath.startsWith(`${normalizedRoot}/`)
    ? normalizedPath.slice(normalizedRoot.length + 1)
    : normalizedPath;

  if (
    relativePath === normalizedPath ||
    relativePath === '..' ||
    relativePath.startsWith('../') ||
    relativePath.startsWith('/')
  ) {
    throw new Error(`Bun lint reported a path outside the project root: ${filePath}`);
  }

  return relativePath;
}

export function sourceContextHash(source: string, line: number, column: number): string {
  if (!Number.isInteger(line) || line < 1 || !Number.isInteger(column) || column < 1) {
    throw new Error('Bun lint diagnostics need a positive line and column for source anchoring');
  }

  const lineStart = source
    .split('\n')
    .slice(0, line - 1)
    .reduce((offset, entry) => offset + entry.length + 1, 0);
  const lineText = source.split('\n')[line - 1];
  if (lineText === undefined || column - 1 > lineText.length) {
    throw new Error(`Bun lint diagnostic location ${line}:${column} is outside its source file`);
  }

  const diagnosticOffset = lineStart + column - 1;
  const context = source
    .slice(Math.max(0, diagnosticOffset - 120), Math.min(source.length, diagnosticOffset + 120))
    .replace(/\s+/g, '');

  return createHash('sha256').update(context).digest('hex');
}

export function diagnosticKey(file: string, message: DiagnosticMessage): string {
  return JSON.stringify([
    file,
    message.ruleId ?? null,
    message.severity,
    message.message,
    message.contextHash,
  ]);
}

export function compareDiagnostics(
  baseline: BaselineDiagnostic[],
  current: BaselineDiagnostic[],
): { added: BaselineDiagnostic[]; resolvedCount: number } {
  const baselineCounts = new Map<string, number>();
  for (const diagnostic of baseline) {
    const { file, ...message } = diagnostic;
    const key = diagnosticKey(file, message);
    baselineCounts.set(key, (baselineCounts.get(key) ?? 0) + 1);
  }

  const currentCounts = new Map<string, number>();
  const added: BaselineDiagnostic[] = [];
  for (const diagnostic of current) {
    const { file, ...message } = diagnostic;
    const key = diagnosticKey(file, message);
    const seenCount = (currentCounts.get(key) ?? 0) + 1;
    currentCounts.set(key, seenCount);
    if (seenCount > (baselineCounts.get(key) ?? 0)) added.push(diagnostic);
  }

  const resolvedCount = [...baselineCounts].reduce(
    (count, [key, baselineCount]) =>
      count + Math.max(0, baselineCount - (currentCounts.get(key) ?? 0)),
    0,
  );

  return { added, resolvedCount };
}
