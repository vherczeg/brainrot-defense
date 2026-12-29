import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Difficulty } from '../src/game/domain/types';
import { runCampaign, type SimulationReport, type Strategy, type WaveReport } from './campaignSim';

const REPORT_PATH = resolve(process.env.BALANCE_REPORT ?? 'test-results/balance-report.json');

const STRATEGIES: readonly Strategy[] = [
  {
    name: 'early-merge',
    buy: 'mixed',
    merge: 'aggressive',
    start: 'new',
    reserveCoins: 0,
  },
  {
    name: 'mirror-two',
    buy: 'mixed',
    merge: 'late',
    start: 'new',
    reserveCoins: 1000,
    minArmy: 8,
    upgradeReserveFactor: 3,
    expansion: { firstWave: 35, target: 2 },
  },
  {
    name: 'mirror-six',
    buy: 'crocodile',
    merge: 'late',
    start: 'new',
    reserveCoins: 1000,
    minArmy: 10,
    upgradeReserveFactor: 6,
    expansion: { firstWave: 30, target: 6 },
    replayFarm: { waveId: 90, times: 120 },
  },
  {
    name: 'beginner-wide',
    buy: 'mixed',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 6,
    upgradeReserveFactor: 2,
  },
  {
    name: 'casual-kid',
    buy: 'mixed',
    merge: 'board-fill',
    start: 'new',
    reserveCoins: 0,
    minArmy: 8,
    upgradeReserveFactor: 2,
  },
  {
    name: 'crocodile-focus',
    buy: 'crocodile',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 8,
    upgradeReserveFactor: 2,
  },
  {
    name: 'scorpion-focus',
    buy: 'scorpion',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 4,
    upgradeReserveFactor: 2,
  },
  {
    name: 'rhino-tank',
    buy: 'rhino',
    merge: 'board-fill',
    start: 'new',
    reserveCoins: 0,
    minArmy: 6,
    upgradeReserveFactor: 2,
  },
  {
    name: 'owl-support',
    buy: 'owl',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 4,
    upgradeReserveFactor: 2,
  },
  {
    name: 'optimized-elite',
    buy: 'crocodile',
    merge: 'late',
    start: 'new',
    reserveCoins: 100,
    minArmy: 10,
    upgradeReserveFactor: 2,
  },
  {
    name: 'replay-farmer-9',
    buy: 'mixed',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 8,
    upgradeReserveFactor: 2,
    replayFarm: { waveId: 9, times: 10 },
  },
  {
    name: 'replay-farmer-15',
    buy: 'mixed',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 8,
    upgradeReserveFactor: 2,
    replayFarm: { waveId: 15, times: 10 },
  },
  {
    name: 'legacy-save',
    buy: 'mixed',
    merge: 'late',
    start: 'legacy',
    reserveCoins: 0,
    minArmy: 8,
    upgradeReserveFactor: 2,
  },
  {
    name: 'mixed-guardians',
    buy: 'roles',
    merge: 'late',
    start: 'new',
    reserveCoins: 0,
    minArmy: 7,
    upgradeReserveFactor: 2,
    useWard: true,
  },
];

interface DifficultyRun {
  readonly difficulty: Difficulty;
  readonly seeds: number;
}

function parseArgs(): { seedsPerStrategy: number; runs: readonly DifficultyRun[] } {
  const seedsPerStrategy = Number(process.env.BALANCE_SEEDS ?? '20');
  const difficultyArg = process.env.BALANCE_DIFFICULTIES ?? 'normal';
  const difficulties = difficultyArg.split(',').filter(Boolean) as Difficulty[];
  return {
    seedsPerStrategy,
    runs: difficulties.map((difficulty) => ({ difficulty, seeds: seedsPerStrategy })),
  };
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const lower = sorted[Math.floor((sorted.length - 1) / 2)]!;
  const upper = sorted[Math.floor(sorted.length / 2)]!;
  return Number(((lower + upper) / 2).toFixed(2));
}

function analyze(reports: readonly SimulationReport[]) {
  const perWave = new Map<number, WaveReport[]>();
  const surpriseWaves = new Map<number, number>();
  const completions: string[] = [];
  const blockedRuns: { name: string; difficulty: Difficulty; wave: number; defeats: number }[] = [];

  for (const report of reports) {
    if (!report.blocked) {
      completions.push(`${report.name}@${report.difficulty}`);
    } else if (report.blockedWave !== null) {
      blockedRuns.push({
        name: report.name,
        difficulty: report.difficulty,
        wave: report.blockedWave,
        defeats: report.defeats,
      });
    }
    for (const wave of report.waves) {
      const attempts = perWave.get(wave.waveId) ?? [];
      attempts.push(wave);
      perWave.set(wave.waveId, attempts);
    }
    for (const waveId of report.surpriseBossWaves) {
      surpriseWaves.set(waveId, (surpriseWaves.get(waveId) ?? 0) + 1);
    }
  }

  const waveStats = [...perWave.entries()]
    .map(([waveId, fights]) => {
      const victories = fights.filter(({ attempts, defeats }) => attempts > defeats);
      const total = fights.length;
      const avg = fights.reduce((sum, fight) => sum + fight.defeats, 0) / total;
      const attemptsAvg = fights.reduce((sum, fight) => sum + fight.attempts, 0) / total;
      return {
        waveId,
        samples: total,
        victories: victories.length,
        firstTryWins: victories.filter((fight) => fight.attempts === 1).length,
        medianVictoryHpPct: median(victories.map((fight) => fight.remainingHpPct * 100)),
        medianVictorySeconds: median(victories.map((fight) => fight.durationSec)),
        avgDefeats: Number(avg.toFixed(2)),
        maxDefeats: Math.max(...fights.map((fight) => fight.defeats)),
        avgAttempts: Number(attemptsAvg.toFixed(2)),
        heavyLosses: fights.filter((fight) => fight.defeats >= 20).length,
      };
    })
    .sort((a, b) => a.waveId - b.waveId);

  const totalDefeats = reports.reduce((sum, report) => sum + report.defeats, 0);
  const difficultyGroups = new Map<Difficulty, { total: number; completed: number }>();
  for (const report of reports) {
    const group = difficultyGroups.get(report.difficulty) ?? { total: 0, completed: 0 };
    group.total += 1;
    if (!report.blocked) group.completed += 1;
    difficultyGroups.set(report.difficulty, group);
  }

  return {
    totalRuns: reports.length,
    completedRuns: completions.length,
    blockedRuns,
    totalDefeats,
    runs: reports.map((report) => ({
      strategy: report.name,
      profileId: report.profileId,
      difficulty: report.difficulty,
      finalWave: report.finalWave,
      blockedWave: report.blockedWave,
      defeats: report.defeats,
      coins: report.coins,
      earned: report.earned,
      spent: report.spent,
      expansionCells: report.expansionCells,
    })),
    difficultyGroups: [...difficultyGroups.entries()].map(([difficulty, group]) => ({
      difficulty,
      ...group,
    })),
    waveStats,
    surpriseWaves: [...surpriseWaves.entries()].map(([waveId, count]) => ({ waveId, count })),
    warnings: waveStats.filter((wave) => wave.maxDefeats >= 40 && wave.heavyLosses > 2),
  };
}

async function main(): Promise<void> {
  const { runs } = parseArgs();
  const reports: SimulationReport[] = [];
  let index = 0;
  const totalRuns = runs.reduce((sum, run) => sum + run.seeds * STRATEGIES.length, 0);
  console.log(
    `Balance suite: ${totalRuns} runs (${STRATEGIES.length} strategies × ${runs
      .map((run) => `${run.seeds}×${run.difficulty}`)
      .join(', ')})`,
  );
  const startedAt = Date.now();

  for (const run of runs) {
    for (const strategy of STRATEGIES) {
      for (let seed = 1; seed <= run.seeds; seed += 1) {
        index += 1;
        const report = runCampaign({
          strategy,
          seed,
          difficulty: run.difficulty,
          maxAttemptsPerWave: 60,
        });
        reports.push(report);
        if (index % 25 === 0 || index === totalRuns) {
          const elapsed = ((Date.now() - startedAt) / 1000).toFixed(0);
          console.log(`  ${index}/${totalRuns} runs (${elapsed}s)`);
        }
      }
    }
  }

  const analysis = analyze(reports);
  console.log(`\nBefejezve: ${analysis.completedRuns}/${analysis.totalRuns} végigjátszás.`);
  for (const group of analysis.difficultyGroups) {
    console.log(`  ${group.difficulty}: ${group.completed}/${group.total} teljesítve`);
  }
  if (analysis.blockedRuns.length > 0) {
    console.log('\nElakadások:');
    for (const blocked of analysis.blockedRuns.slice(0, 20)) {
      console.log(`  ${blocked.name} (${blocked.difficulty}): ${blocked.wave}. hullám`);
    }
  }
  if (analysis.warnings.length > 0) {
    console.log('\nNehéz hullámok (max >= 40 vereség, több futásban is):');
    for (const wave of analysis.warnings) {
      console.log(
        `  ${wave.waveId}. hullám: átlag ${wave.avgDefeats} vereség, max ${wave.maxDefeats}`,
      );
    }
  }

  mkdirSync(dirname(REPORT_PATH), { recursive: true });
  writeFileSync(REPORT_PATH, `${JSON.stringify(analysis, null, 2)}\n`);
  console.log(`\nRiport: ${REPORT_PATH}`);
}

void main();
