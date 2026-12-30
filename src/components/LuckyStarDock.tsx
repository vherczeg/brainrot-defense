import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useGameController } from '../app/ControllerContext';
import type { LuckyStarOffer } from '../game/domain/legendaryProgress';
import { FIRST_STAR_DURATION_MS, STAR_DURATION_MS } from '../game/domain/luckyStar';

export function AccessibleLuckyStar({
  offer,
  selectedId,
}: {
  offer: LuckyStarOffer;
  selectedId: string | null;
}) {
  const controller = useGameController();
  const [expired, setExpired] = useState(() => Date.now() >= offer.expiresAt);
  useEffect(() => {
    const timeout = window.setTimeout(
      () => setExpired(true),
      Math.max(0, offer.expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [offer.expiresAt]);
  if (expired) return null;
  return (
    <button
      type="button"
      className="button button--soft"
      disabled={!selectedId}
      onClick={() => {
        if (selectedId) controller.useLuckyStar(selectedId);
      }}
      data-testid="accessible-lucky-star"
    >
      Ábel Szerencsecsillaga · kijelölt harcos fejlesztése
    </button>
  );
}

export function LuckyStarDock({
  canOffer,
  offer,
  selectedId,
  targetRef,
}: {
  canOffer: boolean;
  offer: LuckyStarOffer | undefined;
  selectedId: string | null;
  targetRef: RefObject<HTMLButtonElement | null>;
}) {
  const dockRef = useRef<HTMLDivElement>(null);

  useOfferWhenVisible(dockRef, canOffer && !offer);

  return (
    <div className="lucky-star-dock">
      <div className="lucky-star-anchor" ref={dockRef}>
        {offer && !offer.used ? (
          <LuckyStarTarget
            key={offer.wave}
            offer={offer}
            selectedId={selectedId}
            targetRef={targetRef}
          />
        ) : null}
      </div>
    </div>
  );
}

export function useOfferWhenVisible(anchorRef: RefObject<HTMLElement | null>, enabled: boolean) {
  const controller = useGameController();
  useEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || !enabled) return;
    let inView = false;
    const show = () => {
      if (inView && document.visibilityState === 'visible')
        controller.offerLuckyStarOnVisibleBoard();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = Boolean(entry && entry.intersectionRatio >= 0.6);
        show();
      },
      { threshold: 0.6 },
    );
    observer.observe(anchor);
    document.addEventListener('visibilitychange', show);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', show);
    };
  }, [anchorRef, enabled, controller]);
}

function LuckyStarTarget({
  offer,
  selectedId,
  targetRef,
}: {
  offer: LuckyStarOffer;
  selectedId: string | null;
  targetRef: RefObject<HTMLButtonElement | null>;
}) {
  const controller = useGameController();
  const [now, setNow] = useState(Date.now);
  const remaining = offer.expiresAt - now;
  const duration = offer.first ? FIRST_STAR_DURATION_MS : STAR_DURATION_MS;
  const fraction = Math.min(1, Math.max(0, remaining / duration));
  const expired = remaining <= 0;

  useEffect(() => {
    const paint = () => setNow(Date.now());
    const clock = window.setInterval(paint, 80);
    const stop = window.setTimeout(
      () => {
        paint();
        window.clearInterval(clock);
      },
      Math.max(0, offer.expiresAt - Date.now() + 430),
    );
    return () => {
      window.clearInterval(clock);
      window.clearTimeout(stop);
    };
  }, [offer.expiresAt]);

  if (remaining <= -420) return null;
  const style = {
    '--star-progress': `${fraction * 360}deg`,
    '--star-opacity': Math.max(0.47, Math.sqrt(fraction)),
    '--star-pulse': `${800 + fraction * 1000}ms`,
  } as CSSProperties;

  return (
    <div className="lucky-star-offer" data-expired={expired} style={style}>
      <button
        ref={targetRef}
        type="button"
        className="lucky-star-target"
        data-testid="lucky-star-target"
        data-wave={offer.wave}
        data-expires-at={offer.expiresAt}
        data-first={offer.first}
        disabled={expired}
        aria-label="Ábel Szerencsecsillaga · kijelölt harcos fejlesztése"
        aria-describedby={offer.first ? 'lucky-star-instructions' : undefined}
        onClick={() => {
          if (selectedId) controller.useLuckyStar(selectedId);
        }}
      >
        <span className="lucky-star-ring" aria-hidden="true" />
        <span className="lucky-star-gem" aria-hidden="true">
          <span className="lucky-star-face" />
        </span>
        <span className="lucky-star-glints" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="lucky-star-seconds" aria-hidden="true">
          {Math.max(0, Math.ceil(remaining / 1000))}
        </span>
      </button>
      <div className="lucky-star-copy">
        <strong>Ábel csillaga</strong>
        {offer.first ? (
          <span id="lucky-star-instructions">Húzz ide egy harcost, hogy rögtön rangot lépjen!</span>
        ) : (
          <span>Húzz ide egy harcost · +1 rang</span>
        )}
      </div>
    </div>
  );
}
