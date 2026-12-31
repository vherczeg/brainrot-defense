import { describe, expect, it } from 'vitest';
import { multiverseWaveForProfile } from '../../src/game/domain/multiverse';
import { MULTIVERSE_WORLDS, worldForWave } from '../../src/game/domain/multiverseWorlds';
import { recordMultiverseBattle } from '../../src/game/domain/multiverseRecords';
import { updateSettings } from '../../src/game/commands/profileCommands';
import {
  parseProfileFromImport,
  serializeEnvelope,
} from '../../src/persistence/import-export/saveCodec';
import { BattleRecorder } from '../../src/game/simulation/battleReport';
import {
  getWaveForProfile,
  waveReplayRewardCoins,
  waveRewardCoins,
} from '../../src/game/domain/waves';
import { createBattleState, stepBattle } from '../../src/game/simulation/battle';
import { FIXED_TICK_SECONDS } from '../../src/game/simulation/types';
import { profileWith, unit } from './testFixtures';

const profile = 'jungle-audit';
const army = [unit('unit-1', 'lightning-scorpion', 7, 2, 4, 60000)];

describe('Multiverse world rules and records', () => {
  it('covers exactly 101–999, with a unique arena palette and trophy for each world', () => {
    expect(MULTIVERSE_WORLDS).toHaveLength(9);
    expect(new Set(MULTIVERSE_WORLDS.map(({ arena }) => arena.join(':'))).size).toBe(9);
    expect(new Set(MULTIVERSE_WORLDS.map(({ trophyHu }) => trophyHu)).size).toBe(9);
    expect(worldForWave(100)).toBeUndefined();
    expect(worldForWave(1000)).toBeUndefined();
    for (let wave = 101; wave <= 999; wave++) {
      expect(
        MULTIVERSE_WORLDS.filter(({ start, end }) => wave >= start && wave <= end),
      ).toHaveLength(1);
      expect(multiverseWaveForProfile(profile, wave).multiverse?.rules.length).toBeGreaterThan(0);
    }
  });

  it('warns two seconds before the same lava tiles deal damage and leaves neighboring tiles safe', () => {
    const wave = multiverseWaveForProfile(profile, 301);
    const state = createBattleState(army, wave, 321);
    const frozen = state.units.map((entry) => ({ ...entry, frozenSec: 20 }));
    const events = stepBattle({ ...state, units: frozen, ticks: 180 }).events;
    const warning = events.find((event) => event.type === 'world-hazard')!;
    expect(events.filter((event) => event.type === 'world-hazard')).toHaveLength(3);
    const place = (col: number, row: number) =>
      frozen.map((entry) =>
        entry.team === 'ally' ? { ...entry, x: col + 0.5, y: row + 0.5 } : entry,
      );
    const marked = place(warning.col, warning.row);
    expect(stepBattle({ ...state, units: marked, ticks: 239 }).events).toEqual([]);
    const landed = stepBattle({ ...state, units: marked, ticks: 240 }).events;
    expect(landed).toMatchObject([
      { type: 'damage', source: 'hazard', amount: Math.round(marked[0]!.maxHp * 0.08) },
    ]);
    expect(
      stepBattle({ ...state, units: place((warning.col + 1) % 6, warning.row), ticks: 240 }).events,
    ).toEqual([]);
  });

  it('applies each tactic after upgrades in Multiverse combat and leaves campaign combat intact', () => {
    const wave = multiverseWaveForProfile(profile, 201);
    const upgrades = { 'army-attack': 3, 'army-hp': 4 };
    const [base] = createBattleState(army, wave, 1, 'normal', upgrades).units;
    const [attack] = createBattleState(army, wave, 1, 'normal', upgrades, 'offensive').units;
    const [defense] = createBattleState(army, wave, 1, 'normal', upgrades, 'defensive').units;
    const [blitz] = createBattleState(army, wave, 1, 'normal', upgrades, 'blitz').units;
    expect(attack?.attack).toBe(Math.round(base!.attack * 1.15));
    expect(attack?.maxHp).toBe(Math.round(base!.maxHp * 0.9));
    expect(defense?.maxHp).toBe(Math.round(base!.maxHp * 1.15));
    expect(defense?.attack).toBe(Math.round(base!.attack * 0.9));
    expect(blitz?.attackIntervalSec).toBeCloseTo(base!.attackIntervalSec / 1.2);
    const original = getWaveForProfile(profile, 100)!;
    expect(createBattleState(army, original, 1, 'normal', upgrades, 'offensive')).toEqual(
      createBattleState(army, original, 1, 'normal', upgrades),
    );
  });

  it('preserves old saves and stores difficulty trophies once per world, including after reload', () => {
    const original = profileWith(army, {
      currentWave: 201,
      unlockedWave: 201,
      completedWaves: Array.from({ length: 200 }, (_, index) => index + 1),
    });
    const parsedOriginal = parseProfileFromImport(serializeEnvelope(original));
    expect(parsedOriginal.ok && parsedOriginal.value.multiverseRecords).toBeUndefined();
    const wave = getWaveForProfile(original.profileId, 200)!;
    const first = recordMultiverseBattle(
      updateSettings(original, { commanderTactic: 'defensive' }),
      wave,
      'hard',
      600_000,
      true,
    );
    const repeat = recordMultiverseBattle(first, wave, 'hard', 520_000, true);
    expect(repeat.multiverseRecords).toEqual(first.multiverseRecords);
    const loaded = parseProfileFromImport(serializeEnvelope(repeat));
    if (!loaded.ok) throw new Error(loaded.error);
    expect(loaded.value.settings.commanderTactic).toBe('defensive');
    expect(loaded.value.multiverseRecords).toMatchObject({
      bestDamage: 600_000,
      bestWave: { hard: 200 },
      finales: { hard: [200] },
    });
    expect(loaded.value.characters).toEqual(original.characters);
    expect(loaded.value.coins).toBe(original.coins);
  });

  it('records actual HP loss and gain, excludes overkill, and distinguishes a surviving timeout', () => {
    const state = createBattleState(army, multiverseWaveForProfile(profile, 201));
    const defender = state.units[0]!;
    const boss = state.units.find((unit) => unit.isBoss)!;
    const data = { amount: 300, effectiveAmount: 50, hp: 100, maxHp: 120, at: { x: 1, y: 1 } };
    const recorder = new BattleRecorder();
    recorder.record({ ...state, elapsedSec: 6 }, [
      { type: 'damage', unitId: defender.id, attackerId: boss.id, ...data },
      { type: 'damage', unitId: boss.id, attackerId: defender.id, ...data },
      { type: 'heal', unitId: boss.id, targetId: boss.id, ...data },
      { type: 'death', unitId: defender.id, team: 'ally', at: data.at },
    ]);
    const result = recorder.summarize({ ...state, status: 'defeat', elapsedSec: 180 });
    expect(result).toMatchObject({
      damageDealt: 50,
      enemyHealing: 50,
      timedOut: true,
      topBoss: { amount: 50, typeId: boss.typeId },
      firstLoss: { typeId: 'lightning-scorpion', seconds: 6 },
    });
  });
});

describe('Tactical finales', () => {
  const ticks = (seconds: number) => Math.round(seconds / FIXED_TICK_SECONDS);
  const ranged = [unit('unit-1', 'laser-crocodile', 8, 1, 4, 60000)];

  it('reserves distinct enemy cells, keeps the tutorials separate and leaves the 101st wave unchanged', () => {
    for (const waveId of [180, 200, 280, 300, 380, 400, 500, 600, 800, 999]) {
      const wave = multiverseWaveForProfile(profile, waveId);
      expect(wave.multiverse?.challenge).toBeDefined();
      expect(new Set(wave.enemies.map(({ col, row }) => `${col}:${row}`)).size).toBe(wave.enemies.length);
      expect(wave.enemies.every(({ col, row }) => col >= 0 && col < 6 && row >= 0 && row < 3)).toBe(true);
      expect(wave).toEqual(multiverseWaveForProfile(profile, waveId));
    }
    expect(multiverseWaveForProfile(profile, 101).multiverse?.challenge).toBeUndefined();
  });

  it('keeps the first Regeneration lesson on one boss and counts an interrupted pulse', () => {
    const wave = multiverseWaveForProfile(profile, 200);
    const initial = createBattleState(ranged, wave);
    expect(initial.units.filter((entry) => entry.worldRules?.includes('growth'))).toHaveLength(1);
    const units = initial.units.map((entry) => ({
      ...entry, frozenSec: 1, hp: entry.hp - 100, regenerationInterrupted: true,
    }));
    const result = stepBattle({ ...initial, units, ticks: ticks(4) });
    expect(result.events).toContainEqual(expect.objectContaining({ type: 'world-response', kind: 'regeneration-stopped' }));
    expect(result.events.some(({ type }) => type === 'heal')).toBe(false);
    const recorder = new BattleRecorder();
    recorder.record(result.state, result.events);
    expect(recorder.summarize(result.state).challenge?.regenerationStopped).toBe(1);
  });

  it('gives both ice leaders extra armor that the laser bypasses', () => {
    const wave = multiverseWaveForProfile(profile, 300);
    const state = createBattleState(ranged, wave);
    const leaders = state.units.filter(({ worldRules }) => worldRules?.includes('ice'));
    expect(leaders.map(({ iceArmorBonus }) => iceArmorBonus)).toEqual([0.18, 0.18]);
    for (const leader of leaders) {
      const damage = (attackKind: 'laser' | 'melee', iceArmorBonus: number) => {
        const [attacker] = state.units;
        const units = [
          { ...attacker!, x: leader.x, y: leader.y + 1, attackKind },
          { ...leader, frozenSec: 1, iceArmorBonus },
        ];
        const impact = stepBattle({ ...state, units }).events.find(
          (event) => event.type === 'damage' && event.unitId === leader.id,
        );
        if (impact?.type !== 'damage') throw new Error('Expected the attack to hit the ice leader');
        return impact.amount;
      };
      expect(damage('melee', 0.18)).toBeLessThan(damage('melee', 0));
      expect(damage('laser', 0.18)).toBe(damage('laser', 0));
    }
  });

  it('uses the announced lava tiles for both warnings and their matching hits', () => {
    const wave = multiverseWaveForProfile(profile, 400);
    const initial = createBattleState(ranged, wave, 888);
    for (const hazard of wave.multiverse!.challenge!.hazards!) {
      const cell = hazard.cells[0]!;
      const units = initial.units.map((entry) => ({
        ...entry, frozenSec: 1,
        ...(entry.team === 'ally' ? { x: cell.col + 0.5, y: cell.row + 0.5 } : {}),
      }));
      const warning = stepBattle({ ...initial, units, ticks: ticks(hazard.warnAtSec) });
      expect(warning.events).toEqual(hazard.cells.map((tile) => ({ type: 'world-hazard', ...tile, lightning: false })));
      const strike = stepBattle({ ...initial, units, ticks: ticks(hazard.warnAtSec + 2) });
      expect(strike.events).toMatchObject([{ type: 'damage', source: 'hazard', unitId: 'unit-1' }]);
    }
  });

  it('holds the shield leaders until six seconds and gives lightning a real shield window', () => {
    const wave = multiverseWaveForProfile(profile, 500);
    const state = createBattleState([unit('unit-1', 'lightning-scorpion', 8, 1, 3)], wave);
    const leaders = state.units.filter((entry) => entry.worldRules?.includes('machines'));
    expect(leaders.map(({ x }) => x)).toEqual([1.5, 4.5]);
    const units = state.units.map((entry) => entry.id === leaders[0]?.id
      ? entry
      : { ...entry, frozenSec: 10 });
    const still = stepBattle({ ...state, units, ticks: ticks(6) - 1 }).state.units.find(({ id }) => id === leaders[0]?.id);
    const released = stepBattle({ ...state, units, ticks: ticks(6) }).state.units.find(({ id }) => id === leaders[0]?.id);
    expect(still?.y).toBe(leaders[0]?.y);
    expect(released!.y).toBeGreaterThan(still!.y);

    const close = state.units.map((entry) => entry === leaders[0] || entry.team === 'ally' ? entry : { ...entry, alive: false });
    const strike = stepBattle({ ...state, units: close });
    expect(strike.events).toContainEqual(expect.objectContaining({ type: 'world-response', kind: 'shield-opened' }));
    expect(strike.state.units.find(({ id }) => id === leaders[0]?.id)?.shieldDownSec).toBeGreaterThan(2.9);
  });

  it('lets the announced shade jump, handles a full rear rank, and lets frost stop either action', () => {
    const troops = [unit('unit-1', 'frost-owl', 8, 4, 5), unit('unit-2', 'armored-rhino', 8, 5, 5)];
    const wave = multiverseWaveForProfile(profile, 600);
    const state = createBattleState(troops, wave);
    const frozenAllies = state.units.map((entry) => ({ ...entry, frozenSec: entry.team === 'ally' ? 1 : 0 }));
    const ambush = { ...state, units: frozenAllies, ticks: ticks(8) };
    expect(stepBattle(ambush).events).toContainEqual(expect.objectContaining({ type: 'world-response', kind: 'ambush-strike' }));
    const withOpening = frozenAllies.map((entry) => entry.id === 'unit-2' ? { ...entry, x: 2.5 } : entry);
    expect(stepBattle({ ...ambush, units: withOpening }).events)
      .toContainEqual(expect.objectContaining({ type: 'world-blink', to: { x: 5.5, y: 5.5 } }));
    const cooled = frozenAllies.map((entry) => entry.typeId === 'shadow-prince' ? { ...entry, frozenSec: 1 } : entry);
    const countered = stepBattle({ ...ambush, units: cooled }).events;
    expect(countered).toContainEqual(expect.objectContaining({ type: 'world-response', kind: 'ambush-stopped' }));
    expect(countered.some((event) => event.type === 'world-blink')).toBe(false);
  });

  it('keeps two shield pairs at 800 and nine reciprocal pairs at 999 with timed activation', () => {
    const crystal = createBattleState(ranged, multiverseWaveForProfile(profile, 800));
    expect(crystal.units.filter((entry) => entry.linkedBossId)).toHaveLength(4);
    const finale = createBattleState(ranged, multiverseWaveForProfile(profile, 999));
    const bosses = finale.units.filter((entry) => entry.isBoss);
    expect(bosses).toHaveLength(18);
    for (const boss of bosses) {
      const partner = bosses.find(({ id }) => id === boss.linkedBossId);
      expect(partner?.linkedBossId).toBe(boss.id);
      expect(Math.abs(partner!.x - boss.x)).toBe(1);
    }
    expect(bosses.filter(({ linksActive }) => linksActive !== false)).toHaveLength(6);
    const at = (seconds: number) => stepBattle({ ...finale, ticks: ticks(seconds) }).state.units
      .filter(({ isBoss, linksActive }) => isBoss && linksActive !== false);
    expect(at(8)).toHaveLength(12);
    expect(at(14)).toHaveLength(18);
  });
});

describe('Az Elveszett Dzsungel', () => {
  it('schedules readable, repeatable events with gaps of 12 to 18 waves', () => {
    const waves = Array.from({ length: 100 }, (_, index) =>
      multiverseWaveForProfile(profile, 101 + index),
    );
    const special = waves.filter((wave) => wave.multiverse?.event);
    expect(special).toHaveLength(6);
    expect(new Set(special.map((wave) => wave.multiverse?.event)).size).toBe(4);
    for (const [index, wave] of special.entries()) {
      expect(wave).toEqual(multiverseWaveForProfile(profile, wave.id));
      const previous = special[index - 1];
      if (previous) {
        expect(wave.id - previous.id).toBeGreaterThanOrEqual(12);
        expect(wave.id - previous.id).toBeLessThanOrEqual(18);
      }
    }
    const healers = special.find((wave) => wave.multiverse?.event === 'healers')!;
    expect(healers.enemies.some(({ typeId }) => typeId === 'healer-mushroom')).toBe(true);
    const gold = special.find((wave) => wave.multiverse?.event === 'gold')!;
    expect(waveRewardCoins(gold)).toBe(Math.floor(gold.rewardCoins * 1.5));
    expect(waveReplayRewardCoins(gold)).toBe(Math.floor(gold.rewardCoins * 0.35));
    const finale = waves.at(-1)!;
    expect(finale.multiverse?.finale).toBe(true);
    expect(finale.enemies.some(({ typeId }) => typeId === 'venom-king-crocodile')).toBe(true);
    expect(finale.nameHu).toBe('A Méregszív ostroma');
  });

  it('regenerates wounded bosses, except when lightning interrupted the next pulse', () => {
    const state = createBattleState(army, multiverseWaveForProfile(profile, 101));
    const wounded = state.units.map((entry) => ({
      ...entry,
      frozenSec: 1,
      hp: entry.isBoss ? entry.hp - 5000 : entry.hp,
    }));
    const pulse = { ...state, ticks: 120, units: wounded };
    const healed = stepBattle(pulse).events.filter((event) => event.type === 'heal');
    expect(healed).toHaveLength(2);
    expect(healed[0]?.amount).toBe(Math.round(healed[0]!.maxHp / 100));
    const interrupted = wounded.map((entry) => ({ ...entry, regenerationInterrupted: true }));
    expect(stepBattle({ ...pulse, units: interrupted }).events).toEqual([]);
  });

  it('enforces the exception for the announced 100-second sprint through the simulation', () => {
    const wave = Array.from({ length: 100 }, (_, index) =>
      multiverseWaveForProfile(profile, 101 + index),
    ).find((entry) => entry.multiverse?.event === 'sprint')!;
    const state = createBattleState(army, wave);
    const units = state.units.map((entry) => ({ ...entry, frozenSec: 1 }));
    expect(stepBattle({ ...state, units, elapsedSec: 99 }).state.status).toBe('running');
    expect(stepBattle({ ...state, units, elapsedSec: 100 - FIXED_TICK_SECONDS }).state.status).toBe(
      'defeat',
    );
  });
});
