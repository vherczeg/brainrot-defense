import { useEffect, useState } from 'react';
import { ENEMY_DEFINITIONS } from '../game/domain/enemies';
import type { WaveDefinition } from '../game/domain/types';
import { t } from '../localization';
import { CreatureAvatar } from './CreatureAvatar';

export function BossEntrance({ wave }: { wave: WaveDefinition }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 2100);
    return () => window.clearTimeout(timer);
  }, []);

  const bosses = wave.enemies.filter(({ typeId }) => ENEMY_DEFINITIONS[typeId].isBoss);
  if (!visible || bosses.length === 0) return null;

  return (
    <div className="boss-entrance" role="status" data-testid="boss-entrance">
      <div className="boss-entrance__portraits" aria-hidden="true">
        {bosses.map(({ typeId }) => (
          <CreatureAvatar key={typeId} kind={typeId} size={86} />
        ))}
      </div>
      <div>
        <p>{t(wave.isBossWave ? 'bossEntering' : 'surpriseEntering')}</p>
        <strong>{wave.nameHu}</strong>
      </div>
    </div>
  );
}
