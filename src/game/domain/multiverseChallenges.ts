import type { EnemyTypeId, GridPosition } from './types';
import type { WorldRule } from './multiverseWorlds';

interface ChallengeBoss {
  readonly typeId?: EnemyTypeId;
  readonly cell: GridPosition;
  readonly rules?: readonly WorldRule[];
  readonly holdUntilSec?: number;
  readonly linkAtSec?: number;
  readonly regenerationPulse?: number;
  readonly shieldFraction?: number;
  readonly iceArmorBonus?: number;
  readonly linkProtection?: number;
}

export interface ChallengeHazard {
  readonly warnAtSec: number;
  readonly cells: readonly GridPosition[];
}

export interface MultiverseChallenge {
  readonly titleHu: string;
  readonly hintHu: string;
  readonly bosses?: readonly ChallengeBoss[];
  readonly pairs?: readonly (readonly [number, number])[];
  readonly ambush?: { readonly boss: number; readonly columns: readonly number[]; readonly atSec: number };
  readonly hazards?: readonly ChallengeHazard[];
  readonly firstStormSec?: number;
}

const cell = (col: number, row: number): GridPosition => ({ col, row });
const left = [0, 1] as const;
const center = [2, 3] as const;
const right = [4, 5] as const;

const lavaWaves: readonly ChallengeHazard[] = [
  { warnAtSec: 6, cells: [cell(2, 2), cell(3, 2), cell(2, 3), cell(3, 3), cell(2, 4)] },
  { warnAtSec: 12, cells: [cell(0, 2), cell(1, 2), cell(0, 3), cell(1, 3), cell(0, 4)] },
];

const grove = [
  { typeId: 'venom-king-crocodile', cell: cell(1, 1), rules: ['growth'], holdUntilSec: 6, regenerationPulse: 0.08 },
  { typeId: 'armored-colossus', cell: cell(1, 2), holdUntilSec: 6 },
  { typeId: 'green-venom-falcon', cell: cell(4, 2) },
] as const satisfies readonly ChallengeBoss[];

const ice = [
  { typeId: 'armored-colossus', cell: cell(1, 2), rules: ['ice'], iceArmorBonus: 0.18 },
  { typeId: 'iron-hedgehog', cell: cell(4, 1), rules: ['ice'], holdUntilSec: 4, iceArmorBonus: 0.18 },
] as const satisfies readonly ChallengeBoss[];

const finalePairs: readonly EnemyTypeId[] = [
  'armored-colossus', 'iron-hedgehog', 'mega-chaos-king',
  'storm-garuda', 'green-venom-falcon', 'shadow-prince',
  'chaos-twin-warrior', 'chaos-twin-healer', 'lava-golem',
];
const sectors = [left, center, right];
const finaleBosses: readonly ChallengeBoss[] = finalePairs.flatMap((typeId, index) => {
  const sector = Math.floor(index / 3);
  const row = 2 - index % 3;
  return sectors[sector]!.map((col) => ({
    typeId, cell: cell(col, row),
    rules: sector === 0 ? ['machines', 'links'] : sector === 1 ? ['storm', 'links'] : ['links'],
    linkAtSec: [0, 8, 14][sector]!,
    ...(sector === 0 ? { shieldFraction: 0.36 } : {}),
    ...(sector === 2 ? { linkProtection: 0.34 } : {}),
  }));
});

const challenges: Partial<Record<number, MultiverseChallenge>> = {
  180: {
    titleHu: 'A regeneráció próbája',
    hintHu: 'A bal oldali Méreg Király gyógyul. A Skorpió villáma megszakítja a következő regenerációját.',
    bosses: [{ ...grove[0], regenerationPulse: 0.025 }, grove[1]],
  },
  200: {
    titleHu: 'A Méregszív két szárnya',
    hintHu: 'Balra a regenerálódó Méreg Király és a testőre. A Skorpió villáma átugorhat a testőrről a vezérre.',
    bosses: grove,
  },
  280: {
    titleHu: 'A jégpáncél próbája',
    hintHu: 'A Krokodil lézere átjut a bal oldali Kolosszus jégpáncélján.',
    bosses: [{ ...ice[0], iceArmorBonus: 0.08 }],
  },
  300: {
    titleHu: 'Két jégpáncélos szárny',
    hintHu: 'A jobb oldali főbossz négy másodperccel később indul. Balra vesd be a Krokit, jobbra a Bagoly nyerhet időt.',
    bosses: ice,
  },
  380: {
    titleHu: 'A lávamező próbája',
    hintHu: 'A jelölt középső mezők a 6. másodpercben felizzanak, a 8. másodpercben sebeznek.',
    hazards: lavaWaves.slice(0, 1),
  },
  400: {
    titleHu: 'A láva két hulláma',
    hintHu: 'A 8. másodpercben középen, a 14. másodpercben balra csap fel a láva. Indítsd külön a két szárnyadat.',
    hazards: lavaWaves,
  },
  500: {
    titleHu: 'Két energiapajzs',
    hintHu: 'A két szélső vezér hat másodpercig tartja a helyét. A Skorpió villáma három másodpercre kiiktatja a pajzsot.',
    bosses: [
      { typeId: 'armored-colossus', cell: cell(1, 1), rules: ['machines'], holdUntilSec: 6, shieldFraction: 0.48 },
      { typeId: 'iron-hedgehog', cell: cell(4, 1), rules: ['machines'], holdUntilSec: 6, shieldFraction: 0.48 },
      { typeId: 'lava-golem', cell: cell(1, 2), holdUntilSec: 6 },
      { typeId: 'nightmare-moth', cell: cell(4, 2), holdUntilSec: 6 },
    ],
  },
  600: {
    titleHu: 'Árnyugrás a jobb szárnyon',
    hintHu: 'Az Árny Herceg a 8. másodpercben ugrik jobbra. A Fagy Bagoly lassítása megállíthatja. Teli hátsó sornál a jobbszárny frontját támadja.',
    bosses: [{ typeId: 'shadow-prince', cell: cell(4, 2) }],
    ambush: { boss: 0, columns: right, atSec: 8 },
  },
  800: {
    titleHu: 'A Tanács két kristálypárja',
    hintHu: 'Két pár védi egymást a két szárnyon. A Kroki lézere és a Skorpió láncvilláma áttör a kapcsolatukon.',
    bosses: [
      { typeId: 'chaos-twin-warrior', cell: cell(0, 2), rules: ['links'], holdUntilSec: 5, linkProtection: 0.34 },
      { typeId: 'chaos-twin-healer', cell: cell(1, 2), rules: ['links'], holdUntilSec: 5, linkProtection: 0.34 },
      { typeId: 'iron-hedgehog', cell: cell(4, 2), rules: ['links'], holdUntilSec: 5, linkProtection: 0.34 },
      { typeId: 'armored-colossus', cell: cell(5, 2), rules: ['links'], holdUntilSec: 5, linkProtection: 0.34 },
    ],
    pairs: [[0, 1], [2, 3]],
  },
  999: {
    titleHu: 'A finálé három szárnya',
    hintHu: 'A bal oldali energiapajzsok azonnal működnek. Középen a 8. másodpercben jön az árnyugrás, jobbra a 14. másodpercben zárnak a bosszpárok.',
    bosses: finaleBosses,
    pairs: finalePairs.map((_, index) => [index * 2, index * 2 + 1]),
    ambush: { boss: 10, columns: center, atSec: 8 },
    firstStormSec: 18,
  },
};

export function multiverseChallenge(wave: number): MultiverseChallenge | undefined {
  return challenges[wave];
}

export function challengeMarks(challenge: MultiverseChallenge) {
  return challenge.hazards?.map(({ warnAtSec, cells }) => ({
    atSec: warnAtSec + 2,
    cells,
  })) ?? [];
}
