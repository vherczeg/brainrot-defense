import type { CSSProperties } from 'react';
import { useGameController } from '../app/ControllerContext';
import { CHARACTER_DEFINITIONS, characterStats } from '../game/domain/characters';
import { DIFFICULTY_IDS } from '../game/domain/difficulty';
import { EMPTY_LEGENDARY_PROGRESS, recordLegendaryRanks } from '../game/domain/legendaryProgress';
import { ENEMY_DEFINITIONS } from '../game/domain/enemies';
import { MULTIVERSE_WORLDS } from '../game/domain/multiverseWorlds';
import { characterLevelFromXp } from '../game/domain/progression';
import type { PlayerProfile } from '../game/domain/types';
import { difficultyLabel, formatNumber } from '../localization';
import { CreatureAvatar } from './CreatureAvatar';
import { Icon } from './Icon';
import { Modal } from './Modal';

export function TrophyRoom({ profile }: { profile: PlayerProfile }) {
  const controller = useGameController();
  const records = profile.multiverseRecords;
  const legendary = recordLegendaryRanks(profile).legendaryProgress ?? EMPTY_LEGENDARY_PROGRESS;
  const medals = [
    { name: 'Ábel szerencséje', detail: 'Első Szerencsecsillag felhasználása', earned: legendary.starsUsed >= 1 },
    { name: 'A szerencse mestere', detail: 'Tíz Szerencsecsillag felhasználása', earned: legendary.starsUsed >= 10 },
    { name: 'Arany hadvezér', detail: 'Első 10. rangú harcos', earned: legendary.bestRank >= 10, rank: 10 },
    { name: 'Legendás hadsereg', detail: 'Első 11. rangú harcos', earned: legendary.bestRank >= 11, rank: 11 },
    { name: 'Mitikus hatalom', detail: 'Első 12. rangú harcos', earned: legendary.bestRank >= 12, rank: 12 },
    { name: 'Mitikus sereg', detail: '18 védőmezőn 18 mitikus harcos', earned: legendary.mythicArmy, rank: 12 },
  ];
  const cleared = profile.completedWaves.at(-1) ?? 0;
  const heroes = profile.characters
    .map((unit) => ({
      ...unit,
      attack: characterStats(unit.typeId, unit.mergeRank, unit.totalXp).attack,
    }))
    .sort((a, b) => b.mergeRank - a.mergeRank || b.attack - a.attack)
    .slice(0, 4);
  return (
    <Modal
      title="Multiverzum-trófeaszoba"
      size="large"
      testId="trophy-room"
      onClose={() => controller.closeModal()}
    >
      <div className="trophy-heading">
        <p>
          <strong>{profile.name}</strong> · {profile.unlockedWave}. hullám elérve
        </p>
        <p>
          Sebzésrekord egy csatában · <strong>{formatNumber(records?.bestDamage ?? 0)} HP</strong>
        </p>
      </div>
      <div className="trophy-worlds">
        {MULTIVERSE_WORLDS.map((world) => {
          const earned = cleared >= world.end;
          const unlocked = cleared >= world.start - 1;
          const difficulties = DIFFICULTY_IDS.filter((difficulty) =>
            records?.finales[difficulty]?.includes(world.end),
          );
          return (
            <article
              key={world.id}
              className="trophy-world"
              data-earned={earned}
              style={{ '--trophy-color': world.color } as CSSProperties}
            >
              <Icon name={earned ? 'trophy' : 'shield'} size={28} />
              <div>
                <h3>{world.nameHu}</h3>
                <p>
                  {world.start}–{world.end}. hullám
                </p>
                <strong>{earned ? world.trophyHu : unlocked ? 'Felfedezhető' : 'Még zárva'}</strong>
                {difficulties.length > 0 ? (
                  <small>{difficulties.map(difficultyLabel).join(' · ')}</small>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
      <section className="trophy-records">
        <h3>Nehézségi rekordok</h3>
        <dl>
          {DIFFICULTY_IDS.map((difficulty) => (
            <div key={difficulty}>
              <dt>{difficultyLabel(difficulty)}</dt>
              <dd>
                {records?.bestWave[difficulty]
                  ? `${records.bestWave[difficulty]}. hullám`
                  : 'Nincs rögzített győzelem'}
              </dd>
            </div>
          ))}
        </dl>
        <h3>Szerencse és legendák</h3>
        <p>Felhasznált Szerencsecsillagok · {legendary.starsUsed}</p>
        <ul className="legendary-medals">
          {medals.map(({ name, detail, earned, rank }) => (
            <li key={name} data-medal-earned={earned} data-legendary-rank={rank}>
              <Icon name={earned ? 'trophy' : 'shield'} size={20} />
              <span><strong>{name}</strong><small>{detail} · {earned ? 'Megszerezve' : 'Még zárva'}</small></span>
            </li>
          ))}
        </ul>
        <h3>Különleges győzelmek · {records?.specialWins.length ?? 0}</h3>
        {records?.specialWins.length ? <p>{records.specialWins.join(', ')}. hullám</p> : null}
        <h3>Legerősebb harcosaid</h3>
        <div className="trophy-roster">
          {heroes.map((unit) => (
            <div key={unit.id}>
              <CreatureAvatar kind={unit.typeId} mergeRank={unit.mergeRank} size={48} />
              <span>{CHARACTER_DEFINITIONS[unit.typeId].nameHu}</span>
              <small>
                {unit.mergeRank}. rang · {characterLevelFromXp(unit.totalXp)}. szint
              </small>
            </div>
          ))}
        </div>
        <h3>Legyőzött Multiverzum-bossok · {records?.bossTypes.length ?? 0}</h3>
        <div className="trophy-roster">
          {records?.bossTypes.map((id) => (
            <div key={id}>
              <CreatureAvatar kind={id} size={45} />
              <span>{ENEMY_DEFINITIONS[id].nameHu}</span>
            </div>
          ))}
        </div>
        {!records ? <p>Az eredményeket a következő Multiverzum-csatádtól rögzítjük.</p> : null}
      </section>
    </Modal>
  );
}
