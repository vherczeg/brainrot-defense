import { ENEMY_DEFINITIONS, MAX_ENEMY_LEVEL } from './enemies';
import {
  ALLY_ROW_START,
  BOARD_COLS,
  FIRST_MULTIVERSE_WAVE,
  LAST_MULTIVERSE_WAVE,
  type EnemyTypeId,
  type WaveDefinition,
  type WaveEnemyConfig,
} from './types';

const OPENING_BOSS_COUNTS = [2, 3, 2, 4, 4, 2, 5, 2, 4, 3, 5] as const;
const BOSS_POOL: readonly EnemyTypeId[] = [
  'mega-brainrot-gorilla',
  'green-venom-falcon',
  'armored-colossus',
  'storm-garuda',
  'venom-king-crocodile',
  'shadow-prince',
  'chaos-twin-warrior',
  'chaos-twin-healer',
  'lava-golem',
  'chaos-dragon',
  'kappa-captain',
  'nightmare-moth',
  'iron-hedgehog',
  'bubble-duchess',
  'void-eye',
];
const REGULAR_POOL: readonly EnemyTypeId[] = [
  'mini-brainrot',
  'armored-slug',
  'shadow-runner',
  'venomous-wasp',
  'rock-toad',
  'storm-crow',
  'shield-crab',
  'healer-mushroom',
  'spitter-snail',
  'mirror-moth',
  'chaos-imp',
  'bomb-imp',
];
const FINALE_BOSSES: readonly EnemyTypeId[] = [
  'mega-chaos-king',
  'armored-colossus',
  'shadow-prince',
  'iron-hedgehog',
  'storm-garuda',
  'chaos-twin-warrior',
  'chaos-twin-healer',
  'green-venom-falcon',
];
const BOSS_COLUMNS = [2, 4, 0, 5, 1, 3] as const;

export function isMultiverseWave(waveId: number): boolean {
  return (
    Number.isInteger(waveId) && waveId >= FIRST_MULTIVERSE_WAVE && waveId <= LAST_MULTIVERSE_WAVE
  );
}

function randomSequence(profileId: string, waveId: number): () => number {
  let state = 2166136261;
  for (const character of `${profileId}:multiverse-v1:${waveId}`) {
    state = Math.imul(state ^ character.charCodeAt(0), 16777619) >>> 0;
  }
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function draw<T>(pool: T[], random: () => number): T | undefined {
  return pool.splice(Math.floor(random() * pool.length), 1)[0];
}

function isSupport(typeId: EnemyTypeId): boolean {
  const abilities = ENEMY_DEFINITIONS[typeId].abilities;
  return Boolean(abilities?.heal || abilities?.armorAura);
}

function levelForHp(typeId: EnemyTypeId, targetHp: number): number {
  const definition = ENEMY_DEFINITIONS[typeId];
  const level =
    1 + Math.round(Math.log(targetHp / definition.baseHp) / Math.log(definition.hpGrowth));
  return Math.min(MAX_ENEMY_LEVEL, Math.max(1, level));
}

function chooseBosses(count: number, random: () => number): EnemyTypeId[] {
  const pool = [...BOSS_POOL];
  const bosses: EnemyTypeId[] = [];
  let support = false;
  let summoner = false;
  let controller = false;
  while (bosses.length < count) {
    const next = draw(pool, random);
    if (!next) throw new Error('Insufficient eligible Multiverse bosses');
    const abilities = ENEMY_DEFINITIONS[next].abilities;
    const controlsArmy = Boolean(abilities?.stun || abilities?.earthquake);
    if (
      (support && isSupport(next)) ||
      (summoner && abilities?.summon) ||
      (controller && controlsArmy)
    )
      continue;
    bosses.push(next);
    support ||= isSupport(next);
    summoner ||= Boolean(abilities?.summon);
    controller ||= controlsArmy;
  }
  return bosses;
}

export function multiverseWaveForProfile(profileId: string, waveId: number): WaveDefinition {
  const offset = waveId - FIRST_MULTIVERSE_WAVE;
  const progress = offset / (LAST_MULTIVERSE_WAVE - FIRST_MULTIVERSE_WAVE);
  const finale = waveId === LAST_MULTIVERSE_WAVE;
  const random = randomSequence(profileId, waveId);
  const enemyCount =
    waveId <= 109 ? 8 : waveId <= 119 ? 9 : waveId < 300 ? 10 : waveId < 600 ? 11 : 12;
  const bossCount = OPENING_BOSS_COUNTS[offset] ?? 2 + Math.floor(random() * 4);
  const bossTypes = finale ? FINALE_BOSSES : chooseBosses(bossCount, random);

  const fullStrengthHp = 52_000 + 68_000 * progress;
  const lateWaveBudget = 53_000 + 32_000 * Math.min(1, offset / 19) + 770_000 * progress ** 1.55;
  const encounterBudget = lateWaveBudget * (finale ? 1.18 : 1 + (bossTypes.length - 2) * 0.07);
  const enemies: WaveEnemyConfig[] = bossTypes.map((typeId, index) => {
    const definition = ENEMY_DEFINITIONS[typeId];
    const individualHp = typeId === 'mega-chaos-king' ? fullStrengthHp * 1.25 : fullStrengthHp;
    // Keep previously stronger encounters while giving every boss its own wave-based minimum.
    const existingHp =
      (encounterBudget / bossTypes.length) *
      (index === 0 ? 1.25 : 0.94) *
      (1 - 0.5 * definition.armor);
    const level = levelForHp(typeId, Math.max(individualHp, existingHp));
    return {
      typeId,
      level,
      col: BOSS_COLUMNS[index % BOARD_COLS]!,
      row: Math.floor(index / BOARD_COLS),
    };
  });

  if (!finale) {
    const occupied = new Set(enemies.map(({ col, row }) => row * BOARD_COLS + col));
    const cells = Array.from({ length: ALLY_ROW_START * BOARD_COLS }, (_, index) => index).filter(
      (index) => !occupied.has(index),
    );
    const pool = REGULAR_POOL.filter((typeId) => !isSupport(typeId) || !bossTypes.some(isSupport));
    let regularSupport = false;
    while (enemies.length < enemyCount) {
      const typeId = draw(pool, random);
      if (!typeId) throw new Error('Insufficient eligible Multiverse enemies');
      if (regularSupport && isSupport(typeId)) continue;
      const front = cells.filter((cell) => cell >= (ALLY_ROW_START - 1) * BOARD_COLS);
      const choices = front.length > 0 ? front : cells;
      const cell = choices[Math.floor(random() * choices.length)]!;
      cells.splice(cells.indexOf(cell), 1);
      const regularBudget = 5200 + 3600 * Math.min(1, offset / 19) + 5900 * progress;
      const targetHp = regularBudget * (1.2 - ENEMY_DEFINITIONS[typeId].armor);
      enemies.push({
        typeId,
        level: levelForHp(typeId, targetHp),
        col: cell % BOARD_COLS,
        row: Math.floor(cell / BOARD_COLS),
      });
      regularSupport ||= isSupport(typeId);
    }
  }

  return {
    id: waveId,
    nameHu: finale ? 'A Multiverzum fináléja' : 'Szuper Boss Multiverzum',
    descriptionHu: finale
      ? 'A Multiverzum legerősebb főellenfelei egyetlen arénában gyűltek össze.'
      : `${bossTypes.length} főellenfél és ${enemies.length - bossTypes.length} kísérő vár az arénában.`,
    rewardCoins: finale ? 25000 : 4200 + 10 * offset,
    enemies,
    isBossWave: true,
    chapterId: Math.ceil(waveId / 10),
  };
}
