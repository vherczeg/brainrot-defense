import { useGameController } from '../app/ControllerContext';
import type { BattleHudView } from '../app/controller';
import { BATTLE_SPEEDS } from '../game/domain/types';
import { difficultyLabel, formatSeconds, t } from '../localization';
import { Icon } from './Icon';

export function BattleHud({ battle }: { battle: BattleHudView }) {
  const controller = useGameController();
  const nextIndex = (BATTLE_SPEEDS.indexOf(battle.speed) + 1) % BATTLE_SPEEDS.length;
  const nextSpeed = BATTLE_SPEEDS[nextIndex] ?? BATTLE_SPEEDS[0];
  const difficultyIcon =
    battle.difficulty === 'easy'
      ? 'life-heart'
      : battle.difficulty === 'extreme'
        ? 'skull'
        : battle.difficulty === 'hard'
          ? 'swords'
          : 'shield';
  return (
    <section className="battle-hud" data-testid="battle-hud">
      <div className="battle-hud__counts">
        <span
          className={`difficulty-chip difficulty-chip--${battle.difficulty}`}
          data-testid="battle-difficulty"
        >
          <Icon name={difficultyIcon} size={14} />
          {difficultyLabel(battle.difficulty)}
        </span>
        <span className="battle-hud__count battle-hud__count--ally">
          <span className="battle-hud__dot" aria-hidden="true" />
          {t('battleAllies')} <strong data-testid="allies-alive">{battle.alliesAlive}</strong>
        </span>
        <span className="battle-hud__vs" aria-hidden="true">
          VS
        </span>
        <span className="battle-hud__count battle-hud__count--enemy">
          <span className="battle-hud__dot" aria-hidden="true" />
          {t('battleEnemies')} <strong data-testid="enemies-alive">{battle.enemiesAlive}</strong>
        </span>
      </div>
      <div className="battle-hud__right">
        <button
          type="button"
          className="hud-button hud-button--ward"
          onClick={() => controller.useGuardianWard()}
          disabled={battle.guardianUsed || battle.paused || battle.status !== 'running'}
          title={t('guardianWardHint')}
          data-testid="guardian-ward"
        >
          <Icon name="shield" size={18} />
          {battle.guardianUsed ? t('guardianWardUsed') : t('guardianWard')}
        </button>
        <span className="battle-hud__timer" data-testid="battle-time">
          <Icon name="timer" size={14} />
          <span>
            {t('battleTime')}{' '}
            <span className="battle-hud__seconds">{formatSeconds(battle.elapsedSec)}</span>
            {' s'}
          </span>
        </span>
        <button
          type="button"
          className="hud-button"
          onClick={() => controller.setBattleSpeed(nextSpeed)}
          aria-label={t('battleSpeed')}
          data-testid="battle-speed"
        >
          <Icon name="battle-speed" size={16} />
          {t('battleSpeedValue', { speed: battle.speed })}
        </button>
        <button
          type="button"
          className="hud-button hud-button--accent"
          onClick={() => controller.togglePause()}
          aria-label={battle.paused ? t('battleResume') : t('battlePause')}
          data-testid="battle-pause"
        >
          <Icon name={battle.paused ? 'resume' : 'pause'} size={16} />
          {battle.paused ? t('battleResume') : t('battlePause')}
        </button>
      </div>
    </section>
  );
}
