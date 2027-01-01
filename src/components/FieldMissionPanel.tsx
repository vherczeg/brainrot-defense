import { canAcceptFieldMission, type FieldMission } from '../game/domain/fieldMissions';
import type { CharacterInstance } from '../game/domain/types';
import { formatNumber } from '../localization';
import { Icon } from './Icon';

export function FieldMissionPanel({
  mission,
  characters,
  accepted,
  onToggle,
}: {
  mission: FieldMission;
  characters: readonly CharacterInstance[];
  accepted: boolean;
  onToggle: () => void;
}) {
  const eligible = canAcceptFieldMission(mission, characters);
  return (
    <section className="field-mission panel" aria-label="Terepi küldetés" data-testid="field-mission">
      <div className="field-mission__details">
        <p className="panel-label">Terepi küldetés</p>
        <h3>{mission.title}</h3>
        <p className="field-mission__hint">{mission.detail}</p>
        {!eligible ? <p className="field-mission__warning">A jelenlegi sereged még nem felel meg a feltételnek.</p> : null}
      </div>
      <div className="field-mission__actions">
        <span className="field-mission__reward"><Icon name="coin" size={16} /> +{formatNumber(mission.rewardCoins)} arany</span>
        <button
          type="button"
          className="button button--soft button--compact"
          aria-pressed={accepted}
          disabled={!eligible && !accepted}
          data-testid="field-mission-toggle"
          onClick={onToggle}
        >
          {accepted ? 'Vállalva' : 'Vállalom'}
        </button>
      </div>
    </section>
  );
}
