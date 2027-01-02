export type RegistryImportType = 'characters' | 'weapons' | 'summons';

export interface NormalizedRegistryRecord {
  name: string;
  element: string;
  version?: string;
  type?: string;
  series?: string;
  isHighlanderEligible?: boolean;
  wikiDetails?: Record<string, unknown> | null;
  imageFile?: string;
  imageUrl?: string;
  imageSyncedAt?: number | null;
}

export type RegistryImportRow = {
  title?: unknown;
  name?: unknown;
  element?: unknown;
  type?: unknown;
  series?: unknown;
  Page?: unknown;
  _pageName?: unknown;
  link?: unknown;
  'style name'?: unknown;
  style_name?: unknown;
  wiki_details?: Record<string, unknown> | null;
  wikiDetails?: Record<string, unknown> | null;
  image_file?: string | null;
  image_url?: string | null;
  image_synced_at?: number | null;
};

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const;
const weaponTypes = ['Sword', 'Dagger', 'Spear', 'Axe', 'Staff', 'Bow', 'Harp', 'Katana', 'Gun', 'Melee'] as const;
const weaponSeries = ['Omega', 'Primal', 'Dark Opus', 'Ultima', 'Bahamut', 'Revans', 'Exo', 'CCW', 'Draconic', 'Ancestral', 'Ennead', 'Astral', 'Seraphic', 'Revenant', 'NWF', 'World', 'Superlative', 'Illustrious'] as const;
const summonSeries = ['Omega', 'Primal', 'Providence', 'Genesis', 'Archangel', 'Six Dragons', 'Dynamis', 'Arcarum', 'Primarch', 'Beast', 'Seasonal', 'Event', 'Collab'] as const;
const characterVersionAliases: Record<string, string> = {
  grand: 'Grand',
  eternal: 'Eternal',
  evoker: 'Evoker',
  summer: 'Summer',
  yukata: 'Yukata',
  '4 saints': '4 Saints',
  '12 generals': '12 Generals',
  fantasy: 'Fantasy',
  collab: 'Collab'
};
const characterDisplayAliases: Record<string, string> = {
  grand: 'Grand',
  summer: 'Summer',
  yukata: 'Yukata',
  eternal: 'Eternal',
  evoker: 'Evoker'
};

function normalizeName(value: unknown) { return typeof value === 'string' ? value.trim() : ''; }
function mapElement(value: unknown) { return elements.find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase()) ?? 'Any'; }
function mapWeaponType(value: unknown) {
  return weaponTypes.find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase() || (item === 'Sword' && String(value ?? '').toLowerCase() === 'sabre')) ?? null;
}
function mapCharacterVersion(value: unknown) {
  return characterVersionAliases[String(value ?? '').trim().toLowerCase()] ?? 'Standard';
}
function mapWeaponSeries(value: unknown) {
  const raw = String(value ?? '').trim().toLowerCase();
  return weaponSeries.find((item) => item.toLowerCase() === raw || (item === 'CCW' && raw === 'class champion')) ?? 'Other';
}
function mapSummonSeries(value: unknown) {
  const raw = String(value ?? '').trim().toLowerCase();
  return summonSeries.find((item) => item.toLowerCase() === raw) ?? 'Other';
}
function characterName(title: Record<string, unknown>) {
  const name = normalizeName(title?.name ?? title?.Page ?? title?._pageName ?? title?.link);
  const style = normalizeName(title?.['style name'] ?? title?.style_name);
  const series = normalizeName(title?.series);
  const display = style || characterDisplayAliases[series.toLowerCase()];
  return name ? (display && !name.includes(`(${display})`) ? `${name} (${display})` : name) : '';
}

/**
 * Normalize validated Cargo rows into the registry records written to D1.
 * Kept pure so the sync service and local snapshot store share one
 * authoritative normalization implementation.
 */
export function normalizeRegistryRows(
  type: RegistryImportType,
  rows: RegistryImportRow[],
  options: { now?: number } = {}
): NormalizedRegistryRecord[] {
  const now = options.now ?? Date.now();
  const seen = new Set<string>();
  const normalized: NormalizedRegistryRecord[] = [];
  for (const row of rows) {
    const title = asRecord(row.title) ?? row as Record<string, unknown>;
    const name = type === 'characters' ? characterName(title) : normalizeName(title?.name);
    if (!name) throw new Error('Registry import row is missing a canonical name.');
    const duplicateKey = name.toLowerCase();
    if (seen.has(duplicateKey)) continue;
    seen.add(duplicateKey);
    const imageFile = row.image_file ?? undefined;
    const imageUrl = row.image_url ?? undefined;
    const imageSyncedAt = options.now === undefined ? null : (imageFile || imageUrl ? now : null);
    if (type === 'characters') {
      normalized.push({
        name,
        element: mapElement(title?.element),
        version: mapCharacterVersion(title?.series),
        wikiDetails: row.wiki_details ?? row.wikiDetails ?? asRecord(title.wiki_details) ?? null,
        imageFile,
        imageUrl,
        imageSyncedAt
      });
      continue;
    }
    if (type === 'weapons') {
      const weaponType = mapWeaponType(title?.type);
      if (!weaponType) throw new Error(`Registry import weapon has an unsupported type: ${name}.`);
      normalized.push({
        name,
        element: mapElement(title?.element),
        type: weaponType,
        series: mapWeaponSeries(title?.series),
        isHighlanderEligible: true,
        imageFile,
        imageUrl,
        imageSyncedAt
      });
      continue;
    }
    normalized.push({
      name,
      element: mapElement(title?.element),
      series: mapSummonSeries(title?.series),
      imageFile,
      imageUrl,
      imageSyncedAt
    });
  }
  return normalized;
}

function compareStrings(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function canonicalizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeJsonValue);
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort(compareStrings)) {
      const child = (value as Record<string, unknown>)[key];
      if (child === undefined) continue;
      result[key] = canonicalizeJsonValue(child);
    }
    return result;
  }
  return value;
}

export function canonicalJson(value: unknown) {
  return JSON.stringify(canonicalizeJsonValue(value));
}

export interface RegistryPublicationIdentity {
  registry: RegistryImportType;
  schemaVersion: number;
  contentChecksum: string;
  targetOrigin: string;
  expectedRevision: number;
}

export function registryPublicationIdentityPayload(input: RegistryPublicationIdentity) {
  return canonicalJson({
    registry: input.registry,
    schemaVersion: input.schemaVersion,
    contentChecksum: input.contentChecksum,
    targetOrigin: input.targetOrigin,
    expectedRevision: input.expectedRevision
  });
}

export async function computeRegistryPublicationId(input: RegistryPublicationIdentity) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(registryPublicationIdentityPayload(input)));
  const encoded = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `pub_${encoded.slice(0, 32)}`;
}

/**
 * Snapshot records omit server-managed volatile fields and are ordered by
 * canonical registry identity so equivalent content produces one checksum.
 */
export function canonicalizeRegistryRecords(
  type: RegistryImportType,
  records: NormalizedRegistryRecord[]
): NormalizedRegistryRecord[] {
  const seen = new Set<string>();
  const canonical: NormalizedRegistryRecord[] = [];
  for (const record of records) {
    const key = record.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const copy: Record<string, unknown> = { ...record };
    delete copy.imageSyncedAt;
    if (copy.wikiDetails === undefined) delete copy.wikiDetails;
    if (copy.imageFile === undefined) delete copy.imageFile;
    if (copy.imageUrl === undefined) delete copy.imageUrl;
    canonical.push(canonicalizeJsonValue(copy) as NormalizedRegistryRecord);
  }
  return canonical.sort((a, b) => {
    const byName = compareStrings(a.name.toLowerCase(), b.name.toLowerCase());
    return byName !== 0 ? byName : compareStrings(canonicalJson(a), canonicalJson(b));
  });
}

export async function computeRegistryContentChecksum(type: RegistryImportType, records: NormalizedRegistryRecord[]) {
  const canonical = canonicalizeRegistryRecords(type, records);
  const bytes = new TextEncoder().encode(canonicalJson({ registryType: type, records: canonical }));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Rebuild the existing import contract shape (`rows`) from persisted
 * normalized snapshot records. Normalization is idempotent for these values.
 */
export function snapshotRecordsToImportRows(type: RegistryImportType, records: NormalizedRegistryRecord[]) {
  return records.map((record) => {
    const shared: Record<string, unknown> = {};
    if (record.imageFile !== undefined) shared.image_file = record.imageFile;
    if (record.imageUrl !== undefined) shared.image_url = record.imageUrl;
    if (type === 'characters') {
      if (record.wikiDetails !== undefined) shared.wiki_details = record.wikiDetails;
      return {
        title: {
          name: record.name,
          element: record.element,
          series: record.version
        },
        ...shared
      };
    }
    if (type === 'weapons') {
      return {
        title: {
          name: record.name,
          element: record.element,
          type: record.type,
          series: record.series
        },
        ...shared
      };
    }
    return {
      title: {
        name: record.name,
        element: record.element,
        series: record.series
      },
      ...shared
    };
  });
}
