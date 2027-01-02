export type MaterialConfidence = 'verified' | 'verify';

export type MaterialDrop = {
  item: string;
  quantity: number;
  source: string;
  linkedTaskSlug?: string;
  confidence?: MaterialConfidence;
  note?: string;
};

export type UpgradeStep = {
  series: 'Dark Opus' | 'Revans' | 'Omega' | 'Ultima';
  fromStars: number;
  toStars: number;
  fromTranscendence: number;
  toTranscendence: number;
  materials: MaterialDrop[];
  weaponName?: string;
  sourceUrl?: string;
};

const DARK_OPUS_SOURCE = 'https://gbf.wiki/Dark_Opus_Weapons';
const SETTE_SOURCE = 'https://gbf.wiki/Sette_di_Spade';
const OMEGA_REBIRTH_SOURCE = 'https://gbf.wiki/Colossus_Buster_Ira';

export const upgradeRecipes: UpgradeStep[] = [
  {
    series: 'Dark Opus',
    fromStars: 4,
    toStars: 5,
    fromTranscendence: 0,
    toTranscendence: 0,
    sourceUrl: DARK_OPUS_SOURCE,
    materials: [
      {
        item: 'Elemental Tidings',
        quantity: 1,
        source: 'Element-specific Dark Opus 5★ material',
        confidence: 'verified',
      },
      {
        item: 'Tears of the Apocalypse',
        quantity: 5,
        source: 'Lucilius HL Raid',
        linkedTaskSlug: 'host-lucilius-hl',
        confidence: 'verified',
      },
      {
        item: 'Gold Brick',
        quantity: 1,
        source: 'Shop Trade / Rise of the Beasts / brick-drop hosts',
        linkedTaskSlug: 'host-proto-bahamut-impossible',
        confidence: 'verified',
      },
      {
        item: 'Primeval Horn',
        quantity: 50,
        source: 'Proto Bahamut Impossible',
        linkedTaskSlug: 'host-proto-bahamut-impossible',
        confidence: 'verified',
      },
      {
        item: 'Hollow Key',
        quantity: 50,
        source: 'Akasha / high-rank raids',
        confidence: 'verified',
      },
      {
        item: 'Ultima Unit',
        quantity: 50,
        source: 'Ultimate Bahamut Impossible',
        linkedTaskSlug: 'host-ultimate-bahamut-impossible',
        confidence: 'verified',
      },
      { item: 'Astaroth Anima', quantity: 30, source: 'Co-op Astaroth', confidence: 'verified' },
      { item: 'Rupies', quantity: 50000, source: 'General rupie farming', confidence: 'verified' },
    ],
  },
  {
    series: 'Dark Opus',
    fromStars: 5,
    toStars: 5,
    fromTranscendence: 4,
    toTranscendence: 5,
    sourceUrl: DARK_OPUS_SOURCE,
    materials: [
      {
        item: 'Apocalyptic Black Feather',
        quantity: 15,
        source: 'Dark Rapture Zero Raid',
        linkedTaskSlug: 'host-dark-rapture-zero',
        confidence: 'verified',
      },
      {
        item: 'Eternity Sand',
        quantity: 1,
        source:
          'Super Ultimate Bahamut / Hexachromatic Hierarch / Dark Rapture Zero / Revans sources',
        linkedTaskSlug: 'host-revans-raids',
        confidence: 'verified',
      },
      {
        item: 'Gold Brick',
        quantity: 1,
        source: 'Shop Trade / Rise of the Beasts / brick-drop hosts',
        linkedTaskSlug: 'host-proto-bahamut-impossible',
        confidence: 'verified',
      },
      {
        item: 'Ultimate Memory',
        quantity: 15,
        source: 'Super Ultimate Bahamut',
        linkedTaskSlug: 'host-ultimate-bahamut-impossible',
        confidence: 'verified',
      },
      {
        item: 'Provenance Crystal',
        quantity: 15,
        source: 'Hexachromatic Hierarch',
        confidence: 'verified',
      },
      { item: 'Rupies', quantity: 100000, source: 'General rupie farming', confidence: 'verified' },
    ],
  },
  {
    series: 'Revans',
    weaponName: 'Sette di Spade',
    fromStars: 3,
    toStars: 4,
    fromTranscendence: 0,
    toTranscendence: 0,
    sourceUrl: SETTE_SOURCE,
    materials: [
      {
        item: 'Sword Stone',
        quantity: 200,
        source: 'Sword weapon reduction / Sette Valor Badge pack',
        confidence: 'verified',
      },
      {
        item: 'Ventus Luster',
        quantity: 10,
        source: 'Seofon Impossible / Sette Valor Badge pack',
        linkedTaskSlug: 'host-revans-raids',
        confidence: 'verified',
      },
      {
        item: 'Wind Quartz',
        quantity: 200,
        source: 'Wind summon or weapon reduction / Sette Valor Badge pack',
        confidence: 'verified',
      },
      {
        item: "Remnants of the Star-Sea's Edge",
        quantity: 50,
        source: 'Seofon Impossible / Sette Valor Badge pack',
        linkedTaskSlug: 'host-revans-raids',
        confidence: 'verified',
      },
      { item: 'Rupies', quantity: 10000, source: 'General rupie farming', confidence: 'verified' },
    ],
  },
  {
    series: 'Omega',
    fromStars: 3,
    toStars: 4,
    fromTranscendence: 0,
    toTranscendence: 0,
    sourceUrl: OMEGA_REBIRTH_SOURCE,
    materials: [
      {
        item: 'Matching Weapon Stone',
        quantity: 200,
        source: 'Weapon reduction',
        confidence: 'verified',
        note: 'Verified on Omega Rebirth weapon pages; exact stone type follows the weapon type.',
      },
      {
        item: 'Omega Unique Item',
        quantity: 30,
        source: 'Matching Omega raid drops',
        linkedTaskSlug: 'clear-magna-ii-pro',
        confidence: 'verified',
      },
      {
        item: 'Omega III Anima',
        quantity: 10,
        source: 'Matching Impossible Omega III raid',
        linkedTaskSlug: 'clear-magna-ii-pro',
        confidence: 'verified',
      },
      {
        item: 'Matching Element Quartz',
        quantity: 200,
        source: 'Elemental summon or weapon reduction',
        confidence: 'verified',
      },
      {
        item: 'Omega Anima',
        quantity: 30,
        source: 'Matching Omega raid drops',
        linkedTaskSlug: 'clear-magna-ii-pro',
        confidence: 'verified',
      },
      {
        item: 'Immortal Fragment',
        quantity: 30,
        source: 'Impossible Omega III raids',
        linkedTaskSlug: 'clear-magna-ii-pro',
        confidence: 'verified',
      },
      { item: 'Rupies', quantity: 10000, source: 'General rupie farming', confidence: 'verified' },
    ],
  },
];
