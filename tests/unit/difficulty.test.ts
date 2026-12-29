import { describe, expect, it } from 'vitest';
import { DIFFICULTY_CONFIG, difficultyConfig, enemyStatsForDifficulty } from '../../src/game/domain/difficulty';
import { getWave } from '../../src/game/domain/waves';
import { createBattleState } from '../../src/game/simulation/battle';

function enemyUnit(state: ReturnType<typeof createBattleState>, typeId: string) {
  const unit = state.units.find((entry) => entry.team === 'enemy' && entry.typeId === typeId);
  if (!unit) throw new Error(`missing enemy ${typeId}`);
  return unit;
}

describe('difficulty configuration', () => {
  it('defines Normal as baseline and Hard as +40% HP / +20% attack', () => {
    expect(DIFFICULTY_CONFIG.normal).toEqual({
      enemyHpMultiplier: 1,
      enemyAttackMultiplier: 1,
    });
    expect(DIFFICULTY_CONFIG.hard).toEqual({
      enemyHpMultiplier: 1.4,
      enemyAttackMultiplier: 1.2,
    });
  });

  it('scales normal enemy stats after level scaling', () => {
    expect(enemyStatsForDifficulty('mini-brainrot', 1, 'normal')).toMatchObject({
      maxHp: 55,
      attack: 7,
    });
    expect(enemyStatsForDifficulty('mini-brainrot', 1, 'hard')).toMatchObject({
      maxHp: 77,
      attack: 8,
    });
  });

  it('scales both bosses without changing ability values', () => {
    const normalGorilla = enemyStatsForDifficulty('mega-brainrot-gorilla', 3, 'normal');
    const hardGorilla = enemyStatsForDifficulty('mega-brainrot-gorilla', 3, 'hard');
    expect(normalGorilla.maxHp).toBe(3281);
    expect(hardGorilla.maxHp).toBe(4593);
    expect(normalGorilla.attack).toBe(59);
    expect(hardGorilla.attack).toBe(71);

    const normalFalcon = enemyStatsForDifficulty('green-venom-falcon', 6, 'normal');
    const hardFalcon = enemyStatsForDifficulty('green-venom-falcon', 6, 'hard');
    expect(normalFalcon.maxHp).toBe(8508);
    expect(hardFalcon.maxHp).toBe(11911);
    expect(normalFalcon.attack).toBe(134);
    expect(hardFalcon.attack).toBe(161);
  });

  it('applies the opening difficulty bonus to the Gorilla and keeps the selected mode', () => {
    const wave = getWave(10);
    if (!wave) throw new Error('missing wave');
    const normal = createBattleState([], wave);
    const hard = createBattleState([], wave, 1, 'hard');
    expect(normal.difficulty).toBe('normal');
    expect(hard.difficulty).toBe('hard');
    expect(enemyUnit(hard, 'mega-brainrot-gorilla')).toMatchObject({ maxHp: 4226, attack: 67 });
    expect(enemyUnit(normal, 'mega-brainrot-gorilla')).toMatchObject({ maxHp: 3281, attack: 59 });
  });

  it('ramps the harder modes to full strength by wave 40 and keeps their order at every wave', () => {
    for (let waveId = 1; waveId <= 100; waveId += 1) {
      const modes = (['easy', 'normal', 'hard', 'extreme'] as const).map((mode) =>
        difficultyConfig(mode, waveId),
      );
      for (let index = 1; index < modes.length; index += 1) {
        expect(modes[index]!.enemyHpMultiplier).toBeGreaterThan(modes[index - 1]!.enemyHpMultiplier);
        expect(modes[index]!.enemyAttackMultiplier).toBeGreaterThan(modes[index - 1]!.enemyAttackMultiplier);
      }
    }
    for (const mode of ['hard', 'extreme'] as const) {
      expect(difficultyConfig(mode, 20).enemyHpMultiplier).toBeGreaterThan(
        difficultyConfig(mode, 10).enemyHpMultiplier,
      );
      expect(difficultyConfig(mode, 40)).toEqual(DIFFICULTY_CONFIG[mode]);
      expect(difficultyConfig(mode, 100)).toEqual(DIFFICULTY_CONFIG[mode]);
    }
  });

  it('keeps Falcon ability durations and mechanics identical in Hard', () => {
    const wave = getWave(20);
    if (!wave) throw new Error('missing wave');
    const normal = enemyUnit(createBattleState([], wave), 'green-venom-falcon');
    const hard = enemyUnit(createBattleState([], wave, 1, 'hard'), 'green-venom-falcon');
    expect(hard.abilities).toEqual(normal.abilities);
    expect(hard.abilities.earthquake?.freezeSec).toBe(2);
    expect(hard.abilities.poison).toEqual(normal.abilities.poison);
    expect(hard.abilities.spinShield).toEqual(normal.abilities.spinShield);
    expect(hard.attackIntervalSec).toBe(normal.attackIntervalSec);
    expect(hard.range).toBe(normal.range);
    expect(hard.moveSpeed).toBe(normal.moveSpeed);
    expect(hard.armor).toBe(normal.armor);
  });
});
