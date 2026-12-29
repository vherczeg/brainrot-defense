import { describe, expect, it } from 'vitest';
import { footSwing, motionPhase, actionPose } from '../../src/game/rendering/creatureMotion';
import { createBattleState, stepBattle } from '../../src/game/simulation/battle';
import { BattleSession } from '../../src/game/simulation/battleSession';
import { createInitialProfile } from '../../src/game/domain/state';
import { getWave } from '../../src/game/domain/waves';

function firstBattle() {
  const profile = createInitialProfile({ profileId: 'motion', now: 1 });
  return createBattleState(profile.characters, getWave(1)!, 1);
}

describe('render clock and stride', () => {
  it('exposes consecutive fixed ticks and a fractional render position without changing combat', () => {
    const initial = firstBattle();
    const session = new BattleSession(initial);
    session.advance(50);
    const frame = session.getRenderFrame();
    expect(frame.previous).toBe(initial);
    expect(frame.current).toEqual(stepBattle(initial).state);
    expect(frame.fraction).toBeCloseTo(0.5);
  });

  it('keeps a supporting foot on the ground and closes the gait cycle smoothly', () => {
    expect(footSwing(0).lift).toBe(0);
    expect(footSwing(0.3).lift).toBe(0);
    expect(footSwing(0.62).lift).toBe(0);
    expect(footSwing(0.81).lift).toBeCloseTo(1);
    expect(footSwing(1)).toEqual(footSwing(0));
    expect(motionPhase('unit-1')).not.toBe(motionPhase('unit-2'));
  });

  it('winds up before the attack and recovers after the release', () => {
    expect(actionPose('attack', 0.12)).toMatchObject({ windup: 1, release: 0 });
    expect(actionPose('attack', 0.195).release).toBeCloseTo(1);
    expect(actionPose('attack', 0.46)).toMatchObject({ windup: 0, release: 0 });
  });

  it('eases a single celebration pose in and returns the rig to neutral', () => {
    expect(actionPose('celebrate', -0.1).cheer).toBe(0);
    expect(actionPose('celebrate', 0.12).cheer).toBeGreaterThan(0);
    expect(actionPose('celebrate', 0.28)).toMatchObject({ cheer: 1, windup: 0, release: 0 });
    expect(actionPose('celebrate', 0.5).cheer).toBeLessThan(1);
    expect(actionPose('celebrate', 0.78).cheer).toBe(0);
  });
});

describe('guardian ward', () => {
  it('applies once, to living allies, and leaves persistent starting state untouched', () => {
    const initial = firstBattle();
    const session = new BattleSession(initial);
    session.setPaused(true);
    expect(session.useGuardianWard()).toBe(false);
    session.setPaused(false);
    expect(session.useGuardianWard()).toBe(true);
    expect(session.useGuardianWard()).toBe(false);
    expect(session.getState().units.filter((unit) => unit.guardianWard)).toHaveLength(3);
    expect(initial.units.every((unit) => unit.guardianWard === undefined)).toBe(true);
  });

  it('absorbs damage before HP and expires in simulation time', () => {
    const initial = firstBattle();
    const ally = initial.units.find((unit) => unit.team === 'ally')!;
    const enemy = initial.units.find((unit) => unit.team === 'enemy')!;
    const state = {
      ...initial,
      units: [
        { ...ally, attack: 1, armor: 0, x: 2, y: 3 },
        { ...enemy, maxHp: 500, hp: 500, attack: 5, x: 2, y: 2.5 },
      ],
    };
    const session = new BattleSession(state);
    expect(session.useGuardianWard()).toBe(true);
    session.advance(34);
    const afterHit = session.getState().units.find((unit) => unit.id === ally.id)!;
    expect(afterHit.hp).toBe(ally.hp);
    expect(afterHit.guardianWard).toBe(Math.round(ally.maxHp * 0.18) - 5);
    for (let index = 0; index < 17; index += 1) session.advance(250);
    expect(
      session.getState().units.find((unit) => unit.id === ally.id)?.guardianWard,
    ).toBeUndefined();
    expect(session.useGuardianWard()).toBe(false);
  });
});
