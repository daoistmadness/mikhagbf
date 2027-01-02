import {
  MAX_SYNC_IMPORT_BYTES,
  MAX_SYNC_IMPORT_ROWS,
  syncImportSchemas,
} from './validation/wiki-sync';
import {
  canonicalCargoName,
  transformCargoToImportPayload,
  type CargoRow,
  type WikiRegistryType,
} from './wiki-sync';

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function cargoRows(value: unknown) {
  if (Array.isArray(value)) return { rows: value, fromCargo: false };
  const payload = object(value);
  if (!payload) return null;
  if (Array.isArray(payload.rows)) return { rows: payload.rows, fromCargo: false };
  if (Array.isArray(payload.cargoquery)) return { rows: payload.cargoquery, fromCargo: true };
  const query = object(payload.query);
  return Array.isArray(query?.cargoquery) ? { rows: query.cargoquery, fromCargo: true } : null;
}

// shortcut: classifies current numeric Cargo ID families; update this map if upstream changes its ID prefixes.
const cargoIdTypes: Partial<Record<string, WikiRegistryType>> = {
  '304': 'characters',
  '104': 'weapons',
  '204': 'summons',
};

function cargoIdRegistry(row: unknown): WikiRegistryType | null {
  const record = object(row);
  const title = object(record?.title) ?? record;
  const id = title?.id;
  if (typeof id !== 'string' && typeof id !== 'number') return null;
  return cargoIdTypes[String(id).slice(0, 3)] ?? null;
}

export function parseManualCargoPayload(text: string, type: WikiRegistryType): CargoRow[] {
  if (new TextEncoder().encode(text).byteLength > MAX_SYNC_IMPORT_BYTES) {
    throw new Error(
      `Cargo input exceeds the ${Math.floor(MAX_SYNC_IMPORT_BYTES / (1024 * 1024))} MiB import limit.`,
    );
  }
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    throw new Error('The manual Cargo input is not valid JSON.');
  }

  const payload = object(value);
  const declaredType = payload?.registryType ?? payload?.registry_type ?? payload?.registry;
  if (typeof declaredType === 'string' && declaredType !== type) {
    throw new Error(
      `This payload is for ${declaredType}, not ${type}. Select the matching registry.`,
    );
  }

  const cargo = cargoRows(value);
  if (!cargo) throw new Error('Expected a JSON array, a rows array, or a GBF Wiki Cargo response.');
  const rawRows = cargo.rows;
  if (rawRows.length > MAX_SYNC_IMPORT_ROWS)
    throw new Error(`Cargo input exceeds the ${MAX_SYNC_IMPORT_ROWS}-row limit.`);
  if (rawRows.length === 0) {
    if (!cargo.fromCargo)
      throw new Error('An empty terminal page must be a GBF Wiki Cargo response.');
    return [];
  }
  if (rawRows.some((row) => !object(row)))
    throw new Error('Cargo rows must be JSON objects. Check the selected registry and page.');

  const sourceTypes = rawRows.map(cargoIdRegistry);
  if (sourceTypes.some((sourceType) => sourceType !== null && sourceType !== type)) {
    throw new Error(
      `This Cargo response contains another registry type, not ${type}. Open the matching query link.`,
    );
  }
  if (cargo.fromCargo) {
    if (sourceTypes.some((sourceType) => sourceType === null)) {
      throw new Error(
        'Cargo rows are missing a recognized registry ID. Reopen the generated query link.',
      );
    }
  }

  const result = transformCargoToImportPayload(type, rawRows);
  if (
    result.rows.length !== rawRows.length ||
    result.rows.some((row) => !canonicalCargoName(type, row))
  ) {
    throw new Error(
      'Every Cargo row must have a unique registry name. Check for duplicate or malformed pages.',
    );
  }
  if (type !== 'weapons' && result.rows.some((row) => typeof row.title?.type === 'string')) {
    throw new Error(
      'This looks like weapon Cargo data. Select Weapons or open the matching query link.',
    );
  }

  const validation = syncImportSchemas[type].safeParse({ rows: result.rows });
  if (!validation.success) throw new Error(`Cargo rows do not match the ${type} registry schema.`);
  return result.rows;
}

export function manualCargoPageSignature(rows: CargoRow[]) {
  return JSON.stringify(rows);
}
