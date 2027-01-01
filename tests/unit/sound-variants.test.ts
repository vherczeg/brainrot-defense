import { describe, expect, it } from 'vitest';
import { makeSoundVariants, SoundVariantDeck } from '../../src/audio/soundVariants';

describe('synthesized sound variants', () => {
  it('creates eight distinct versions with different articulation and timbre', () => {
    const versions = makeSoundVariants([
      { frequency: 620, duration: 0.05, type: 'triangle', volume: 0.05, slideTo: 180 },
    ]);

    expect(versions).toHaveLength(8);
    expect(new Set(versions.map((version) => JSON.stringify(version))).size).toBe(8);
    expect(
      new Set(versions.flatMap((version) => version.map((tone) => tone.type))).size,
    ).toBeGreaterThan(1);
    expect(versions.some((version) => version.length === 2)).toBe(true);
    expect(versions.flat().every((tone) => tone.duration > 0.009 && tone.volume > 0.0001)).toBe(
      true,
    );
  });

  it('plays every version once per cycle without an immediate repeat at a cycle boundary', () => {
    for (const random of [() => 0, () => 0.99999, () => 0.42]) {
      const deck = new SoundVariantDeck(8);
      let previous: number | undefined;
      for (let cycle = 0; cycle < 20; cycle++) {
        const drawn = Array.from({ length: 8 }, () => deck.next(random));
        expect(drawn[0]).not.toBe(previous);
        expect([...drawn].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
        previous = drawn.at(-1);
      }
    }
  });
});
