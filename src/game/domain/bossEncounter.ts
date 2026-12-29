import { ENEMY_DEFINITIONS } from './enemies';
import type { EnemyDefinition, WaveDefinition } from './types';

export function encounterBossCount(wave: WaveDefinition | null): number {
  return wave?.enemies.filter(({ typeId }) => ENEMY_DEFINITIONS[typeId].isBoss).length ?? 0;
}

export function encounterBosses(wave: WaveDefinition | null): readonly EnemyDefinition[] {
  const kinds = new Set(wave?.enemies.map(({ typeId }) => typeId));
  return [...kinds].map((kind) => ENEMY_DEFINITIONS[kind]).filter(({ isBoss }) => isBoss);
}
