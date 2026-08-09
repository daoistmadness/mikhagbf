import { sql } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { characters, summons, weapons } from '../../db/schema';

export type ImportType = 'characters' | 'weapons' | 'summons';
const CHUNK_SIZE = 10;

export function chunkArray<T>(items: T[], size = CHUNK_SIZE) {
  if (!Number.isInteger(size) || size <= 0) throw new Error(`Invalid chunk size: ${size}`);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export function extractSampleNames(rows: unknown[], limit = 5) {
  return rows.slice(0, limit).map((row: any) => String(row?.name ?? row?.title?.name ?? '[unknown]'));
}

export function createImportSuccessResponse(type: ImportType, received: number, processed: number, chunks: number, durationMs: number) {
  return { success: true, type, received, processed, upserted: processed, failed: 0, total: processed, inserted: 0, updated: processed, chunks, chunkSize: CHUNK_SIZE, durationMs };
}

export function createImportFailureResponse(type: ImportType, error: unknown, failedChunk: number, sampleNames: string[]) {
  return { success: false, type, error: `${type.slice(0, -1).replace(/^./, (value) => value.toUpperCase())} import failed`, failedChunk, chunkSize: CHUNK_SIZE, sampleNames, details: error instanceof Error ? error.message : String(error) };
}

function normalizeName(value: unknown) { return typeof value === 'string' ? value.trim() : ''; }
function mapElement(value: unknown) { const allowed = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const; const found = allowed.find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase()); return found ?? 'Any'; }
function mapWeaponType(value: unknown) { const found = ['Sword', 'Dagger', 'Spear', 'Axe', 'Staff', 'Bow', 'Harp', 'Katana', 'Gun', 'Melee'].find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase() || (item === 'Sword' && String(value).toLowerCase() === 'sabre')); return found ?? null; }
function mapCharacterVersion(value: unknown) { const aliases: Record<string, string> = { grand: 'Grand', eternal: 'Eternal', evoker: 'Evoker', summer: 'Summer', yukata: 'Yukata', '4 saints': '4 Saints', '12 generals': '12 Generals', fantasy: 'Fantasy', collab: 'Collab' }; return aliases[String(value ?? '').trim().toLowerCase()] ?? 'Standard'; }
function mapWeaponSeries(value: unknown) { const allowed = ['Omega', 'Primal', 'Dark Opus', 'Ultima', 'Bahamut', 'Revans', 'Exo', 'CCW', 'Draconic', 'Ancestral', 'Ennead', 'Astral', 'Seraphic', 'Revenant', 'NWF', 'World', 'Superlative', 'Illustrious']; const found = allowed.find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase() || (item === 'CCW' && String(value ?? '').trim().toLowerCase() === 'class champion')); return found ?? 'Other'; }
function mapSummonSeries(value: unknown) { const allowed = ['Omega', 'Primal', 'Providence', 'Genesis', 'Archangel', 'Six Dragons', 'Dynamis', 'Arcarum', 'Primarch', 'Beast', 'Seasonal', 'Event', 'Collab']; return allowed.find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase()) ?? 'Other'; }
function characterName(title: any) { const name = normalizeName(title?.name ?? title?.Page ?? title?._pageName ?? title?.link); const style = normalizeName(title?.['style name'] ?? title?.style_name); const series = normalizeName(title?.series); const display = style || ({ grand: 'Grand', summer: 'Summer', yukata: 'Yukata', eternal: 'Eternal', evoker: 'Evoker' } as Record<string, string>)[series.toLowerCase()]; return name ? (display && !name.includes(`(${display})`) ? `${name} (${display})` : name) : ''; }

type CargoRow = { title?: any; wiki_details?: Record<string, unknown> | null; wikiDetails?: Record<string, unknown> | null; image_file?: string | null; image_url?: string | null; image_synced_at?: number | null };

export async function importRegistryRows(db: AppDb, type: ImportType, rows: CargoRow[]) {
  const startedAt = Date.now();
  const seen = new Set<string>();
  const now = Date.now();
  const normalized: any[] = [];
  for (const row of rows as any[]) {
    const title = row.title ?? row;
    const name = type === 'characters' ? characterName(title) : normalizeName(title?.name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    if (type === 'characters') { normalized.push({ name, element: mapElement(title?.element), version: mapCharacterVersion(title?.series), wikiDetails: row.wiki_details ?? row.wikiDetails ?? null, imageFile: row.image_file, imageUrl: row.image_url, imageSyncedAt: row.image_synced_at }); continue; }
    if (type === 'weapons') { const weaponType = mapWeaponType(title?.type); if (!weaponType) continue; normalized.push({ name, element: mapElement(title?.element), type: weaponType, series: mapWeaponSeries(title?.series), isHighlanderEligible: true, imageFile: row.image_file, imageUrl: row.image_url, imageSyncedAt: row.image_synced_at }); continue; }
    normalized.push({ name, element: mapElement(title?.element), series: mapSummonSeries(title?.series), imageFile: row.image_file, imageUrl: row.image_url, imageSyncedAt: row.image_synced_at });
  }

  const table = type === 'characters' ? characters : type === 'weapons' ? weapons : summons;
  const chunks = chunkArray(normalized);
  for (const [index, chunk] of chunks.entries()) {
    try {
      if (type === 'characters') await db.insert(characters).values(chunk as any).onConflictDoUpdate({ target: characters.name, set: { element: sql`excluded.element`, version: sql`excluded.version`, wikiDetails: sql`coalesce(excluded.wiki_details, ${characters.wikiDetails})`, imageFile: sql`coalesce(excluded.image_file, ${characters.imageFile})`, imageUrl: sql`coalesce(excluded.image_url, ${characters.imageUrl})`, imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${characters.imageSyncedAt})`, updatedAt: now } });
      else if (type === 'weapons') await db.insert(weapons).values(chunk as any).onConflictDoUpdate({ target: weapons.name, set: { element: sql`excluded.element`, type: sql`excluded.type`, series: sql`excluded.series`, imageFile: sql`coalesce(excluded.image_file, ${weapons.imageFile})`, imageUrl: sql`coalesce(excluded.image_url, ${weapons.imageUrl})`, imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${weapons.imageSyncedAt})`, updatedAt: now } });
      else await db.insert(summons).values(chunk as any).onConflictDoUpdate({ target: summons.name, set: { element: sql`excluded.element`, series: sql`excluded.series`, imageFile: sql`coalesce(excluded.image_file, ${summons.imageFile})`, imageUrl: sql`coalesce(excluded.image_url, ${summons.imageUrl})`, imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${summons.imageSyncedAt})`, updatedAt: now } });
    } catch (error) { return createImportFailureResponse(type, error, index + 1, extractSampleNames(chunk)); }
  }
  return createImportSuccessResponse(type, rows.length, normalized.length, chunks.length, Date.now() - startedAt);
}
