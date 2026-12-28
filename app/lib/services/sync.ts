import { sql } from 'drizzle-orm';
import type { AppDb } from '../auth';
import { characters, summons, weapons } from '../../db/schema';
import { executeAtomicBatch } from '../db-batch';
import { canonicalRegistryName } from '../validation/wiki-sync';

export type ImportType = 'characters' | 'weapons' | 'summons';
const CHUNK_SIZE = 10;

export function chunkArray<T>(items: T[], size = CHUNK_SIZE) {
  if (!Number.isInteger(size) || size <= 0) throw new Error(`Invalid chunk size: ${size}`);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export function createImportSuccessResponse(type: ImportType, received: number, processed: number, chunks: number, durationMs: number) {
  return { success: true, type, received, processed, duplicates: received - processed, upserted: processed, failed: 0, total: processed, inserted: 0, updated: processed, chunks, chunkSize: CHUNK_SIZE, durationMs };
}

function mapElement(value: unknown) { const allowed = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const; const found = allowed.find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase()); return found ?? 'Any'; }
function mapWeaponType(value: unknown) { const found = ['Sword', 'Dagger', 'Spear', 'Axe', 'Staff', 'Bow', 'Harp', 'Katana', 'Gun', 'Melee'].find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase() || (item === 'Sword' && String(value).toLowerCase() === 'sabre')); return found ?? null; }
function mapCharacterVersion(value: unknown) { const aliases: Record<string, string> = { grand: 'Grand', eternal: 'Eternal', evoker: 'Evoker', summer: 'Summer', yukata: 'Yukata', '4 saints': '4 Saints', '12 generals': '12 Generals', fantasy: 'Fantasy', collab: 'Collab' }; return aliases[String(value ?? '').trim().toLowerCase()] ?? 'Standard'; }
function mapWeaponSeries(value: unknown) { const allowed = ['Omega', 'Primal', 'Dark Opus', 'Ultima', 'Bahamut', 'Revans', 'Exo', 'CCW', 'Draconic', 'Ancestral', 'Ennead', 'Astral', 'Seraphic', 'Revenant', 'NWF', 'World', 'Superlative', 'Illustrious']; const found = allowed.find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase() || (item === 'CCW' && String(value ?? '').trim().toLowerCase() === 'class champion')); return found ?? 'Other'; }
function mapSummonSeries(value: unknown) { const allowed = ['Omega', 'Primal', 'Providence', 'Genesis', 'Archangel', 'Six Dragons', 'Dynamis', 'Arcarum', 'Primarch', 'Beast', 'Seasonal', 'Event', 'Collab']; return allowed.find((item) => item.toLowerCase() === String(value ?? '').trim().toLowerCase()) ?? 'Other'; }
type CargoRow = { title?: any; wiki_details?: Record<string, unknown> | null; wikiDetails?: Record<string, unknown> | null; image_file?: string | null; image_url?: string | null; image_synced_at?: number | null };

export async function importRegistryRows(db: AppDb, type: ImportType, rows: CargoRow[]) {
  if (rows.length === 0) throw new Error('Registry import requires at least one row.');
  const startedAt = Date.now();
  const seen = new Set<string>();
  const now = Date.now();
  const normalized: any[] = [];
  for (const row of rows as any[]) {
    const title = row.title ?? row;
    const name = canonicalRegistryName(type, row);
    if (!name) throw new Error('Registry import row is missing a canonical name.');
    const duplicateKey = name.toLowerCase();
    if (seen.has(duplicateKey)) throw new Error('Registry import contains duplicate canonical names.');
    seen.add(duplicateKey);
    const imageFile = row.image_file ?? undefined;
    const imageUrl = row.image_url ?? undefined;
    const imageSyncedAt = imageFile || imageUrl ? now : null;
    if (type === 'characters') { normalized.push({ name, element: mapElement(title?.element), version: mapCharacterVersion(title?.series), wikiDetails: row.wiki_details ?? row.wikiDetails ?? null, imageFile, imageUrl, imageSyncedAt }); continue; }
    if (type === 'weapons') {
      const weaponType = mapWeaponType(title?.type);
      if (!weaponType) throw new Error(`Registry import weapon has an unsupported type: ${name}.`);
      normalized.push({ name, element: mapElement(title?.element), type: weaponType, series: mapWeaponSeries(title?.series), isHighlanderEligible: true, imageFile, imageUrl, imageSyncedAt });
      continue;
    }
    normalized.push({ name, element: mapElement(title?.element), series: mapSummonSeries(title?.series), imageFile, imageUrl, imageSyncedAt });
  }

  const chunks = chunkArray(normalized);
  const statements = chunks.map((chunk) => {
    if (type === 'characters') return db.insert(characters).values(chunk as any).onConflictDoUpdate({ target: characters.name, set: { element: sql`excluded.element`, version: sql`excluded.version`, wikiDetails: sql`coalesce(excluded.wiki_details, ${characters.wikiDetails})`, imageFile: sql`coalesce(excluded.image_file, ${characters.imageFile})`, imageUrl: sql`coalesce(excluded.image_url, ${characters.imageUrl})`, imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${characters.imageSyncedAt})`, updatedAt: now } });
    if (type === 'weapons') return db.insert(weapons).values(chunk as any).onConflictDoUpdate({ target: weapons.name, set: { element: sql`excluded.element`, type: sql`excluded.type`, series: sql`excluded.series`, imageFile: sql`coalesce(excluded.image_file, ${weapons.imageFile})`, imageUrl: sql`coalesce(excluded.image_url, ${weapons.imageUrl})`, imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${weapons.imageSyncedAt})`, updatedAt: now } });
    return db.insert(summons).values(chunk as any).onConflictDoUpdate({ target: summons.name, set: { element: sql`excluded.element`, series: sql`excluded.series`, imageFile: sql`coalesce(excluded.image_file, ${summons.imageFile})`, imageUrl: sql`coalesce(excluded.image_url, ${summons.imageUrl})`, imageSyncedAt: sql`coalesce(excluded.image_synced_at, ${summons.imageSyncedAt})`, updatedAt: now } });
  });
  await executeAtomicBatch(db, statements);
  return createImportSuccessResponse(type, rows.length, normalized.length, chunks.length, Date.now() - startedAt);
}
