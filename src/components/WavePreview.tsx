import { chapterOfWave } from '../game/domain/chapters';
import { bossTactics, encounterBossCount, encounterBosses } from '../game/domain/bossEncounter';
import { bossArmorBonus } from '../game/domain/difficulty';
import { ENEMY_DEFINITIONS } from '../game/domain/enemies';
import { isMultiverseWave, multiverseBossChallenge } from '../game/domain/multiverse';
import { MULTIVERSE_EVENTS, WORLD_RULES } from '../game/domain/multiverseWorlds';
import { waveModifierConfig } from '../game/domain/modifiers';
import { isSurpriseBossWaveFor } from '../game/domain/surpriseBosses';
import type { PlayerProfile } from '../game/domain/types';
import { applyMirrorInvasion } from '../game/domain/mirrorInvasion';
import { getWaveForProfile, waveReplayRewardCoins, waveRewardCoins } from '../game/domain/waves';
import { formatNumber, t } from '../localization';
import { CreatureAvatar } from './CreatureAvatar';
import { Icon } from './Icon';

interface EnemyStack {
  readonly typeId: keyof typeof ENEMY_DEFINITIONS;
  readonly level: number;
  readonly count: number;
}

export function WavePreview({ profile, waveId }: { profile: PlayerProfile; waveId: number }) {
  const encounter = getWaveForProfile(profile.profileId, waveId);
  if (!encounter) return null;
  const wave = applyMirrorInvasion(encounter, profile.expansionCells);
  const reinforcements = wave.enemies.length - encounter.enemies.length;
  const reward = profile.completedWaves.includes(wave.id)
    ? waveReplayRewardCoins(wave)
    : waveRewardCoins(wave);

  const chapter = chapterOfWave(wave.id);
  const modifier = waveModifierConfig(wave.modifier);
  const multiverse = isMultiverseWave(wave.id);
  const event = wave.multiverse?.event ? MULTIVERSE_EVENTS[wave.multiverse.event] : undefined;
  const bossChallenge = multiverseBossChallenge(wave.id);
  const surpriseBoss = isSurpriseBossWaveFor(profile.profileId, wave.id);
  const bosses = encounterBosses(wave);
  const hasBombImp = wave.enemies.some(({ typeId }) => typeId === 'bomb-imp');
  const counter = bosses.some(({ abilities }) => abilities?.spinShield) ? 'waveCounterSpin' :
    bosses.some(({ abilities }) => abilities?.phaseShift) ? 'waveCounterPhase' :
    bosses.some(({ abilities }) => abilities?.earthquake) ? 'waveCounterQuake' : null;

  const stacks = new Map<string, EnemyStack>();
  for (const enemy of wave.enemies) {
    const key = `${enemy.typeId}:${enemy.level}`;
    const existing = stacks.get(key);
    if (existing) {
      stacks.set(key, { ...existing, count: existing.count + 1 });
    } else {
      stacks.set(key, { typeId: enemy.typeId, level: enemy.level, count: 1 });
    }
  }

  return (
    <section className="panel wave-preview">
      <div className="panel-heading">
        <div>
          <p className="panel-label">
            {t('waveLabel', { wave: wave.id })}
            {chapter
              ? ` · ${t('chapterLabel', { chapter: chapter.id, name: chapter.nameHu })}`
              : ''}
          </p>
          <h2 className="panel-title">{wave.nameHu}</h2>
        </div>
        {wave.isBossWave || surpriseBoss ? (
          <span className="boss-chip">
            <Icon name="boss-crown" size={15} />
            {multiverse ? t('multiverseBossCount', { count: encounterBossCount(wave) })
            : surpriseBoss ? t('surpriseBossLabel') : t('bossLabel')}
          </span>
        ) : null}
      </div>
      <p className="wave-preview__description">{wave.descriptionHu}</p>
      {wave.multiverse ? (
        <div className="world-warning">
          <p>
            <strong style={{ color: wave.multiverse.world.color }}>{wave.multiverse.world.nameHu}</strong>
          </p>
          {!wave.multiverse.challenge && wave.multiverse.rules.map((rule) => <p key={rule}>{WORLD_RULES[rule]}</p>)}
          {!wave.multiverse.challenge && wave.multiverse.rules.includes('growth') && (wave.multiverse.finale || wave.multiverse.event === 'healers') ? (
            <p>A bossok regenerációja ezen a hullámon 2% négy másodpercenként.</p>
          ) : null}
          {wave.multiverse.finale && wave.id !== 999 ? (
            <p><strong>Világfinálé</strong> · {wave.multiverse.world.trophyHu}</p>
          ) : null}
          {event ? (
            <p data-testid="multiverse-event">
              <strong>{event.nameHu}</strong><br />
              {wave.multiverse.timeLimitSec ? `Győzz ${wave.multiverse.timeLimitSec} másodpercen belül. ` : ''}
              {event.warningHu}
            </p>
          ) : null}
        </div>
      ) : null}
      {bossChallenge ? (
        <p className="wave-modifier" data-testid="multiverse-boss-challenge">
          <Icon name="boss-crown" size={14} />
          <span>
            <strong>{t('multiverseBossChallengeTitle')}</strong>{' '}
            {t('multiverseBossChallengeBonuses', {
              armor: Math.round(bossChallenge.armorBonus * 100),
              attack: Math.round((bossChallenge.attackMultiplier - 1) * 100),
            })}
          </span>
        </p>
      ) : null}
      {counter ? (
        <p className="wave-modifier wave-preview__counter" data-testid="wave-counter">
          <Icon name="shield" size={14} /> {t(counter)}
        </p>
      ) : null}
      {hasBombImp ? (
        <p className="wave-modifier wave-preview__counter">
          <Icon name="bolt" size={14} /> {t('waveCounterBombImp')}
        </p>
      ) : null}
      {modifier ? (
        <p className="wave-modifier" data-testid="wave-modifier">
          <Icon name="bolt" size={14} />
          <strong>{modifier.nameHu}:</strong> {modifier.descriptionHu}
        </p>
      ) : null}
      {reinforcements > 0 || (surpriseBoss && profile.expansionCells > 0) ? (
        <p className="expansion-mirror">
          <Icon name="skull" size={14} />
          {reinforcements > 0
            ? t('mirrorReinforcements', { count: reinforcements })
            : t('mirrorSoloBoss')}
        </p>
      ) : null}
      <div className="enemy-stack-list" aria-label={t('wavePreviewTitle')}>
        {[...stacks.values()].map((stack) => {
          const definition = ENEMY_DEFINITIONS[stack.typeId];
          const armorBonus = bossArmorBonus(stack.typeId, wave.id);
          return (
            <div className="enemy-stack" key={`${stack.typeId}-${stack.level}`}>
              <CreatureAvatar
                kind={stack.typeId}
                size={42}
                title={definition.nameHu}
                className={definition.isBoss ? 'enemy-avatar enemy-avatar--boss' : 'enemy-avatar'}
              />
              <div className="enemy-stack__text">
                <span className="enemy-stack__name">{definition.nameHu}</span>
                <span className="enemy-stack__meta">
                  {t('levelShort')} {stack.level}
                  {stack.count > 1 ? ` · ×${stack.count}` : ''}
                </span>
                {multiverse && definition.isBoss ? <small className="enemy-stack__advice">{bossTactics(definition)}</small> : null}
                {armorBonus > 0 ? (
                  <span className="enemy-stack__meta" data-testid="boss-armor-bonus">
                    {t('waveBossArmorBonus', { points: Math.round(armorBonus * 100) })}
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <div className="wave-preview__footer">
        <span>
          <Icon name="coin" size={16} />
          {t('resultReward')}: {formatNumber(reward)}
        </span>
        <span className="wave-preview__hint">{t('wavePreviewHint')}</span>
      </div>
    </section>
  );
}
