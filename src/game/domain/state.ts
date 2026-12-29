import {
  STARTING_COINS,
  TOTAL_WAVES,
  type CharacterInstance,
  type GameSettings,
  type PlayerProfile,
} from './types';

export const DEFAULT_SOUND_VOLUME = 80;

const NAME_ONSETS = [
  'b',
  'd',
  'f',
  'g',
  'k',
  'l',
  'm',
  'n',
  'p',
  'r',
  's',
  't',
  'v',
  'z',
  'br',
  'dr',
  'fr',
  'gr',
  'kr',
  'pr',
  'tr',
  'sh',
  'sz',
  'zs',
  'ny',
] as const;
const NAME_VOWELS = ['a', 'á', 'e', 'i', 'o', 'ó', 'u', 'ú', 'ü', 'ő'] as const;
const NAME_MIDDLES = [
  'b',
  'd',
  'k',
  'l',
  'm',
  'n',
  'r',
  't',
  'v',
  'kr',
  'kl',
  'ny',
  'sz',
  'nt',
  'nd',
  'rm',
] as const;
const NAME_ENDINGS = ['k', 'm', 'n', 'r', 's', 't'] as const;

function pickNamePart(parts: readonly [string, ...string[]]): string {
  return parts[Math.floor(Math.random() * parts.length)] ?? parts[0];
}

function generateStarterName(): string {
  const opening = pickNamePart(NAME_ONSETS) + pickNamePart(NAME_VOWELS);
  const oneSyllable = Math.random() < 0.2;
  const body = oneSyllable
    ? opening
    : opening + pickNamePart(NAME_MIDDLES) + pickNamePart(NAME_VOWELS);
  const ending = oneSyllable || Math.random() < 0.5 ? pickNamePart(NAME_ENDINGS) : '';
  const name = body + ending;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const STARTER_CHARACTERS: readonly CharacterInstance[] = [
  {
    id: 'unit-1',
    typeId: 'laser-crocodile',
    mergeRank: 1,
    totalXp: 0,
    col: 2,
    row: 4,
  },
  {
    id: 'unit-2',
    typeId: 'laser-crocodile',
    mergeRank: 1,
    totalXp: 0,
    col: 3,
    row: 4,
  },
  {
    id: 'unit-3',
    typeId: 'lightning-scorpion',
    mergeRank: 1,
    totalXp: 0,
    col: 2,
    row: 3,
  },
];

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  reducedMotion: false,
  battleSpeed: 1,
  difficulty: 'normal',
};

export interface CreateProfileOptions {
  readonly name?: string;
  readonly reducedMotion?: boolean;
  readonly now?: number;
  readonly profileId?: string;
}

export function createInitialProfile(options: CreateProfileOptions = {}): PlayerProfile {
  const now = options.now ?? Date.now();
  const profileId = options.profileId ?? `profile-${now}-${Math.floor(Math.random() * 1e6)}`;
  return {
    profileId,
    name: (options.name ?? generateStarterName()).trim().slice(0, 24),
    coins: STARTING_COINS,
    currentWave: 1,
    unlockedWave: 1,
    completedWaves: [],
    characters: STARTER_CHARACTERS.map((character) => ({ ...character })),
    defeatXpCounts: Array.from({ length: TOTAL_WAVES }, () => 0),
    upgrades: {},
    expansionCells: 0,
    settings: {
      ...DEFAULT_SETTINGS,
      reducedMotion: options.reducedMotion ?? DEFAULT_SETTINGS.reducedMotion,
    },
    tutorialSeen: false,
    nextCharacterId: 4,
    createdAt: now,
    lastSavedAt: now,
  };
}

export function starterCharacterCount(): number {
  return STARTER_CHARACTERS.length;
}
