import { raiseGuardianWard, stepBattle } from './battle';
import { BattleRecorder } from './battleReport';
import { FIXED_TICK_SECONDS, type BattleEvent, type BattleState } from './types';
import type { BattleSpeed } from '../domain/types';

const MAX_FRAME_DELTA_MS = 250;

export interface BattleRenderFrame {
  readonly current: BattleState;
  readonly previous: BattleState;
  readonly fraction: number;
}

export class BattleSession {
  private state: BattleState;
  private previous: BattleState;
  private accumulator = 0;
  private speed: BattleSpeed;
  private paused = false;
  private pendingEvents: BattleEvent[] = [];
  private readonly recorder: BattleRecorder | undefined;

  constructor(initialState: BattleState, speed: BattleSpeed = 1) {
    this.state = initialState;
    this.recorder = initialState.multiverse ? new BattleRecorder() : undefined;
    this.previous = initialState;
    this.speed = speed;
  }

  getState(): BattleState {
    return this.state;
  }

  getReport() {
    return this.recorder?.summarize(this.state);
  }

  getRenderFrame(): BattleRenderFrame {
    return {
      current: this.state,
      previous: this.previous,
      fraction: this.isFinished() ? 1 : Math.min(1, this.accumulator / FIXED_TICK_SECONDS),
    };
  }

  getSpeed(): BattleSpeed {
    return this.speed;
  }

  isPaused(): boolean {
    return this.paused;
  }

  isFinished(): boolean {
    return this.state.status !== 'running';
  }

  setSpeed(speed: BattleSpeed): void {
    this.speed = speed;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  useGuardianWard(): boolean {
    if (this.paused) return false;
    const next = raiseGuardianWard(this.state);
    if (next === this.state) return false;
    this.state = next;
    return true;
  }

  drainEvents(): readonly BattleEvent[] {
    const events = this.pendingEvents;
    this.pendingEvents = [];
    return events;
  }

  advance(deltaMs: number): void {
    if (this.paused || this.isFinished()) return;
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;

    const boundedDelta = Math.min(MAX_FRAME_DELTA_MS, deltaMs);
    this.accumulator += (boundedDelta / 1000) * this.speed;

    // The bounded delta allows at most 23 ticks at 3×, including any previous remainder.
    while (this.accumulator + 1e-12 >= FIXED_TICK_SECONDS) {
      this.previous = this.state;
      const result = stepBattle(this.state);
      this.state = result.state;
      this.pendingEvents.push(...result.events);
      this.recorder?.record(this.state, result.events);
      this.accumulator -= FIXED_TICK_SECONDS;
      if (this.state.status !== 'running') {
        this.accumulator = 0;
        break;
      }
    }
  }
}
