import { ENEMY_DEFINITIONS } from './enemies';
import { DIFFICULTY_IDS } from './difficulty';
import { MULTIVERSE_WORLDS } from './multiverseWorlds';
import type { Difficulty, EnemyTypeId, PlayerProfile, WaveDefinition } from './types';

export interface MultiverseRecords {
  readonly bestDamage: number;
  readonly bossTypes: readonly EnemyTypeId[];
  readonly specialWins: readonly number[];
  readonly bestWave: Readonly<Partial<Record<Difficulty, number>>>;
  readonly finales: Readonly<Partial<Record<Difficulty, readonly number[]>>>;
}

const EMPTY: MultiverseRecords = {
  bestDamage: 0,
  bossTypes: [],
  specialWins: [],
  bestWave: {},
  finales: {},
};

export function recordMultiverseBattle(
  profile: PlayerProfile,
  wave: WaveDefinition,
  difficulty: Difficulty,
  damage: number,
  victory: boolean,
): PlayerProfile {
  if (!wave.multiverse) return profile;
  const previous = profile.multiverseRecords ?? EMPTY;
  const bestDamage = Math.max(previous.bestDamage, damage);
  if (!victory) {
    return bestDamage === previous.bestDamage
      ? profile
      : {
          ...profile,
          multiverseRecords: { ...previous, bestDamage },
        };
  }
  const bossTypes = new Set(previous.bossTypes);
  for (const { typeId } of wave.enemies) {
    if (ENEMY_DEFINITIONS[typeId].isBoss) bossTypes.add(typeId);
  }
  const specialWins = new Set(previous.specialWins);
  if (wave.multiverse.event) specialWins.add(wave.id);
  const finales = new Set(previous.finales[difficulty]);
  if (wave.multiverse.finale) finales.add(wave.id);
  return {
    ...profile,
    multiverseRecords: {
      bestDamage,
      bossTypes: [...bossTypes],
      specialWins: [...specialWins].sort((a, b) => a - b),
      bestWave: {
        ...previous.bestWave,
        [difficulty]: Math.max(previous.bestWave[difficulty] ?? 0, wave.id),
      },
      finales: { ...previous.finales, [difficulty]: [...finales].sort((a, b) => a - b) },
    },
  };
}

function object(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function readMultiverseRecords(
  value: unknown,
  completed: readonly number[],
): MultiverseRecords | undefined {
  if (value === undefined) return undefined;
  const raw = object(value);
  const last = completed.at(-1) ?? 0;
  const isWon = (wave: unknown): wave is number =>
    typeof wave === 'number' && Number.isInteger(wave) && wave >= 101 && wave <= last;
  const unique = <T>(items: readonly T[]) => [...new Set(items)];
  const bosses = Array.isArray(raw.bossTypes) ? (raw.bossTypes as unknown[]) : [];
  const bossTypes = unique(
    bosses.filter(
      (id): id is EnemyTypeId =>
        typeof id === 'string' &&
        Object.hasOwn(ENEMY_DEFINITIONS, id) &&
        ENEMY_DEFINITIONS[id as EnemyTypeId].isBoss,
    ),
  );
  const specialWins = Array.isArray(raw.specialWins) ? unique(raw.specialWins.filter(isWon)) : [];
  const bestWave: Partial<Record<Difficulty, number>> = {};
  const finales: Partial<Record<Difficulty, readonly number[]>> = {};
  const rawBestWave = object(raw.bestWave);
  const rawFinales = object(raw.finales);
  const endings = new Set(MULTIVERSE_WORLDS.map(({ end }) => end));
  for (const difficulty of DIFFICULTY_IDS) {
    const highest = rawBestWave[difficulty];
    if (isWon(highest)) bestWave[difficulty] = highest;
    const recorded = rawFinales[difficulty];
    if (Array.isArray(recorded)) {
      finales[difficulty] = unique(recorded.filter(isWon).filter((wave) => endings.has(wave)));
    }
  }
  const bestDamage =
    typeof raw.bestDamage === 'number' && Number.isSafeInteger(raw.bestDamage)
      ? Math.max(0, raw.bestDamage)
      : 0;
  return { bossTypes, specialWins, bestWave, finales, bestDamage };
}
