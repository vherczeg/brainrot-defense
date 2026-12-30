import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { TACTIC_IDS } from '../src/game/domain/commanderTactics';
import { resolveWave } from '../src/game/domain/mirrorInvasion';
import {
  createBattleState,
  raiseGuardianWard,
  runBattleToCompletion,
} from '../src/game/simulation/battle';
import { campaignBattleSeed } from '../src/game/simulation/battleSeed';
import type { Difficulty, PlayerProfile } from '../src/game/domain/types';
import { serializeEnvelope } from '../src/persistence/import-export/saveCodec';
import { rankSummary, runCampaign, type Strategy } from './campaignSim';

const plans: readonly Strategy[] = [
  {
    name: 'vegyes',
    buy: 'diverse',
    merge: 'late',
    start: 'new',
    reserveCoins: 100,
    minArmy: 7,
    upgradeReserveFactor: 2,
    expansion: { firstWave: 95, target: 6 },
    useWard: true,
  },
  {
    name: 'krokodil',
    buy: 'crocodile',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 8,
    upgradeReserveFactor: 2,
    expansion: { firstWave: 95, target: 6 },
    useWard: true,
  },
  {
    name: 'skorpió',
    buy: 'scorpion',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 9,
    upgradeReserveFactor: 2,
    expansion: { firstWave: 95, target: 6 },
    useWard: true,
  },
  {
    name: 'bagoly',
    buy: 'owl',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 9,
    upgradeReserveFactor: 2,
    expansion: { firstWave: 95, target: 6 },
    useWard: true,
  },
];

const priorities = {
  'armored-rhino': 0,
  'lightning-scorpion': 1,
  'laser-crocodile': 2,
  'frost-owl': 3,
};
function prepare(profile: PlayerProfile, waveId: number, attempt: number): PlayerProfile {
  if (waveId <= 100) return profile;
  const center = [2.5, 1, 4, 2.5][(attempt - 1 + 4) % 4]!;
  const cells = profile.characters
    .map(({ col, row }) => ({ col, row }))
    .sort((a, b) => a.row - b.row || Math.abs(a.col - center) - Math.abs(b.col - center));
  const order = [...profile.characters].sort(
    (a, b) => priorities[a.typeId] - priorities[b.typeId] || b.mergeRank - a.mergeRank,
  );
  const tactic = TACTIC_IDS[(attempt + TACTIC_IDS.length - 1) % TACTIC_IDS.length]!;
  return {
    ...profile,
    characters: order.map((character, index) => ({ ...character, ...cells[index]! })),
    settings: { ...profile.settings, commanderTactic: tactic },
  };
}

const difficulties: readonly Difficulty[] = ['normal', 'hard', 'extreme'];
const until = Number(process.env.MULTIVERSE_THROUGH ?? 999);
const selected = process.env.MULTIVERSE_STYLE;
const difficultyFilter = process.env.MULTIVERSE_DIFFICULTY;
const resultPath = resolve(process.env.MULTIVERSE_REPORT ?? 'test-results/multiverse-balance.json');
const samples = Number(process.env.MULTIVERSE_SAMPLES ?? 32);
const campaigns = [];
const audits = [];
const checkpointPath = process.env.MULTIVERSE_PREVIEW_SAVES;
if (checkpointPath) mkdirSync(checkpointPath, { recursive: true });
for (const strategy of plans.filter(({ name }) => !selected || name === selected)) {
  for (const [seed, difficulty] of difficulties.entries()) {
    if (difficultyFilter && difficultyFilter !== difficulty) continue;
    const checks: { profile: PlayerProfile; wave: number }[] = [];
    const report = runCampaign({
      strategy,
      seed,
      difficulty,
      throughWave: until,
      maxAttemptsPerWave: 40,
      prepareForBattle: prepare,
      wardAt: (wave, attempt) => wave >= 101 ? [undefined, 7, 12, 16, 20, 10, 25, 30][Math.floor((attempt - 1) / 4) % 8] : undefined,
      shopStrategy: (waveId) =>
        strategy.buy === 'diverse' && waveId <= 100 ? { ...strategy, buy: 'crocodile' } : strategy,
      onVictory: (profile, wave) => {
        if (wave === 100 || wave % 100 === 0 || wave === 998) {
          checks.push({ profile, wave });
          if (checkpointPath && strategy.name === 'krokodil' && [100, 500, 998].includes(wave)) {
            const name = `Próba ${wave + 1} · ${difficulty}`;
            const sample = {
              ...profile,
              name,
              profileId: `multiverse-preview-${wave}-${difficulty}`,
              currentWave: wave + 1,
              unlockedWave: wave + 1,
              settings: { ...profile.settings, battleSpeed: 3 as const },
            };
            writeFileSync(
              resolve(checkpointPath, `wave-${wave + 1}-${difficulty}.json`),
              serializeEnvelope(sample),
            );
          }
        }
      },
    });
    const checkpointArmies = checks.map(({ profile, wave }) => ({
      wave,
      ranks: rankSummary(profile),
      upgrades: profile.upgrades,
      coins: profile.coins,
    }));
    console.log(
      JSON.stringify({
        strategy: strategy.name,
        difficulty,
        finalWave: report.finalWave,
        defeats: report.defeats,
        blockedWave: report.blockedWave,
        army: report.army,
        cliff: report.difficultyCliff,
      }),
    );
    campaigns.push({ ...report, checkpointArmies });
    for (const { profile, wave } of checks) {
      const probe = wave === 998 ? 999 : wave + 1;
      if (probe > until) continue;
      for (let index = 0; index < samples; index++) {
        const sample = prepare(
          { ...profile, profileId: `audit-${strategy.name}-${seed}-${index}` },
          probe,
          index,
        );
        const encounter = resolveWave(sample, probe)!;
        const initial = createBattleState(
          sample.characters,
          encounter,
          campaignBattleSeed(sample, probe, 1),
          difficulty,
          sample.upgrades,
          sample.settings.commanderTactic,
        );
        const { state } = runBattleToCompletion(initial, undefined, (current) =>
          current.elapsedSec >= 12 ? raiseGuardianWard(current) : current,
        );
        audits.push({
          strategy: strategy.name,
          difficulty,
          probe,
          index,
          tactic: sample.settings.commanderTactic,
          outcome: state.status,
          seconds: Math.round(state.elapsedSec),
          event: encounter.multiverse?.event,
        });
      }
    }
  }
}
mkdirSync(dirname(resultPath), { recursive: true });
writeFileSync(resultPath, JSON.stringify({ campaigns, audits }, null, 2));
console.log(`${campaigns.length} kampány, ${audits.length} mintacsata. ${resultPath}`);
