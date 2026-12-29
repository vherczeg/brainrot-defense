import { describe, expect, it } from 'vitest';
import {
  resolveBattleRewards,
  resolveDefeatRewards,
} from '../../src/game/commands/profileCommands';
import { ENEMY_DEFINITIONS, enemyStats } from '../../src/game/domain/enemies';
import { resolveWave } from '../../src/game/domain/mirrorInvasion';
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
import {
  parseProfileFromImport,
  serializeEnvelope,
} from '../../src/persistence/import-export/saveCodec';
import { FakeRepository, makeController } from './fakeRepository';
import { profileWith, unit } from './testFixtures';

const finished = (wave: number) => Array.from({ length: wave }, (_, index) => index + 1);
const army = [unit('unit-1', 'laser-crocodile', 8, 2, 4, 60000)];

describe('Super Boss Multiverse', () => {
  it('builds every wave in a valid formation and limits conflicting boss roles', () => {
    const openingBossCounts = [2, 3, 2, 4, 4, 2, 5, 2, 4, 3, 5];
    for (const profileId of ['multiverse-teszt', 'viktor-demo']) {
      for (let waveId = FIRST_MULTIVERSE_WAVE; waveId <= LAST_MULTIVERSE_WAVE; waveId += 1) {
        const wave = getWaveForProfile(profileId, waveId);
        if (!wave) throw new Error(`Missing wave ${waveId}`);
        const bosses = wave.enemies.filter((enemy) => ENEMY_DEFINITIONS[enemy.typeId].isBoss);
        const roles = wave.enemies.map((enemy) => ENEMY_DEFINITIONS[enemy.typeId].abilities);
        expect(wave.enemies.every(({ col, row }) => isValidEnemyPosition(col, row))).toBe(true);
        expect(new Set(wave.enemies.map(({ col, row }) => `${col}:${row}`)).size).toBe(
          wave.enemies.length,
        );
        expect(new Set(bosses.map(({ typeId }) => typeId)).size).toBe(bosses.length);
        expect(
          roles.filter((ability) => ability?.heal || ability?.armorAura).length,
        ).toBeLessThanOrEqual(1);
        expect(roles.filter((ability) => ability?.summon).length).toBeLessThanOrEqual(1);
        const openingCount = openingBossCounts[waveId - FIRST_MULTIVERSE_WAVE];
        if (openingCount !== undefined) expect(bosses).toHaveLength(openingCount);
        if (waveId === LAST_MULTIVERSE_WAVE) {
          expect(bosses).toHaveLength(8);
          expect(wave.enemies).toHaveLength(bosses.length);
        } else {
          expect(bosses.length).toBeGreaterThanOrEqual(2);
          expect(bosses.length).toBeLessThanOrEqual(5);
          expect(wave.enemies).toHaveLength(
            waveId <= 109 ? 8 : waveId <= 119 ? 9 : waveId < 300 ? 10 : waveId < 600 ? 11 : 12,
          );
        }
      }
    }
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
    const gorilla = wave.enemies.find(({ typeId }) => typeId === 'mega-brainrot-gorilla')!;
    const healer = wave.enemies.find(({ typeId }) => typeId === 'chaos-twin-healer')!;
    expect(gorilla.level).toBeGreaterThanOrEqual(20);
    expect(healer.level).toBeGreaterThanOrEqual(25);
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
