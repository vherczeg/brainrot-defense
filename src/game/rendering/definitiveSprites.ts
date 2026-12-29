import type Phaser from 'phaser';
import type { CreatureKind } from './creatureArt';
import { resolvePublicAssetUrl } from './publicAssets';

const SPRITES: Record<CreatureKind, number> = {
  'laser-crocodile': 116,
  'lightning-scorpion': 112,
  'armored-rhino': 118,
  'frost-owl': 112,
  'mini-brainrot': 102,
  'armored-slug': 106,
  'shadow-runner': 113,
  'mega-brainrot-gorilla': 134,
  'green-venom-falcon': 138,
  'armored-colossus': 122,
  'storm-garuda': 133,
  'venom-king-crocodile': 128,
  'shadow-prince': 124,
  'chaos-twin-warrior': 115,
  'chaos-twin-healer': 115,
  'lava-golem': 129,
  'chaos-dragon': 141,
  'mega-chaos-king': 140,
  'kappa-captain': 124,
  'nightmare-moth': 128,
  'iron-hedgehog': 118,
  'bubble-duchess': 122,
  'void-eye': 119,
  'venomous-wasp': 104,
  'rock-toad': 111,
  'storm-crow': 108,
  'shield-crab': 109,
  'healer-mushroom': 105,
  'spitter-snail': 102,
  'mirror-moth': 107,
  'chaos-imp': 106,
  'bomb-imp': 106,
  'giant-beetle': 121,
};

const FRAME_SIZE = 144;
const FRAMES_PER_ACTION = 6;
const RANKED_KINDS = new Set<CreatureKind>([
  'laser-crocodile',
  'lightning-scorpion',
  'armored-rhino',
  'frost-owl',
]);
const ACTIONS = [
  { name: 'attack', fps: 12, repeat: 0 },
  { name: 'idle', fps: 3, repeat: -1 },
  { name: 'walk', fps: 9, repeat: -1 },
  { name: 'hurt', fps: 18, repeat: 0 },
  { name: 'death', fps: 12, repeat: 0 },
] as const;

export const DEFINITIVE_ORIGIN = { x: 0.5, y: 119 / FRAME_SIZE };

/** Unit XP affects stats and level labels. Only merge rank selects armor. */
export function definitiveAppearance(kind: CreatureKind, mergeRank = 1) {
  const tier = !RANKED_KINDS.has(kind) ? 1 : mergeRank >= 8 ? 8 : mergeRank >= 4 ? 4 : 1;
  const asset = tier === 1 ? kind : `${kind}-rank-${tier}`;
  const sheet = kind === 'laser-crocodile';
  return {
    tier,
    textureKey: `definitive-${asset}`,
    portraitPath: `assets/definitive/${asset}-portrait.webp`,
    spritePath: `assets/definitive/${asset}.webp`,
    displayWidth: SPRITES[kind],
    idleFrame: sheet ? FRAMES_PER_ACTION : 0,
    sheet,
  };
}

const APPEARANCES = (Object.keys(SPRITES) as CreatureKind[]).flatMap((kind) =>
  (RANKED_KINDS.has(kind) ? [1, 4, 8] : [1]).map((rank) => definitiveAppearance(kind, rank)),
);
export const DEFINITIVE_CREATURE_ASSETS = APPEARANCES.flatMap(({ portraitPath, spritePath }) => [
  portraitPath,
  spritePath,
]);

export function preloadDefinitiveSprites(scene: Phaser.Scene): void {
  for (const { textureKey, spritePath } of APPEARANCES) {
    scene.load.spritesheet(textureKey, resolvePublicAssetUrl(spritePath), {
      frameWidth: FRAME_SIZE,
      frameHeight: FRAME_SIZE,
    });
  }
}

export function registerDefinitiveSprites(scene: Phaser.Scene): void {
  for (const { textureKey: texture, sheet } of APPEARANCES) {
    if (!scene.textures.exists(texture)) continue;
    for (const [index, action] of ACTIONS.entries()) {
      const key = `${texture}-${action.name}`;
      if (scene.anims.exists(key)) continue;
      const start = index * FRAMES_PER_ACTION;
      scene.anims.create({
        key,
        frames: sheet
          ? scene.anims.generateFrameNumbers(texture, { start, end: start + FRAMES_PER_ACTION - 1 })
          : [{ key: texture, frame: 0 }],
        ...(sheet
          ? { frameRate: action.fps }
          : { duration: (FRAMES_PER_ACTION * 1000) / action.fps }),
        repeat: action.repeat,
      });
    }
  }
}
