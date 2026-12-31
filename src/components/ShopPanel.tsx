import { useState } from 'react';
import { useGameController } from '../app/ControllerContext';
import {
  CHARACTER_DEFINITIONS,
  CHARACTER_TYPE_IDS,
  characterStats,
  directPurchaseCost,
  maxPurchasableRank,
  purchaseValueForRank,
} from '../game/domain/characters';
import { EXPANSION_COLUMN_ORDER, emptyAlliedCells } from '../game/domain/grid';
import { nextExpansionCost } from '../game/domain/expansion';
import { isMultiverseWave } from '../game/domain/multiverse';
import {
  UPGRADE_DEFINITIONS,
  UPGRADE_KINDS,
  maxUpgradeLevelReached,
  upgradeCost,
  upgradeLevel,
} from '../game/domain/upgrades';
import {
  MAX_EXPANSION_CELLS,
  type CharacterTypeId,
  type PlayerProfile,
  type UpgradeKind,
} from '../game/domain/types';
import { formatNumber, t } from '../localization';
import { CreatureAvatar } from './CreatureAvatar';
import { Icon } from './Icon';

function ShopUnitCard({
  profile,
  typeId,
  hasSpace,
}: {
  profile: PlayerProfile;
  typeId: CharacterTypeId;
  hasSpace: boolean;
}) {
  const controller = useGameController();
  const [pickedRank, setPickedRank] = useState(1);
  const maxRank = maxPurchasableRank(profile, typeId);
  const rank = Math.min(pickedRank, maxRank);
  const definition = CHARACTER_DEFINITIONS[typeId];
  const stats = characterStats(typeId, rank, 0);
  const cost = directPurchaseCost(typeId, rank);
  const tooExpensive = profile.coins < cost;
  const reason = tooExpensive ? t('notEnoughCoins') : !hasSpace ? t('boardFull') : t('buy');

  return (
    <article className="shop-card" data-testid={`shop-card-${typeId}`}>
      <div className="shop-card__art">
        <CreatureAvatar kind={typeId} size={58} title={definition.nameHu} mergeRank={rank} />
      </div>
      <div className="shop-card__body">
        <div className="shop-card__title-row">
          <h3 className="shop-card__name">{definition.nameHu}</h3>
          <span className="rank-chip" data-legendary-rank={rank >= 10 ? rank : undefined}>
            {t('rankWithNumber', { rank })}
          </span>
          <span className="level-chip">{t('levelWithNumber', { level: 1 })}</span>
        </div>
        <p className="shop-card__role">{definition.roleHu}</p>
        <p className="shop-card__special">{definition.specialHu}</p>
        <div className="mini-stats">
          <span>
            <Icon name="skull" size={14} /> {formatNumber(stats.attack)}
          </span>
          <span>
            <Icon name="life-heart" size={14} className="heart-icon" /> {formatNumber(stats.maxHp)}
          </span>
          <span>
            <Icon name="timer" size={14} /> {stats.attackIntervalSec}s
          </span>
        </div>
      </div>
      <button
        type="button"
        className="buy-button"
        disabled={tooExpensive || !hasSpace}
        title={reason}
        aria-label={`${t('buy')} – ${definition.nameHu} – ${rank}. rang – ${formatNumber(cost)} ${t('coins')}`}
        onClick={(event) => {
          if (event.detail <= 1) controller.purchase(typeId, rank);
        }}
        data-testid={`shop-buy-${typeId}`}
      >
        <Icon name="coin" size={18} /> {formatNumber(cost)}
      </button>
      {maxRank > 1 ? (
        <div className="shop-rank-options">
          <label>
            <span>Vásárolni kívánt rang</span>
            <select
              aria-label={`${definition.nameHu} vásárlási rangja`}
              data-testid={`shop-rank-${typeId}`}
              value={rank}
              onChange={(event) => setPickedRank(Number(event.currentTarget.value))}
            >
              {Array.from({ length: maxRank }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {index + 1}. rang
                </option>
              ))}
            </select>
          </label>
          <small>Legerősebb saját példány · {maxRank}. rang</small>
          {rank > 1 ? (
            <dl className="shop-rank-prices">
              <div>
                <dt>Kézi egyesítés</dt>
                <dd>{formatNumber(purchaseValueForRank(typeId, rank))} érme</dd>
              </div>
              <div>
                <dt>Közvetlen vásárlás (+50%)</dt>
                <dd>{formatNumber(cost)} érme</dd>
              </div>
            </dl>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function ShopPanel({ profile, waveId }: { profile: PlayerProfile; waveId: number }) {
  const controller = useGameController();
  const hasSpace = emptyAlliedCells(profile.characters, profile.expansionCells).length > 0;

  return (
    <section className="panel shop-panel">
      <div className="panel-heading">
        <div>
          <p className="panel-label">{t('shopTitle')}</p>
          <h2 className="panel-title">{t('shopSubtitle')}</h2>
        </div>
        <span className="coin-pill coin-pill--small">
          <Icon name="coin" size={16} />
          {formatNumber(profile.coins)}
        </span>
      </div>
      <div className="shop-list">
        {CHARACTER_TYPE_IDS.map((typeId) => (
          <ShopUnitCard key={typeId} profile={profile} typeId={typeId} hasSpace={hasSpace} />
        ))}
      </div>
      {!hasSpace ? (
        <p className="shop-warning">
          <Icon name="warning" size={16} />
          {t('boardFull')}
        </p>
      ) : null}
      <div className="upgrades-block">
        <div className="panel-heading">
          <div>
            <p className="panel-label">{t('upgradesTitle')}</p>
            <h2 className="panel-title">{t('upgradesSubtitle')}</h2>
          </div>
        </div>
        <div className="upgrades-list">
          {UPGRADE_KINDS.map((kind: UpgradeKind) => {
            const definition = UPGRADE_DEFINITIONS[kind];
            const level = upgradeLevel(profile, kind);
            const maxed = maxUpgradeLevelReached(profile, kind);
            const stat = t(kind === 'army-attack' ? 'statAttack' : 'statHp');
            const cost = maxed ? 0 : upgradeCost(kind, level);
            const tooExpensive = !maxed && profile.coins < cost;
            return (
              <article className="upgrade-card" key={kind} data-testid={`upgrade-${kind}`}>
                <div className="upgrade-card__body">
                  <div className="upgrade-card__title-row">
                    <h3 className="upgrade-card__name">{definition.nameHu}</h3>
                    <span className="level-chip">{t('upgradeLevelLabel', { level })}</span>
                  </div>
                  <p className="upgrade-card__effect">
                    {t('upgradeCurrentEffect', {
                      stat,
                      percent: Math.round(level * definition.levelFactor * 100),
                    })}
                  </p>
                  {maxed ? null : (
                    <p className="upgrade-card__description">
                      {t('upgradeNextEffect', {
                        level: level + 1,
                        percent: Math.round((level + 1) * definition.levelFactor * 100),
                      })}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  className="buy-button"
                  disabled={maxed || tooExpensive}
                  title={
                    maxed
                      ? t('errorMaxUpgrade')
                      : tooExpensive
                        ? t('notEnoughCoins')
                        : t('upgradeBuy')
                  }
                  aria-label={`${t('upgradeBuy')} – ${definition.nameHu} – ${cost} ${t('coins')}`}
                  onClick={(event) => {
                    if (event.detail <= 1) controller.purchaseUpgrade(kind);
                  }}
                  data-testid={`upgrade-buy-${kind}`}
                >
                  {maxed ? (
                    t('upgradeMaxLabel')
                  ) : (
                    <>
                      <Icon name="coin" size={18} />
                      {formatNumber(cost)}
                    </>
                  )}
                </button>
              </article>
            );
          })}
        </div>
      </div>
      <ExpansionBlock profile={profile} multiverse={isMultiverseWave(waveId)} />
    </section>
  );
}

function ExpansionBlock({ profile, multiverse }: { profile: PlayerProfile; multiverse: boolean }) {
  const controller = useGameController();
  const count = Math.min(MAX_EXPANSION_CELLS, Math.max(0, Math.floor(profile.expansionCells)));
  const cost = nextExpansionCost(count, profile.settings.difficulty);
  const maxed = cost === null;
  const tooExpensive = !maxed && profile.coins < (cost ?? 0);
  const nextColumn = EXPANSION_COLUMN_ORDER[count];
  return (
    <div className="upgrades-block expansion-block" data-testid="expansion-block">
      <div className="panel-heading">
        <div>
          <p className="panel-label">{t('expansionTitle')}</p>
          <h2 className="panel-title">{t('expansionSubtitle')}</h2>
        </div>
        <span className="rank-chip" data-testid="expansion-count">
          {t('expansionExtraCells', { count, max: MAX_EXPANSION_CELLS })}
        </span>
      </div>
      <p className="upgrade-card__description">
        {t(multiverse ? 'multiverseExpansion' : 'expansionTradeoffHint')}
      </p>
      {multiverse ? null : (
        <p className="expansion-mirror" data-testid="expansion-mirror">
          <Icon name="skull" size={14} />
          {t('expansionMirrorInvasion', { count })}
        </p>
      )}
      <article className="upgrade-card">
        <div className="upgrade-card__body">
          <h3 className="upgrade-card__name">
            {nextColumn === undefined
              ? t('expansionBuy')
              : t('expansionNextCell', { cell: `${String.fromCharCode(65 + nextColumn)}6` })}
          </h3>
          <p className="upgrade-card__description">
            {maxed
              ? t('errorMaxExpansion')
              : t('expansionCostLabel', { cost: formatNumber(cost ?? 0) })}
          </p>
        </div>
        <button
          type="button"
          className="buy-button"
          disabled={maxed || tooExpensive}
          title={
            maxed ? t('errorMaxExpansion') : tooExpensive ? t('notEnoughCoins') : t('expansionBuy')
          }
          onClick={(event) => {
            if (event.detail <= 1) controller.purchaseExpansion();
          }}
          data-testid="expansion-buy"
        >
          {maxed ? (
            t('expansionMaxLabel')
          ) : (
            <>
              <Icon name="coin" size={18} />
              {formatNumber(cost ?? 0)}
            </>
          )}
        </button>
      </article>
    </div>
  );
}
