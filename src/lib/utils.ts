const elements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark', 'Any'] as const;
const characterVersions = [
  'Standard',
  'Grand',
  'Eternal',
  'Evoker',
  'Summer',
  'Yukata',
  '4 Saints',
  '12 Generals',
  'Fantasy',
  'Collab'
] as const;
const weaponTypes = ['Sword', 'Dagger', 'Spear', 'Axe', 'Staff', 'Bow', 'Harp', 'Katana', 'Gun', 'Melee'] as const;
const weaponSeries = [
  'Omega',
  'Primal',
  'Dark Opus',
  'Ultima',
  'Bahamut',
  'Revans',
  'Exo',
  'CCW',
  'Draconic',
  'Ancestral',
  'Ennead',
  'Astral',
  'Seraphic',
  'Revenant',
  'NWF',
  'World',
  'Superlative',
  'Illustrious',
  'Other'
] as const;
const summonSeries = [
  'Omega',
  'Primal',
  'Providence',
  'Genesis',
  'Archangel',
  'Six Dragons',
  'Dynamis',
  'Arcarum',
  'Primarch',
  'Beast',
  'Seasonal',
  'Event',
  'Collab',
  'Other'
] as const;

/**
 * Split an array into smaller chunks
 */
export function chunkArray<T>(arr: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
    arr.slice(i * size, i * size + size)
  );
}

/**
 * Maps a string element to the valid Element type
 */
export function mapElement(value: string | null | undefined): (typeof elements)[number] {
  if (!value) return 'Any';
  const normalized = value.trim().toLowerCase();
  return elements.find((element) => element.toLowerCase() === normalized) ?? 'Any';
}

/**
 * Maps a weapon type to the valid WeaponType type
 */
export function mapWeaponType(value: string | null | undefined): (typeof weaponTypes)[number] | null {
  switch (value?.trim().toLowerCase()) {
    case 'sabre':
    case 'sword':
    case 'Sword':
      return 'Sword';
    case 'dagger':
    case 'Dagger':
      return 'Dagger';
    case 'spear':
    case 'Spear':
      return 'Spear';
    case 'axe':
    case 'Axe':
      return 'Axe';
    case 'staff':
    case 'Staff':
      return 'Staff';
    case 'bow':
    case 'Bow':
      return 'Bow';
    case 'harp':
    case 'Harp':
      return 'Harp';
    case 'katana':
    case 'Katana':
      return 'Katana';
    case 'gun':
    case 'Gun':
      return 'Gun';
    case 'melee':
    case 'Melee':
      return 'Melee';
    default:
      return null;
  }
}

/**
 * Maps a character series/version to the valid CharacterVersion type
 */
export function mapCharacterVersion(series: string | null | undefined): (typeof characterVersions)[number] {
  switch (series?.trim().toLowerCase()) {
    case 'grand':
    case 'Grand':
      return 'Grand';
    case 'eternal':
    case 'Eternal':
      return 'Eternal';
    case 'evoker':
    case 'Evoker':
      return 'Evoker';
    case 'summer':
    case 'Summer':
      return 'Summer';
    case 'yukata':
    case 'Yukata':
      return 'Yukata';
    case '4 saints':
    case '4 Saints':
      return '4 Saints';
    case '12 generals':
    case '12 Generals':
      return '12 Generals';
    case 'fantasy':
    case 'Fantasy':
      return 'Fantasy';
    case 'collab':
    case 'Collab':
      return 'Collab';
    default:
      return 'Standard';
  }
}

/**
 * Maps a weapon series to the valid WeaponSeries type
 */
export function mapWeaponSeries(value: string | null | undefined): (typeof weaponSeries)[number] {
  switch (value?.trim().toLowerCase()) {
    case 'omega':
    case 'Omega':
      return 'Omega';
    case 'primal':
    case 'Primal':
      return 'Primal';
    case 'dark opus':
    case 'Dark Opus':
      return 'Dark Opus';
    case 'ultima':
    case 'Ultima':
      return 'Ultima';
    case 'bahamut':
    case 'Bahamut':
      return 'Bahamut';
    case 'revans':
    case 'Revans':
      return 'Revans';
    case 'exo':
    case 'Exo':
      return 'Exo';
    case 'class champion':
    case 'Class Champion':
      return 'CCW';
    case 'ccw':
    case 'draconic':
    case 'ancestral':
    case 'ennead':
    case 'astral':
    case 'seraphic':
    case 'revenant':
    case 'nwf':
    case 'world':
    case 'superlative':
    case 'illustrious':
      return weaponSeries.find((series) => series.toLowerCase() === value?.trim().toLowerCase()) ?? 'Other';
    default:
      return 'Other';
  }
}

/**
 * Maps a summon series to the valid SummonSeries type
 */
export function mapSummonSeries(value: string | null | undefined): (typeof summonSeries)[number] {
  switch (value?.trim().toLowerCase()) {
    case 'omega':
    case 'Omega':
      return 'Omega';
    case 'primal':
    case 'Primal':
      return 'Primal';
    case 'providence':
    case 'Providence':
      return 'Providence';
    case 'genesis':
    case 'Genesis':
      return 'Genesis';
    case 'archangel':
    case 'Archangel':
      return 'Archangel';
    case 'six dragon':
    case 'six dragons':
    case 'Six Dragon':
      return 'Six Dragons';
    case 'draconic':
    case 'Draconic':
      return 'Six Dragons';
    case 'dynamis':
    case 'Dynamis':
      return 'Dynamis';
    case 'arcarum':
    case 'primarch':
    case 'beast':
    case 'seasonal':
    case 'event':
    case 'collab':
      return summonSeries.find((series) => series.toLowerCase() === value?.trim().toLowerCase()) ?? 'Other';
    default:
      return 'Other';
  }
}

/**
 * Normalizes a character name with its style name
 */
export function normalizeCharacterName(name: string | null | undefined, styleName?: string | null | undefined): string {
  const base = name?.trim() ?? '';
  if (!base) return '';

  const style = styleName?.trim() ?? '';
  if (!style || style.toLowerCase() === 'default') return base;

  return `${base} (${style})`;
}

/**
 * Builds the canonical DB display name for a GBF Wiki character row.
 */
const VARIANT_SERIES_DISPLAY: Record<string, string> = {
  grand: 'Grand',
  summer: 'Summer',
  yukata: 'Yukata',
  valentine: 'Valentine',
  halloween: 'Halloween',
  holiday: 'Holiday',
  formal: 'Formal',
  fantasy: 'Fantasy',
  collab: 'Collab',
  event: 'Event',
  promo: 'Promo',
  '12 generals': '12 Generals',
  eternal: 'Eternal',
  eternals: 'Eternals',
  evoker: 'Evoker',
  evokers: 'Evokers',
  '4 saints': '4 Saints'
};

export function buildCharacterDisplayName(row: {
  name: string | null | undefined;
  link?: string | null;
  pageName?: string | null;
  series?: string | null;
  styleName?: string | null;
}): string {
  const baseName = normalizeCharacterName(row.name, row.styleName);
  const pageName = row.link?.trim() || row.pageName?.trim();

  if (pageName && pageName.includes('(') && pageName.includes(')')) {
    return normalizeCharacterName(pageName);
  }

  const rawSeries = row.series?.trim();
  const seriesKey = rawSeries?.toLowerCase();
  const displaySeries = seriesKey ? VARIANT_SERIES_DISPLAY[seriesKey] : undefined;

  if (displaySeries && !baseName.includes(`(${displaySeries})`)) {
    return `${baseName} (${displaySeries})`;
  }

  return baseName;
}

/**
 * Normalizes a generic resource name
 */
export function normalizeName(name: string | null | undefined): string {
  return name?.trim() ?? '';
}
