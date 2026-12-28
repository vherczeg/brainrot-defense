import type { PlayerProfile } from '../domain/types';

export function campaignBattleSeed(
  profile: Pick<PlayerProfile, 'profileId' | 'coins'>,
  waveId: number,
  attempt: number,
): number {
  const input = `${profile.profileId}:${waveId}:${attempt}:${profile.coins}`;
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}
