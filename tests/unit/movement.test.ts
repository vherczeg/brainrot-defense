import { describe, expect, it } from 'vitest';
import { moveCharacter, swapCharacters } from '../../src/game/commands/profileCommands';
import { NOW, profileWith, unit } from './testFixtures';

describe('movement rules', () => {
  it('moves a unit into an empty allied cell and preserves its identity, rank and XP', () => {
    const profile = profileWith([unit('unit-1', 'laser-crocodile', 3, 0, 3)]);
    const result = moveCharacter(profile, 'unit-1', 5, 4, NOW + 1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.characters[0]).toMatchObject({
      id: 'unit-1',
      typeId: 'laser-crocodile',
      mergeRank: 3,
      totalXp: 0,
      col: 5,
      row: 4,
    });
    expect(result.value.lastSavedAt).toBe(NOW + 1);
  });

  it('treats a move to the same cell as an unchanged state', () => {
    const profile = profileWith([unit('unit-1', 'laser-crocodile', 1, 2, 4)]);
    const result = moveCharacter(profile, 'unit-1', 2, 4, NOW + 1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toBe(profile);
  });

  it('rejects enemy cells, out-of-bounds cells, fractional cells, and NaN', () => {
    const profile = profileWith([unit('unit-1', 'laser-crocodile', 1, 0, 3)]);
    const before = structuredClone(profile);
    const targets = [
      [0, 2],
      [5, 2],
      [6, 4],
      [-1, 3],
      [0.5, 3],
      [Number.NaN, 3],
    ] as const;
    for (const [col, row] of targets) {
      expect(moveCharacter(profile, 'unit-1', col, row).ok).toBe(false);
    }
    expect(profile).toEqual(before);
  });

  it('rejects occupied cells and missing units without changing state', () => {
    const profile = profileWith([
      unit('unit-1', 'laser-crocodile', 1, 0, 3),
      unit('unit-2', 'laser-crocodile', 1, 1, 3),
    ]);
    const before = structuredClone(profile);
    expect(moveCharacter(profile, 'unit-1', 1, 3)).toEqual({
      ok: false,
      error: 'cell-occupied',
    });
    expect(moveCharacter(profile, 'unit-999', 2, 3)).toMatchObject({
      ok: false,
      error: 'not-found',
    });
    expect(profile).toEqual(before);
  });

  it('is idempotent when the same move is repeated', () => {
    const profile = profileWith([unit('unit-1', 'laser-crocodile', 1, 0, 3)]);
    const first = moveCharacter(profile, 'unit-1', 1, 3, NOW + 1);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = moveCharacter(first.value, 'unit-1', 1, 3, NOW + 2);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.value).toBe(first.value);
  });
});

describe('position swaps', () => {
  const source = unit('unit-1', 'laser-crocodile', 5, 0, 3, 3200);
  const target = unit('unit-2', 'lightning-scorpion', 2, 2, 5, 900);

  it('swaps between a regular cell and a purchased expansion cell', () => {
    const profile = profileWith([source, target], { expansionCells: 1 });
    const result = swapCharacters(profile, source.id, target.id, NOW + 1);
    expect(result).toEqual({
      ok: true,
      value: {
        ...profile,
        lastSavedAt: NOW + 1,
        characters: [
          { ...source, col: 2, row: 5 },
          { ...target, col: 0, row: 3 },
        ],
      },
    });
    expect(profile.characters).toEqual([source, target]);
  });

  it.each([
    [2, 5],
    [0, 0],
    [6, 4],
  ])('rejects a swap with an invalid cell %i,%i', (col, row) => {
    const profile = profileWith([source, { ...target, col, row }]);
    const before = structuredClone(profile);
    expect(swapCharacters(profile, source.id, target.id)).toEqual({
      ok: false,
      error: 'not-allied-cell',
    });
    expect(profile).toEqual(before);
  });

  it('rejects a missing unit and treats a self-drop as unchanged', () => {
    const profile = profileWith([source]);
    expect(swapCharacters(profile, source.id, target.id)).toEqual({
      ok: false,
      error: 'not-found',
    });
    const result = swapCharacters(profile, source.id, source.id);
    expect(result.ok && result.value).toBe(profile);
  });
});
