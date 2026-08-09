export type ImportType = 'characters' | 'weapons' | 'summons';

export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
    throw new Error(`Invalid chunk size: ${chunkSize}`);
  }

  const chunks: T[][] = [];

  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }

  return chunks;
}

export function createImportTimer() {
  const startedAt = Date.now();

  return {
    startedAt,
    durationMs: () => Date.now() - startedAt
  };
}

export function createImportSuccessResponse(args: {
  type: ImportType;
  received: number;
  processed: number;
  chunks: number;
  chunkSize: number;
  durationMs: number;
}) {
  return {
    success: true,
    type: args.type,
    received: args.received,
    processed: args.processed,
    upserted: args.processed,
    failed: 0,
    total: args.processed,
    inserted: 0,
    updated: args.processed,
    chunks: args.chunks,
    chunkSize: args.chunkSize,
    durationMs: args.durationMs
  };
}

function readStringName(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;

  const name = (value as { name?: unknown }).name;
  return typeof name === 'string' ? name : null;
}

export function extractSampleNames(rows: unknown[], limit = 5): string[] {
  return rows.slice(0, limit).map((row) => {
    const rowName = readStringName(row);
    if (rowName) return rowName;

    const title = row && typeof row === 'object' ? (row as { title?: unknown }).title : undefined;
    const titleName = readStringName(title);
    if (titleName) return titleName;

    return '[unknown]';
  });
}

function titleCaseImportType(type: ImportType): string {
  return type.charAt(0).toUpperCase() + type.slice(1, -1);
}

export function createImportFailureResponse(args: {
  type: ImportType;
  error: unknown;
  failedChunk: number;
  chunkSize: number;
  sampleNames: string[];
}) {
  return {
    success: false,
    type: args.type,
    error: `${titleCaseImportType(args.type)} import failed`,
    failedChunk: args.failedChunk,
    chunkSize: args.chunkSize,
    sampleNames: args.sampleNames,
    details: args.error instanceof Error ? args.error.message : String(args.error)
  };
}
