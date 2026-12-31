import type Phaser from 'phaser';
import { worldForWave } from '../domain/multiverseWorlds';
import { resolvePublicAssetUrl } from './publicAssets';

const ARENAS = {
  forest: ['forest-terrace', 0xffffff],
  venom: ['swamp-temple', 0xffffff],
  iron: ['forest-terrace', 0xffc7a6],
  storm: ['storm-keep', 0xffffff],
  swamp: ['swamp-temple', 0xb8eed3],
  shadow: ['storm-keep', 0xcbb7ef],
  twins: ['chaos-throne', 0xf3c2db],
  lava: ['lava-sanctum', 0xffffff],
  dragon: ['lava-sanctum', 0xbfc6ee],
  chaos: ['chaos-throne', 0xffffff],
} as const;

const CHAPTER_ARENAS = Object.values(ARENAS);
const ARENA_TEXTURES = [...new Set(CHAPTER_ARENAS.map(([key]) => key))];
const arenaPath = (texture: string) => `assets/definitive/${texture}.webp`;
export const DEFINITIVE_ARENA_ASSETS = ARENA_TEXTURES.map(arenaPath);
export const DEFAULT_ARENA = ARENAS.forest[0];

export function arenaForWave(wave: number) {
  return worldForWave(wave)?.arena ?? CHAPTER_ARENAS[Math.floor((wave - 1) / 10)] ?? ARENAS.forest;
}

export function preloadDefinitiveArenas(scene: Phaser.Scene): void {
  for (const texture of ARENA_TEXTURES) {
    scene.load.image(texture, resolvePublicAssetUrl(arenaPath(texture)));
  }
}
