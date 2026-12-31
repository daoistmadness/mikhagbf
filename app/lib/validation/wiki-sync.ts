import { z } from 'zod';

export const MAX_SYNC_IMPORT_ROWS = 3000;
export const MAX_SYNC_IMPORT_BYTES = 2 * 1024 * 1024;
export const REGISTRY_SYNC_SCHEMA_VERSION = 1;
export const REGISTRY_IMPORT_TYPES = ['characters', 'weapons', 'summons'] as const;

function isCanonicalOrigin(value: string) {
  try {
    const url = new URL(value);
    return url.origin === value && !url.username && !url.password && !url.search && !url.hash
      && (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)));
  } catch {
    return false;
  }
}

export const registryPublicationSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, 'Publication identity must be 16-64 URL-safe characters.'),
  registry: z.enum(REGISTRY_IMPORT_TYPES),
  schemaVersion: z.literal(REGISTRY_SYNC_SCHEMA_VERSION),
  contentChecksum: z.string().regex(/^[0-9a-f]{64}$/, 'Content checksum must be lowercase SHA-256 hex.'),
  recordCount: z.number().int().min(1).max(MAX_SYNC_IMPORT_ROWS),
  expectedRevision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  targetOrigin: z.string().max(255).refine(isCanonicalOrigin, 'Invalid target origin.')
}).strict();

export type RegistryPublication = z.infer<typeof registryPublicationSchema>;

const elementNames = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const;
const weaponTypes = ['Sword', 'Dagger', 'Spear', 'Axe', 'Staff', 'Bow', 'Harp', 'Katana', 'Gun', 'Melee'] as const;
const boundedString = (max: number) => z.string().trim().min(1).max(max);

function isSafeWikiDetails(value: unknown) {
  if (value !== null && (typeof value !== 'object' || Array.isArray(value))) return false;
  let nodes = 0;
  const visit = (current: unknown, depth: number): boolean => {
    if (depth > 5 || ++nodes > 2000) return false;
    if (current === null || typeof current === 'boolean') return true;
    if (typeof current === 'string') return current.length <= 16_384;
    if (typeof current === 'number') return Number.isFinite(current);
    if (Array.isArray(current)) return current.length <= 1000 && current.every((item) => visit(item, depth + 1));
    if (typeof current !== 'object') return false;
    const prototype = Object.getPrototypeOf(current);
    if (prototype !== Object.prototype && prototype !== null) return false;
    return Object.entries(current).every(([key, child]) =>
      key.length <= 128 && !['__proto__', 'prototype', 'constructor'].includes(key) && visit(child, depth + 1)
    );
  };

  try {
    return visit(value, 0) && new TextEncoder().encode(JSON.stringify(value)).byteLength <= 32 * 1024;
  } catch {
    return false;
  }
}

const wikiDetails = z.custom<Record<string, unknown> | null>(isSafeWikiDetails, 'Wiki details must be bounded safe JSON.').optional();
const element = z.string().trim().max(16).nullable().optional().refine((value) =>
  value == null || elementNames.some((name) => name.toLowerCase() === value.toLowerCase()), 'Unsupported element.'
);
const cargoTitle = z.object({
  id: z.union([z.string().max(64), z.number().int().nonnegative()]).nullable().optional(),
  name: boundedString(200),
  element,
  type: z.string().trim().max(64).nullable().optional(),
  rarity: z.enum(['SSR', 'SSR+']).nullable().optional(),
  series: z.string().trim().max(80).nullable().optional(),
  awakening: z.string().trim().max(80).nullable().optional(),
  image: z.string().trim().max(255).nullable().optional(),
  link: z.string().trim().max(300).nullable().optional(),
  Page: z.string().trim().max(300).nullable().optional(),
  _pageName: z.string().trim().max(300).nullable().optional(),
  'style name': z.string().trim().max(80).nullable().optional(),
  style_name: z.string().trim().max(80).nullable().optional(),
  wiki_details: wikiDetails
}).strict();

function isSafeImageFile(value: string) {
  const hasControlCharacter = [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });
  return value.length <= 255 && value !== '.' && value !== '..' && !value.includes('/') && !value.includes('\\') && !hasControlCharacter && !value.includes('..');
}

function isSafeWikiImageUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'gbf.wiki' && !url.port && !url.username && !url.password
      && (url.pathname.startsWith('/images/') || url.pathname.startsWith('/Special:Redirect/file/'));
  } catch {
    return false;
  }
}

const sharedRowFields = {
  wiki_details: wikiDetails,
  wikiDetails: wikiDetails,
  image_file: z.string().trim().min(1).max(255).refine(isSafeImageFile, 'Invalid image filename.').nullable().optional(),
  image_url: z.string().url().refine(isSafeWikiImageUrl, 'Image URL must use the GBF Wiki image endpoint.').nullable().optional(),
  image_synced_at: z.number().int().nonnegative().nullable().optional()
};

const baseRow = z.object({ title: cargoTitle, ...sharedRowFields }).strict();
const characterRow = baseRow;
const weaponRow = baseRow.extend({ title: cargoTitle.extend({
  type: z.string().trim().max(64).refine((value) =>
    weaponTypes.some((weaponType) => weaponType.toLowerCase() === value.toLowerCase()) || value.toLowerCase() === 'sabre',
    'Unsupported weapon type.'
  )
}) });
const summonRow = baseRow;

const importSchema = <TRow extends z.ZodType>(rowSchema: TRow) => z.object({
  rows: z.array(rowSchema).min(1).max(MAX_SYNC_IMPORT_ROWS),
  publication: registryPublicationSchema.optional()
}).strict();

export const syncImportSchemas = {
  characters: importSchema(characterRow),
  weapons: importSchema(weaponRow),
  summons: importSchema(summonRow)
} as const;
