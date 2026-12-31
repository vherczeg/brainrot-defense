import type { CharacterTypeId, EnemyTypeId } from '../domain/types';
import { maxBattleSeconds, type BattleEvent, type BattleState } from './types';

export interface BattleReport {
  readonly damageDealt: number;
  readonly enemyHealing: number;
  readonly remainingHp: number;
  readonly remainingHpPercent: number;
  readonly elapsedSec: number;
  readonly timedOut: boolean;
  readonly challenge?: {
    readonly regenerationStopped: number;
    readonly shieldOpened: number;
    readonly shieldHits: number;
    readonly ambushStopped: number;
    readonly hazardDamage: number;
  };
  readonly topBoss?: { typeId: EnemyTypeId; amount: number };
  readonly firstLoss?: { typeId: CharacterTypeId; seconds: number };
}

export class BattleRecorder {
  private damageDealt = 0;
  private enemyHealing = 0;
  private bossDamage = new Map<string, number>();
  private firstLoss: BattleReport['firstLoss'];
  private regenerationStopped = 0;
  private shieldOpened = 0;
  private shieldHits = 0;
  private ambushStopped = 0;
  private hazardDamage = 0;

  record(state: BattleState, events: readonly BattleEvent[]): void {
    if (events.length === 0) return;
    const units = new Map(state.units.map((unit) => [unit.id, unit]));
    for (const event of events) {
      switch (event.type) {
        case 'world-response':
          if (event.kind === 'regeneration-stopped') this.regenerationStopped++;
          if (event.kind === 'shield-opened') this.shieldOpened++;
          if (event.kind === 'ambush-stopped') this.ambushStopped++;
          break;
        case 'damage': {
          const attacker = event.attackerId && units.get(event.attackerId);
          const target = units.get(event.unitId);
          const amount = event.effectiveAmount ?? event.amount;
          if (event.source === 'hazard' && target?.team === 'ally') this.hazardDamage += amount;
          if (event.machineShield && attacker && target && attacker.team !== target.team) this.shieldHits++;
          if (!attacker || !target || attacker.team === target.team || amount <= 0) break;
          if (target.team === 'enemy') this.damageDealt += amount;
          else if (attacker.isBoss) {
            this.bossDamage.set(attacker.id, (this.bossDamage.get(attacker.id) ?? 0) + amount);
          }
          break;
        }
        case 'heal':
          if (units.get(event.targetId)?.team === 'enemy') {
            this.enemyHealing += event.effectiveAmount ?? event.amount;
          }
          break;
        case 'death': {
          if (event.team !== 'ally' || this.firstLoss) break;
          const unit = units.get(event.unitId);
          if (unit)
            this.firstLoss = { typeId: unit.typeId as CharacterTypeId, seconds: state.elapsedSec };
          break;
        }
      }
    }
  }

  summarize(state: BattleState): BattleReport {
    const enemies = state.units.filter(({ team }) => team === 'enemy');
    const remainingHp = enemies.reduce((sum, unit) => sum + unit.hp, 0);
    const enemyMaxHp = enemies.reduce((sum, unit) => sum + unit.maxHp, 0);
    const highest = [...this.bossDamage].sort((a, b) => b[1] - a[1])[0];
    const boss = highest && enemies.find(({ id }) => id === highest[0]);
    const limit = state.multiverse?.timeLimitSec ?? maxBattleSeconds(state.waveId);
    return {
      damageDealt: this.damageDealt,
      enemyHealing: this.enemyHealing,
      remainingHp,
      remainingHpPercent: enemyMaxHp ? Math.round((1000 * remainingHp) / enemyMaxHp) / 10 : 0,
      elapsedSec: state.elapsedSec,
      timedOut:
        state.status === 'defeat' &&
        state.elapsedSec + 1e-9 >= limit &&
        state.units.some(({ team, alive }) => team === 'ally' && alive),
      ...(state.multiverse?.challenge ? { challenge: {
        regenerationStopped: this.regenerationStopped,
        shieldOpened: this.shieldOpened,
        shieldHits: this.shieldHits,
        ambushStopped: this.ambushStopped,
        hazardDamage: this.hazardDamage,
      } } : {}),
      ...(boss && highest
        ? { topBoss: { typeId: boss.typeId as EnemyTypeId, amount: highest[1] } }
        : {}),
      ...(this.firstLoss ? { firstLoss: this.firstLoss } : {}),
    };
  }
}
