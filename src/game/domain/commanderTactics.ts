export const COMMANDER_TACTICS = {
  balanced: {
    nameHu: 'Kiegyensúlyozott',
    descriptionHu: 'Alap harci értékek',
    attack: 1,
    hp: 1,
    frequency: 1,
  },
  offensive: {
    nameHu: 'Totális támadás',
    descriptionHu: '+15% támadás · −10% életerő',
    attack: 1.15,
    hp: 0.9,
    frequency: 1,
  },
  defensive: {
    nameHu: 'Vasfal',
    descriptionHu: '+15% életerő · −10% támadás',
    attack: 0.9,
    hp: 1.15,
    frequency: 1,
  },
  blitz: {
    nameHu: 'Villámháború',
    descriptionHu: '+20% támadási gyakoriság · −10% sebzés',
    attack: 0.9,
    hp: 1,
    frequency: 1.2,
  },
} as const;

export type CommanderTactic = keyof typeof COMMANDER_TACTICS;
export const TACTIC_IDS = Object.keys(COMMANDER_TACTICS) as CommanderTactic[];

export function isCommanderTactic(value: unknown): value is CommanderTactic {
  return typeof value === 'string' && Object.hasOwn(COMMANDER_TACTICS, value);
}
