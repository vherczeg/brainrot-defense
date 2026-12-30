import {
  EMPTY_LEGENDARY_PROGRESS,
  maxRankForProfile,
  recordLegendaryRanks,
} from './legendaryProgress';
import { fail, ok, type CharacterInstance, type PlayerProfile, type Result } from './types';

export const FIRST_STAR_DURATION_MS = 10_000;
export const STAR_DURATION_MS = 5_000;
export const MIN_STAR_WAVE_GAP = 20;

function roll(profileId: string, previous: number, possibilities: number): number {
  let hash = 2166136261;
  for (const char of `${profileId}:lucky-star:${previous}`) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  return (hash >>> 0) % possibilities;
}

export function isLuckyStarWave(profileId: string, wave: number): boolean {
  let scheduled = 5 + roll(profileId, 0, 5);
  while (scheduled < wave) {
    scheduled += MIN_STAR_WAVE_GAP + roll(profileId, scheduled, 12);
  }
  return scheduled === wave;
}

export function offerLuckyStar(profile: PlayerProfile, now: number): PlayerProfile {
  const { currentWave: wave, profileId, completedWaves } = profile;
  const progress = profile.legendaryProgress ?? EMPTY_LEGENDARY_PROGRESS;
  if (
    completedWaves.includes(wave) ||
    !isLuckyStarWave(profileId, wave) ||
    (progress.star && wave - progress.star.wave < MIN_STAR_WAVE_GAP) ||
    !profile.characters.some(({ mergeRank }) => mergeRank < maxRankForProfile(profile))
  )
    return profile;
  const first = progress.star === undefined;
  return {
    ...profile,
    lastSavedAt: now,
    legendaryProgress: {
      ...progress,
      star: {
        wave,
        expiresAt: now + (first ? FIRST_STAR_DURATION_MS : STAR_DURATION_MS),
        first,
        used: false,
      },
    },
  };
}

export function keepLuckyStarHistory(
  restored: PlayerProfile,
  existing: PlayerProfile,
): PlayerProfile {
  const local = existing.legendaryProgress;
  const localStar = local?.star;
  if (restored.profileId !== existing.profileId || !local || !localStar) return restored;
  const progress = restored.legendaryProgress ?? EMPTY_LEGENDARY_PROGRESS;
  const incoming = progress.star;
  const starsUsed = Math.max(progress.starsUsed, local.starsUsed);
  let star = incoming && incoming.wave > localStar.wave ? incoming : localStar;
  if (incoming?.wave === localStar.wave) {
    star = {
      ...localStar,
      expiresAt: Math.min(incoming.expiresAt, localStar.expiresAt),
      used: incoming.used || localStar.used,
    };
  }
  if (star.first && starsUsed !== Number(star.used)) star = { ...star, first: false };
  return {
    ...restored,
    lastSavedAt: Math.max(restored.lastSavedAt, existing.lastSavedAt),
    legendaryProgress: { ...progress, starsUsed, star },
  };
}

export function claimLuckyStar(
  profile: PlayerProfile,
  characterId: string,
  now: number,
): Result<{ profile: PlayerProfile; promoted: CharacterInstance }> {
  const progress = profile.legendaryProgress;
  const star = progress?.star;
  if (
    !progress ||
    !star ||
    star.used ||
    star.wave !== profile.currentWave ||
    now >= star.expiresAt ||
    profile.completedWaves.includes(star.wave)
  )
    return fail('star-unavailable');
  const character = profile.characters.find(({ id }) => id === characterId);
  if (!character) return fail('not-found', characterId);
  if (character.mergeRank >= maxRankForProfile(profile)) return fail('max-rank');
  const promoted = { ...character, mergeRank: character.mergeRank + 1 };
  const next = recordLegendaryRanks({
    ...profile,
    lastSavedAt: now,
    characters: profile.characters.map((unit) => (unit.id === characterId ? promoted : unit)),
    legendaryProgress: {
      ...progress,
      starsUsed: progress.starsUsed + 1,
      star: { ...star, used: true },
    },
  });
  return ok({ profile: next, promoted });
}
