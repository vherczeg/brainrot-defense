import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { LuckyStarDock } from './LuckyStarDock';
import type { LuckyStarOffer } from '../game/domain/legendaryProgress';
import type { GameController } from '../app/controller';
import { BattleScene, SCENE_HEIGHT, SCENE_WIDTH } from '../game/rendering/scenes/BattleScene';
import { t } from '../localization';

export function BattlefieldView({
  controller,
  ready,
  onReady,
  starLane,
  canOfferStar,
  starOffer,
  selectedId,
}: {
  controller: GameController;
  ready: boolean;
  onReady: () => void;
  starLane: boolean;
  canOfferStar: boolean;
  starOffer: LuckyStarOffer | undefined;
  selectedId: string | null;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const starTargetRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const parent = parentRef.current;
    if (!parent) return;
    let active = true;
    const scene = new BattleScene(
      controller,
      () => {
        if (active) onReady();
      },
      (x, y) => {
        const target = starTargetRef.current;
        if (!target || target.disabled) return false;
        const bounds = target.getBoundingClientRect();
        return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
      },
    );
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      width: SCENE_WIDTH,
      height: SCENE_HEIGHT,
      transparent: true,
      backgroundColor: 'rgba(0,0,0,0)',
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [scene],
      audio: { noAudio: true },
      render: {
        antialias: true,
        pixelArt: false,
        roundPixels: false,
      },
      fps: {
        target: 60,
        forceSetTimeOut: false,
      },
    });
    // Scrolling can move the canvas before Phaser's resize listener refreshes its bounds.
    const refreshInputBounds = () => game.scale.updateBounds();
    parent.addEventListener('pointerdown', refreshInputBounds, true);
    parent.addEventListener('touchstart', refreshInputBounds, true);
    return () => {
      active = false;
      parent.removeEventListener('pointerdown', refreshInputBounds, true);
      parent.removeEventListener('touchstart', refreshInputBounds, true);
      game.destroy(true);
    };
  }, [controller, onReady]);

  return (
    <div
      className={starLane ? 'battlefield-layout battlefield-layout--star' : 'battlefield-layout'}
    >
      <div className="battlefield" data-testid="battlefield" data-ready={ready} aria-busy={!ready}>
        <div ref={parentRef} className="battlefield__canvas" />
        {ready ? null : (
          <p className="battlefield__loading" role="status">
            {t('arenaLoading')}
          </p>
        )}
      </div>
      {starLane ? (
        <LuckyStarDock
          canOffer={canOfferStar}
          offer={starOffer}
          selectedId={selectedId}
          targetRef={starTargetRef}
        />
      ) : null}
    </div>
  );
}
