import type { BattleState } from '../simulation/types';
import type { CharacterInstance, PlayerProfile, WaveDefinition } from './types';

const objectives = [
  { id: 'without-ward', title: 'Pajzs nélkül', detail: 'Győzz az Őrzőpajzs használata nélkül.' },
  { id: 'keep-everyone', title: 'Épségben haza', detail: 'Legalább három harcossal indulj, és minden védőd élje túl a győzelmet.' },
  { id: 'mixed-squad', title: 'Vegyes osztag', detail: 'Győzz úgy, hogy legalább három különböző típusú védőd életben marad.' },
] as const;

const FIRST_MISSION_WAVE = 5;

export type FieldMission = (typeof objectives)[number] & { readonly rewardCoins: number };

export interface FieldMissionResult {
  readonly mission: FieldMission;
  readonly completed: boolean;
  readonly rewardCoins: number;
}

export function fieldMissionForWave(
  profile: Pick<PlayerProfile, 'currentWave' | 'completedWaves'>,
  wave: Pick<WaveDefinition, 'id' | 'rewardCoins'>,
): FieldMission | undefined {
  if (
    wave.id < FIRST_MISSION_WAVE ||
    wave.id !== profile.currentWave ||
    profile.completedWaves.includes(wave.id)
  ) {
    return undefined;
  }
  const objective = objectives[(wave.id - FIRST_MISSION_WAVE) % objectives.length]!;
  return { ...objective, rewardCoins: Math.max(1, Math.floor(wave.rewardCoins / 5)) };
}

export function canAcceptFieldMission(
  mission: FieldMission,
  characters: readonly Pick<CharacterInstance, 'typeId'>[],
): boolean {
  switch (mission.id) {
    case 'without-ward':
      return characters.length > 0;
    case 'keep-everyone':
      return characters.length >= 3;
    case 'mixed-squad':
      return new Set(characters.map(({ typeId }) => typeId)).size >= 3;
  }
}

export function fieldMissionCompleted(
  mission: FieldMission,
  state: Pick<BattleState, 'status' | 'units' | 'guardianExpiresAt'>,
): boolean {
  if (state.status !== 'victory') return false;
  switch (mission.id) {
    case 'without-ward':
      return state.guardianExpiresAt === undefined;
    case 'keep-everyone': {
      const defenders = state.units.filter(({ team }) => team === 'ally');
      return defenders.length >= 3 && defenders.every(({ alive }) => alive);
    }
    case 'mixed-squad':
      return new Set(state.units
        .filter(({ team, alive }) => team === 'ally' && alive)
        .map(({ typeId }) => typeId)).size >= 3;
  }
}
