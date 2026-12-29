import { useEffect, useState, type CSSProperties } from 'react';
import { encounterBossCount, encounterBosses } from '../game/domain/bossEncounter';
import type { WaveDefinition } from '../game/domain/types';
import { t } from '../localization';
import { CreatureAvatar } from './CreatureAvatar';

export function BossEntrance({
  wave,
  battleEnded,
}: {
  wave: WaveDefinition;
  battleEnded: boolean;
}) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 2100);
    return () => window.clearTimeout(timer);
  }, []);

  const bosses = encounterBosses(wave);
  const first = bosses[0];
  const bossCount = encounterBossCount(wave);
  if (!visible || battleEnded || !first) return null;

  return (
    <div
      className="boss-entrance"
      role="status"
      data-testid="boss-entrance"
      style={
        {
          '--entrance-accent': `#${first.colors.accent.toString(16).padStart(6, '0')}`,
        } as CSSProperties
      }
    >
      <div className="boss-entrance__portraits" aria-hidden="true">
        {bosses.slice(0, 3).map(({ id }) => (
          <CreatureAvatar key={id} kind={id} size={72} />
        ))}
      </div>
      <div>
        <p>{bossCount > 1 ? t('multiverseBossEntrance', { count: bossCount }) : t(wave.isBossWave ? 'bossEntering' : 'surpriseEntering')}</p>
        <strong>{wave.nameHu}</strong>
      </div>
    </div>
  );
}
