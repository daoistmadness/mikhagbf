import { z } from 'zod';

export const MAX_SYNC_IMPORT_ROWS = 3000;
export const MAX_SYNC_IMPORT_BYTES = 2 * 1024 * 1024;
export type SyncImportType = 'characters' | 'weapons' | 'summons';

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
  return value.length <= 255 && value !== '.' && value !== '..' && !/[\\/\u0000-\u001f\u007f]/.test(value) && !value.includes('..');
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

export function canonicalRegistryName(type: SyncImportType, row: unknown) {
  const record = row && typeof row === 'object' ? row as Record<string, any> : {};
  const title = record.title ?? record;
  const name = typeof title?.name === 'string' ? title.name.trim() : '';
  if (type !== 'characters') return name;
  const style = typeof (title?.['style name'] ?? title?.style_name) === 'string'
    ? String(title['style name'] ?? title.style_name).trim()
    : '';
  const series = typeof title?.series === 'string' ? title.series.trim() : '';
  const display = style || ({ grand: 'Grand', summer: 'Summer', yukata: 'Yukata', eternal: 'Eternal', evoker: 'Evoker' } as Record<string, string>)[series.toLowerCase()];
  return name ? (display && !name.includes(`(${display})`) ? `${name} (${display})` : name) : '';
}

const importSchema = <TRow extends z.ZodType>(type: SyncImportType, rowSchema: TRow) => z.object({
  rows: z.array(rowSchema).min(1).max(MAX_SYNC_IMPORT_ROWS)
}).strict().superRefine(({ rows }, context) => {
  const names = new Set<string>();
  rows.forEach((row, index) => {
    const key = canonicalRegistryName(type, row).toLowerCase();
    if (names.has(key)) context.addIssue({ code: 'custom', path: ['rows', index], message: 'Duplicate canonical registry name.' });
    names.add(key);
  });
});

export const syncImportSchemas = {
  characters: importSchema('characters', characterRow),
  weapons: importSchema('weapons', weaponRow),
  summons: importSchema('summons', summonRow)
} as const;
