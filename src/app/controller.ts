import { SoundManager, type SoundName } from '../audio/soundManager';
import {
  markTutorialSeen,
  mergeCharacters,
  moveCharacter,
  purchaseCharacter,
  purchaseExpansion,
  purchaseUpgrade,
  resolveBattleRewards,
  resolveDefeatRewards,
  sellCharacter,
  swapCharacters,
  undoMerge,
  updateSettings,
  type BattleLevelUp,
  type MergeUndo,
} from '../game/commands/profileCommands';
import { canMergeCharacters, CHARACTER_DEFINITIONS, sellRefund } from '../game/domain/characters';
import { claimLuckyStar, keepLuckyStarHistory, offerLuckyStar } from '../game/domain/luckyStar';
import { maxRankForProfile, rankAchievementName, recordLegendaryRanks, type LuckyStarOffer } from '../game/domain/legendaryProgress';
import { characterLevelFromXp, MAX_CHARACTER_XP } from '../game/domain/progression';
import {
  characterAt,
  emptyAlliedCells,
  playableAlliedCellCount,
  unlockedExpansionColumns,
} from '../game/domain/grid';
import { createInitialProfile, DEFAULT_SOUND_VOLUME } from '../game/domain/state';
import { encounterBosses } from '../game/domain/bossEncounter';
import {
  canAcceptFieldMission,
  fieldMissionCompleted,
  fieldMissionForWave,
  type FieldMissionResult,
} from '../game/domain/fieldMissions';
import { getWaveForProfile } from '../game/domain/waves';
import {
  CAMPAIGN_MAX_MERGE_RANK,
  FIRST_MULTIVERSE_WAVE,
  LAST_MULTIVERSE_WAVE,
  MAX_COINS,
  MAX_DEFEAT_XP_REWARDS,
  MAX_PROFILES,
  TOTAL_WAVES,
  type BattleSpeed,
  type CharacterInstance,
  type CharacterTypeId,
  type CommandErrorCode,
  type Difficulty,
  type GamePhase,
  type GameScreen,
  type GameSettings,
  type PlayerProfile,
  type Result,
  type UpgradeKind,
  type WaveEnemyConfig,
} from '../game/domain/types';
import { resolveWave } from '../game/domain/mirrorInvasion';
import { createBattleState } from '../game/simulation/battle';
import type { BattleReport } from '../game/simulation/battleReport';
import { recordMultiverseBattle } from '../game/domain/multiverseRecords';
import { campaignBattleSeed } from '../game/simulation/battleSeed';
import { BattleSession, type BattleRenderFrame } from '../game/simulation/battleSession';
import type { BattleEvent, BattleState } from '../game/simulation/types';
import { t, type TranslationKey, type TranslationVars } from '../localization';
import { parseProfileFromImport, serializeEnvelope } from '../persistence/import-export/saveCodec';
import type { ProfileRepository, ProfileSummary } from '../persistence/indexeddb/profileRepository';
import { ProfileWriteQueue } from './profileWriteQueue';
import { WebLocksProfileSessionGuard, type ProfileSessionGuard } from './profileSessionGuard';
import { MAX_NAME_LENGTH } from '../persistence/schemas/saveSchema';

export const MAX_UNDO_MERGES = 10;

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'unavailable';
export type ToastTone = 'info' | 'success' | 'error' | 'reward';
export type ModalId =
  'settings' | 'save' | 'tutorial' | 'import-confirm' | 'surrender' | 'sell-confirm' | 'practice' | 'trophies' | null;

export interface ToastView {
  readonly id: number;
  readonly message: string;
  readonly tone: ToastTone;
}

export interface FatalErrorView {
  readonly title: string;
  readonly body: string;
}

export interface BattleHudView {
  readonly waveId: number;
  readonly difficulty: Difficulty;
  readonly elapsedSec: number;
  readonly alliesAlive: number;
  readonly enemiesAlive: number;
  readonly status: 'running' | 'victory' | 'defeat';
  readonly paused: boolean;
  readonly speed: BattleSpeed;
  readonly guardianUsed: boolean;
  readonly specialTimeLimit?: number;
}

export interface BattleResultView {
  readonly outcome: 'victory' | 'defeat';
  readonly battleReport?: BattleReport;
  readonly fieldMission?: FieldMissionResult;
  readonly waveId: number;
  readonly difficulty: Difficulty;
  readonly rewardCoins: number;
  readonly comfortCoins: number;
  readonly defeatAidTier: number | null;
  readonly firstCompletion: boolean;
  readonly firstCompletionBonus: number;
  readonly firstBossVictory: boolean;
  readonly completedAllWaves: boolean;
  readonly nextWave: number;
  readonly xpPerUnit: number;
  readonly totalXpAwarded: number;
  readonly levelUps: readonly BattleLevelUp[];
  readonly maxLevelReached: boolean;
  readonly persistenceError: boolean;
  readonly defeatXpCount: number;
  readonly defeatXpLimit: number;
  readonly alliesAlive: number;
  readonly rosterSize: number;
  readonly enemiesAlive: number;
}

export interface PrepView {
  readonly version: number;
  readonly selectedId: string | null;
  readonly characters: readonly CharacterInstance[];
  readonly enemies: readonly WaveEnemyConfig[];
  readonly validMoveCells: readonly { readonly col: number; readonly row: number }[];
  readonly mergeTargets: readonly {
    readonly col: number;
    readonly row: number;
    readonly characterId: string;
  }[];
  readonly reducedMotion: boolean;
  readonly expansionCells: number;
  readonly maxRank: number;
  readonly unlockedExpansionColumns: readonly number[];
}

export interface VisualEvent {
  readonly id: number;
  readonly type: 'star' | 'merge' | 'purchase' | 'expansion' | 'move' | 'sell';
  readonly col: number;
  readonly row: number;
  readonly mergeRank?: number;
}

export interface SellOfferView {
  readonly characterId: string;
  readonly typeId: CharacterTypeId;
  readonly mergeRank: number;
  readonly level: number;
  readonly col: number;
  readonly row: number;
  readonly refund: number;
}

export interface AppSnapshot {
  readonly screen: GameScreen;
  readonly phase: GamePhase;
  readonly loading: boolean;
  readonly storageAvailable: boolean;
  readonly persistenceGranted: boolean | null;
  readonly profiles: readonly ProfileSummary[];
  readonly activeProfile: PlayerProfile | null;
  readonly practiceWaveId: number | null;
  readonly fieldMissionAccepted: boolean;
  readonly selectedCharacterId: string | null;
  readonly modal: ModalId;
  readonly prepVersion: number;
  readonly battle: BattleHudView | null;
  readonly result: BattleResultView | null;
  readonly saveStatus: SaveStatus;
  readonly toast: ToastView | null;
  readonly fatalError: FatalErrorView | null;
  readonly pendingImportName: string | null;
  readonly creatingProfile: boolean;
  readonly undoCount: number;
  readonly sellOffer: SellOfferView | null;
}

interface ControllerOptions {
  readonly repository: ProfileRepository | null;
  readonly now?: () => number;
  readonly requestFrame?: (callback: FrameRequestCallback) => number;
  readonly cancelFrame?: (id: number) => void;
  readonly schedule?: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  readonly cancelSchedule?: (id: ReturnType<typeof setTimeout>) => void;
  readonly sessionGuard?: ProfileSessionGuard;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function makeProfileId(now: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `profile-${now}-${Math.floor(Math.random() * 1_000_000)}`;
}

function errorKey(code: CommandErrorCode): TranslationKey {
  const map: Record<CommandErrorCode, TranslationKey> = {
    'not-found': 'errorNotFound',
    'invalid-cell': 'errorInvalidCell',
    'not-allied-cell': 'errorNotAlliedCell',
    'cell-occupied': 'errorCellOccupied',
    'same-unit': 'errorSameUnit',
    'type-mismatch': 'errorTypeMismatch',
    'rank-mismatch': 'errorRankMismatch',
    'max-rank': 'errorMaxRank',
    'rank-unavailable': 'errorRankUnavailable',
    'star-unavailable': 'errorStarUnavailable',
    'insufficient-coins': 'errorInsufficientCoins',
    'coin-overflow': 'errorCoinOverflow',
    'profile-limit': 'profileLimit',
    'board-full': 'errorBoardFull',
    'invalid-wave': 'errorInvalidWave',
    'already-completed': 'errorAlreadyCompleted',
    'no-army': 'errorNoArmy',
    'invalid-import': 'errorInvalidImport',
    'invalid-character': 'errorInvalidCharacter',
    'invalid-upgrade': 'errorInvalidUpgrade',
    'max-upgrade': 'errorMaxUpgrade',
    'max-expansion': 'errorMaxExpansion',
    'cell-locked': 'errorCellLocked',
    'corrupt-save': 'errorCorruptSave',
    'save-failed': 'errorSaveFailed',
    'unsupported-version': 'errorUnsupportedVersion',
    'storage-unavailable': 'errorStorageUnavailable',
    unknown: 'errorUnknown',
  };
  return map[code];
}

function buildHud(state: BattleState, session: BattleSession): BattleHudView {
  const alliesAlive = state.units.filter((unit) => unit.team === 'ally' && unit.alive).length;
  const enemiesAlive = state.units.filter((unit) => unit.team === 'enemy' && unit.alive).length;
  return {
    waveId: state.waveId,
    difficulty: state.difficulty,
    elapsedSec: state.elapsedSec,
    alliesAlive,
    enemiesAlive,
    status: state.status,
    paused: session.isPaused(),
    speed: session.getSpeed(),
    guardianUsed: state.guardianExpiresAt !== undefined,
    ...(state.multiverse?.timeLimitSec ? { specialTimeLimit: state.multiverse.timeLimitSec } : {}),
  };
}

function summaryOf(profile: PlayerProfile): ProfileSummary {
  return {
    profileId: profile.profileId,
    name: profile.name,
    currentWave: profile.currentWave,
    coins: profile.coins,
    lastSavedAt: profile.lastSavedAt,
    createdAt: profile.createdAt,
    corrupt: false,
  };
}

export class GameController {
  private readonly repository: ProfileRepository | null;
  private readonly sessionGuard: ProfileSessionGuard;
  private readonly now: () => number;
  private readonly requestFrame: (callback: FrameRequestCallback) => number;
  private readonly cancelFrame: (id: number) => void;
  private readonly schedule: (
    callback: () => void,
    delayMs: number,
  ) => ReturnType<typeof setTimeout>;
  private readonly cancelSchedule: (id: ReturnType<typeof setTimeout>) => void;
  private readonly sound = new SoundManager();
  private readonly listeners = new Set<() => void>();

  private screen: GameScreen = 'loading';
  private phase: GamePhase = 'preparation';
  private loading = true;
  private storageAvailable = false;
  private persistenceGranted: boolean | null = null;
  private profiles: readonly ProfileSummary[] = [];
  private profile: PlayerProfile | null = null;
  private selectedId: string | null = null;
  private modal: ModalId = null;
  private prepVersion = 0;
  private battleHud: BattleHudView | null = null;
  private result: BattleResultView | null = null;
  private saveStatus: SaveStatus = 'idle';
  private toast: ToastView | null = null;
  private fatalError: FatalErrorView | null = null;
  private pendingImport: PlayerProfile | null = null;
  private pendingImportName: string | null = null;
  private creatingProfile = false;
  private sellOffer: SellOfferView | null = null;
  private profileChangeToken = 0;

  private expansionPurchaseInFlight = false;

  private toastCounter = 0;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private visualEvents: VisualEvent[] = [];
  private visualEventCounter = 0;
  private readonly writes = new ProfileWriteQueue();
  private undoStack: MergeUndo[] = [];

  private session: BattleSession | null = null;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private pendingLuckyStar: LuckyStarOffer | undefined;
  private endTimer: ReturnType<typeof setTimeout> | null = null;
  private battleAttempt = 0;
  private battleResolved = false;
  private battleFinishing = false;
  private battleRoster: readonly string[] = [];
  private battleWaveId: number | null = null;
  private practiceWaveId: number | null = null;
  private acceptedFieldMissionWave: number | null = null;
  private initialized = false;
  private initializationPromise: Promise<void> | null = null;

  private snapshot: AppSnapshot = this.createSnapshot();

  constructor(options: ControllerOptions) {
    this.repository = options.repository;
    this.sessionGuard = options.sessionGuard ?? new WebLocksProfileSessionGuard();
    this.now = options.now ?? (() => Date.now());
    this.requestFrame =
      options.requestFrame ??
      ((callback) =>
        typeof requestAnimationFrame === 'function' ? requestAnimationFrame(callback) : 0);
    this.cancelFrame =
      options.cancelFrame ??
      ((id) => {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
      });
    this.schedule = options.schedule ?? ((callback, delayMs) => setTimeout(callback, delayMs));
    this.cancelSchedule = options.cancelSchedule ?? ((id) => clearTimeout(id));
    this.sound.setEnabled(true);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): AppSnapshot => this.snapshot;

  private createSnapshot(): AppSnapshot {
    return {
      screen: this.screen,
      phase: this.phase,
      loading: this.loading,
      storageAvailable: this.storageAvailable,
      persistenceGranted: this.persistenceGranted,
      profiles: this.profiles,
      activeProfile: this.profile,
      practiceWaveId: this.practiceWaveId,
      fieldMissionAccepted: this.acceptedFieldMissionWave === this.profile?.currentWave,
      selectedCharacterId: this.selectedId,
      modal: this.modal,
      prepVersion: this.prepVersion,
      battle: this.battleHud,
      result: this.result,
      saveStatus: this.saveStatus,
      toast: this.toast,
      fatalError: this.fatalError,
      pendingImportName: this.pendingImportName,
      creatingProfile: this.creatingProfile,
      undoCount: this.undoStack.length,
      sellOffer: this.sellOffer,
    };
  }

  private emit(): void {
    this.snapshot = this.createSnapshot();
    for (const listener of this.listeners) listener();
  }

  initialize(): Promise<void> {
    if (this.initialized) return Promise.resolve();
    if (this.initializationPromise) return this.initializationPromise;
    this.initializationPromise = this.performInitialize();
    return this.initializationPromise;
  }

  private async performInitialize(): Promise<void> {
    this.loading = true;
    this.screen = 'loading';
    this.emit();

    if (this.repository) {
      const listed = await this.repository.listProfiles();
      if (listed.ok) {
        this.storageAvailable = true;
        this.profiles = listed.value;
      } else {
        this.storageAvailable = false;
        if (listed.detail === 'upgrade-blocked') {
          this.fatalError = {
            title: t('errorUpgradeBlockedTitle'),
            body: t('errorUpgradeBlockedBody'),
          };
        }
      }
    }

    if (this.storageAvailable && this.repository) {
      const activeId = await this.repository.getActiveProfileId();
      let activeProfile: PlayerProfile | null = null;

      if (activeId.ok && activeId.value) {
        const loaded = await this.repository.loadProfile(activeId.value);
        if (loaded.ok) {
          activeProfile = loaded.value;
        } else if (loaded.error === 'not-found') {
          const cleared = await this.repository.setActiveProfileId(null);
          if (!cleared.ok) {
            this.fatalError = {
              title: t('errorStorageTitle'),
              body: t('errorStorageBody'),
            };
          }
        } else {
          this.fatalError = {
            title: t('errorCorruptTitle'),
            body: t('errorCorruptBody'),
          };
        }
      }

      if (!activeProfile && !this.fatalError && this.profiles.length > 0) {
        const firstProfile = this.profiles[0];
        if (firstProfile) {
          const loaded = await this.repository.loadProfile(firstProfile.profileId);
          if (loaded.ok) activeProfile = loaded.value;
          else if (loaded.error !== 'not-found') {
            this.fatalError = {
              title: t('errorLoadTitle'),
              body: t('errorLoadBody'),
            };
          }
        }
      }

      if (!activeProfile && !this.fatalError && this.profiles.length === 0) {
        const created = createInitialProfile({
          profileId: makeProfileId(this.now()),
          reducedMotion: prefersReducedMotion(),
          now: this.now(),
        });
        const session = await this.sessionGuard.acquire(created.profileId);
        if (!session.acquired) {
          this.fatalError = {
            title: t('errorProfileInUseTitle'),
            body: t('errorProfileInUseBody'),
          };
        } else {
          const saved = await this.repository.saveProfileAndActivate(created);
          if (saved.ok) {
            activeProfile = created;
            this.profiles = [summaryOf(created)];
          } else {
            if (session.newlyAcquired) {
              await this.sessionGuard.release(created.profileId);
            }
            this.fatalError = {
              title: t('errorStorageTitle'),
              body: t('errorStorageBody'),
            };
          }
        }
      }

      if (activeProfile) {
        const session = await this.sessionGuard.acquire(activeProfile.profileId);
        if (!session.acquired) {
          this.fatalError = {
            title: t('errorProfileInUseTitle'),
            body: t('errorProfileInUseBody'),
          };
          this.screen = 'error';
        } else {
          await this.sessionGuard.releaseOthers(activeProfile.profileId);
          this.profile = activeProfile;
          this.profiles = this.upsertSummary(activeProfile);
          this.screen = 'menu';
        }
      } else if (this.fatalError) {
        this.screen = 'error';
      } else {
        this.screen = 'profiles';
      }
    } else if (this.fatalError) {
      this.storageAvailable = false;
      this.screen = 'error';
    } else {
      this.storageAvailable = false;
      this.profile = createInitialProfile({
        profileId: makeProfileId(this.now()),
        reducedMotion: prefersReducedMotion(),
        now: this.now(),
      });
      this.profiles = [summaryOf(this.profile)];
      this.saveStatus = 'unavailable';
      this.screen = 'menu';
    }

    this.loading = false;
    this.initialized = true;
    this.syncSound();
    this.emit();

    if (this.storageAvailable && this.repository) {
      void this.repository.requestPersistence().then((granted) => {
        this.persistenceGranted = granted;
        this.emit();
      });
    }
  }

  private upsertSummary(profile: PlayerProfile): readonly ProfileSummary[] {
    const summary = summaryOf(profile);
    const existing = this.profiles.filter((item) => item.profileId !== profile.profileId);
    return [...existing, summary].sort((a, b) => a.createdAt - b.createdAt);
  }

  async refreshProfiles(): Promise<void> {
    if (!this.repository || !this.storageAvailable) return;
    const listed = await this.repository.listProfiles();
    if (listed.ok) {
      this.profiles = listed.value;
      this.emit();
    }
  }

  openProfiles(): void {
    this.practiceWaveId = null;
    void this.refreshProfiles();
    this.screen = 'profiles';
    this.modal = null;
    this.emit();
  }

  closeProfiles(): void {
    this.screen = this.profile ? 'menu' : 'profiles';
    this.emit();
  }

  goToMenu(): void {
    this.stopBattle();
    this.practiceWaveId = null;
    this.screen = 'menu';
    this.phase = 'preparation';
    this.result = null;
    this.selectedId = null;
    this.sellOffer = null;
    this.modal = null;
    this.fatalError = null;
    this.emit();
  }

  enterGame(practiceWaveId: number | null = null): void {
    if (!this.profile) {
      this.openProfiles();
      return;
    }
    if (this.phase === 'battle' ||
      (practiceWaveId !== null && !this.profile.completedWaves.includes(practiceWaveId))) return;
    if (this.phase === 'result') this.stopBattle();
    this.practiceWaveId = practiceWaveId;
    this.acceptedFieldMissionWave = null;
    this.screen = 'game';
    this.phase = 'preparation';
    this.result = null;
    this.selectedId = null;
    this.sellOffer = null;
    this.prepVersion += 1;
    this.modal = this.profile.tutorialSeen || practiceWaveId !== null ? null : 'tutorial';
    this.playSound('click');
    this.emit();
  }

  enterMultiverse(): void {
    const profile = this.profile;
    if (!profile || this.phase === 'battle' || !profile.completedWaves.includes(TOTAL_WAVES)) return;
    this.enterGame();
    if (profile.currentWave < FIRST_MULTIVERSE_WAVE) {
      this.commitProfile({
        ...profile,
        currentWave: FIRST_MULTIVERSE_WAVE,
        unlockedWave: Math.max(profile.unlockedWave, FIRST_MULTIVERSE_WAVE),
        lastSavedAt: this.now(),
      });
    }
  }

  async createProfile(name: string): Promise<void> {
    const cleanName = name.trim().slice(0, MAX_NAME_LENGTH);
    if (cleanName.length === 0) {
      this.showToastKey('profileNameRequired', {}, 'error');
      this.sound.play('error');
      return;
    }
    if (this.creatingProfile) return;
    if (this.profiles.length >= MAX_PROFILES) {
      this.showToastKey('profileLimit', {}, 'error');
      this.sound.play('error');
      return;
    }
    const profile = createInitialProfile({
      name: cleanName,
      profileId: makeProfileId(this.now()),
      reducedMotion: prefersReducedMotion(),
      now: this.now(),
    });

    this.creatingProfile = true;
    this.emit();
    if (this.repository && this.storageAvailable) {
      const session = await this.sessionGuard.acquire(profile.profileId);
      if (!session.acquired) {
        this.creatingProfile = false;
        this.showToastKey('errorProfileInUse', {}, 'error');
        this.sound.play('error');
        this.emit();
        return;
      }
      const repository = this.repository;
      const saved = await this.writes.enqueueBarrier(
        profile.profileId,
        () => repository.saveProfileAndActivate(profile),
        true,
      );
      if (!saved.ok) {
        if (session.newlyAcquired) {
          await this.sessionGuard.release(profile.profileId);
        }
        this.creatingProfile = false;
        this.showToastKey(errorKey(saved.error), {}, 'error');
        this.sound.play('error');
        this.emit();
        return;
      }
      await this.sessionGuard.releaseOthers(profile.profileId);
    } else {
      this.writes.invalidate(profile.profileId);
    }

    this.creatingProfile = false;
    this.undoStack = [];
    this.sellOffer = null;
    this.profile = profile;
    this.profiles = this.upsertSummary(profile);
    this.saveStatus = this.storageAvailable ? 'saved' : 'unavailable';
    this.screen = 'game';
    this.phase = 'preparation';
    this.selectedId = null;
    this.prepVersion += 1;
    this.modal = profile.tutorialSeen ? null : 'tutorial';
    this.syncSound(profile);
    this.showToastKey('profileCreated', {}, 'success');
    this.emit();
  }

  async selectProfile(profileId: string): Promise<void> {
    const summary = this.profiles.find((item) => item.profileId === profileId);
    if (summary?.corrupt) {
      this.showToastKey('profileCorruptHint', {}, 'error');
      return;
    }
    if (this.profile?.profileId === profileId) {
      this.screen = 'menu';
      this.emit();
      return;
    }
    if (!this.repository || !this.storageAvailable) {
      if (this.profile?.profileId === profileId) {
        this.screen = 'menu';
        this.emit();
      }
      return;
    }
    const token = (this.profileChangeToken += 1);
    const repository = this.repository;
    await this.writes.whenIdle();
    if (token !== this.profileChangeToken) return;
    const loaded = await repository.loadProfile(profileId);
    if (token !== this.profileChangeToken) return;
    if (!loaded.ok) {
      this.showToastKey(errorKey(loaded.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    const session = await this.sessionGuard.acquire(profileId);
    if (token !== this.profileChangeToken) {
      if (session.newlyAcquired) {
        await this.sessionGuard.release(profileId);
      }
      return;
    }
    if (!session.acquired) {
      this.showToastKey('errorProfileInUse', {}, 'error');
      this.sound.play('error');
      return;
    }
    const activated = await this.writes.enqueueBarrier(profileId, () =>
      repository.setActiveProfileId(profileId),
    );
    if (token !== this.profileChangeToken) {
      if (session.newlyAcquired) {
        await this.sessionGuard.release(profileId);
      }
      return;
    }
    if (!activated.ok) {
      if (session.newlyAcquired) {
        await this.sessionGuard.release(profileId);
      }
      this.showToastKey(errorKey(activated.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    await this.sessionGuard.releaseOthers(profileId);
    this.undoStack = [];
    this.sellOffer = null;
    this.profile = loaded.value;
    this.profiles = this.upsertSummary(loaded.value);
    this.screen = 'menu';
    this.phase = 'preparation';
    this.selectedId = null;
    this.saveStatus = 'saved';
    this.syncSound(loaded.value);
    this.showToastKey('profileSelected', {}, 'success');
    this.emit();
  }

  async deleteProfile(profileId: string): Promise<void> {
    this.profileChangeToken += 1;
    if (this.repository && this.storageAvailable) {
      const repository = this.repository;
      const deleted = await this.writes.enqueueBarrier(
        profileId,
        () => repository.deleteProfile(profileId),
        true,
      );
      if (!deleted.ok) {
        this.showToastKey(errorKey(deleted.error), {}, 'error');
        return;
      }
    } else {
      this.writes.invalidate(profileId);
    }
    const wasActive = this.profile?.profileId === profileId;
    this.profiles = this.profiles.filter((profile) => profile.profileId !== profileId);
    if (wasActive) {
      await this.sessionGuard.release(profileId);
      this.profile = null;
      this.undoStack = [];
      this.sellOffer = null;
    }
    this.screen = 'profiles';
    this.showToastKey('profileDeleted', {}, 'info');
    this.emit();
  }

  dismissFatalError(): void {
    this.fatalError = null;
    this.screen = this.profile ? 'menu' : 'profiles';
    this.emit();
  }

  openModal(modal: Exclude<ModalId, null>): void {
    if (modal !== 'sell-confirm') this.sellOffer = null;
    this.modal = modal;
    this.emit();
  }

  closeModal(): void {
    if (this.modal === 'tutorial' && this.profile && !this.profile.tutorialSeen) {
      this.markTutorial();
      return;
    }
    if (this.modal === 'sell-confirm') this.sellOffer = null;
    this.modal = null;
    this.emit();
  }

  openTutorial(): void {
    this.modal = 'tutorial';
    this.emit();
  }

  markTutorial(): void {
    if (!this.profile) {
      this.modal = null;
      this.emit();
      return;
    }
    const next = markTutorialSeen(this.profile, this.now());
    this.modal = null;
    this.commitProfile(next, { silent: true });
  }

  private selectCharacterInternal(characterId: string | null): void {
    this.selectedId = characterId;
    this.prepVersion += 1;
    this.emit();
  }

  selectCharacter(characterId: string): void {
    if (this.phase !== 'preparation' || !this.profile) return;
    if (!this.profile.characters.some((character) => character.id === characterId)) return;
    this.sound.play('click');
    this.selectCharacterInternal(characterId);
  }

  handleUnitTap(characterId: string): void {
    if (this.phase !== 'preparation' || !this.profile) return;
    const tapped = this.profile.characters.find((character) => character.id === characterId);
    if (!tapped) {
      this.showToastKey('errorNotFound', {}, 'error');
      return;
    }
    if (this.selectedId === characterId) {
      this.sound.play('click');
      this.selectCharacterInternal(null);
      return;
    }
    this.selectCharacter(characterId);
  }

  handleCellTap(col: number, row: number): void {
    if (this.phase !== 'preparation' || !this.profile) return;
    const occupant = characterAt(this.profile.characters, col, row);
    if (occupant) {
      if (this.selectedId && this.selectedId !== occupant.id) {
        const selected = this.profile.characters.find(
          (character) => character.id === this.selectedId,
        );
        if (selected && canMergeCharacters(selected, occupant, maxRankForProfile(this.profile))) {
          this.performMerge(selected.id, occupant.id);
          return;
        }
      }
      this.handleUnitTap(occupant.id);
      return;
    }
    if (!this.selectedId) return;
    this.performMove(this.selectedId, col, row);
  }

  dragUnitToCell(characterId: string, col: number, row: number): void {
    if (this.phase !== 'preparation' || !this.profile) return;
    const target = characterAt(this.profile.characters, col, row);
    if (!target) {
      this.performMove(characterId, col, row);
      return;
    }
    if (target.id === characterId) {
      this.selectCharacter(characterId);
      return;
    }
    const source = this.profile.characters.find((character) => character.id === characterId);
    if (!source) return;
    if (canMergeCharacters(source, target, maxRankForProfile(this.profile))) {
      this.performMerge(source.id, target.id);
      return;
    }
    const outcome = swapCharacters(this.profile, source.id, target.id, this.now());
    if (!outcome.ok) {
      this.showToastKey(errorKey(outcome.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    this.pushVisualEvent('move', source.col, source.row);
    this.pushVisualEvent('move', target.col, target.row);
    this.sound.play('click');
    this.commitProfile(outcome.value);
  }

  private performMerge(sourceId: string, targetId: string): void {
    if (!this.profile) return;
    const source = this.profile.characters.find((character) => character.id === sourceId) ?? null;
    const target = this.profile.characters.find((character) => character.id === targetId) ?? null;
    const outcome = mergeCharacters(this.profile, sourceId, targetId, this.now());
    if (!outcome.ok) {
      this.showToastKey(errorKey(outcome.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    if (source && target) {
      this.undoStack.push({ source, target, mergedId: outcome.value.merged.id });
      if (this.undoStack.length > MAX_UNDO_MERGES) this.undoStack.shift();
    }
    const definition = CHARACTER_DEFINITIONS[outcome.value.merged.typeId];
    const achievement = this.newRankAchievement(outcome.value.profile);
    this.selectedId = outcome.value.merged.id;
    this.pushVisualEvent(
      'merge',
      outcome.value.merged.col,
      outcome.value.merged.row,
      outcome.value.merged.mergeRank,
    );
    this.sound.play('merge');
    this.commitProfile(outcome.value.profile);
    this.showToastKey(
      achievement ? 'toastRankAchievement' : 'toastMerged',
      { name: definition.nameHu, rank: outcome.value.merged.mergeRank, achievement: achievement ?? '' },
      'success',
    );
  }

  undo(): void {
    if (this.phase !== 'preparation' || !this.profile) return;
    const entry = this.undoStack[this.undoStack.length - 1];
    if (!entry) {
      this.sound.play('error');
      this.showToastKey('toastUndoNothing', {}, 'info');
      return;
    }
    const outcome = undoMerge(this.profile, entry, this.now());
    if (!outcome.ok) {
      this.undoStack.pop();
      this.showToastKey(errorKey(outcome.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    this.undoStack.pop();
    this.selectedId = null;
    this.pushVisualEvent('move', entry.source.col, entry.source.row);
    this.sound.play('click');
    this.showToastKey('toastUndo', {}, 'success');
    this.commitProfile(outcome.value);
  }

  private performMove(characterId: string, col: number, row: number): void {
    if (!this.profile) return;
    const outcome = moveCharacter(this.profile, characterId, col, row, this.now());
    if (!outcome.ok) {
      this.showToastKey(errorKey(outcome.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    if (outcome.value === this.profile) return;
    this.pushVisualEvent('move', col, row);
    this.sound.play('click');
    this.commitProfile(outcome.value);
  }

  purchase(typeId: CharacterTypeId, mergeRank = 1): void {
    if (!this.profile || this.phase !== 'preparation' || (mergeRank > 1 && this.modal)) return;
    const outcome = purchaseCharacter(this.profile, typeId, this.now(), mergeRank);
    if (!outcome.ok) {
      this.showToastKey(errorKey(outcome.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    const purchased = outcome.value.purchased;
    const nextProfile = outcome.value.profile;
    this.selectedId = purchased.id;
    this.pushVisualEvent('purchase', purchased.col, purchased.row);
    this.sound.play('buy');
    const achievement = this.newRankAchievement(nextProfile);
    this.commitProfile(nextProfile);
    this.showToastKey(
      achievement ? 'toastRankAchievement' : mergeRank === 1 ? 'toastPurchased' : 'toastRankPurchased',
      {
        name: CHARACTER_DEFINITIONS[typeId].nameHu,
        rank: mergeRank,
        achievement: achievement ?? '',
        col: purchased.col + 1,
        row: purchased.row + 1,
        coins: nextProfile.coins,
        count: nextProfile.characters.length,
        max: playableAlliedCellCount(nextProfile.expansionCells),
      },
      'success',
    );
  }

  private luckyStarProfile(): PlayerProfile | undefined {
    return this.screen === 'game' && this.phase === 'preparation' && !this.modal &&
      this.practiceWaveId === null ? this.profile ?? undefined : undefined;
  }

  getLuckyStarOffer(): LuckyStarOffer | undefined {
    const profile = this.luckyStarProfile();
    const star = profile?.legendaryProgress?.star;
    return star && star !== this.pendingLuckyStar && star.wave === profile?.currentWave &&
      !profile.completedWaves.includes(star.wave) ? star : undefined;
  }

  offerLuckyStarOnVisibleBoard(): void {
    const profile = this.luckyStarProfile();
    if (!profile) return;
    const next = offerLuckyStar(profile, this.now());
    if (next === profile) return;
    this.pendingLuckyStar = this.storageAvailable ? next.legendaryProgress?.star : undefined;
    this.commitProfile(next, { silent: true });
  }

  useLuckyStar(characterId: string): void {
    const profile = this.luckyStarProfile();
    if (!profile || !this.getLuckyStarOffer()) return;
    const outcome = claimLuckyStar(profile, characterId, this.now());
    if (!outcome.ok) {
      this.showToastKey(errorKey(outcome.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    const { promoted, profile: next } = outcome.value;
    const count = next.legendaryProgress?.starsUsed;
    const achievement = [this.newRankAchievement(next),
      count === 1 ? 'Ábel szerencséje' : count === 10 ? 'A szerencse mestere' : undefined,
    ].filter(Boolean).join(' · ');
    this.selectedId = promoted.id;
    this.undoStack = this.undoStack.filter(({ mergedId }) => mergedId !== promoted.id);
    this.pushVisualEvent('star', promoted.col, promoted.row, promoted.mergeRank);
    this.sound.play('lucky-star');
    this.commitProfile(next);
    this.showToastKey(achievement ? 'toastStarAchievement' : 'toastStarPromoted', {
      name: CHARACTER_DEFINITIONS[promoted.typeId].nameHu,
      from: promoted.mergeRank - 1,
      to: promoted.mergeRank,
      achievement: achievement ?? '',
    }, 'reward');
  }

  private newRankAchievement(next: PlayerProfile): string | undefined {
    const previous = this.profile ? recordLegendaryRanks(this.profile).legendaryProgress : undefined;
    const progress = next.legendaryProgress;
    if (!progress) return undefined;
    if (progress.mythicArmy && !previous?.mythicArmy) return 'Mitikus sereg';
    return progress.bestRank > (previous?.bestRank ?? 0) ? rankAchievementName(progress.bestRank) : undefined;
  }

  purchaseUpgrade(kind: UpgradeKind): void {
    if (!this.profile || this.phase !== 'preparation') return;
    const outcome = purchaseUpgrade(this.profile, kind, this.now());
    if (!outcome.ok) {
      this.showToastKey(errorKey(outcome.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    this.sound.play('buy');
    this.showToastKey(
      'toastUpgradePurchased',
      {
        name: t(`upgrade${kind === 'army-attack' ? 'AttackName' : 'HpName'}`),
        level: outcome.value.level,
        coins: outcome.value.profile.coins,
      },
      'success',
    );
    this.commitProfile(outcome.value.profile);
  }

  purchaseExpansion(): void {
    if (!this.profile || this.phase !== 'preparation') return;
    // Idempotency guard: a single physical tap/click can be delivered as a burst of
    // duplicate events in the same task (touch + pointer + click). The purchase command is
    // atomic, but only the first invocation of this burst may run; the guard resets on the
    // next microtask so legitimate consecutive purchases (separate user actions) still work.
    if (this.expansionPurchaseInFlight) return;
    this.expansionPurchaseInFlight = true;
    queueMicrotask(() => {
      this.expansionPurchaseInFlight = false;
    });
    const outcome = purchaseExpansion(this.profile, this.now());
    if (!outcome.ok) {
      this.showToastKey(errorKey(outcome.error), {}, 'error');
      this.sound.play('error');
      return;
    }
    this.sound.play('buy');
    this.pushVisualEvent('expansion', outcome.value.unlockedColumn, 5);
    this.showToastKey(
      'toastExpansionPurchased',
      {
        count: outcome.value.expansionCells,
        coins: outcome.value.profile.coins,
      },
      'success',
    );
    this.commitProfile(outcome.value.profile);
  }

  requestSell(characterId?: string): void {
    if (this.phase !== 'preparation' || !this.profile) return;
    const targetId = characterId ?? this.selectedId;
    if (!targetId || targetId !== this.selectedId) {
      this.sound.play('error');
      this.showToastKey('toastSellNoSelection', {}, 'info');
      return;
    }
    const character = this.profile.characters.find((unit) => unit.id === targetId);
    if (!character) {
      this.sound.play('error');
      this.showToastKey('errorNotFound', {}, 'error');
      return;
    }
    this.sellOffer = {
      characterId: character.id,
      typeId: character.typeId,
      mergeRank: character.mergeRank,
      level: characterLevelFromXp(character.totalXp),
      col: character.col,
      row: character.row,
      refund: sellRefund(character.typeId, character.mergeRank),
    };
    this.modal = 'sell-confirm';
    this.sound.play('click');
    this.emit();
  }

  cancelSell(): void {
    if (!this.sellOffer && this.modal !== 'sell-confirm') return;
    this.sellOffer = null;
    this.modal = null;
    this.sound.play('click');
    this.emit();
  }

  confirmSell(): void {
    if (this.phase !== 'preparation' || !this.profile) {
      this.sellOffer = null;
      if (this.modal === 'sell-confirm') this.modal = null;
      this.emit();
      return;
    }
    const offer = this.sellOffer;
    this.sellOffer = null;
    if (!offer) {
      if (this.modal === 'sell-confirm') this.modal = null;
      this.emit();
      return;
    }
    this.modal = null;
    const outcome = sellCharacter(this.profile, offer.characterId, this.now());
    if (!outcome.ok) {
      this.sound.play('error');
      this.showToastKey(errorKey(outcome.error), {}, 'error');
      this.emit();
      return;
    }
    const sold = outcome.value.sold;
    this.undoStack = [];
    if (this.selectedId === sold.id) this.selectedId = null;
    this.pushVisualEvent('sell', sold.col, sold.row);
    this.sound.play('reward');
    this.showToastKey(
      'toastSold',
      {
        name: CHARACTER_DEFINITIONS[sold.typeId].nameHu,
        coins: outcome.value.refund,
        count: outcome.value.profile.characters.length,
        max: playableAlliedCellCount(outcome.value.profile.expansionCells),
      },
      'success',
    );
    this.commitProfile(outcome.value.profile);
  }

  setDifficulty(difficulty: Difficulty): void {
    if (!this.profile || this.phase !== 'preparation') return;
    if (this.profile.settings.difficulty === difficulty) return;
    const next = updateSettings(this.profile, { difficulty }, this.now());
    this.commitProfile(next);
    this.sound.play('click');
  }

  updateSettings(settings: Partial<GameSettings>): void {
    if (!this.profile) return;
    const next = updateSettings(this.profile, settings, this.now());
    this.syncSound(next);
    this.commitProfile(next, { silent: true });
    if (this.session) {
      this.session.setSpeed(next.settings.battleSpeed);
      this.battleHud = buildHud(this.session.getState(), this.session);
      this.emit();
    }
  }

  toggleFieldMission(): void {
    const profile = this.profile;
    if (!profile || this.screen !== 'game' || this.phase !== 'preparation' ||
        this.practiceWaveId !== null || this.modal) return;
    const wave = getWaveForProfile(profile.profileId, profile.currentWave);
    const mission = wave && fieldMissionForWave(profile, wave);
    if (!mission) return;
    if (this.acceptedFieldMissionWave === profile.currentWave) {
      this.acceptedFieldMissionWave = null;
    } else {
      if (!canAcceptFieldMission(mission, profile.characters)) return;
      this.acceptedFieldMissionWave = profile.currentWave;
    }
    this.emit();
  }

  startBattle(): void {
    if (!this.profile || this.phase !== 'preparation') return;
    if (this.profile.characters.length === 0) {
      this.showToastKey('errorNoArmy', {}, 'error');
      this.sound.play('error');
      return;
    }
    const wave = resolveWave(this.profile, this.practiceWaveId ?? this.profile.currentWave);
    if (!wave) {
      this.showToastKey('errorInvalidWave', {}, 'error');
      return;
    }
    this.battleAttempt += 1;
    this.undoStack = [];
    const seed = campaignBattleSeed(this.profile, wave.id, this.battleAttempt);
    const state = createBattleState(
      this.profile.characters,
      wave,
      seed,
      this.profile.settings.difficulty,
      this.profile.upgrades,
      this.profile.settings.commanderTactic,
    );
    this.session = new BattleSession(state, this.profile.settings.battleSpeed);
    this.phase = 'battle';
    this.result = null;
    this.selectedId = null;
    this.battleResolved = false;
    this.battleFinishing = false;
    this.sellOffer = null;
    this.battleRoster = this.profile.characters.map((character) => character.id);
    this.battleWaveId = wave.id;
    this.lastFrameTime = 0;
    this.battleHud = buildHud(state, this.session);
    this.sound.play(encounterBosses(wave).length ? 'boss' : 'click');
    this.emit();
    this.startBattleLoop();
  }

  useGuardianWard(): void {
    if (this.phase !== 'battle' || !this.session?.useGuardianWard()) return;
    this.battleHud = buildHud(this.session.getState(), this.session);
    this.sound.play('merge');
    this.emit();
  }

  private startBattleLoop(): void {
    this.stopBattleLoop();
    if (typeof this.requestFrame !== 'function') return;
    this.rafId = this.requestFrame(this.battleLoop);
  }

  private battleLoop = (time: number): void => {
    this.rafId = null;
    const session = this.session;
    if (!session || this.phase !== 'battle' || session.isPaused()) return;
    if (this.lastFrameTime === 0) this.lastFrameTime = time;
    const delta = Math.max(0, time - this.lastFrameTime);
    this.lastFrameTime = time;
    session.advance(delta);
    const state = session.getState();
    const hud = buildHud(state, session);

    const shouldEmitHud =
      !this.battleHud ||
      Math.floor(hud.elapsedSec * 10) !== Math.floor(this.battleHud.elapsedSec * 10) ||
      hud.status !== this.battleHud.status ||
      hud.alliesAlive !== this.battleHud.alliesAlive ||
      hud.enemiesAlive !== this.battleHud.enemiesAlive ||
      hud.paused !== this.battleHud.paused ||
      hud.speed !== this.battleHud.speed;
    if (shouldEmitHud) {
      this.battleHud = hud;
      this.emit();
    }

    if (state.status !== 'running') {
      this.scheduleBattleEnd(state.status);
      return;
    }
    this.rafId = this.requestFrame(this.battleLoop);
  };

  private scheduleBattleEnd(status: 'victory' | 'defeat'): void {
    if (this.battleResolved) return;
    this.battleResolved = true;
    this.stopBattleLoop();
    const reduced = this.profile?.settings.reducedMotion || prefersReducedMotion();
    const state = this.session?.getState();
    const major = state?.multiverse
      ? Boolean(state.multiverse.event || state.multiverse.finale)
      : state?.units.some((unit) => unit.isBoss);
    const delay = reduced ? 150 : status === 'victory' && major ? 930 : 430;
    this.endTimer = this.schedule(() => {
      this.endTimer = null;
      this.finishBattle(status);
    }, delay);
    if (this.session) {
      this.battleHud = buildHud(this.session.getState(), this.session);
      this.emit();
    }
  }

  private finishBattle(status: 'victory' | 'defeat'): void {
    if (!this.profile || this.phase !== 'battle' || this.battleFinishing) return;
    this.battleFinishing = true;
    if (this.modal === 'surrender') this.modal = null;
    const waveId = this.battleWaveId ?? this.practiceWaveId ?? this.profile.currentWave;
    const difficulty = this.session?.getState().difficulty ?? this.profile.settings.difficulty;
    const profileToken = this.profileChangeToken;
    const battleReport = this.session?.getReport();
    const playedWave = getWaveForProfile(this.profile.profileId, waveId);
    const mission = this.practiceWaveId === null && this.acceptedFieldMissionWave === waveId &&
      playedWave ? fieldMissionForWave(this.profile, playedWave) : undefined;
    const finalState = this.session?.getState();
    const missionCompleted = Boolean(mission && finalState && fieldMissionCompleted(mission, finalState));
    const summary = {
      ...(battleReport ? { battleReport } : {}),
      alliesAlive: this.battleHud?.alliesAlive ?? 0,
      rosterSize: this.battleRoster.length,
      enemiesAlive: this.battleHud?.enemiesAlive ?? 0,
    };
    if (status === 'victory') {
      const { profileId, completedWaves } = this.profile;
      const bosses = encounterBosses(playedWave);
      const resolved = resolveBattleRewards(this.profile, waveId, this.battleRoster, this.now());
      if (!resolved.ok) {
        this.battleFinishing = false;
        this.result = {
          outcome: 'victory',
          waveId,
          difficulty,
          rewardCoins: 0,
          comfortCoins: 0,
          defeatAidTier: null,
          firstCompletion: false,
          firstCompletionBonus: 0,
          firstBossVictory: false,
          completedAllWaves: false,
          nextWave: this.profile.currentWave,
          xpPerUnit: 0,
          totalXpAwarded: 0,
          levelUps: [],
          maxLevelReached: false,
          persistenceError: false,
          defeatXpCount: 0,
          defeatXpLimit: MAX_DEFEAT_XP_REWARDS,
          ...summary,
        };
        this.phase = 'result';
        this.sound.play('victory');
        this.showToastKey(errorKey(resolved.error), {}, 'error');
        if (this.session) this.battleHud = buildHud(this.session.getState(), this.session);
        this.emit();
        return;
      }

      const rewarded = resolved.value.profile;
      const missionCoins = mission && missionCompleted && resolved.value.firstCompletion &&
        !resolved.value.coinOverflow ? Math.min(mission.rewardCoins, MAX_COINS - rewarded.coins) : 0;
      const withMissionReward = missionCoins > 0
        ? { ...rewarded, coins: rewarded.coins + missionCoins }
        : rewarded;
      const nextProfile = playedWave && battleReport
        ? recordMultiverseBattle(withMissionReward, playedWave, difficulty, battleReport.damageDealt, true)
        : withMissionReward;
      const nextCompletedAllWaves =
        resolved.value.firstCompletion && (waveId === TOTAL_WAVES || waveId === LAST_MULTIVERSE_WAVE);
      const result: BattleResultView = {
        outcome: 'victory',
        waveId,
        difficulty,
        rewardCoins: resolved.value.rewardCoins + missionCoins,
        ...(mission ? { fieldMission: { mission, completed: missionCompleted, rewardCoins: missionCoins } } : {}),
        comfortCoins: 0,
        defeatAidTier: null,
        firstCompletion: resolved.value.firstCompletion,
        firstCompletionBonus: resolved.value.firstCompletionBonus,
        firstBossVictory: bosses.length > 0 && resolved.value.firstCompletion &&
          !completedWaves.some((id) => encounterBosses(getWaveForProfile(profileId, id)).length > 0),
        completedAllWaves: nextCompletedAllWaves,
        nextWave: nextProfile.currentWave,
        xpPerUnit: resolved.value.xpPerUnit,
        totalXpAwarded: resolved.value.totalXpAwarded,
        levelUps: resolved.value.levelUps,
        maxLevelReached: nextProfile.characters.some(
          (character) =>
            character.totalXp >= MAX_CHARACTER_XP && this.battleRoster.includes(character.id),
        ),
        persistenceError: false,
        defeatXpCount: 0,
        defeatXpLimit: MAX_DEFEAT_XP_REWARDS,
        ...summary,
      };
      const persistence = this.saveCriticalProfile(nextProfile);
      void persistence.then((saved) => {
        const sameProfile =
          profileToken === this.profileChangeToken &&
          this.profile?.profileId === nextProfile.profileId;
        const stillActive = sameProfile && this.phase === 'battle' && this.battleWaveId === waveId;
        if (saved.ok && sameProfile) {
          this.profile = nextProfile;
          this.profiles = this.upsertSummary(nextProfile);
          this.prepVersion += 1;
          this.saveStatus = 'saved';
          if (stillActive) {
            this.result = result;
            this.phase = 'result';
            const encounter = playedWave?.multiverse;
            const epic = result.completedAllWaves || (encounter?.finale && result.firstCompletion);
            this.sound.play(epic ? 'campaign-victory' :
              (encounter ? encounter.event : bosses.length) ? 'boss-victory' : 'victory');
            if (resolved.value.coinOverflow) {
              this.showToastKey('errorCoinOverflow', {}, 'error');
            }
          }
        } else if (stillActive) {
          this.failBattlePersistence(result);
        } else if (sameProfile) {
          this.saveStatus = 'error';
          this.showToastKey('toastAutoSaveFailed', {}, 'error');
        }
        this.battleFinishing = false;
        if (this.session) this.battleHud = buildHud(this.session.getState(), this.session);
        this.emit();
      });
      return;
    }

    const defeated = resolveDefeatRewards(this.profile, waveId, this.battleRoster, this.now());
    const nextProfile = defeated.ok
      ? playedWave && battleReport
        ? recordMultiverseBattle(defeated.value.profile, playedWave, difficulty, battleReport.damageDealt, false)
        : defeated.value.profile
      : this.profile;
    const result: BattleResultView = {
      outcome: 'defeat',
      waveId,
      difficulty,
      rewardCoins: 0,
      ...(mission ? { fieldMission: { mission, completed: false, rewardCoins: 0 } } : {}),
      comfortCoins: defeated.ok ? defeated.value.comfortCoins : 0,
      defeatAidTier: defeated.ok ? defeated.value.defeatAidTier : null,
      firstCompletion: false,
      firstCompletionBonus: 0,
      firstBossVictory: false,
      completedAllWaves: false,
      nextWave: nextProfile.currentWave,
      xpPerUnit: defeated.ok ? defeated.value.xpPerUnit : 0,
      totalXpAwarded: defeated.ok ? defeated.value.totalXpAwarded : 0,
      levelUps: defeated.ok ? defeated.value.levelUps : [],
      maxLevelReached: defeated.ok
        ? nextProfile.characters.some(
            (character) =>
              character.totalXp >= MAX_CHARACTER_XP && this.battleRoster.includes(character.id),
          )
        : false,
      persistenceError: false,
      defeatXpCount: defeated.ok ? defeated.value.defeatXpCountAfter : 0,
      defeatXpLimit: MAX_DEFEAT_XP_REWARDS,
      ...summary,
    };
    if (!defeated.ok) {
      this.battleFinishing = false;
      this.result = { ...result, comfortCoins: 0 };
      this.phase = 'result';
      this.sound.play('defeat');
      this.showToastKey(errorKey(defeated.error), {}, 'error');
      if (this.session) this.battleHud = buildHud(this.session.getState(), this.session);
      this.emit();
      return;
    }
    const persistence = this.saveCriticalProfile(nextProfile);
    void persistence.then((saved) => {
      const sameProfile =
        profileToken === this.profileChangeToken &&
        this.profile?.profileId === nextProfile.profileId;
      const stillActive = sameProfile && this.phase === 'battle' && this.battleWaveId === waveId;
      if (saved.ok && sameProfile) {
        this.profile = nextProfile;
        this.profiles = this.upsertSummary(nextProfile);
        this.prepVersion += 1;
        this.saveStatus = 'saved';
        if (stillActive) {
          this.result = result;
          this.phase = 'result';
          this.sound.play('defeat');
          this.showToastKey(
            result.defeatAidTier === null ? 'toastComfort' : 'toastDefeatAid',
            { coins: result.comfortCoins },
            'info',
          );
        }
      } else if (stillActive) {
        this.failBattlePersistence(result);
      } else if (sameProfile) {
        this.saveStatus = 'error';
        this.showToastKey('toastAutoSaveFailed', {}, 'error');
      }
      this.battleFinishing = false;
      if (this.session) this.battleHud = buildHud(this.session.getState(), this.session);
      this.emit();
    });
  }

  private failBattlePersistence(result: BattleResultView): void {
    this.saveStatus = 'error';
    this.result = {
      ...result,
      rewardCoins: 0,
      ...(result.fieldMission ? { fieldMission: { ...result.fieldMission, rewardCoins: 0 } } : {}),
      comfortCoins: 0,
      defeatAidTier: null,
      firstCompletionBonus: 0,
      xpPerUnit: 0,
      totalXpAwarded: 0,
      levelUps: [],
      maxLevelReached: false,
      persistenceError: true,
      defeatXpCount: 0,
      defeatXpLimit: MAX_DEFEAT_XP_REWARDS,
    };
    this.phase = 'result';
    this.sound.play('error');
    this.showToastKey('toastAutoSaveFailed', {}, 'error');
  }

  private saveCriticalProfile(profile: PlayerProfile): Promise<Result<void>> {
    if (!this.repository || !this.storageAvailable) {
      this.saveStatus = 'unavailable';
      this.emit();
      return Promise.resolve({ ok: true, value: undefined });
    }
    const repo = this.repository;
    this.saveStatus = 'saving';
    this.emit();
    return this.writes.enqueueBarrier(profile.profileId, () => repo.saveProfile(profile));
  }

  togglePause(): void {
    if (!this.session || this.phase !== 'battle') return;
    const paused = !this.session.isPaused();
    this.session.setPaused(paused);
    if (paused) {
      this.stopBattleLoop();
    } else {
      this.lastFrameTime = 0;
      this.startBattleLoop();
    }
    this.sound.play('click');
    this.battleHud = buildHud(this.session.getState(), this.session);
    this.emit();
  }

  setBattleSpeed(speed: BattleSpeed): void {
    if (!this.profile) return;
    this.updateSettings({ battleSpeed: speed });
    this.sound.play('click');
  }

  surrenderBattle(): void {
    if (this.phase !== 'battle') return;
    this.stopBattle();
    this.phase = 'preparation';
    this.battleHud = null;
    this.result = null;
    this.modal = null;
    this.selectedId = null;
    this.showToastKey('battleSurrendered', {}, 'info');
    this.emit();
  }

  nextWave(): void {
    if (this.phase !== 'result' || !this.result) return;
    this.sound.stopVictory();
    this.stopBattleLoop();
    this.session = null;
    this.battleHud = null;
    this.result = null;
    this.battleRoster = [];
    this.battleWaveId = null;
    this.acceptedFieldMissionWave = null;
    this.phase = 'preparation';
    this.selectedId = null;
    this.prepVersion += 1;
    this.emit();
  }

  retryBattle(): void {
    if (this.phase !== 'result' || !this.result) return;
    this.nextWave();
  }

  private stopBattle(): void {
    this.sound.stopVictory();
    this.stopBattleLoop();
    if (this.endTimer) {
      this.cancelSchedule(this.endTimer);
      this.endTimer = null;
    }
    this.session = null;
    this.battleHud = null;
    this.battleResolved = false;
    this.battleFinishing = false;
    this.battleRoster = [];
    this.battleWaveId = null;
    this.acceptedFieldMissionWave = null;
  }

  private stopBattleLoop(): void {
    if (this.rafId !== null) {
      this.cancelFrame(this.rafId);
      this.rafId = null;
    }
  }

  private commitProfile(profile: PlayerProfile, options: { silent?: boolean } = {}): void {
    this.profile = profile;
    this.profiles = this.upsertSummary(profile);
    this.prepVersion += 1;
    this.saveStatus = this.storageAvailable ? 'saving' : 'unavailable';
    this.emit();
    this.persist(profile, options.silent ?? false);
  }

  private persist(profile: PlayerProfile, silent: boolean): void {
    if (!this.repository || !this.storageAvailable) {
      this.saveStatus = 'unavailable';
      this.emit();
      return;
    }
    const repo = this.repository;
    this.writes.enqueueAutosave(
      profile.profileId,
      this.writes.getEpoch(profile.profileId),
      () => repo.saveProfile(profile),
      (saved) => {
        const pending = this.pendingLuckyStar;
        const revealed = saved.ok && pending && profile.legendaryProgress?.star === pending;
        if (revealed) this.pendingLuckyStar = undefined;
        if (this.profile !== profile) {
          if (revealed && this.profile?.legendaryProgress?.star === pending) this.emit();
          return;
        }
        if (saved.ok) {
          this.saveStatus = 'saved';
          this.emit();
        } else {
          this.saveStatus = 'error';
          if (!silent) this.showToastKey('toastAutoSaveFailed', {}, 'error');
          else this.emit();
        }
      },
    );
  }

  saveNow(): void {
    if (!this.profile) return;
    this.saveStatus = this.storageAvailable ? 'saving' : 'unavailable';
    this.emit();
    this.persist(this.profile, false);
  }

  exportSave(): { filename: string; content: string } | null {
    if (!this.profile) return null;
    this.showToastKey('settingsExportSuccess', {}, 'success');
    return {
      filename: t('saveExportFilename'),
      content: serializeEnvelope(this.profile),
    };
  }

  async prepareImport(text: string, fileName: string): Promise<boolean> {
    const parsed = parseProfileFromImport(text);
    if (!parsed.ok) {
      this.showToastKey(errorKey(parsed.error), {}, 'error');
      this.sound.play('error');
      return false;
    }
    const exists = this.profiles.some((profile) => profile.profileId === parsed.value.profileId);
    if (!exists && this.profiles.length >= MAX_PROFILES) {
      this.showToastKey('profileLimit', {}, 'error');
      this.sound.play('error');
      return false;
    }
    this.pendingImport = parsed.value;
    this.pendingImportName = fileName;
    this.modal = 'import-confirm';
    this.emit();
    return true;
  }

  cancelImport(): void {
    this.pendingImport = null;
    this.pendingImportName = null;
    if (this.modal === 'import-confirm') this.modal = 'save';
    this.emit();
  }

  async confirmImport(): Promise<void> {
    const incoming = this.pendingImport;
    if (!incoming) return;
    let imported = this.profile ? keepLuckyStarHistory(incoming, this.profile) : incoming;
    this.profileChangeToken += 1;
    if (this.repository && this.storageAvailable) {
      const session = await this.sessionGuard.acquire(imported.profileId);
      if (!session.acquired) {
        this.showToastKey('errorProfileInUse', {}, 'error');
        this.sound.play('error');
        return;
      }
      const repository = this.repository;
      const saved = await this.writes.enqueueBarrier(
        imported.profileId,
        async () => {
          if (this.profile?.profileId !== imported.profileId &&
              this.profiles.some(({ profileId }) => profileId === imported.profileId)) {
            const previous = await repository.loadProfile(imported.profileId);
            if (previous.ok) imported = keepLuckyStarHistory(imported, previous.value);
          }
          return repository.saveProfileAndActivate(imported);
        },
        true,
      );
      if (!saved.ok) {
        // A same-ID import never acquires a new lock; releasing here would unlock the active
        // profile held by an earlier successful session and allow a second tab to edit it.
        if (session.newlyAcquired) {
          await this.sessionGuard.release(imported.profileId);
        }
        this.showToastKey(errorKey(saved.error), {}, 'error');
        this.sound.play('error');
        return;
      }
      await this.sessionGuard.releaseOthers(imported.profileId);
    } else {
      this.writes.invalidate(imported.profileId);
    }
    this.undoStack = [];
    this.sellOffer = null;
    this.profile = imported;
    this.pendingLuckyStar = undefined;
    this.practiceWaveId = null;
    this.profiles = this.upsertSummary(imported);
    this.pendingImport = null;
    this.pendingImportName = null;
    this.modal = null;
    this.screen = 'game';
    this.phase = 'preparation';
    this.selectedId = null;
    this.prepVersion += 1;
    this.saveStatus = this.storageAvailable ? 'saved' : 'unavailable';
    this.syncSound(imported);
    this.showToastKey('settingsImportSuccess', {}, 'success');
    this.sound.play('reward');
    this.emit();
  }

  private pushVisualEvent(type: VisualEvent['type'], col: number, row: number, mergeRank?: number): void {
    this.visualEventCounter += 1;
    this.visualEvents.push({
      id: this.visualEventCounter, type, col, row, ...(mergeRank === undefined ? {} : { mergeRank }),
    });
    if (this.visualEvents.length > 20) this.visualEvents.shift();
  }

  drainVisualEvents(): readonly VisualEvent[] {
    const events = this.visualEvents;
    this.visualEvents = [];
    return events;
  }

  getPrepView(): PrepView {
    if (!this.profile) {
      return {
        version: this.prepVersion,
        selectedId: null,
        characters: [],
        enemies: [],
        validMoveCells: [],
        mergeTargets: [],
        reducedMotion: true,
        expansionCells: 0,
        maxRank: CAMPAIGN_MAX_MERGE_RANK,
        unlockedExpansionColumns: [],
      };
    }
    const selected =
      this.profile.characters.find((character) => character.id === this.selectedId) ?? null;
    const moves = selected
      ? emptyAlliedCells(this.profile.characters, this.profile.expansionCells).map((cell) => ({
          ...cell,
        }))
      : [];
    const mergeTargets = selected
      ? this.profile.characters
          .filter((character) => canMergeCharacters(selected, character, maxRankForProfile(this.profile!)))
          .map((character) => ({
            col: character.col,
            row: character.row,
            characterId: character.id,
          }))
      : [];
    const wave = resolveWave(this.profile, this.practiceWaveId ?? this.profile.currentWave);
    return {
      version: this.prepVersion,
      selectedId: this.selectedId,
      characters: this.profile.characters,
      enemies: wave?.enemies ?? [],
      validMoveCells: moves,
      mergeTargets,
      reducedMotion: this.profile.settings.reducedMotion,
      expansionCells: this.profile.expansionCells,
      maxRank: maxRankForProfile(this.profile),
      unlockedExpansionColumns: unlockedExpansionColumns(this.profile.expansionCells),
    };
  }

  getBattleState(): BattleState | null {
    return this.session?.getState() ?? null;
  }

  getBattleRenderFrame(): BattleRenderFrame | null {
    return this.session?.getRenderFrame() ?? null;
  }

  drainBattleEvents(): readonly BattleEvent[] {
    return this.session?.drainEvents() ?? [];
  }

  playSound(name: SoundName): void {
    if (this.profile && !this.profile.settings.soundEnabled) return;
    this.sound.play(name);
  }

  skipVictoryEffects(): void {
    this.sound.stopVictory();
  }

  notify(messageKey: TranslationKey, tone: ToastTone = 'info', vars: TranslationVars = {}): void {
    this.showToastKey(messageKey, vars, tone);
  }

  private syncSound(profile?: PlayerProfile): void {
    const enabled = profile ? profile.settings.soundEnabled : true;
    this.sound.setEnabled(enabled);
    this.sound.setVolume(profile?.settings.soundVolume ?? DEFAULT_SOUND_VOLUME);
  }

  private showToastKey(
    key: TranslationKey,
    vars: TranslationVars = {},
    tone: ToastTone = 'info',
  ): void {
    this.toastCounter += 1;
    const toast: ToastView = {
      id: this.toastCounter,
      message: t(key, vars),
      tone,
    };
    this.toast = toast;
    if (this.toastTimer) this.cancelSchedule(this.toastTimer);
    this.toastTimer = this.schedule(() => {
      this.toastTimer = null;
      if (this.toast?.id === toast.id) {
        this.toast = null;
        this.emit();
      }
    }, 3600);
    this.emit();
  }

  dismissToast(): void {
    if (this.toastTimer) {
      this.cancelSchedule(this.toastTimer);
      this.toastTimer = null;
    }
    this.toast = null;
    this.emit();
  }

  dispose(): void {
    this.stopBattle();
    if (this.toastTimer) this.cancelSchedule(this.toastTimer);
    this.listeners.clear();
  }
}
