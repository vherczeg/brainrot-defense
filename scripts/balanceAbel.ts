import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  mergeCharacters,
  purchaseCharacter,
  resolveBattleRewards,
  resolveDefeatRewards,
  sellCharacter,
} from '../src/game/commands/profileCommands';
import { maxRankForProfile } from '../src/game/domain/legendaryProgress';
import { offerLuckyStar, claimLuckyStar } from '../src/game/domain/luckyStar';
import { resolveWave } from '../src/game/domain/mirrorInvasion';
import { campaignBattleSeed } from '../src/game/simulation/battleSeed';
import {
  createBattleState,
  raiseGuardianWard,
  runBattleToCompletion,
} from '../src/game/simulation/battle';
import { TACTIC_IDS, type CommanderTactic } from '../src/game/domain/commanderTactics';
import type { CharacterTypeId, Difficulty, PlayerProfile, Result } from '../src/game/domain/types';
import { runCampaign, type Strategy } from './campaignSim';

const modes: readonly Difficulty[] = ['normal', 'hard', 'extreme'];
const style: Strategy = {
  name: 'Ábel audit',
  start: 'new',
  buy: 'crocodile',
  merge: 'late',
  reserveCoins: 0,
  minArmy: 8,
  upgradeReserveFactor: 2,
  expansion: { firstWave: 95, target: 6 },
  useWard: true,
};
const sampleCount = Number(process.env.ABEL_BALANCE_PROFILES ?? 8);
const file = resolve(process.env.ABEL_BALANCE_REPORT ?? 'test-results/abel-balance.json');
const campaigns = [];

function useStar(profile: PlayerProfile, wave: number, preferRank = true): PlayerProfile {
  if (wave !== profile.currentWave) return profile;
  const now = 2_000_000 + wave * 20_000;
  const offered = offerLuckyStar(profile, now);
  if (offered === profile) return profile;
  const cap = maxRankForProfile(profile);
  const target = offered.characters
    .filter(({ mergeRank }) => mergeRank < cap)
    .sort((a, b) =>
      preferRank
        ? b.mergeRank - a.mergeRank || b.totalXp - a.totalXp
        : Number(b.typeId === 'armored-rhino') - Number(a.typeId === 'armored-rhino') ||
          b.mergeRank - a.mergeRank,
    )[0];
  if (!target) return offered;
  const claimed = claimLuckyStar(offered, target.id, now + 800);
  return claimed.ok ? claimed.value.profile : offered;
}

for (const difficulty of modes) {
  for (const seed of [0, 7]) {
    for (const withStars of [false, true]) {
      let lastProfile: PlayerProfile | undefined;
      const run = runCampaign({
        strategy: style,
        seed,
        difficulty,
        throughWave: 100,
        maxAttemptsPerWave: 45,
        ...(withStars
          ? {
              prepareForBattle: (profile, wave, attempt) =>
                attempt === 1 ? useStar(profile, wave) : profile,
            }
          : {}),
        onVictory: (profile) => {
          lastProfile = profile;
        },
      });
      const result = {
        difficulty,
        seed,
        withStars,
        wave: run.finalWave,
        fights: run.battles,
        defeats: run.defeats,
        starsUsed: lastProfile?.legendaryProgress?.starsUsed ?? 0,
        spent: run.spent,
      };
      campaigns.push(result);
      console.log(JSON.stringify(result));
    }
  }
}

let checkpoint: PlayerProfile | undefined;
const progression = runCampaign({
  strategy: { ...style, maxMergeRank: 10 },
  seed: 0,
  difficulty: 'normal',
  throughWave: 500,
  maxAttemptsPerWave: 40,
  onVictory: (profile, wave) => {
    if (wave === 500) checkpoint = profile;
  },
});
if (!checkpoint)
  throw new Error(`The reference campaign stopped before wave 500 at ${progression.finalWave}`);

function valueOf<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const kinds: readonly CharacterTypeId[] = [
  'armored-rhino',
  'laser-crocodile',
  'lightning-scorpion',
  'frost-owl',
];

function assemble(base: PlayerProfile, method: 'merge' | 'buy' | 'legendary') {
  let profile = base;
  let purchases = 0;
  let merges = 0;
  const keep = new Set(
    base.characters
      .filter((unit) => unit.typeId === 'laser-crocodile' && unit.mergeRank === 10)
      .slice(0, 3)
      .map(({ id }) => id),
  );
  if (keep.size !== 3) throw new Error('The reference profile needs three rank 10 crocodiles');
  for (const unit of base.characters) {
    if (!keep.has(unit.id)) profile = valueOf(sellCharacter(profile, unit.id, 1)).profile;
  }
  const startingGold = profile.coins;

  function buy(kind: CharacterTypeId, rank: number): string {
    const next = valueOf(purchaseCharacter(profile, kind, 1, rank));
    profile = next.profile;
    purchases++;
    return next.purchased.id;
  }

  function merge(a: string, b: string): string {
    const next = valueOf(mergeCharacters(profile, a, b, 1));
    profile = next.profile;
    merges++;
    return next.merged.id;
  }

  function craft(kind: CharacterTypeId, rank: number): string {
    if (rank === 1) return buy(kind, 1);
    return merge(craft(kind, rank - 1), craft(kind, rank - 1));
  }

  const rhinos = [craft('armored-rhino', 10)];
  for (let i = 0; i < 3; i++) {
    rhinos.push(method === 'merge' ? craft('armored-rhino', 10) : buy('armored-rhino', 10));
  }
  craft('lightning-scorpion', 10);
  craft('frost-owl', 10);

  if (method === 'legendary') {
    const first = merge(rhinos[0]!, rhinos[1]!);
    merge(first, buy('armored-rhino', 11));
    const crocs = [...keep];
    merge(crocs[0]!, crocs[1]!);
    buy('laser-crocodile', 11);
  }

  for (let rank = method === 'legendary' ? 10 : 9; rank >= 1; rank--) {
    const kind = kinds[(9 - rank + kinds.length) % kinds.length]!;
    if (method === 'merge') craft(kind, rank);
    else buy(kind, rank);
  }

  return { profile, purchases, merges, spent: startingGold - profile.coins };
}

function arrange(profile: PlayerProfile, seed: number): PlayerProfile {
  const cells = profile.characters
    .map(({ col, row }) => ({ col, row }))
    .sort((a, b) => a.row - b.row || Math.abs(a.col - (seed % 6)) - Math.abs(b.col - (seed % 6)));
  const order = [...profile.characters].sort(
    (a, b) => kinds.indexOf(a.typeId) - kinds.indexOf(b.typeId) || b.mergeRank - a.mergeRank,
  );
  return { ...profile, characters: order.map((unit, index) => ({ ...unit, ...cells[index]! })) };
}

function fight(
  profile: PlayerProfile,
  waveId: number,
  difficulty: Difficulty,
  tactic: CommanderTactic,
  attempt: number,
) {
  const wave = resolveWave(profile, waveId)!;
  const state = createBattleState(
    profile.characters,
    wave,
    campaignBattleSeed(profile, waveId, attempt),
    difficulty,
    profile.upgrades,
    tactic,
  );
  return runBattleToCompletion(state, undefined, (next) =>
    next.elapsedSec >= 12 ? raiseGuardianWard(next) : next,
  ).state;
}

const economies = [];
const audits = [];
for (const method of ['merge', 'buy', 'legendary'] as const) {
  const { profile: assembled, ...economy } = assemble(checkpoint, method);
  let profile = arrange(assembled, 2);
  let trainingBattles = 0;
  let trainingLosses = 0;
  for (let i = 0; i < 80; i++) {
    const wave = profile.currentWave;
    if (method === 'legendary') profile = useStar(profile, wave, false);
    const { status } = fight(profile, wave, 'hard', 'blitz', ++trainingBattles);
    const roster = profile.characters.map(({ id }) => id);
    if (status === 'victory')
      profile = valueOf(resolveBattleRewards(profile, wave, roster, 2)).profile;
    else {
      trainingLosses++;
      profile = valueOf(resolveDefeatRewards(profile, wave, roster, 2)).profile;
    }
  }
  economies.push({
    method,
    ...economy,
    trainingBattles,
    trainingLosses,
    trainingWave: profile.currentWave,
    stars: profile.legendaryProgress?.starsUsed ?? 0,
    army: profile.characters.map(({ typeId, mergeRank, totalXp }) => ({
      typeId,
      mergeRank,
      totalXp,
    })),
  });
  console.log(
    JSON.stringify({
      method,
      ...economy,
      trainingBattles,
      trainingLosses,
      trainingWave: profile.currentWave,
    }),
  );
  for (const difficulty of modes) {
    for (const tactic of TACTIC_IDS) {
      for (const wave of [200, 300, 400, 500, 600, 700, 800, 900, 999]) {
        for (let seed = 0; seed < sampleCount; seed++) {
          const sample = arrange({ ...profile, profileId: `abel-audit-${seed}` }, seed);
          const outcome = fight(sample, wave, difficulty, tactic, 1);
          audits.push({
            method,
            difficulty,
            tactic,
            wave,
            seed,
            outcome: outcome.status,
            seconds: Math.round(outcome.elapsedSec * 10) / 10,
            survivors: outcome.units.filter((unit) => unit.team === 'ally' && unit.alive).length,
          });
        }
      }
    }
  }
}

mkdirSync(dirname(file), { recursive: true });
writeFileSync(
  file,
  JSON.stringify({ campaigns, progressionFights: progression.battles, economies, audits }, null, 2),
);
console.log(
  JSON.stringify({
    file,
    campaignFights: campaigns.reduce((sum, r) => sum + r.fights, 0),
    audits: audits.length,
  }),
);
