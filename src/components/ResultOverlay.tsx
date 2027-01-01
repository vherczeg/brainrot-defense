import { useEffect, useRef, useState } from 'react';
import { useGameController } from '../app/ControllerContext';
import type { BattleResultView } from '../app/controller';
import { encounterBossCount, encounterBosses } from '../game/domain/bossEncounter';
import { CHARACTER_DEFINITIONS } from '../game/domain/characters';
import { DIFFICULTY_IDS } from '../game/domain/difficulty';
import { MAX_DEFEAT_AID_REWARDS, TOTAL_WAVES } from '../game/domain/types';
import { getWaveForProfile } from '../game/domain/waves';
import { difficultyLabel, formatNumber, t } from '../localization';
import { CreatureAvatar } from './CreatureAvatar';
import { DefeatAnalysis } from './DefeatAnalysis';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { AwardedXp, FlyingCoins, VictoryEffects } from './VictoryEffects';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function ResultOverlay({
  result,
  profileId,
  reducedMotion,
  practice,
}: {
  result: BattleResultView;
  profileId: string;
  reducedMotion: boolean;
  practice: boolean;
}) {
  const controller = useGameController();
  const wave = getWaveForProfile(profileId, result.waveId);
  const victory = result.outcome === 'victory';
  const easierDifficulty = DIFFICULTY_IDS[DIFFICULTY_IDS.indexOf(result.difficulty) - 1];
  const bosses = encounterBosses(wave);
  const finale = result.completedAllWaves && !result.persistenceError;
  const campaignFinale = finale && result.waveId === TOTAL_WAVES;
  const worldFinale = victory && !result.persistenceError && result.firstCompletion && wave?.multiverse?.finale;
  const majorVictory = wave?.multiverse ? Boolean(wave.multiverse.event) : wave?.isBossWave;
  const tier =
    victory && !result.persistenceError
      ? finale || worldFinale
        ? 'finale'
        : majorVictory
          ? 'boss'
          : !wave?.multiverse && bosses.length
            ? 'surprise'
            : 'normal'
      : undefined;
  const bossVictory = Boolean(tier && bosses.length);
  const [finished, setFinished] = useState(false);
  const nextButton = useRef<HTMLButtonElement>(null);
  const skipButton = useRef<HTMLButtonElement>(null);
  const [systemReduced, setSystemReduced] = useState(
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
  );
  const celebrating = Boolean(tier && !reducedMotion && !systemReduced && !finished);
  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = () => setSystemReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!celebrating) return;
    const timer = window.setTimeout(
      () => {
        if (document.activeElement === skipButton.current) nextButton.current?.focus();
        setFinished(true);
      },
      finale || worldFinale ? 2600 : bossVictory ? 2050 : 900,
    );
    return () => window.clearTimeout(timer);
  }, [bossVictory, finale, worldFinale, celebrating]);
  const skipCelebration = () => {
    nextButton.current?.focus();
    setFinished(true);
    controller.skipVictoryEffects();
  };
  const difficultyIcon =
    result.difficulty === 'easy'
      ? 'life-heart'
      : result.difficulty === 'extreme'
        ? 'skull'
        : result.difficulty === 'hard'
          ? 'swords'
          : 'shield';
  return (
    <Modal
      title={victory ? t('resultVictory') : t('resultDefeat')}
      tone={victory ? 'victory' : 'defeat'}
      size="medium"
      testId="result-overlay"
    >
      <div className="result-content" data-victory-tier={tier} data-celebrating={celebrating}>
        <div className="result-hero">
          <div className={`result-emblem result-emblem--${result.outcome}`} aria-hidden="true">
            {victory ? <Icon name="trophy" size={54} /> : <Icon name="defeat-heart" size={54} />}
          </div>
          <div className="result-copy">
            <p className="result-wave">
              {t('waveLabel', { wave: result.waveId })}
              {wave && !bossVictory ? ` · ${wave.nameHu}` : ''}
            </p>
            <p
              className={`difficulty-chip difficulty-chip--${result.difficulty} result-difficulty`}
              data-testid="result-difficulty"
            >
              <Icon name={difficultyIcon} size={14} />
              {difficultyLabel(result.difficulty)}
            </p>
            <h3 className="result-title" data-testid="result-title">
              {victory
                ? finale
                  ? t(campaignFinale ? 'resultAllWaves' : 'multiverseVictory')
                  : worldFinale && wave?.multiverse ? wave.multiverse.world.finaleHu : t('resultWaveCleared', { wave: result.waveId })
                : t('resultDefeat')}
            </h3>
            <p className="result-hint">
              {victory
                ? finale
                  ? t(campaignFinale ? 'resultAllWavesHint' : 'multiverseVictoryHint')
                  : t('resultSurvivors', { alive: result.alliesAlive, total: result.rosterSize })
                : t('resultDefeatHint')}
            </p>
          </div>
        </div>

        {bossVictory ? (
          <VictoryEffects bosses={bosses} bossCount={encounterBossCount(wave)} finale={Boolean(finale || worldFinale)} active={celebrating} />
        ) : null}
        {worldFinale && wave?.multiverse ? (
          <p className="result-world-trophy" data-testid="world-trophy">
            <Icon name="trophy" size={24} /> Megszerezted · {wave.multiverse.world.trophyHu}
          </p>
        ) : null}
        {bossVictory && result.firstBossVictory ? (
          <p className="result-first-boss" data-testid="result-first-boss">
            <Icon name="trophy" size={17} /> {t('resultFirstBossVictory')}
          </p>
        ) : null}
        {!victory && result.battleReport ? <DefeatAnalysis report={result.battleReport} challenge={wave?.multiverse?.challenge} /> : null}
        {victory && (result.battleReport?.challenge?.regenerationStopped ?? 0) > 0 ? (
          <p className="result-hint">Megszakított bossregeneráció · {result.battleReport?.challenge?.regenerationStopped} alkalom</p>
        ) : null}
        {!victory ? (
          <div className="result-defeat-advice">
            <p>{t('resultEnemiesRemaining', { enemies: result.enemiesAlive })}</p>
            {!result.battleReport ? <p>
              {t(
                bosses.length && (result.rosterSize < 4 || result.enemiesAlive > 2)
                  ? 'resultBossDefeatAdvice'
                  : result.enemiesAlive <= 2
                    ? 'resultCloseDefeatAdvice'
                    : 'resultFormationDefeatAdvice',
              )}
            </p> : null}
            {!result.persistenceError && result.defeatXpCount >= 2 && easierDifficulty ? (
              <p data-testid="result-defeat-difficulty-tip">
                <strong>
                  {t('resultDefeatDifficultyTip', { difficulty: difficultyLabel(easierDifficulty) })}
                </strong>
              </p>
            ) : null}
          </div>
        ) : null}

        {result.persistenceError ? (
          <p
            className="result-hint result-hint--error"
            role="alert"
            data-testid="result-save-error"
          >
            {t('errorSaveFailed')}
          </p>
        ) : null}

        {!result.persistenceError && result.fieldMission ? (
          <p className="result-hint field-mission-result" data-testid="field-mission-result">
            <strong>{result.fieldMission.mission.title}</strong>
            {' · '}
            {result.fieldMission.completed ? 'Küldetés teljesítve' : 'A küldetés nem teljesült'}
            {result.fieldMission.rewardCoins > 0
              ? ` · +${formatNumber(result.fieldMission.rewardCoins)} arany`
              : null}
          </p>
        ) : null}

        {!result.persistenceError ? (
          victory ? (
            <div className="reward-box reward-box--gold">
              <Icon name="coin" size={24} />
              <div>
                <p className="panel-label">{t('resultReward')}</p>
                <p className="reward-amount">
                  {result.rewardCoins > 0
                    ? `+${formatNumber(result.rewardCoins)}`
                    : t('resultNoReward')}
                </p>
                {result.firstCompletionBonus > 0 ? (
                  <p className="reward-bonus" data-testid="result-first-bonus">
                    {t('resultFirstCompletionBonus')}: +{formatNumber(result.firstCompletionBonus)}
                  </p>
                ) : null}
              </div>
              {celebrating && result.rewardCoins > 0 ? <FlyingCoins large={bossVictory} /> : null}
            </div>
          ) : (
            <div
              className={`reward-box reward-box--${result.defeatAidTier === null ? 'comfort' : 'gold'}`}
              data-testid="result-defeat-gold"
            >
              <Icon name="coin" size={24} />
              <div>
                <p className="panel-label">
                  {t(result.defeatAidTier === null ? 'resultComfort' : 'resultDefeatAid')}
                </p>
                <p className="reward-amount">+{formatNumber(result.comfortCoins)}</p>
                {result.defeatAidTier !== null ? (
                  <p className="progression-hint">
                    {t(
                      result.defeatAidTier === MAX_DEFEAT_AID_REWARDS
                        ? 'resultDefeatAidFinal'
                        : 'resultDefeatAidHint',
                    )}
                  </p>
                ) : null}
              </div>
              <div className="result-comfort-art" aria-hidden="true">
                <CreatureAvatar kind="laser-crocodile" size={44} />
              </div>
            </div>
          )
        ) : null}

        {!result.persistenceError && victory && result.xpPerUnit > 0 ? (
          <div className="reward-box reward-box--xp" data-testid="result-xp-reward">
            <Icon name="bolt" size={24} />
            <div>
              <p className="panel-label">{t('resultXpReward')}</p>
              <p className="reward-amount">
                {t('resultXpPerUnit', { xp: formatNumber(result.xpPerUnit) })}
              </p>
              <AwardedXp active={celebrating} total={result.totalXpAwarded} />
            </div>
          </div>
        ) : null}

        {!result.persistenceError && !victory ? (
          <div className="reward-box reward-box--xp" data-testid="result-defeat-xp">
            <Icon name="bolt" size={24} />
            <div>
              <p className="panel-label">{t('resultDefeatXpReward')}</p>
              {result.xpPerUnit > 0 ? (
                <>
                  <p className="reward-amount">
                    {t('resultDefeatXpPerUnit', { xp: formatNumber(result.xpPerUnit) })}
                  </p>
                  <p className="progression-hint">
                    {t('resultDefeatXpTotal', { xp: formatNumber(result.totalXpAwarded) })}
                  </p>
                </>
              ) : (
                <p className="progression-hint">{t('resultDefeatXpCapped')}</p>
              )}
              <p className="progression-hint" data-testid="result-defeat-xp-count">
                {t('resultDefeatXpCount', {
                  count: result.defeatXpCount,
                  limit: result.defeatXpLimit,
                })}
              </p>
              {result.xpPerUnit > 0 && result.defeatXpCount >= result.defeatXpLimit ? (
                <p className="progression-hint">{t('resultDefeatXpCapped')}</p>
              ) : null}
            </div>
          </div>
        ) : null}
        {!result.persistenceError && result.levelUps.length > 0 ? (
          <div className="level-up-box" data-testid="result-level-ups">
            <p className="panel-label">{t('resultLevelUps')}</p>
            <ul className="level-up-list" tabIndex={result.levelUps.length > 4 ? 0 : undefined}>
              {result.levelUps.map((levelUp) => (
                <li key={levelUp.characterId}>
                  <Icon name="bolt" size={16} />
                  {t('resultLevelUpDetail', {
                    name: CHARACTER_DEFINITIONS[levelUp.typeId].nameHu,
                    from: levelUp.fromLevel,
                    to: levelUp.toLevel,
                  })}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {victory && result.maxLevelReached ? (
          <p className="max-level-note">{t('maxLevelReached')}</p>
        ) : null}

        {campaignFinale ? <p className="next-wave-hint">{t('multiverseChoice')}</p> : null}

        {victory && !practice && !result.persistenceError && !result.completedAllWaves ? (
          <p className="next-wave-hint">
            {t('menuWaveLabel')}: <strong>{t('waveLabel', { wave: result.nextWave })}</strong>
          </p>
        ) : null}

        <div className={campaignFinale ? 'modal-actions result-campaign-actions' : 'modal-actions'}>
          {campaignFinale ? (
            <div className="result-campaign-choices">
              <button
                type="button"
                className="button button--soft"
                data-testid="result-next"
                onClick={() => controller.enterGame(TOTAL_WAVES)}
              >
                {t('practiceFinal')}
              </button>
              <button
                type="button"
                className="button button--primary"
                data-testid="result-enter-multiverse"
                onClick={() => controller.enterMultiverse()}
                ref={nextButton}
                data-autofocus
              >
                <Icon name="boss-crown" size={18} />
                {t('multiverseEnterShort')}
              </button>
            </div>
          ) : victory ? (
            <button
              type="button"
              className="button button--primary"
              onClick={() => controller.nextWave()}
              ref={nextButton}
              data-autofocus
              data-testid="result-next"
            >
              {t(practice ? 'practiceAgain' : finale ? 'resultPlayAgain' : 'resultNextWave')}
              <Icon name="arrow-right" size={18} />
            </button>
          ) : (
            <button
              type="button"
              className="button button--primary"
              onClick={() => controller.retryBattle()}
              data-testid="result-retry"
            >
              <Icon name="bolt" size={18} />
              {t('resultRetry')}
            </button>
          )}
          {practice ? (
            <button type="button" className="button button--soft" data-testid="result-back-to-campaign"
              onClick={() => controller.enterGame()}>
              {t('practiceBack')}
            </button>
          ) : null}
          {bossVictory && !reducedMotion && !systemReduced ? (
            <button
              type="button"
              className="button button--ghost"
              onClick={skipCelebration}
              data-testid="result-skip-celebration"
              ref={skipButton}
              disabled={!celebrating}
              style={{ visibility: celebrating ? 'visible' : 'hidden' }}
            >
              {t('resultSkipCelebration')}
            </button>
          ) : null}
          <button
            type="button"
            className="button button--ghost"
            onClick={() => controller.goToMenu()}
            data-testid="result-menu"
          >
            <Icon name="home-base" size={18} />
            {t('resultBackToMenu')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
