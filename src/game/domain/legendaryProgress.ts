import {
  CAMPAIGN_MAX_MERGE_RANK,
  FIRST_MULTIVERSE_WAVE,
  MAX_ARMY_SIZE,
  MAX_MERGE_RANK,
  type PlayerProfile,
} from './types';

export interface LuckyStarOffer {
  readonly wave: number;
  readonly expiresAt: number;
  readonly first: boolean;
  readonly used: boolean;
}

export interface LegendaryProgress {
  readonly starsUsed: number;
  readonly bestRank: number;
  readonly mythicArmy: boolean;
  readonly star?: LuckyStarOffer;
}

export const EMPTY_LEGENDARY_PROGRESS: LegendaryProgress = {
  starsUsed: 0,
  bestRank: 0,
  mythicArmy: false,
};

export function maxRankForProfile(profile: Pick<PlayerProfile, 'currentWave'>): number {
  return profile.currentWave >= FIRST_MULTIVERSE_WAVE ? MAX_MERGE_RANK : CAMPAIGN_MAX_MERGE_RANK;
}

export function recordLegendaryRanks(profile: PlayerProfile): PlayerProfile {
  const prior = profile.legendaryProgress ?? EMPTY_LEGENDARY_PROGRESS;
  const rank = profile.characters.reduce(
    (best, unit) => Math.max(best, unit.mergeRank),
    prior.bestRank,
  );
  const bestRank = rank >= CAMPAIGN_MAX_MERGE_RANK ? rank : 0;
  const mythicArmy =
    prior.mythicArmy ||
    (profile.characters.length === MAX_ARMY_SIZE &&
      profile.characters.every(({ mergeRank }) => mergeRank === MAX_MERGE_RANK));
  if (bestRank === prior.bestRank && mythicArmy === prior.mythicArmy) return profile;
  return { ...profile, legendaryProgress: { ...prior, bestRank, mythicArmy } };
}

export function rankAchievementName(rank: number): string | undefined {
  switch (rank) {
    case 10:
      return 'Arany hadvezér';
    case 11:
      return 'Legendás hadsereg';
    case 12:
      return 'Mitikus hatalom';
    default:
      return undefined;
  }
}
