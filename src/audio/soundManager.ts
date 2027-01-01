import { DEFAULT_SOUND_VOLUME } from '../game/domain/state';
import { makeSoundVariants, SoundVariantDeck, type Tone } from './soundVariants';

export type SoundName =
  | 'click'
  | 'buy'
  | 'merge'
  | 'lucky-star'
  | 'error'
  | 'laser'
  | 'lightning'
  | 'boss'
  | 'hit'
  | 'bomb-blast'
  | 'victory'
  | 'boss-victory'
  | 'campaign-victory'
  | 'defeat'
  | 'reward';

const TONES: Readonly<Record<SoundName, readonly Tone[]>> = {
  click: [{ frequency: 620, duration: 0.05, type: 'triangle', volume: 0.05 }],
  buy: [
    { frequency: 524, duration: 0.08, type: 'triangle', volume: 0.07 },
    { frequency: 784, duration: 0.1, type: 'triangle', volume: 0.06, delay: 0.06 },
  ],
  merge: [
    { frequency: 440, duration: 0.09, type: 'sine', volume: 0.08, slideTo: 880 },
    { frequency: 990, duration: 0.14, type: 'triangle', volume: 0.05, delay: 0.06 },
  ],
  'lucky-star': [
    { frequency: 741, duration: 0.18, type: 'sine', volume: 0.052 },
    { frequency: 1110, duration: 0.25, type: 'sine', volume: 0.044, delay: 0.06 },
    { frequency: 1673, duration: 0.35, type: 'triangle', volume: 0.03, delay: 0.13 },
    { frequency: 2310, duration: 0.21, type: 'sine', volume: 0.023, delay: 0.18 },
  ],
  error: [{ frequency: 220, duration: 0.12, type: 'sawtooth', volume: 0.05, slideTo: 160 }],
  laser: [
    { frequency: 620, duration: 0.07, type: 'sine', volume: 0.055, slideTo: 1480 },
    { frequency: 1480, duration: 0.13, type: 'triangle', volume: 0.045, delay: 0.04, slideTo: 260 },
  ],
  lightning: [
    { frequency: 900, duration: 0.05, type: 'sawtooth', volume: 0.025, slideTo: 300 },
    { frequency: 500, duration: 0.06, type: 'square', volume: 0.02, delay: 0.03 },
  ],
  hit: [{ frequency: 180, duration: 0.04, type: 'square', volume: 0.018 }],
  'bomb-blast': [
    { frequency: 152, duration: 0.18, type: 'sine', volume: 0.10, slideTo: 48 },
    { frequency: 620, duration: 0.065, type: 'triangle', volume: 0.045, slideTo: 140 },
  ],
  boss: [
    { frequency: 83, duration: 0.46, type: 'sine', volume: 0.12, slideTo: 40 },
    { frequency: 155, duration: 0.65, type: 'triangle', volume: 0.06, delay: 0.08, slideTo: 66 },
    { frequency: 1100, duration: 0.38, type: 'sine', volume: 0.035, delay: 0.19, slideTo: 470 },
  ],
  victory: [
    { frequency: 240, duration: 0.09, type: 'sine', volume: 0.09, slideTo: 120 },
    { frequency: 1430, duration: 0.22, type: 'sine', volume: 0.06, delay: 0.05 },
    { frequency: 2180, duration: 0.12, type: 'sine', volume: 0.035, delay: 0.06 },
    { frequency: 1535, duration: 0.27, type: 'sine', volume: 0.04, delay: 0.16 },
  ],
  'boss-victory': [
    { frequency: 160, duration: 0.3, type: 'sine', volume: 0.16, slideTo: 54 },
    { frequency: 670, duration: 0.36, type: 'triangle', volume: 0.055, delay: 0.06 },
    { frequency: 1390, duration: 0.52, type: 'sine', volume: 0.08, delay: 0.09 },
    { frequency: 2210, duration: 0.27, type: 'sine', volume: 0.045, delay: 0.13 },
    { frequency: 1840, duration: 0.43, type: 'sine', volume: 0.04, delay: 0.24 },
    { frequency: 2440, duration: 0.36, type: 'sine', volume: 0.035, delay: 0.4 },
  ],
  'campaign-victory': [
    { frequency: 145, duration: 0.58, type: 'sine', volume: 0.17, slideTo: 48 },
    { frequency: 350, duration: 0.62, type: 'triangle', volume: 0.055, delay: 0.06 },
    { frequency: 730, duration: 0.95, type: 'sine', volume: 0.055, delay: 0.1 },
    { frequency: 1580, duration: 0.78, type: 'sine', volume: 0.09, delay: 0.13 },
    { frequency: 2540, duration: 0.65, type: 'sine', volume: 0.04, delay: 0.22 },
    { frequency: 1870, duration: 0.71, type: 'sine', volume: 0.05, delay: 0.45 },
    { frequency: 2990, duration: 0.5, type: 'sine', volume: 0.035, delay: 0.66 },
  ],
  defeat: [
    { frequency: 330, duration: 0.2, type: 'sine', volume: 0.06, slideTo: 220 },
    { frequency: 220, duration: 0.3, type: 'sine', volume: 0.05, delay: 0.16, slideTo: 150 },
  ],
  reward: [
    { frequency: 880, duration: 0.07, type: 'triangle', volume: 0.05 },
    { frequency: 1174, duration: 0.12, type: 'triangle', volume: 0.05, delay: 0.07 },
  ],
};

const soundBanks = new Map(
  (Object.keys(TONES) as SoundName[]).map((name) => [name, makeSoundVariants(TONES[name])]),
);

export class SoundManager {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = true;
  private volume = DEFAULT_SOUND_VOLUME / 100;
  private lastPlayed = new Map<SoundName, number>();
  private variantDecks = new Map<SoundName, SoundVariantDeck>();
  private victoryGain: GainNode | null = null;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.syncGain();
  }

  setVolume(volume: number): void {
    this.volume = volume / 100;
    this.syncGain();
  }

  private syncGain(): void {
    if (!this.context || !this.masterGain) return;
    const time = this.context.currentTime;
    this.masterGain.gain.cancelScheduledValues(time);
    this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume : 0, time, 0.012);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return null;
    if (!this.context) {
      try {
        this.context = new AudioContextClass();
        this.masterGain = this.context.createGain();
        this.masterGain.gain.value = this.enabled ? this.volume : 0;
        this.masterGain.connect(this.context.destination);
      } catch {
        return null;
      }
    }
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => undefined);
    }
    return this.context;
  }

  stopVictory(): void {
    if (!this.victoryGain || !this.context) return;
    this.victoryGain.gain.setTargetAtTime(0, this.context.currentTime, 0.012);
    this.victoryGain = null;
  }

  play(name: SoundName): void {
    if (!this.enabled) return;
    const victory = name === 'victory' || name === 'boss-victory' || name === 'campaign-victory';
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this.lastPlayed.get(name) ?? -Infinity;
    if (!victory && name !== 'defeat' && now - last < 55) return;
    this.lastPlayed.set(name, now);
    const context = this.ensureContext();
    if (!context || !this.masterGain) return;
    const bank = soundBanks.get(name)!;
    let deck = this.variantDecks.get(name);
    if (!deck) {
      deck = new SoundVariantDeck(bank.length);
      this.variantDecks.set(name, deck);
    }
    const tones = bank[deck.next()]!;
    let victoryGain: GainNode | null = null;
    if (victory) {
      this.stopVictory();
      victoryGain = context.createGain();
      victoryGain.connect(this.masterGain);
      this.victoryGain = victoryGain;
    }
    let pendingTones = tones.length;
    // Let the audio graph connect before scheduling a short cue, including on the first click.
    const baseTime = context.currentTime + 0.03;
    for (const tone of tones) {
      const start = baseTime + (tone.delay ?? 0);
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = tone.type;
      oscillator.frequency.setValueAtTime(tone.frequency, start);
      if (tone.slideTo !== undefined) {
        oscillator.frequency.exponentialRampToValueAtTime(
          Math.max(30, tone.slideTo),
          start + tone.duration,
        );
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(tone.volume, start + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.duration);
      oscillator.connect(gain);
      gain.connect(victoryGain ?? this.masterGain);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
        pendingTones -= 1;
        if (pendingTones === 0 && victoryGain) {
          victoryGain.disconnect();
          if (victoryGain === this.victoryGain) this.victoryGain = null;
        }
      };
      oscillator.start(start);
      oscillator.stop(start + tone.duration + 0.02);
    }
  }
}
