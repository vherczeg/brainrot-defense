import { CHARACTER_DEFINITIONS } from '../game/domain/characters';
import { ENEMY_DEFINITIONS } from '../game/domain/enemies';
import type { BattleReport } from '../game/simulation/battleReport';
import { formatNumber } from '../localization';

export function DefeatAnalysis({ report }: { report: BattleReport }) {
  const boss = report.topBoss && ENEMY_DEFINITIONS[report.topBoss.typeId];
  const fallen = report.firstLoss && CHARACTER_DEFINITIONS[report.firstLoss.typeId];
  const advice =
    report.enemyHealing > Math.max(1000, report.damageDealt * 0.16)
      ? 'A visszagyógyítás elnyelte a sebzésed jelentős részét. Próbálj egy oldalra terelni több lövészt, hogy gyorsabban kiiktassák a gyógyítót.'
      : report.timedOut
        ? 'Voltak túlélő védőid, de lejárt az idő. Több sebzést hozhat a Totális támadás vagy a páncélhoz illő távolsági támadó.'
        : report.firstLoss &&
            report.firstLoss.seconds < 12 &&
            report.firstLoss.typeId !== 'armored-rhino'
          ? 'Az első harcosod korán elesett. Tedd hátrébb a törékeny támadókat, és használj elöl Páncél Rinót.'
          : boss?.abilities?.phaseShift
            ? 'Az Árny módban harcoló boss okozta a legtöbb kárt. A Bagoly vagy a Skorpió megszakíthatja ezt a képességét.'
            : boss?.abilities?.poison
              ? 'A legnagyobb sebzést mérgező boss okozta. Próbálj távolabbról összpontosítani rá, és időzítsd az Őrzőpajzsot a veszélyes szakaszra.'
              : 'A sereg elfogyott, mielőtt az ellenfelek elestek. Próbáld a Vasfalat, hogy a távolsági harcosok több ideig tudjanak támadni.';

  return (
    <section
      className="result-defeat-analysis"
      data-testid="defeat-analysis"
      aria-label="Csataelemzés"
    >
      <h4>Csataelemzés</h4>
      <dl>
        <div>
          <dt>Okozott sebzés</dt>
          <dd>{formatNumber(report.damageDealt)}</dd>
        </div>
        <div>
          <dt>Ellenség visszagyógyított</dt>
          <dd>{formatNumber(report.enemyHealing)} HP</dd>
        </div>
        <div>
          <dt>Ellenség maradék életereje</dt>
          <dd>
            {formatNumber(report.remainingHp)} HP ({formatNumber(report.remainingHpPercent)}%)
          </dd>
        </div>
        <div>
          <dt>Csataidő</dt>
          <dd>
            {formatNumber(report.elapsedSec)} s{report.timedOut ? ' · Lejárt az idő' : ''}
          </dd>
        </div>
        {boss && report.topBoss ? (
          <div>
            <dt>Legtöbbet sebző boss</dt>
            <dd>
              {boss.nameHu} · {formatNumber(report.topBoss.amount)} HP
            </dd>
          </div>
        ) : null}
        {fallen && report.firstLoss ? (
          <div>
            <dt>Első elesett védő</dt>
            <dd>
              {fallen.nameHu} · {formatNumber(report.firstLoss.seconds)} s
            </dd>
          </div>
        ) : null}
      </dl>
      <p>{advice}</p>
    </section>
  );
}
