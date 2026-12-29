import { ENEMY_DEFINITIONS } from './enemies';
import type { EnemyDefinition, WaveDefinition } from './types';

export function encounterBosses(wave: WaveDefinition | null): readonly EnemyDefinition[] {
  const kinds = new Set(wave?.enemies.map(({ typeId }) => typeId));
  return [...kinds].map((kind) => ENEMY_DEFINITIONS[kind]).filter(({ isBoss }) => isBoss);
}
