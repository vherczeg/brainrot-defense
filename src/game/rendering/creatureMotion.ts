import type { CreatureKind } from './creatureArt';

type Channel = 'head' | 'tail' | 'arm' | 'wing' | 'foot' | 'body' | 'eye';

export interface Bone {
  readonly channel: Channel;
  readonly x: number;
  readonly y: number;
  readonly reachX: number;
  readonly reachY: number;
  readonly offset: number;
}

interface Anatomy {
  readonly stride: number;
  readonly lift: number;
  readonly body: readonly Bone[];
}

function bone(
  channel: Channel,
  x: number,
  y: number,
  reachX: number,
  reachY: number,
  offset = 0,
): Bone {
  return { channel, x, y, reachX, reachY, offset };
}

const CROCODILE: Anatomy = {
  stride: 36,
  lift: 7,
  body: [
    bone('body', 0.49, 0.55, 0.31, 0.18),
    bone('head', 0.62, 0.49, 0.43, 0.34),
    bone('eye', 0.69, 0.44, 0.1, 0.1),
    bone('tail', 0.36, 0.58, 0.38, 0.31),
    bone('foot', 0.29, 0.75, 0.17, 0.18, 0.5),
    bone('foot', 0.52, 0.82, 0.19, 0.23),
    bone('foot', 0.78, 0.74, 0.19, 0.22, 0.25),
  ],
};

const QUADRUPED: Anatomy = {
  stride: 39,
  lift: 8,
  body: [
    bone('body', 0.5, 0.55, 0.39, 0.24),
    bone('head', 0.62, 0.49, 0.35, 0.27),
    bone('foot', 0.26, 0.75, 0.16, 0.2, 0.45),
    bone('foot', 0.43, 0.82, 0.14, 0.22, 0.9),
    bone('foot', 0.64, 0.81, 0.15, 0.23, 0.2),
    bone('foot', 0.79, 0.74, 0.17, 0.19, 0.67),
  ],
};

const SCORPION: Anatomy = {
  stride: 25,
  lift: 5,
  body: [
    bone('tail', 0.42, 0.53, 0.37, 0.42),
    bone('arm', 0.64, 0.62, 0.39, 0.25),
    bone('foot', 0.25, 0.7, 0.16, 0.16, 0.15),
    bone('foot', 0.39, 0.77, 0.16, 0.16, 0.65),
    bone('foot', 0.56, 0.79, 0.16, 0.17, 0.35),
    bone('foot', 0.72, 0.77, 0.17, 0.17, 0.85),
  ],
};

const BIPED: Anatomy = {
  stride: 42,
  lift: 10,
  body: [
    bone('body', 0.5, 0.53, 0.29, 0.29),
    bone('head', 0.51, 0.37, 0.28, 0.32),
    bone('arm', 0.32, 0.46, 0.25, 0.33),
    bone('arm', 0.69, 0.48, 0.25, 0.32, 0.5),
    bone('foot', 0.35, 0.8, 0.22, 0.26),
    bone('foot', 0.66, 0.8, 0.22, 0.26, 0.5),
  ],
};

const WINGED: Anatomy = {
  stride: 0,
  lift: 0,
  body: [
    bone('body', 0.5, 0.54, 0.17, 0.31),
    bone('head', 0.5, 0.43, 0.19, 0.3),
    bone('wing', 0.44, 0.44, 0.52, 0.47, -1),
    bone('wing', 0.56, 0.44, 0.52, 0.47, 1),
    bone('tail', 0.5, 0.62, 0.24, 0.32),
  ],
};

const FALCON: Anatomy = {
  ...WINGED,
  body: [
    bone('body', 0.5, 0.49, 0.24, 0.32),
    bone('head', 0.64, 0.38, 0.28, 0.25),
    bone('wing', 0.43, 0.39, 0.52, 0.47, -1),
    bone('wing', 0.57, 0.39, 0.52, 0.47, 1),
    bone('arm', 0.66, 0.64, 0.18, 0.18),
    bone('arm', 0.49, 0.66, 0.19, 0.21, 0.5),
    bone('tail', 0.47, 0.66, 0.2, 0.26),
  ],
};

const HOVERING: Anatomy = {
  stride: 0,
  lift: 0,
  body: [
    bone('body', 0.5, 0.48, 0.42, 0.46),
    bone('tail', 0.32, 0.6, 0.24, 0.29),
    bone('arm', 0.68, 0.61, 0.25, 0.27, 0.5),
  ],
};

const CRAWLER: Anatomy = {
  stride: 0,
  lift: 0,
  body: [bone('body', 0.5, 0.55, 0.37, 0.3), bone('head', 0.65, 0.58, 0.37, 0.32)],
};

const ANATOMY: Partial<Record<CreatureKind, Anatomy>> = {
  'laser-crocodile': CROCODILE,
  'venom-king-crocodile': CROCODILE,
  'lightning-scorpion': SCORPION,
  'armored-rhino': QUADRUPED,
  'mini-brainrot': QUADRUPED,
  'armored-slug': CRAWLER,
  'iron-hedgehog': QUADRUPED,
  'rock-toad': QUADRUPED,
  'giant-beetle': SCORPION,
  'shield-crab': SCORPION,
  'spitter-snail': CRAWLER,
  'shadow-runner': {
    ...QUADRUPED,
    stride: 31,
    body: [...QUADRUPED.body, bone('tail', 0.32, 0.65, 0.34, 0.22)],
  },
  'mega-brainrot-gorilla': {
    stride: 45,
    lift: 7,
    body: [
      bone('body', 0.49, 0.51, 0.36, 0.3),
      bone('head', 0.7, 0.39, 0.29, 0.27),
      bone('arm', 0.65, 0.55, 0.25, 0.31),
      bone('foot', 0.27, 0.74, 0.17, 0.21, 0.45),
      bone('foot', 0.45, 0.77, 0.16, 0.21, 0.85),
      bone('foot', 0.63, 0.81, 0.2, 0.24, 0.2),
      bone('foot', 0.81, 0.76, 0.18, 0.21, 0.67),
    ],
  },
  'frost-owl': WINGED,
  'green-venom-falcon': FALCON,
  'storm-garuda': WINGED,
  'storm-crow': WINGED,
  'mirror-moth': WINGED,
  'nightmare-moth': WINGED,
  'venomous-wasp': WINGED,
  'chaos-dragon': {
    ...QUADRUPED,
    body: [...QUADRUPED.body, ...WINGED.body.filter((joint) => joint.channel === 'wing')],
  },
  'bubble-duchess': HOVERING,
  'void-eye': HOVERING,
  'shadow-prince': HOVERING,
};

export function anatomyFor(kind: CreatureKind): Anatomy {
  return ANATOMY[kind] ?? BIPED;
}

export function ease(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function motionPhase(id: string): number {
  let seed = 0;
  for (const char of id) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  return ((seed * 0.618033988749895) % 1) * Math.PI * 2;
}

export function footSwing(cycle: number): { displacement: number; lift: number } {
  const t = cycle - Math.floor(cycle);
  const stance = 0.62;
  if (t <= stance) return { displacement: stance * 0.5 - t, lift: 0 };
  const swing = (t - stance) / (1 - stance);
  return {
    displacement: stance * (ease(swing) - 0.5),
    lift: Math.sin(swing * Math.PI) ** 2,
  };
}

export interface ActionPose {
  readonly windup: number;
  readonly release: number;
  readonly hurt: number;
  readonly death: number;
  readonly cheer: number;
}

export function actionPose(
  action: 'attack' | 'poison' | 'hurt' | 'death' | 'celebrate' | null,
  seconds: number,
): ActionPose {
  let windup = 0;
  let release = 0;
  let hurt = 0;
  let death = 0;
  let cheer = 0;
  if (action === 'attack' || action === 'poison') {
    windup = ease(seconds / 0.12) * (1 - ease((seconds - 0.12) / 0.11));
    release = ease((seconds - 0.12) / 0.075) * (1 - ease((seconds - 0.195) / 0.26));
  }
  if (action === 'hurt') hurt = ease(seconds / 0.065) * (1 - ease((seconds - 0.065) / 0.24));
  if (action === 'death') death = ease(seconds / 0.42);
  if (action === 'celebrate') {
    cheer = ease(seconds / 0.23) * (1 - ease((seconds - 0.34) / 0.43));
  }
  return { windup, release, hurt, death, cheer };
}
