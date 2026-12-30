import { describe, expect, it } from 'vitest';
import {
  resolveBattleRewards,
  resolveDefeatRewards,
} from '../../src/game/commands/profileCommands';
import { encounterBossCount } from '../../src/game/domain/bossEncounter';
import { ENEMY_DEFINITIONS, enemyStats } from '../../src/game/domain/enemies';
import { resolveWave } from '../../src/game/domain/mirrorInvasion';
import { multiverseBossChallenge } from '../../src/game/domain/multiverse';
import {
  FIRST_MULTIVERSE_WAVE,
  LAST_MULTIVERSE_WAVE,
  TOTAL_WAVES,
} from '../../src/game/domain/types';
import {
  getWaveForProfile,
  isValidEnemyPosition,
  waveReplayRewardCoins,
} from '../../src/game/domain/waves';
import { createBattleState, stepBattle } from '../../src/game/simulation/battle';
import { FIXED_TICK_SECONDS, maxBattleSeconds } from '../../src/game/simulation/types';
import {
  parseProfileFromImport,
  serializeEnvelope,
} from '../../src/persistence/import-export/saveCodec';
import { FakeRepository, makeController } from './fakeRepository';
import { profileWith, unit, waveWith } from './testFixtures';

const finished = (wave: number) => Array.from({ length: wave }, (_, index) => index + 1);
const army = [unit('unit-1', 'laser-crocodile', 8, 2, 4, 60000)];
const formationMilestones = [
  [101, 8, 5],
  [110, 9, 5],
  [120, 10, 5],
  [150, 11, 6],
  [200, 12, 7],
  [250, 13, 8],
  [300, 14, 9],
  [350, 15, 10],
  [400, 16, 11],
  [450, 17, 12],
  [500, 18, 13],
  [550, 18, 14],
  [600, 18, 15],
  [650, 18, 16],
  [700, 18, 17],
] as const;
const descendingMilestones = [...formationMilestones].reverse();

describe('Super Boss Multiverse', () => {
  it('sets the next armor tier only on decade waves and on the finale', () => {
    const challengeWaves = Array.from({ length: 1_000 }, (_, waveId) => waveId + 1).filter(
      (waveId) => multiverseBossChallenge(waveId) !== null,
    );
    expect(challengeWaves).toEqual([
      ...Array.from({ length: 89 }, (_, index) => 110 + index * 10),
      LAST_MULTIVERSE_WAVE,
    ]);
    const tiers = [110, 190, 200, 300, 400, 500, 600, 700, 800, 900, 990, 999];
    expect(tiers.map((waveId) => multiverseBossChallenge(waveId)?.armorBonus)).toEqual([
      0.02, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.1, 0.1,
    ]);
  });

  it('raises only boss attack and armor, just for the current challenge', () => {
    const wave = waveWith([
      { typeId: 'armored-colossus', level: 10, col: 2, row: 0 },
      { typeId: 'healer-mushroom', level: 10, col: 4, row: 0 },
    ]);
    const enemiesAt = (waveId: number) =>
      createBattleState(army, { ...wave, id: waveId }, 1, 'hard').units.filter(
        (unit) => unit.team === 'enemy',
      );
    const [regularBoss, regularEscort] = enemiesAt(109);
    const [challengeBoss, challengeEscort] = enemiesAt(110);
    const [nextBoss] = enemiesAt(111);

    expect(challengeBoss!.armor - regularBoss!.armor).toBeCloseTo(0.02);
    expect(challengeBoss!.attack).toBe(Math.round(regularBoss!.attack * 1.15));
    expect(challengeBoss!.maxHp).toBe(regularBoss!.maxHp);
    expect([challengeEscort!.armor, challengeEscort!.attack]).toEqual([
      regularEscort!.armor,
      regularEscort!.attack,
    ]);
    expect([nextBoss!.armor, nextBoss!.attack]).toEqual([regularBoss!.armor, regularBoss!.attack]);
    expect(enemiesAt(500)[0]!.armor - regularBoss!.armor).toBeCloseTo(0.06);
    expect(enemiesAt(999)[0]!.armor - regularBoss!.armor).toBeCloseTo(0.1);
  });

  it('lets Multiverse battles continue until 180 seconds', () => {
    expect([20, 21, 100, 101, 999].map(maxBattleSeconds)).toEqual([90, 120, 120, 180, 180]);

    const wave = getWaveForProfile('multiverse-time-limit', 300)!;
    const battle = createBattleState(army, wave);
    const units = battle.units.map((unit) => ({ ...unit, frozenSec: 1 }));
    const at = (seconds: number) =>
      stepBattle({ ...battle, units, elapsedSec: seconds - FIXED_TICK_SECONDS / 2 }).state;

    expect(at(120).status).toBe('running');
    expect(at(179).status).toBe('running');
    const timedOut = at(180);
    expect(timedOut.status).toBe('defeat');
    expect(timedOut.units.some(({ team, alive }) => team === 'ally' && alive)).toBe(true);
    expect(timedOut.units.some(({ team, alive }) => team === 'enemy' && alive)).toBe(true);
  });

  it('builds every wave in a valid formation and limits conflicting boss roles', () => {
    const openingBossCounts = [2, 3, 2, 4, 4, 2, 5, 2, 4, 3, 5];
    for (const profileId of ['multiverse-teszt', 'viktor-demo']) {
      for (let waveId = FIRST_MULTIVERSE_WAVE; waveId < LAST_MULTIVERSE_WAVE; waveId += 1) {
        const wave = getWaveForProfile(profileId, waveId);
        if (!wave) throw new Error(`Missing wave ${waveId}`);
        const bosses = wave.enemies.filter((enemy) => ENEMY_DEFINITIONS[enemy.typeId].isBoss);
        const roles = wave.enemies.map((enemy) => ENEMY_DEFINITIONS[enemy.typeId].abilities);
        expect(wave.enemies.every(({ col, row }) => isValidEnemyPosition(col, row))).toBe(true);
        expect(new Set(wave.enemies.map(({ col, row }) => `${col}:${row}`)).size).toBe(
          wave.enemies.length,
        );
        const bossTypes = new Set(bosses.map(({ typeId }) => typeId));
        for (const typeId of bossTypes) {
          expect(bosses.filter((boss) => boss.typeId === typeId).length).toBeLessThanOrEqual(2);
        }
        expect(
          roles.filter((ability) => ability?.heal || ability?.armorAura).length,
        ).toBeLessThanOrEqual(1);
        expect(roles.filter((ability) => ability?.summon).length).toBeLessThanOrEqual(1);
        const openingCount = openingBossCounts[waveId - FIRST_MULTIVERSE_WAVE];
        if (openingCount !== undefined) expect(bosses).toHaveLength(openingCount);
        const [, enemyCount, bossCap] = descendingMilestones.find(([start]) => waveId >= start)!;
        if (wave.multiverse?.event === 'titan') {
          expect(wave.enemies).toHaveLength(1);
          expect(bosses).toHaveLength(1);
          continue;
        }
        expect(bosses.length).toBeGreaterThanOrEqual(2);
        expect(bosses.length).toBeLessThanOrEqual(bossCap);
        expect(wave.enemies).toHaveLength(wave.multiverse?.event === 'sprint' ? Math.min(8, enemyCount) : enemyCount);
      }
    }
  });

  it('can roll the increased boss count at each milestone while keeping the result repeatable', () => {
    for (const [waveId, enemyCount, bossCap] of formationMilestones.slice(3)) {
      const counts = Array.from({ length: 64 }, (_, seed) => {
        const wave = getWaveForProfile(`multiverse-density-${seed}`, waveId)!;
        expect(wave.enemies).toHaveLength(enemyCount);
        return encounterBossCount(wave);
      });
      expect(Math.max(...counts)).toBe(bossCap);
      expect(Math.min(...counts)).toBeLessThan(bossCap);
    }
  });

  it('fills all 18 enemy cells with nine matched boss pairs in the finale', () => {
    const wave = getWaveForProfile('finale', LAST_MULTIVERSE_WAVE)!;
    expect(encounterBossCount(wave)).toBe(18);
    expect(wave.enemies).toHaveLength(18);
    expect(new Set(wave.enemies.map(({ col, row }) => `${col}:${row}`)).size).toBe(18);
    expect(wave.enemies.every(({ col, row }) => isValidEnemyPosition(col, row))).toBe(true);
    const types = new Set(wave.enemies.map(({ typeId }) => typeId));
    expect(types.size).toBe(9);
    for (const typeId of types) {
      const pair = wave.enemies.filter((enemy) => enemy.typeId === typeId);
      expect(pair).toHaveLength(2);
      expect(pair[0]!.level).toBe(pair[1]!.level);
    }
    expect(wave.enemies.filter(({ typeId }) => typeId === 'mega-chaos-king')).toHaveLength(2);
  });

  it('gives opening bosses full strength regardless of how many spawn together', () => {
    const bossLevels = new Map<string, number>();
    for (const profileId of ['multiverse-audit-0', 'multiverse-audit-1', 'multiverse-audit-2']) {
      for (const waveId of [101, 107]) {
        const wave = getWaveForProfile(profileId, waveId)!;
        for (const boss of wave.enemies.filter(({ typeId }) => ENEMY_DEFINITIONS[typeId].isBoss)) {
          expect(enemyStats(boss.typeId, boss.level).maxHp).toBeGreaterThanOrEqual(45_000);
          const waveBoss = `${waveId}/${boss.typeId}`;
          expect(boss.level).toBe(bossLevels.get(waveBoss) ?? boss.level);
          bossLevels.set(waveBoss, boss.level);
        }
      }
    }
  });

  it('preserves the strength of the highest-level bosses in an existing late wave', () => {
    const wave = getWaveForProfile('multiverse-audit-0', 998)!;
    expect(wave.enemies.some(({ typeId, level }) => ENEMY_DEFINITIONS[typeId].isBoss && level >= 20)).toBe(true);
  });

  it('keeps a profile’s formation on replay and keeps the initial enemy count with expansion', () => {
    const profileId = 'viktor-demo';
    const wave = getWaveForProfile(profileId, 107);
    expect(wave).not.toBeNull();
    expect(resolveWave({ profileId, expansionCells: 6 }, 107)).toEqual(wave);
    expect(getWaveForProfile(profileId, 107)).toEqual(wave);
    expect(getWaveForProfile('multiverse-teszt', 107)?.enemies).not.toEqual(wave?.enemies);
    expect(getWaveForProfile(profileId, 1000)).toBeNull();
  });

  it('offers entry at 100, keeps practice separate, and reloads the unlocked wave', async () => {
    const profile = profileWith(army, {
      currentWave: TOTAL_WAVES,
      unlockedWave: TOTAL_WAVES,
      completedWaves: finished(TOTAL_WAVES),
      tutorialSeen: true,
    });
    const repository = new FakeRepository([profile], profile.profileId);
    const controller = makeController(repository);
    await controller.initialize();

    controller.enterGame(73);
    expect(controller.getSnapshot().practiceWaveId).toBe(73);
    expect(controller.getSnapshot().activeProfile?.currentWave).toBe(100);
    controller.startBattle();
    expect(controller.getBattleState()?.waveId).toBe(73);
    controller.surrenderBattle();

    controller.enterMultiverse();
    expect(controller.getSnapshot().practiceWaveId).toBeNull();
    expect(controller.getSnapshot().activeProfile?.currentWave).toBe(101);
    await repository.settle();
    const restarted = makeController(repository);
    await restarted.initialize();
    expect(restarted.getSnapshot().activeProfile?.currentWave).toBe(101);
    restarted.enterGame(102);
    expect(restarted.getSnapshot().practiceWaveId).toBeNull();
  });

  it('persists new wins, old-wave replay rewards and late defeat counters without moving progress', () => {
    const starting = profileWith(army, {
      currentWave: 101,
      unlockedWave: 101,
      completedWaves: finished(100),
    });
    const won = resolveBattleRewards(starting, 101, [army[0]!.id]);
    if (!won.ok) throw new Error(won.error);
    expect(won.value.profile.currentWave).toBe(102);
    expect(won.value.profile.completedWaves).toHaveLength(101);
    const replay = resolveBattleRewards(won.value.profile, 101, [army[0]!.id]);
    if (!replay.ok) throw new Error(replay.error);
    const wave = getWaveForProfile(starting.profileId, 101);
    if (!wave) throw new Error('Missing wave 101');
    expect(replay.value.rewardCoins).toBe(waveReplayRewardCoins(wave));
    expect(replay.value.profile.currentWave).toBe(102);

    const defeat = resolveDefeatRewards(replay.value.profile, 102, [army[0]!.id]);
    if (!defeat.ok) throw new Error(defeat.error);
    const loaded = parseProfileFromImport(serializeEnvelope(defeat.value.profile));
    if (!loaded.ok) throw new Error(loaded.error);
    expect(loaded.value.currentWave).toBe(102);
    expect(loaded.value.defeatXpCounts[101]).toBe(1);
    expect(loaded.value.defeatAidCounts?.[101]).toBe(1);
  });

  it('preserves the original 100-wave ending and caps the Multiverse at 999', () => {
    for (const waveId of [TOTAL_WAVES, LAST_MULTIVERSE_WAVE]) {
      const current = profileWith(army, {
        currentWave: waveId,
        unlockedWave: waveId,
        completedWaves: finished(waveId - 1),
      });
      const result = resolveBattleRewards(current, waveId, [army[0]!.id]);
      if (!result.ok) throw new Error(result.error);
      expect(result.value.profile.currentWave).toBe(waveId);
      expect(result.value.profile.completedWaves).toHaveLength(waveId);
      const exported = parseProfileFromImport(serializeEnvelope(result.value.profile));
      expect(exported.ok && exported.value.currentWave).toBe(waveId);
    }
  });
});
