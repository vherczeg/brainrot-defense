export interface Tone {
  readonly frequency: number;
  readonly duration: number;
  readonly type: OscillatorType;
  readonly volume: number;
  readonly delay?: number;
  readonly slideTo?: number;
}

interface Articulation {
  readonly pitch: number;
  readonly length: number;
  readonly spacing: number;
  readonly level: number;
  readonly timbre?: 'soft' | 'bright';
  readonly transient?: 'tap' | 'spark';
}

const ARTICULATIONS: readonly Articulation[] = [
  { pitch: 1, length: 1, spacing: 1, level: 1 },
  { pitch: 0.79, length: 1.15, spacing: 1.12, level: 0.94, timbre: 'soft' },
  { pitch: 1.23, length: 0.72, spacing: 0.75, level: 0.85, timbre: 'bright' },
  { pitch: 0.91, length: 0.82, spacing: 1.2, level: 0.92, transient: 'tap' },
  { pitch: 1.09, length: 1.07, spacing: 0.88, level: 0.87, transient: 'spark' },
  { pitch: 0.86, length: 0.67, spacing: 0.68, level: 0.96, timbre: 'soft', transient: 'tap' },
  { pitch: 1.16, length: 1.24, spacing: 1.26, level: 0.88, timbre: 'soft' },
  { pitch: 1.04, length: 0.91, spacing: 1.08, level: 0.85, timbre: 'bright', transient: 'spark' },
];

const SOFTER: Record<OscillatorType, OscillatorType> = {
  sine: 'sine',
  triangle: 'sine',
  square: 'triangle',
  sawtooth: 'triangle',
  custom: 'custom',
};
const BRIGHTER: Record<OscillatorType, OscillatorType> = {
  sine: 'triangle',
  triangle: 'triangle',
  square: 'square',
  sawtooth: 'sawtooth',
  custom: 'custom',
};

/** Original synthesized effects. No samples or recordings are needed at runtime. */
export function makeSoundVariants(tones: readonly Tone[]): readonly (readonly Tone[])[] {
  return ARTICULATIONS.map(({ pitch, length, spacing, level, timbre, transient }) => {
    const variants = tones.map((tone, index): Tone => {
      const timbreMap = timbre === 'soft' ? SOFTER : BRIGHTER;
      return {
        frequency: tone.frequency * pitch,
        ...(tone.slideTo === undefined ? {} : { slideTo: tone.slideTo * pitch }),
        duration: tone.duration * length,
        delay: (tone.delay ?? 0) * spacing,
        type: timbre && index % 2 === 0 ? timbreMap[tone.type] : tone.type,
        volume: tone.volume * level,
      };
    });
    const first = variants[0];
    if (transient && first) {
      const spark = transient === 'spark';
      variants.push({
        frequency: first.frequency * (spark ? 2.45 : 0.68),
        slideTo: first.frequency * (spark ? 1.6 : 0.47),
        duration: spark ? 0.034 : 0.026,
        type: spark ? 'sine' : 'triangle',
        volume: first.volume * 0.3,
      });
    }
    return variants;
  });
}

/** Cycle through every version before repeating, including at a shuffle boundary. */
export class SoundVariantDeck {
  private readonly remaining: number[] = [];
  private previous: number | undefined;

  constructor(private readonly size: number) {}

  next(random: () => number = Math.random): number {
    if (this.remaining.length === 0) {
      for (let index = 0; index < this.size; index++) this.remaining.push(index);
      // Keep the previous draw out of the eligible range for the first draw.
      if (this.previous !== undefined) {
        this.remaining.splice(this.previous, 1);
        const index = Math.floor(random() * this.remaining.length);
        const [selected] = this.remaining.splice(index, 1);
        this.remaining.push(this.previous);
        this.previous = selected!;
        return this.previous;
      }
    }
    const [selected] = this.remaining.splice(Math.floor(random() * this.remaining.length), 1);
    this.previous = selected!;
    return this.previous;
  }
}
