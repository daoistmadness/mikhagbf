export const combatElements = ['Fire', 'Water', 'Earth', 'Wind', 'Light', 'Dark'] as const;

export type CombatElement = (typeof combatElements)[number];

export type RaidOmen = {
  id: string;
  name: string;
  thresholdType: 'damage' | 'plain-damage-survival';
  value: number;
  description: string;
  consequence: string;
};

export type RaidProfile = {
  id: string;
  name: string;
  element: CombatElement;
  recommendedAttackerElement: CombatElement;
  minRank: number;
  omens: RaidOmen[];
  notes: string[];
};

export const sieteRaidProfile: RaidProfile = {
  id: 'siete-hl',
  name: 'Siete HL (Seofon Raid)',
  element: 'Wind',
  recommendedAttackerElement: 'Fire',
  minRank: 200,
  omens: [
    {
      id: 'siete-universal-omen',
      name: 'Elemental Omen Trigger',
      thresholdType: 'damage',
      value: 77777777,
      description:
        'Universal Seofon omen cancel condition: deal 77,777,777 damage before the foe acts.',
      consequence:
        'Uncancelled special attacks advance Seofon raid pressure and can lead to Miriade di Illusioni.',
    },
    {
      id: 'siete-carro-magnifico',
      name: 'Carro Magnifico (10% HP)',
      thresholdType: 'plain-damage-survival',
      value: 77777,
      description: '10% trigger deals 77,777 plain damage to all allies, including sub allies.',
      consequence: 'Knocked-out allies receive Death Ineluctable and cannot be revived.',
    },
  ],
  notes: [
    'Seofon omens share a 77,777,777 damage cancel requirement.',
    'Carro Magnifico is modeled as a survival check because current roster exports do not include party HP or mitigation totals.',
  ],
};

export const raidProfiles = {
  [sieteRaidProfile.id]: sieteRaidProfile,
} as const;

export type RaidId = keyof typeof raidProfiles;

export function getRaidProfile(id: RaidId) {
  return raidProfiles[id];
}
