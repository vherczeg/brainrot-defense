import { useEffect, useState, type CSSProperties } from 'react';
import type { EnemyDefinition } from '../game/domain/types';
import { formatNumber, t } from '../localization';
import { CreatureAvatar } from './CreatureAvatar';
import { Icon } from './Icon';

function color(value: number): string {
  return `#${value.toString(16).padStart(6, '0')}`;
}

export function VictoryEffects({
  bosses,
  bossCount,
  finale,
  active,
}: {
  bosses: readonly EnemyDefinition[];
  bossCount: number;
  finale: boolean;
  active: boolean;
}) {
  const boss = bosses[0];
  if (!boss) return null;
  const palette = finale
    ? ['#ffda71', '#f981b0', '#8ee7ff', '#a6f6a0', '#c5a6ff']
    : ['#ffda71', color(boss.colors.accent), '#fa92b8', '#b7ebff', '#9aebbb'];
  const accent = finale ? '#ffda71' : color(boss.colors.accent);
  return (
    <>
      <div
        className={bosses.length > 1 ? 'victory-banner victory-banner--lineup' : 'victory-banner'}
        style={{ '--boss-color': accent } as CSSProperties}
        data-testid="victory-banner"
      >
        <div className="victory-banner__portraits">
          {bosses.slice(0, 3).map((entry) => (
            <CreatureAvatar key={entry.id} kind={entry.id} size={72} />
          ))}
        </div>
        <div>
          <p className="victory-banner__label">
            {bossCount > 1 ? t('multiverseBossVictory', { count: bossCount }) : t(
              finale
                ? 'resultFinalBanner'
                : boss.isSurpriseBoss
                  ? 'resultSurpriseVictory'
                  : 'resultBossVictory',
            )}
          </p>
          <p className="victory-banner__name">{bosses.map(({ nameHu }) => nameHu).join(' · ')}</p>
        </div>
      </div>
      {active && finale ? (
        <div className="victory-fireworks" aria-hidden="true">
          {[0, 1, 2].map((burst) => (
            <div key={burst} style={{ '--burst-x': `${23 + burst * 27}%`, '--burst-y': `${20 + (burst % 2) * 21}%`, '--burst-delay': `${burst * 170}ms` } as CSSProperties}>
              {Array.from({ length: 10 }, (_, ray) => (
                <i key={ray} style={{ '--burst-angle': `${ray * 36}deg`, '--burst-color': palette[(burst + ray) % palette.length] } as CSSProperties} />
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {active ? (
        <div
          className="victory-confetti"
          style={{ '--boss-color': accent } as CSSProperties}
          aria-hidden="true"
        >
          {Array.from({ length: finale ? 36 : 24 }, (_, index) => (
            <i
              key={index}
              style={
                {
                  '--piece-color': palette[index % palette.length],
                  '--piece-start': `${6 + ((index * 31 + (boss.colors.accent % 31)) % 87)}%`,
                  '--piece-x': `${((index * 29) % 67) - 33}px`,
                  '--piece-y': `${115 + ((index * 61) % 235)}px`,
                  '--piece-turn': `${(index % 2 === 0 ? 1 : -1) * (190 + index * 20)}deg`,
                  '--piece-delay': `${index * 19}ms`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

export function FlyingCoins({ large }: { large: boolean }) {
  return (
    <div className="reward-coins" aria-hidden="true">
      {Array.from({ length: large ? 8 : 5 }, (_, index) => (
        <span
          key={index}
          style={
            {
              '--coin-start-x': `${30 + index * 7}px`,
              '--coin-arc': `${-12 - (index % 3) * 9}px`,
              '--coin-delay': `${index * 54}ms`,
            } as CSSProperties
          }
        >
          <Icon name="coin" size={18} />
        </span>
      ))}
    </div>
  );
}

export function AwardedXp({ total, active }: { total: number; active: boolean }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!active) return;
    const start = performance.now() + 180;
    let frame = window.requestAnimationFrame(update);
    function update(time: number) {
      const progress = Math.max(0, Math.min(1, (time - start) / 570));
      setShown(Math.round(total * (1 - (1 - progress) ** 2)));
      if (progress < 1) frame = window.requestAnimationFrame(update);
    }
    return () => window.cancelAnimationFrame(frame);
  }, [active, total]);

  return (
    <p className="progression-hint" data-testid="result-xp-total">
      <span className="visually-hidden">{t('resultXpTotal', { xp: formatNumber(total) })}</span>
      <span aria-hidden="true">
        {t('resultXpTotal', { xp: formatNumber(active ? shown : total) })}
      </span>
    </p>
  );
}
