import { CHARACTER_DEFINITIONS } from '../game/domain/characters';
import { ENEMY_DEFINITIONS } from '../game/domain/enemies';
import type { MultiverseChallenge } from '../game/domain/multiverseChallenges';
import type { BattleReport } from '../game/simulation/battleReport';
import { formatNumber } from '../localization';

export function DefeatAnalysis({ report, challenge }: { report: BattleReport; challenge: MultiverseChallenge | undefined }) {
  const boss = report.topBoss && ENEMY_DEFINITIONS[report.topBoss.typeId];
  const fallen = report.firstLoss && CHARACTER_DEFINITIONS[report.firstLoss.typeId];
  const response = report.challenge;
  const advice = challenge?.hintHu ?? (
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
              : 'A sereg elfogyott, mielőtt az ellenfelek elestek. Próbáld a Vasfalat, hogy a távolsági harcosok több ideig tudjanak támadni.');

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
        {response && (response.shieldHits > 0 || response.shieldOpened > 0) ? (
          <div><dt>Energiapajzs</dt><dd>{response.shieldHits} tompított találat · {response.shieldOpened} megnyitás</dd></div>
        ) : null}
        {response && response.regenerationStopped > 0 ? (
          <div><dt>Megszakított regeneráció</dt><dd>{response.regenerationStopped} alkalom</dd></div>
        ) : null}
        {response && response.hazardDamage > 0 ? (
          <div><dt>Mezők okozta sebzés</dt><dd>{formatNumber(response.hazardDamage)} HP</dd></div>
        ) : null}
        {response && response.ambushStopped > 0 ? (
          <div><dt>Megállított árnyugrás</dt><dd>{response.ambushStopped} alkalom</dd></div>
        ) : null}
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
