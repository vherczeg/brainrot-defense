import { useGameController } from '../app/ControllerContext';
import {
  COMMANDER_TACTICS,
  TACTIC_IDS,
  type CommanderTactic,
} from '../game/domain/commanderTactics';

export function TacticsSelector({ selected }: { selected: CommanderTactic }) {
  const controller = useGameController();

  return (
    <section className="panel tactics-panel" aria-labelledby="tactics-title">
      <h2 className="panel-title" id="tactics-title">
        Hadvezéri taktika
      </h2>
      <p className="unit-tactics-hint">
        A Rinó fedezi közeli társait. A Bagoly által lassított bossok ellen a többi harcos 12%-kal
        többet sebez. A Skorpió villáma két másik célpontra is átugorhat.
      </p>
      <div className="tactics-options">
        {TACTIC_IDS.map((id) => {
          const tactic = COMMANDER_TACTICS[id];
          return (
            <button
              type="button"
              className="button button--ghost"
              key={id}
              data-testid={`tactic-${id}`}
              aria-pressed={id === selected}
              onClick={() => controller.updateSettings({ commanderTactic: id })}
            >
              <strong>{tactic.nameHu}</strong>
              <small>{tactic.descriptionHu}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}
