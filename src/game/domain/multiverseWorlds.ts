import type { EnemyTypeId } from './types';
import type { MultiverseChallenge } from './multiverseChallenges';

export const MULTIVERSE_EVENTS = {
  guard: {
    nameHu: 'Királyi testőrség',
    warningHu: 'A kísérők páncélt adnak a vezérnek. Területi támadással bontsd meg a testőrséget.',
  },
  twins: {
    nameHu: 'Ikervadászat',
    warningHu: 'Az ikrek pajzsot adnak egymásnak. A láncvillám és a lézer áttör a pajzson.',
  },
  healers: {
    nameHu: 'Gyógyítók lázadása',
    warningHu: 'A gyógyító kísérő mellett a sebesült bossok gyorsabban regenerálódnak.',
  },
  gold: {
    nameHu: 'Aranyláz',
    warningHu: 'Az első győzelem alapjutalma másfélszeres.',
  },
  sprint: {
    nameHu: 'Verseny az idővel',
    warningHu: 'A visszaszámlálás a csata kezdetén indul.',
  },
  titan: {
    nameHu: 'A magányos titán',
    warningHu:
      'Egyetlen, rendkívül erős ellenfél. Lassítsd Bagollyal, és tartsd távol a lövészektől.',
  },
  storm: {
    nameHu: 'Káoszvihar',
    warningHu:
      'Hat másodpercenként új veszélyzóna jelenik meg. A megjelölt mező két másodperc múlva csap le.',
  },
} as const;

export type MultiverseEventId = keyof typeof MULTIVERSE_EVENTS;
export const WORLD_RULES = {
  growth:
    'A sebzett bossok négy másodpercenként 1% életerőt nyernek vissza. A Skorpió villáma megszakítja a következő regenerációt.',
  ice: 'A bossok találatai lassítanak. A Krokodil lézere áthatol a +8 százalékpontos jégpáncélon.',
  lava: 'Hat másodpercenként három mező felizzik. Két másodperc múlva az ott álló védők maximális életerejének 8%-át sebzik. Viharral együtt villámmezővé alakulnak.',
  machines:
    'A bossok energiapajzsa 18% sebzést fog fel. Villámcsapás három másodpercre kikapcsolja.',
  shadows:
    'A nyolcadik másodpercben egy szabadon mozgó boss átugorhat egy üres hátsó mezőre. A Bagoly lassítása lefoghatja a kiszemelt támadót.',
  storm:
    'Egyes bossok villáma átugorhat egy közeli védőre. A kijelölt mezők két másodperc múlva a védők maximális életerejének 6%-át sebzik. A szétterített felállás csökkenti a láncsebzést.',
  links:
    'A bossok párban 14% sebzést felfognak, amíg mindketten élnek. A lézer és a láncvillám áttör a kapcsolaton.',
} as const;

export type WorldRule = keyof typeof WORLD_RULES;
export type WorldId =
  'jungle' | 'frost' | 'volcano' | 'machines' | 'shadow' | 'storm' | 'crystal' | 'chaos' | 'end';

export interface MultiverseWorld {
  readonly id: WorldId;
  readonly start: number;
  readonly end: number;
  readonly nameHu: string;
  readonly finaleHu: string;
  readonly trophyHu: string;
  readonly rules: readonly WorldRule[];
  readonly color: string;
  readonly arena: readonly [
    texture: 'forest-terrace' | 'swamp-temple' | 'storm-keep' | 'lava-sanctum' | 'chaos-throne',
    tint: number,
  ];
  readonly bosses: readonly EnemyTypeId[];
}

export const MULTIVERSE_WORLDS: readonly MultiverseWorld[] = [
  {
    id: 'jungle',
    start: 101,
    end: 200,
    nameHu: 'Az Elveszett Dzsungel',
    finaleHu: 'A Méregszív ostroma',
    trophyHu: 'A Dzsungel Méregszíve',
    rules: ['growth'],
    color: '#91df75',
    arena: ['swamp-temple', 0xb8eed3],
    bosses: ['venom-king-crocodile', 'green-venom-falcon', 'chaos-twin-healer'],
  },
  {
    id: 'frost',
    start: 201,
    end: 300,
    nameHu: 'A Fagy Birodalma',
    finaleHu: 'Az Örök Jég koronája',
    trophyHu: 'Az Örök Jég Koronája',
    rules: ['ice'],
    color: '#a9eaff',
    arena: ['forest-terrace', 0xb5d9ff],
    bosses: ['storm-garuda', 'armored-colossus', 'bubble-duchess'],
  },
  {
    id: 'volcano',
    start: 301,
    end: 400,
    nameHu: 'A Vulkánok Világa',
    finaleHu: 'A vulkán ébredése',
    trophyHu: 'A Láva Magja',
    rules: ['lava'],
    color: '#ff9a61',
    arena: ['lava-sanctum', 0xffc28c],
    bosses: ['lava-golem', 'chaos-dragon', 'chaos-twin-warrior'],
  },
  {
    id: 'machines',
    start: 401,
    end: 500,
    nameHu: 'A Gépek Lázadása',
    finaleHu: 'A gépsereg vezérlőmagja',
    trophyHu: 'A Gépsereg Vezérlőmagja',
    rules: ['machines'],
    color: '#ffd887',
    arena: ['chaos-throne', 0xd5dcc9],
    bosses: ['armored-colossus', 'iron-hedgehog', 'mega-brainrot-gorilla'],
  },
  {
    id: 'shadow',
    start: 501,
    end: 600,
    nameHu: 'Az Árnyékdimenzió',
    finaleHu: 'Az Árny Herceg udvara',
    trophyHu: 'Az Árnyudvar Pecsétje',
    rules: ['shadows'],
    color: '#d8aaff',
    arena: ['storm-keep', 0xb69ada],
    bosses: ['shadow-prince', 'nightmare-moth', 'void-eye'],
  },
  {
    id: 'storm',
    start: 601,
    end: 700,
    nameHu: 'Az Örök Vihar',
    finaleHu: 'Az Örök Vihar szeme',
    trophyHu: 'A Vihar Szeme',
    rules: ['storm'],
    color: '#88edff',
    arena: ['storm-keep', 0xb5ffff],
    bosses: ['storm-garuda', 'green-venom-falcon', 'chaos-dragon'],
  },
  {
    id: 'crystal',
    start: 701,
    end: 800,
    nameHu: 'A Kristálybirodalom',
    finaleHu: 'A Kristály Tanács',
    trophyHu: 'A Tanács Kristálya',
    rules: ['links'],
    color: '#efa9ff',
    arena: ['swamp-temple', 0xdfb2ff],
    bosses: ['chaos-twin-warrior', 'chaos-twin-healer', 'iron-hedgehog'],
  },
  {
    id: 'chaos',
    start: 801,
    end: 900,
    nameHu: 'A Káosz Kapuja',
    finaleHu: 'A Káosz Kapujának ostroma',
    trophyHu: 'A Kapu Kulcsa',
    rules: ['ice', 'lava', 'machines', 'shadows', 'storm', 'links', 'growth'],
    color: '#ff98b8',
    arena: ['lava-sanctum', 0xedb1e6],
    bosses: ['chaos-dragon', 'chaos-twin-warrior', 'void-eye'],
  },
  {
    id: 'end',
    start: 901,
    end: 999,
    nameHu: 'A Multiverzum Vége',
    finaleHu: 'A Multiverzum fináléja',
    trophyHu: 'A Multiverzum Koronája',
    rules: ['links', 'storm'],
    color: '#ffe597',
    arena: ['chaos-throne', 0xffeac3],
    bosses: ['chaos-twin-warrior', 'storm-garuda', 'lava-golem'],
  },
];

export function worldForWave(waveId: number): MultiverseWorld | undefined {
  return MULTIVERSE_WORLDS.find(({ start, end }) => waveId >= start && waveId <= end);
}

export function eventForWave(
  world: MultiverseWorld,
  waveId: number,
  seed: (wave: number) => number,
): MultiverseEventId | undefined {
  const block = Math.floor((waveId - world.start - 11) / 15);
  if (block < 0 || waveId === world.end) return undefined;
  const start = world.start + 11 + block * 15;
  if (waveId !== start + Math.floor(seed(start) * 4)) return undefined;
  const events: readonly MultiverseEventId[] =
    world.id === 'jungle'
      ? ['healers', 'gold', 'titan', 'sprint']
      : ['guard', 'twins', 'gold', 'sprint', 'storm', 'healers', 'titan'];
  return events[(block + Math.floor(seed(world.start) * events.length)) % events.length];
}

export interface MultiverseEncounter {
  readonly world: MultiverseWorld;
  readonly event?: MultiverseEventId;
  readonly finale: boolean;
  readonly timeLimitSec?: number;
  readonly challenge?: MultiverseChallenge;
  readonly rules: readonly WorldRule[];
  readonly bossHpFactor: number;
  readonly bossAttackFactor: number;
}
