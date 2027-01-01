import { describe, expect, it } from 'vitest';
import { canAcceptFieldMission, fieldMissionCompleted, fieldMissionForWave } from '../../src/game/domain/fieldMissions';
import { createBattleState } from '../../src/game/simulation/battle';
import { profileWith, unit, waveWith } from './testFixtures';

const defenders = [
  unit('a', 'armored-rhino', 1, 0, 3),
  unit('b', 'laser-crocodile', 1, 1, 3),
  unit('c', 'frost-owl', 1, 2, 3),
];

function offeredAt(wave: number) {
  return fieldMissionForWave({ currentWave: wave, completedWaves: [] }, { id: wave, rewardCoins: 245 })!;
}

describe('field missions', () => {
  it('only offers missions on the current unfinished wave and rotates the goals', () => {
    expect(fieldMissionForWave({ currentWave: 4, completedWaves: [] }, { id: 4, rewardCoins: 50 })).toBeUndefined();
    expect(fieldMissionForWave({ currentWave: 6, completedWaves: [5] }, { id: 5, rewardCoins: 75 })).toBeUndefined();
    expect(fieldMissionForWave({ currentWave: 999, completedWaves: [999] }, { id: 999, rewardCoins: 25000 })).toBeUndefined();
    expect([5, 6, 7, 8].map((wave) => offeredAt(wave).id)).toEqual([
      'without-ward', 'keep-everyone', 'mixed-squad', 'without-ward',
    ]);
    expect(offeredAt(5).rewardCoins).toBe(49);
  });

  it('evaluates survival, diversity, and shield use from the actual battle state', () => {
    const wave = waveWith([{ typeId: 'mini-brainrot', level: 1, col: 0, row: 1 }], 5);
    const state = createBattleState(profileWith(defenders).characters, wave);
    const victory = { ...state, status: 'victory' as const };
    const withCasualty = {
      ...victory,
      units: victory.units.map((unit) => unit.id === 'c' ? { ...unit, alive: false } : unit),
    };

    for (const waveId of [5, 6, 7]) {
      const mission = offeredAt(waveId);
      expect(canAcceptFieldMission(mission, defenders)).toBe(true);
      expect(fieldMissionCompleted(mission, victory)).toBe(true);
      expect(fieldMissionCompleted(mission, { ...victory, status: 'defeat' })).toBe(false);
    }
    expect(fieldMissionCompleted(offeredAt(5), { ...victory, guardianExpiresAt: 30 })).toBe(false);
    expect(fieldMissionCompleted(offeredAt(6), withCasualty)).toBe(false);
    expect(fieldMissionCompleted(offeredAt(7), withCasualty)).toBe(false);
    expect(canAcceptFieldMission(offeredAt(6), defenders.slice(1))).toBe(false);
    expect(canAcceptFieldMission(offeredAt(7), [defenders[0]!, defenders[0]!, defenders[1]!])).toBe(false);
  });
});
