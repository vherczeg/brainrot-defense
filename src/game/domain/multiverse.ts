import { ENEMY_DEFINITIONS, MAX_ENEMY_LEVEL, enemyStats } from './enemies';
import { eventForWave, worldForWave, type WorldRule } from './multiverseWorlds';
import { multiverseChallenge } from './multiverseChallenges';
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
  'lava-golem',
];
const BOSS_COLUMNS = [2, 4, 0, 5, 1, 3] as const;
const ENEMY_CELLS = BOARD_COLS * ALLY_ROW_START;

export function isMultiverseWave(waveId: number): boolean {
  return (
    Number.isInteger(waveId) && waveId >= FIRST_MULTIVERSE_WAVE && waveId <= LAST_MULTIVERSE_WAVE
  );
}

export function multiverseBossChallenge(waveId: number) {
  if (!isMultiverseWave(waveId) || (waveId % 10 !== 0 && waveId !== LAST_MULTIVERSE_WAVE)) {
    return null;
  }

  return {
    armorBonus: (Math.floor(waveId / 100) + 1) / 100,
    attackMultiplier: 1.15,
  };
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

function controlsArmy(typeId: EnemyTypeId): boolean {
  const abilities = ENEMY_DEFINITIONS[typeId].abilities;
  return Boolean(abilities?.stun || abilities?.earthquake);
}

function levelForHp(typeId: EnemyTypeId, targetHp: number): number {
  const definition = ENEMY_DEFINITIONS[typeId];
  const level =
    1 + Math.round(Math.log(targetHp / definition.baseHp) / Math.log(definition.hpGrowth));
  return Math.min(MAX_ENEMY_LEVEL, Math.max(1, level));
}

function chooseBosses(
  count: number,
  random: () => number,
  featured: readonly EnemyTypeId[] = [],
  allowSupport = true,
): EnemyTypeId[] {
  const pool = BOSS_POOL.filter((typeId) => !featured.includes(typeId) && (allowSupport || !isSupport(typeId)));
  const priority = [...featured];
  const bosses: EnemyTypeId[] = [];
  let support = false;
  let summoner = false;
  let controller = false;
  while (bosses.length < count && (pool.length > 0 || priority.length > 0)) {
    const next = priority.shift() ?? draw(pool, random)!;
    const abilities = ENEMY_DEFINITIONS[next].abilities;
    const controls = controlsArmy(next);
    if ((support && isSupport(next)) || (summoner && abilities?.summon) || (controller && controls))
      continue;
    bosses.push(next);
    support ||= isSupport(next);
    summoner ||= Boolean(abilities?.summon);
    controller ||= controls;
  }

  if (bosses.length < count) {
    const repeatable = bosses.filter(
      (typeId) =>
        !isSupport(typeId) && !ENEMY_DEFINITIONS[typeId].abilities?.summon && !controlsArmy(typeId),
    );
    while (bosses.length < count && repeatable.length > 0) {
      bosses.push(draw(repeatable, random)!);
    }
    // A boss that both summons and stuns can consume two slots for special abilities.
    // In the largest formations, allow one more controller to reach the promised count.
    if (bosses.length < count) {
      const extraControllers = BOSS_POOL.filter(
        (typeId) =>
          !bosses.includes(typeId) &&
          controlsArmy(typeId) &&
          !ENEMY_DEFINITIONS[typeId].abilities?.summon,
      );
      const extra = draw(extraControllers, random);
      if (extra) bosses.push(extra);
    }
  }
  if (bosses.length !== count) throw new Error('Insufficient eligible Multiverse bosses');
  return bosses;
}

export function multiverseWaveForProfile(profileId: string, waveId: number): WaveDefinition {
  const offset = waveId - FIRST_MULTIVERSE_WAVE;
  const progress = offset / (LAST_MULTIVERSE_WAVE - FIRST_MULTIVERSE_WAVE);
  const finale = waveId === LAST_MULTIVERSE_WAVE;
  const random = randomSequence(profileId, waveId);
  const openingCount = OPENING_BOSS_COUNTS[offset];
  const countRoll = openingCount === undefined ? random() : 0;
  const additionalEnemies = Math.max(0, Math.floor((waveId - 100) / 50));
  const enemyCount = Math.min(
    ENEMY_CELLS,
    (waveId <= 109 ? 8 : waveId <= 119 ? 9 : 10) + additionalEnemies,
  );
  const maxBosses = Math.min(enemyCount - 1, 5 + additionalEnemies);
  const minBosses = Math.max(2, maxBosses - 5);
  const bossCount = openingCount ?? minBosses + Math.floor(countRoll * (maxBosses - minBosses + 1));
  const world = worldForWave(waveId);
  const challenge = multiverseChallenge(waveId);
  const event = world && !challenge ? eventForWave(world, waveId, (id) => randomSequence(profileId, id)()) : undefined;
  const worldFinale = waveId === world?.end;
  const variation = randomSequence(profileId, waveId + 1000);
  const ruleIndex = Math.floor(variation() * (world?.rules.length ?? 1));
  const selectedRules = world?.id === 'chaos'
    ? [world.rules[ruleIndex]!, world.rules[(ruleIndex + 3) % world.rules.length]!]
    : world?.id === 'end' && !finale ? [world.rules[ruleIndex]!] : world?.rules ?? [];
  const rules = new Set<WorldRule>(selectedRules);
  if (event === 'twins') rules.add('links');
  if (event === 'healers') rules.add('growth');
  const challengeBosses = challenge?.bosses?.flatMap(({ typeId }) => typeId ? [typeId] : []);
  const featured = challengeBosses ?? (world && worldFinale
    ? world.bosses
    : event === 'twins'
      ? ['chaos-twin-warrior', 'chaos-twin-healer'] as const
      : world && offset >= OPENING_BOSS_COUNTS.length && event !== 'healers'
      ? [world.bosses[Math.floor(random() * world.bosses.length)]!]
      : []);
  const bossTypes = finale
    ? challengeBosses ?? [...FINALE_BOSSES, ...FINALE_BOSSES]
    : event === 'titan'
      ? [world!.bosses.find((id) => !ENEMY_DEFINITIONS[id].abilities?.summon) ?? 'mega-brainrot-gorilla']
      : chooseBosses(
          event === 'sprint' ? Math.min(3, bossCount) : worldFinale ? Math.max(3, bossCount) : bossCount,
          random,
          featured,
          event !== 'healers',
        );

  // The added bosses use their full individual strength. Retain the levels of returning
  // bosses from the original formation, whose health was sometimes already higher.
  const legacyBossCount = finale ? 8 : (openingCount ?? 2 + Math.floor(countRoll * 4));
  const fullStrengthHp = 52_000 + 68_000 * progress;
  const lateWaveBudget = 53_000 + 32_000 * Math.min(1, offset / 19) + 770_000 * progress ** 1.55;
  const encounterBudget = lateWaveBudget * (finale ? 1.18 : 1 + (legacyBossCount - 2) * 0.07);
  const reserved = new Set(challenge?.bosses?.map(({ cell }) => cell.row * BOARD_COLS + cell.col));
  const freeBossCells = Array.from({ length: ENEMY_CELLS }, (_, index) => ({
    col: BOSS_COLUMNS[index % BOARD_COLS]!, row: Math.floor(index / BOARD_COLS),
  })).filter(({ col, row }) => !reserved.has(row * BOARD_COLS + col));
  const enemies: WaveEnemyConfig[] = bossTypes.map((typeId, index) => {
    const definition = ENEMY_DEFINITIONS[typeId];
    const individualHp = typeId === 'mega-chaos-king' ? fullStrengthHp * 1.25 : fullStrengthHp;
    const previousIndex = finale ? FINALE_BOSSES.indexOf(typeId) : index;
    const existingHp =
      previousIndex < legacyBossCount
        ? (encounterBudget / legacyBossCount) *
          (previousIndex === 0 ? 1.25 : 0.94) *
          (1 - 0.5 * definition.armor)
        : 0;
    const targetHp = event === 'titan' ? fullStrengthHp * 3.8 : Math.max(individualHp, existingHp);
    const level = levelForHp(typeId, targetHp);
    return { typeId, level, ...(challenge?.bosses?.[index]?.cell ?? freeBossCells.shift()!) };
  });

  if (!finale && event !== 'titan') {
    const occupied = new Set(enemies.map(({ col, row }) => row * BOARD_COLS + col));
    const cells = Array.from({ length: ENEMY_CELLS }, (_, index) => index).filter(
      (index) => !occupied.has(index),
    );
    const pool = REGULAR_POOL.filter((typeId) => !isSupport(typeId) || !bossTypes.some(isSupport));
    const formationSize = event === 'sprint' ? Math.min(8, enemyCount) : enemyCount;
    let regularSupport = false;
    while (enemies.length < formationSize) {
      const mushroomIndex = event === 'healers' && enemies.length === bossTypes.length
        ? pool.indexOf('healer-mushroom')
        : -1;
      const typeId = mushroomIndex >= 0 ? pool.splice(mushroomIndex, 1)[0] : draw(pool, random);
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

  const combinedBossHp = enemies.slice(0, bossTypes.length)
    .reduce((sum, { typeId, level }) => sum + enemyStats(typeId, level).maxHp, 0);
  const challengeFactor = finale ? 1.27 : worldFinale ? 1.18
    : event === 'titan' ? 1.03 + progress * 0.3
    : event === 'twins' || event === 'guard' || event === 'storm' ? 1.12 + progress * 0.16 : 1;
  const hpBudget = (92_000 + 440_000 * progress ** 0.93) * challengeFactor;
  const bossHpFactor = Math.min(1, hpBudget / combinedBossHp);
  const abilityLoad = bossTypes.filter((id) => {
    const abilities = ENEMY_DEFINITIONS[id].abilities;
    return abilities?.poison || abilities?.enrage || abilities?.stun;
  }).length;
  const bossAttackFactor = Math.min(1, (4.2 + progress * 2.8) / (bossTypes.length + abilityLoad * 0.16)) *
    (0.71 + progress * 0.08) * (event === 'titan' ? 0.79 : 1);

  return {
    id: waveId,
    nameHu: finale ? 'A Multiverzum fináléja' : worldFinale ? world.finaleHu : world?.nameHu ?? 'Szuper Boss Multiverzum',
    ...(world ? {
      multiverse: {
        world,
        finale: worldFinale,
        ...(challenge ? { challenge } : {}),
        rules: [...rules],
        bossHpFactor,
        bossAttackFactor,
        ...(event ? { event } : {}),
        ...(event === 'sprint' ? { timeLimitSec: waveId < 401 ? 100 : waveId < 701 ? 75 : 65 } : {}),
      },
    } : {}),
    descriptionHu: finale
      ? 'Kilenc főbosszpár foglalja el mind a 18 ellenséges mezőt.'
      : `${bossTypes.length} főellenfél és ${enemies.length - bossTypes.length} kísérő vár az arénában.`,
    rewardCoins: finale ? 25000 : 4200 + 10 * offset,
    enemies,
    isBossWave: true,
    chapterId: Math.ceil(waveId / 10),
  };
}
