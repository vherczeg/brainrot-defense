import { useCallback, useEffect, useState } from 'react';
import { useGameController } from '../app/ControllerContext';
import type { AppSnapshot, SaveStatus } from '../app/controller';
import { formatNumber, t } from '../localization';
import { playableAlliedCellCount } from '../game/domain/grid';
import { resolveWave } from '../game/domain/mirrorInvasion';
import { isLuckyStarWave } from '../game/domain/luckyStar';
import { challengeMarks } from '../game/domain/multiverseChallenges';
import { fieldMissionForWave } from '../game/domain/fieldMissions';
import { AccessiblePlacement } from './AccessiblePlacement';
import { BattleHud } from './BattleHud';
import { BossEntrance } from './BossEntrance';
import { BattlePauseOverlay } from './BattlePauseOverlay';
import { BattlefieldView } from './BattlefieldView';
import { DifficultySelector } from './DifficultySelector';
import { FieldMissionPanel } from './FieldMissionPanel';
import { ImportConfirmModal } from './ImportConfirmModal';
import { PracticePicker } from './PracticePicker';
import { ResultOverlay } from './ResultOverlay';
import { SaveManagerModal } from './SaveManagerModal';
import { SellConfirmModal } from './SellConfirmModal';
import { SettingsModal } from './SettingsModal';
import { ShopPanel } from './ShopPanel';
import { SurrenderModal } from './SurrenderModal';
import { TutorialModal } from './TutorialModal';
import { UnitInspector } from './UnitInspector';
import { WavePreview } from './WavePreview';
import { TacticsSelector } from './TacticsSelector';
import { Icon } from './Icon';

function saveLabel(status: SaveStatus): { text: string; icon: 'save' | 'check' | 'warning' } {
  switch (status) {
    case 'saving':
      return { text: t('saving'), icon: 'save' };
    case 'saved':
      return { text: t('saved'), icon: 'check' };
    case 'error':
      return { text: t('saveError'), icon: 'warning' };
    case 'unavailable':
      return { text: t('storageWarningShort'), icon: 'warning' };
    default:
      return { text: t('save'), icon: 'save' };
  }
}

export function GameScreen({ snapshot }: { snapshot: AppSnapshot }) {
  const controller = useGameController();
  const [arenaReady, setArenaReady] = useState(false);
  const handleArenaReady = useCallback(() => setArenaReady(true), []);
  const profile = snapshot.activeProfile;
  const savedStar = profile?.legendaryProgress?.star;
  const starDeadline = savedStar && savedStar.wave === profile?.currentWave && !savedStar.used
    ? savedStar.expiresAt
    : undefined;
  const [starClock, setStarClock] = useState(Date.now);
  useEffect(() => {
    if (starDeadline === undefined || starDeadline <= starClock) return;
    let timeout: number | undefined;
    const checkDeadline = () => {
      const remaining = starDeadline - Date.now();
      if (remaining > 0) {
        timeout = window.setTimeout(checkDeadline, remaining);
      } else {
        setStarClock(starDeadline);
      }
    };
    checkDeadline();
    return () => window.clearTimeout(timeout);
  }, [starClock, starDeadline]);
  if (!profile) return null;
  const phase = snapshot.phase;
  const battle = snapshot.battle;
  const selectedWave = snapshot.practiceWaveId ?? profile.currentWave;
  const displayedWave = phase === 'preparation' ? selectedWave : battle?.waveId ?? selectedWave;
  const wave = resolveWave(profile, displayedWave);
  const challenge = wave?.multiverse?.challenge;
  const fieldMission = phase === 'preparation' && snapshot.practiceWaveId === null && wave
    ? fieldMissionForWave(profile, wave)
    : undefined;
  const prep = controller.getPrepView();
  const hasRankableUnit = profile.characters.some(({ mergeRank }) => mergeRank < prep.maxRank);
  const starStillAvailable = savedStar?.wave !== profile.currentWave
    ? hasRankableUnit
    : starDeadline !== undefined && starDeadline > starClock;
  const starLane = phase === 'preparation' && snapshot.practiceWaveId === null && starStillAvailable &&
    !profile.completedWaves.includes(profile.currentWave) &&
    isLuckyStarWave(profile.profileId, profile.currentWave);
  const starOffer = arenaReady ? controller.getLuckyStarOffer() : undefined;
  const canOfferStar = arenaReady && !snapshot.modal && hasRankableUnit;
  const save = saveLabel(snapshot.saveStatus);

  const openSettings = () => {
    if (phase === 'battle' && battle?.status === 'running' && !battle.paused) {
      controller.togglePause();
    }
    controller.openModal('settings');
  };

  const openSurrender = () => {
    if (phase === 'battle' && battle?.status === 'running' && !battle.paused) {
      controller.togglePause();
    }
    controller.openModal('surrender');
  };

  return (
    <main className={`game-screen${profile.settings.reducedMotion ? ' reduced-motion' : ''}`}>
      <div className="game-bg-glow game-bg-glow--one" aria-hidden="true" />
      <div className="game-bg-glow game-bg-glow--two" aria-hidden="true" />

      <header className="game-topbar">
        <button
          type="button"
          className="button button--ghost button--compact"
          onClick={() => controller.goToMenu()}
          disabled={phase === 'battle'}
          data-testid="game-menu"
        >
          <Icon name="home-base" size={18} />
          {t('menu')}
        </button>

        <div className="game-topbar__title">
          <p className="eyebrow">{profile.name}</p>
          <h1>
            {t('waveLabel', { wave: displayedWave })}
            {wave ? <span> · {wave.nameHu}</span> : null}
          </h1>
        </div>

        <div className="game-topbar__right">
          <span
            className={`save-status save-status--${snapshot.saveStatus}`}
            data-testid="save-status"
          >
            <Icon name={save.icon} size={15} />
            <span>{save.text}</span>
          </span>
          <span
            className="coin-pill"
            data-testid="coins-value"
            data-coins={profile.coins}
            aria-label={`${profile.coins} ${t('coins')}`}
          >
            <Icon name="coin" size={20} />
            <strong>{formatNumber(profile.coins)}</strong>
          </span>
          <button
            type="button"
            className="icon-button"
            onClick={() => {
              if (phase === 'battle' && battle?.status === 'running' && !battle.paused) {
                controller.togglePause();
              }
              controller.openTutorial();
            }}
            aria-label={t('tutorialOpenHelp')}
            title={t('tutorialOpenHelp')}
          >
            <Icon name="tutorial" size={20} />
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={openSettings}
            aria-label={t('ariaOpenSettings')}
            title={t('settingsTitle')}
            data-testid="open-settings"
          >
            <Icon name="settings" size={20} />
          </button>
        </div>
      </header>

      {!snapshot.storageAvailable ? (
        <div className="warning-banner warning-banner--compact" role="alert">
          <Icon name="warning" size={16} />
          <span>{t('storageWarning')}</span>
        </div>
      ) : null}

      <div className="game-layout">
        <section className="board-column">
          {phase !== 'preparation' && battle ? (
            <BattleHud battle={battle} />
          ) : (
            <div className="board-caption">
              <div>
                <p className="panel-label">{t(snapshot.practiceWaveId === null ? 'prepTitle' : 'practiceTitle')}</p>
                <h2>{wave?.nameHu}</h2>
              </div>
              <p className="board-caption__hint">{t('prepHintDrag')}</p>
            </div>
          )}

          {phase === 'preparation' ? (
            <div className="battle-launch panel">
              <div className="battle-launch__info">
                <p className="battle-launch__hint">{t('battleReadyHint')}</p>
                <span
                  className="army-count"
                  data-testid="unit-count"
                  data-count={profile.characters.length}
                >
                  {t('armyCount', {
                    count: profile.characters.length,
                    max: playableAlliedCellCount(profile.expansionCells),
                  })}
                </span>
              </div>
              <div className="battle-launch__actions">
                {profile.completedWaves.length > 0 ? (
                  <button type="button" className="button button--soft" data-testid="open-practice"
                    onClick={() => controller.openModal('practice')}>
                    {t('practiceTitle')}
                  </button>
                ) : null}
                {snapshot.practiceWaveId !== null ? (
                  <button type="button" className="button button--soft" data-testid="continue-campaign"
                    onClick={() => controller.enterGame()}>
                    {t('practiceContinue', { wave: profile.currentWave })}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="button button--soft undo-button"
                  onClick={() => controller.undo()}
                  disabled={snapshot.undoCount === 0}
                  title={t('undoHint')}
                  data-testid="undo-button"
                >
                  <Icon name="undo" size={18} />
                  {t('undo')}
                  {snapshot.undoCount > 0 ? ` (${snapshot.undoCount})` : ''}
                </button>
                <button
                  type="button"
                  className="button button--battle"
                  onClick={() => controller.startBattle()}
                  disabled={!arenaReady || profile.characters.length === 0}
                  data-testid="battle-button"
                >
                  <Icon name="bolt" size={28} />
                  {t('battleButton')}
                </button>
              </div>
            </div>
          ) : null}

          {fieldMission ? (
            <FieldMissionPanel
              mission={fieldMission}
              characters={profile.characters}
              accepted={snapshot.fieldMissionAccepted}
              onToggle={() => controller.toggleFieldMission()}
            />
          ) : null}

          {phase === 'preparation' && challenge ? (
            <section className="world-warning" aria-label="A hullám különleges szabálya" data-testid="challenge-preview">
              <p><strong>{challenge.titleHu}</strong> · {challenge.hintHu}</p>
              {challengeMarks(challenge).map(({ atSec, cells }, index) => (
                <p key={atSec}>
                  <span className={index === 0 ? 'challenge-marker--first' : 'challenge-marker--second'}>{index === 0 ? '①' : '②'}</span>{' '}
                  {atSec}. mp · {cells.map(({ col, row }) => `${'ABCDEF'[col]}${row + 1}`).join(', ')}
                </p>
              ))}
            </section>
          ) : null}

          <div className="battlefield-frame panel" data-world={wave?.multiverse?.world.id}>
            <BattlefieldView
              controller={controller}
              ready={arenaReady}
              onReady={handleArenaReady}
              starLane={starLane}
              canOfferStar={canOfferStar}
              starOffer={starOffer}
              selectedId={snapshot.selectedCharacterId}
            />
            {phase === 'battle' && wave && (!wave.multiverse || wave.multiverse.event || wave.multiverse.finale) ? (
              <BossEntrance key={wave.id} wave={wave} battleEnded={battle?.status !== 'running'} />
            ) : null}
          </div>

          {phase === 'preparation' ? (
            <>
              {wave?.multiverse ? <TacticsSelector selected={profile.settings.commanderTactic ?? 'balanced'} /> : null}
              <DifficultySelector difficulty={profile.settings.difficulty} />
              <AccessiblePlacement prep={prep} selectedId={snapshot.selectedCharacterId} starOffer={starOffer} canOfferStar={starLane && canOfferStar} />
            </>
          ) : null}

          {phase === 'battle' && battle ? (
            <div className="battle-live-bar">
              <span className="battle-live-bar__pulse" aria-hidden="true" />
              <span>{battle.paused ? t('battlePausedHint') : t('battleLiveHint')}</span>
              <button
                type="button"
                className="button button--danger-ghost button--compact"
                onClick={openSurrender}
              >
                {t('battleSurrender')}
              </button>
            </div>
          ) : null}
        </section>

        <aside className="game-sidebar">
          {phase === 'preparation' ? (
            <>
              <WavePreview profile={profile} waveId={displayedWave} />
              <ShopPanel profile={profile} waveId={displayedWave} />
              <UnitInspector profile={profile} />
              <div className="sidebar-tip panel">
                <Icon name="tutorial" size={18} />
                <p>{t('tutorialStep2')}</p>
                <button
                  type="button"
                  className="button button--ghost button--compact"
                  onClick={() => controller.openTutorial()}
                >
                  {t('tutorialOpenHelp')}
                </button>
              </div>
            </>
          ) : (
            <>
              <section className="panel battle-side-card">
                <div className="panel-heading">
                  <div>
                    <p className="panel-label">{t('battleTitle')}</p>
                    <h2 className="panel-title">{wave?.nameHu}</h2>
                  </div>
                  <span className={`status-chip status-chip--${phase}`}>
                    {battle?.paused ? t('battlePaused') : t('battleWatching')}
                  </span>
                </div>
                <p className="battle-side-card__hint">{t('battleSideHint')}</p>
                {battle ? (
                  <div className="battle-side-stats">
                    <div>
                      <span>{t('battleAllies')}</span>
                      <strong className="text-green">{battle.alliesAlive}</strong>
                    </div>
                    <div>
                      <span>{t('battleEnemies')}</span>
                      <strong className="text-red">{battle.enemiesAlive}</strong>
                    </div>
                    <div>
                      <span>{t('battleTime')}</span>
                      <strong>{formatNumber(battle.elapsedSec)} s</strong>
                      {battle.specialTimeLimit ? <small>Hátravan {Math.max(0, Math.ceil(battle.specialTimeLimit - battle.elapsedSec))} s</small> : null}
                    </div>
                  </div>
                ) : null}
                <div className="battle-side-actions">
                  {battle ? (
                    <button
                      type="button"
                      className="button button--soft button--compact"
                      onClick={() => controller.togglePause()}
                    >
                      <Icon name={battle.paused ? 'resume' : 'pause'} size={16} />
                      {battle.paused ? t('battleResume') : t('battlePause')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="button button--danger-ghost button--compact"
                    onClick={openSurrender}
                  >
                    {t('battleSurrender')}
                  </button>
                </div>
              </section>
              <WavePreview profile={profile} waveId={displayedWave} />
            </>
          )}
        </aside>
      </div>

      {snapshot.modal === 'tutorial' ? <TutorialModal /> : null}
      {snapshot.modal === 'settings' ? <SettingsModal snapshot={snapshot} /> : null}
      {snapshot.modal === 'save' ? <SaveManagerModal snapshot={snapshot} /> : null}
      {snapshot.modal === 'practice' ? (
        <PracticePicker profile={profile} selectedWave={snapshot.practiceWaveId} />
      ) : null}
      {snapshot.modal === 'import-confirm' ? (
        <ImportConfirmModal fileName={snapshot.pendingImportName} />
      ) : null}
      {snapshot.modal === 'surrender' ? <SurrenderModal /> : null}
      {snapshot.modal === 'sell-confirm' && snapshot.sellOffer ? (
        <SellConfirmModal offer={snapshot.sellOffer} />
      ) : null}
      {snapshot.modal === null && phase === 'battle' && battle?.paused ? (
        <BattlePauseOverlay battle={battle} />
      ) : null}
      {snapshot.modal === null && phase === 'result' && snapshot.result ? (
        <ResultOverlay
          practice={snapshot.practiceWaveId !== null}
          result={snapshot.result}
          profileId={profile.profileId}
          reducedMotion={profile.settings.reducedMotion}
        />
      ) : null}
    </main>
  );
}
