import Phaser from 'phaser';
import type { GameController, VisualEvent } from '../../../app/controller';
import { canMergeCharacters, CHARACTER_DEFINITIONS } from '../../../game/domain/characters';
import { ENEMY_DEFINITIONS } from '../../../game/domain/enemies';
import { characterLevelFromXp } from '../../../game/domain/progression';
import {
  ALLY_ROW_START,
  BOARD_COLS,
  BOARD_ROWS,
  CAMPAIGN_MAX_MERGE_RANK,
  type CharacterTypeId,
  type EnemyTypeId,
} from '../../../game/domain/types';
import {
  characterAt,
  EXPANSION_ROW,
  isPlayableAlliedCell,
  unlockedExpansionColumns,
} from '../../../game/domain/grid';
import { getWaveForProfile } from '../../domain/waves';
import { applyMirrorInvasion } from '../../domain/mirrorInvasion';
import type { BattleEvent, BattleState, BattleUnit } from '../../../game/simulation/types';
import { GUARDIAN_HP_FRACTION } from '../../simulation/battle';
import type { BattleRenderFrame } from '../../simulation/battleSession';
import { isFlyingCreature } from '../creatureArt';
import { drawCreatureArtToGraphics } from '../creatureArtPhaser';
import { CreatureRig } from '../creatureRig';
import { arenaForWave, DEFAULT_ARENA, preloadDefinitiveArenas } from '../definitiveArena';
import { worldForWave } from '../../domain/multiverseWorlds';
import { challengeMarks, multiverseChallenge } from '../../domain/multiverseChallenges';
import {
  definitiveAppearance,
  DEFINITIVE_ORIGIN,
  preloadDefinitiveSprites,
  registerDefinitiveSprites,
} from '../definitiveSprites';
import {
  LASER_CROCODILE_ANIMATIONS,
  LASER_CROCODILE_EFFECTS,
} from '../laserCrocodile';
import { LaserAttackRelease } from '../laserAttackRelease';
import { playLaserCrocodileDeathOnce } from '../laserCrocodileDeath';
import {
  attackLinkColor,
  easeDisplayHp,
  healthBarMetrics,
  healthBarSegments,
} from '../battleReadability';
import {
  LIGHTNING_SCORPION_ANIMATIONS,
  LIGHTNING_SCORPION_EFFECTS,
} from '../lightningScorpion';
import {
  ARMORED_SNAIL_EFFECT_ANIMATIONS,
  ARMORED_SNAIL_EFFECTS,
  ARMORED_SNAIL_ENEMY_ID,
  preloadArmoredSnailEffects,
  registerArmoredSnailEffectsAnimations,
} from '../armoredSnail';
import {
  GREEN_VENOM_FALCON_EFFECT_ANIMATIONS,
  GREEN_VENOM_FALCON_EFFECTS,
  GREEN_VENOM_FALCON_ENEMY_ID,
  GREEN_VENOM_FALCON_PROJECTILE_EFFECTS,
} from '../greenVenomFalcon';
import {
  MEGA_BRAINROT_GORILLA_ANIMATIONS,
  MEGA_BRAINROT_GORILLA_EFFECTS,
  MEGA_BRAINROT_GORILLA_ENEMY_ID,
} from '../megaBrainrotGorilla';
import { resolvePublicAssetUrl } from '../publicAssets';
import {
  CHAOS_ARENA_FLOOR_TEXTURE_KEY,
  chaosArenaFloorFrame,
  preloadChaosArena,
} from '../chaosArena';
import {
  ARENA_SPAWN_PORTAL_DISPLAY_SIZE,
  arenaSpawnPortalAnimationKey,
  preloadArenaSpawnPortal,
  registerArenaSpawnPortalAnimations,
} from '../arenaSpawnPortal';
import { t } from '../../../localization';

export const SCENE_WIDTH = 760;
export const SCENE_HEIGHT = 740;
const BOARD_X = 56;
const BOARD_Y = 70;
const CELL = 108;
const BOARD_WIDTH = BOARD_COLS * CELL;
const BOARD_HEIGHT = BOARD_ROWS * CELL;
const GAP = 4;
const UNIT_FEET_Y = 30;
const LEGENDARY_COLORS: Readonly<Record<number, number>> = { 10: 0xffd66b, 11: 0x7dd6ff, 12: 0xd7a0ff };
const SPAWN_PORTAL_X = BOARD_X + BOARD_WIDTH + 32;
const SPAWN_PORTAL_Y = BOARD_Y + CELL * 0.5;
const UNIT_EFFECT_SHEETS = [
    ...LASER_CROCODILE_ANIMATIONS,
    ...LIGHTNING_SCORPION_ANIMATIONS,
    ...MEGA_BRAINROT_GORILLA_ANIMATIONS,
    ...GREEN_VENOM_FALCON_EFFECT_ANIMATIONS,
].filter(({ url }) => url.startsWith('assets/effects/') || url.startsWith('/assets/effects/'));
const UNIT_EFFECT_KEYS = new Set(
  [...UNIT_EFFECT_SHEETS, ...ARMORED_SNAIL_EFFECT_ANIMATIONS].map(({ key }) => key),
);

type UnitAnimationState = 'idle' | 'walk' | 'attack' | 'hurt';
type UnitPlayableState = UnitAnimationState | 'fly' | 'claw' | 'poison' | 'spin' | 'spin-break';
type UnitLocomotion = 'idle' | 'walk';
type UnitAction = 'attack' | 'hurt' | 'poison';

interface AnimatedCharacterEffects {
  readonly projectile: string;
  readonly muzzle: string;
  readonly impact: string;
}

interface AnimatedCharacterVisual {
  readonly animationKey: (state: UnitPlayableState) => string;
  readonly idleFrame: number;
  readonly deathKey: string;
}

interface Cell {
  readonly col: number;
  readonly row: number;
}

interface UnitActionHandler {
  readonly event: string;
  readonly handler: () => void;
}

interface UnitView {
  readonly container: Phaser.GameObjects.Container;
  readonly health: Phaser.GameObjects.Graphics;
  readonly team: 'ally' | 'enemy';
  readonly typeId: CharacterTypeId | EnemyTypeId;
  readonly sprite: Phaser.GameObjects.Sprite | null;
  readonly visual: AnimatedCharacterVisual | null;
  readonly rig: CreatureRig | null;
  readonly baseX: number;
  readonly baseY: number;
  readonly phaseOffset: number;
  locomotion: UnitLocomotion;
  action: UnitAction | null;
  actionHandler: UnitActionHandler | null;
  laserRelease: LaserAttackRelease | null;
  deathCleanup: (() => void) | null;
  spinAura: Phaser.GameObjects.Container | null;
  animationOverride: UnitPlayableState | null;
  pendingHurt: boolean;
  lastX: number;
  lastY: number;
  nextTrailAt: number;
  lastHp: number;
  lastWard: number;
  displayHp: number;
  alive: boolean;
}

type Mode = 'prep' | 'battle' | 'none';

function basicAnimationState(state: UnitPlayableState): UnitAnimationState {
  switch (state) {
    case 'fly':
      return 'walk';
    case 'claw':
    case 'poison':
      return 'attack';
    case 'spin':
    case 'spin-break':
      return 'idle';
    default:
      return state;
  }
}

function cellCenterX(col: number): number {
  return BOARD_X + (col + 0.5) * CELL;
}

function cellCenterY(row: number): number {
  return BOARD_Y + (row + 0.5) * CELL;
}

function gridToPixel(x: number, y: number): { px: number; py: number } {
  return { px: BOARD_X + x * CELL, py: BOARD_Y + y * CELL };
}

function isCellEqual(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row;
}

export class BattleScene extends Phaser.Scene {
  private readonly systemReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly controller: GameController;
  private mode: Mode = 'none';
  private lastPrepVersion = -1;
  private readonly unitViews = new Map<string, UnitView>();
  private previousBattleTick: BattleState | null = null;
  private previousUnits = new Map<string, BattleUnit>();
  private previewViews: Phaser.GameObjects.Container[] = [];
  private terrainLayer: Phaser.GameObjects.Container | null = null;
  private arena: Phaser.GameObjects.Image | null = null;
  private arenaWave = 0;
  private atmosphere: Phaser.GameObjects.Graphics | undefined;
  private worldLinks: Phaser.GameObjects.Graphics | undefined;
  private portalLayer: Phaser.GameObjects.Container | null = null;
  private staticBoard: Phaser.GameObjects.Graphics | null = null;
  private expansionLayer: Phaser.GameObjects.Graphics | null = null;
  private groundEffectsLayer: Phaser.GameObjects.Container | null = null;
  private highlightLayer: Phaser.GameObjects.Graphics | null = null;
  private hoverLayer: Phaser.GameObjects.Graphics | null = null;
  private unitsLayer: Phaser.GameObjects.Container | null = null;
  private previewLayer: Phaser.GameObjects.Container | null = null;
  private effectsLayer: Phaser.GameObjects.Container | null = null;
  private waveLabel: Phaser.GameObjects.Text | null = null;
  private dragMarker: Phaser.GameObjects.Container | null = null;
  private draggingId: string | null = null;
  private dragOrigin: Cell | null = null;
  private pendingCellTap: Cell | null = null;
  private placementPointer: Phaser.Input.Pointer | null = null;
  private pointerDownAt: { x: number; y: number } | null = null;
  private isDragging = false;
  private selectedWasSet = false;

  constructor(
    controller: GameController,
    private readonly onReady: () => void,
    private readonly isLuckyStarTarget?: (x: number, y: number) => boolean,
  ) {
    super({ key: 'BattleScene' });
    this.controller = controller;
  }

  preload(): void {
    const baseUrl = import.meta.env.BASE_URL;
    for (const asset of UNIT_EFFECT_SHEETS) {
      this.load.spritesheet(asset.key, resolvePublicAssetUrl(asset.url, baseUrl), {
        frameWidth: asset.frameWidth,
        frameHeight: asset.frameHeight,
        endFrame: asset.frames - 1,
      });
    }
    preloadArmoredSnailEffects(this, baseUrl);
    preloadChaosArena(this, baseUrl);
    preloadArenaSpawnPortal(this, baseUrl);
    preloadDefinitiveSprites(this);
    preloadDefinitiveArenas(this);
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.RENDER, this.onReady);
    for (const asset of UNIT_EFFECT_SHEETS) {
      if (this.anims.exists(asset.key) || !this.textures.exists(asset.key)) continue;
      this.anims.create({
        key: asset.key,
        frames: this.anims.generateFrameNumbers(asset.key, { start: 0, end: asset.frames - 1 }),
        frameRate: asset.fps,
        repeat: asset.repeat,
      });
    }
    registerArmoredSnailEffectsAnimations(this);
    registerArenaSpawnPortalAnimations(this);
    registerDefinitiveSprites(this);
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)');
    this.terrainLayer = this.add.container(0, 0).setDepth(-10);
    this.drawTerrain();
    this.portalLayer = this.add.container(0, 0).setDepth(-5);
    this.drawSpawnPortal();
    this.staticBoard = this.add.graphics();
    this.drawStaticBoard();
    this.expansionLayer = this.add.graphics();
    this.drawExpansion();
    this.groundEffectsLayer = this.add.container(0, 0);
    this.worldLinks = this.add.graphics();
    this.highlightLayer = this.add.graphics();
    this.hoverLayer = this.add.graphics();
    this.previewLayer = this.add.container(0, 0);
    this.unitsLayer = this.add.container(0, 0);
    this.effectsLayer = this.add.container(0, 0);
    this.waveLabel = this.add
      .text(BOARD_X, 16, '', {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#09151c',
        strokeThickness: 5,
      })
      .setOrigin(0, 0);
    this.add
      .text(BOARD_X + BOARD_WIDTH, 20, t('canvasEnemyZone'), {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ff8aa5',
        stroke: '#09151c',
        strokeThickness: 4,
      })
      .setOrigin(1, 0);
    this.add
      .text(BOARD_X + BOARD_WIDTH / 2, BOARD_Y + BOARD_HEIGHT + 8, t('canvasAllyZone'), {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#75ffc2',
        stroke: '#09151c',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0);

    // Apply pause/speed before Phaser advances its next animation frame.
    let resultVisible = false;
    const unsubscribeClock = this.controller.subscribe(() => {
      const covered = this.controller.getSnapshot().phase === 'result';
      if (covered !== resultVisible) {
        resultVisible = covered;
        // Keep the last battlefield frame behind the result without redrawing it.
        if (covered) this.game.pause();
        else this.game.resume();
      }
      this.syncAnimationClock();
    });
    this.input.on('pointerdown', this.handlePointerDown, this);
    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.input.on('pointerupoutside', this.handlePointerOutside, this);
    this.input.on('gameout', this.handleGameOut, this);
    window.addEventListener('pointerup', this.handleBoardPointerRelease, true);
    window.addEventListener('touchend', this.handleBoardTouchRelease, true);
    window.addEventListener('pointercancel', this.clearPointerStateOnWindow);
    window.addEventListener('blur', this.clearPointerStateOnWindow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribeClock();
      this.input.off('pointerdown', this.handlePointerDown, this);
      this.input.off('pointermove', this.handlePointerMove, this);
      this.input.off('pointerup', this.handlePointerUp, this);
      this.input.off('pointerupoutside', this.handlePointerOutside, this);
      this.input.off('gameout', this.handleGameOut, this);
      window.removeEventListener('pointerup', this.handleBoardPointerRelease, true);
      window.removeEventListener('touchend', this.handleBoardTouchRelease, true);
      window.removeEventListener('pointercancel', this.clearPointerStateOnWindow);
      window.removeEventListener('blur', this.clearPointerStateOnWindow);
      for (const view of this.unitViews.values()) {
        view.deathCleanup?.();
        view.deathCleanup = null;
        view.laserRelease?.cancel();
        view.laserRelease = null;
        this.clearSpinAura(view);
      }
    });
  }

  update(time: number, delta: number): void {
    const snapshot = this.controller.getSnapshot();
    const wave = snapshot.battle?.waveId ?? snapshot.practiceWaveId ?? snapshot.activeProfile?.currentWave ?? 1;
    if (wave !== this.arenaWave) {
      this.arenaWave = wave;
      const [texture, tint] = arenaForWave(wave);
      if (this.arena && this.textures.exists(texture)) {
        this.arena.setTexture(texture).setDisplaySize(SCENE_WIDTH, SCENE_HEIGHT).setTint(tint);
      }
      const world = worldForWave(wave);
      this.atmosphere?.clear();
      if (world && this.atmosphere) {
        const color = Number.parseInt(world.color.slice(1), 16);
        this.atmosphere.fillGradientStyle(color, color, color, color, 0.18, 0.10, 0, 0);
        this.atmosphere.fillRect(0, 0, SCENE_WIDTH, 120);
        this.atmosphere.lineStyle(3, color, 0.32);
        this.atmosphere.strokeRoundedRect(2, 2, SCENE_WIDTH - 4, SCENE_HEIGHT - 4, 22);
      }
    }
    const desiredMode: Mode = snapshot.phase === 'preparation' ? 'prep' : 'battle';
    if (desiredMode !== this.mode) {
      this.mode = desiredMode;
      this.clearPointerState();
      if (desiredMode === 'prep') {
        this.worldLinks?.clear();
        this.renderPrep(true);
      } else {
        this.prepareBattle();
      }
    }

    this.syncAnimationClock();

    if (this.mode === 'prep') {
      this.updatePrep(time, Math.min(0.05, delta / 1000));
    } else if (snapshot.phase !== 'result') {
      const speed = snapshot.battle?.status !== 'running' ? 1 :
        snapshot.battle.paused ? 0 : snapshot.battle.speed;
      this.updateBattle(Math.min(0.05, delta / 1000) * speed);
    }
  }

  private syncAnimationClock(): void {
    const snapshot = this.controller.getSnapshot();
    const battle = snapshot.battle;
    const running = snapshot.phase === 'battle' && battle?.status === 'running';
    const paused = running && (battle?.paused ?? false);
    const speed = running ? (battle?.speed ?? 1) : 1;
    const scale = paused ? 0 : speed;
    this.anims.globalTimeScale = scale;
    this.tweens.timeScale = scale;
    this.time.timeScale = scale;
  }

  private drawTerrain(): void {
    const layer = this.terrainLayer;
    if (!layer) return;
    layer.removeAll(true);
    if (this.textures.exists(DEFAULT_ARENA)) {
      this.arena = this.add
        .image(0, 0, DEFAULT_ARENA)
        .setOrigin(0)
        .setDisplaySize(SCENE_WIDTH, SCENE_HEIGHT);
      layer.add(this.arena);
      this.atmosphere = this.add.graphics();
      layer.add(this.atmosphere);
      return;
    }
    const size = CELL - GAP * 2;
    for (let row = 0; row < BOARD_ROWS; row += 1) {
      for (let col = 0; col < BOARD_COLS; col += 1) {
        const image = this.add
          .image(
            cellCenterX(col),
            cellCenterY(row),
            CHAOS_ARENA_FLOOR_TEXTURE_KEY,
            chaosArenaFloorFrame(col, row, ALLY_ROW_START),
          )
          .setDisplaySize(size, size);
        layer.add(image);
      }
    }
  }

  private drawSpawnPortal(): void {
    const layer = this.portalLayer;
    if (!layer) return;
    const idleKey = arenaSpawnPortalAnimationKey('idle');
    const portal = this.add
      .sprite(SPAWN_PORTAL_X, SPAWN_PORTAL_Y, idleKey, 0)
      .setOrigin(0.5)
      .setDisplaySize(ARENA_SPAWN_PORTAL_DISPLAY_SIZE, ARENA_SPAWN_PORTAL_DISPLAY_SIZE)
      .setAlpha(0.9);
    portal.play(idleKey);
    layer.add(portal);
  }

  private drawStaticBoard(): void {
    const g = this.staticBoard;
    if (!g) return;
    g.clear();
    g.fillStyle(0x071720, 0.34);
    g.fillRoundedRect(BOARD_X - 2, BOARD_Y - 2, BOARD_WIDTH + 4, BOARD_HEIGHT + 4, 12);

    for (let row = 0; row < BOARD_ROWS; row += 1) {
      for (let col = 0; col < BOARD_COLS; col += 1) {
        const x = BOARD_X + col * CELL + GAP;
        const y = BOARD_Y + row * CELL + GAP;
        const size = CELL - GAP * 2;
        const isEnemy = row < ALLY_ROW_START;
        const isExpansion = row === EXPANSION_ROW;
        if (isExpansion) continue; // drawn by drawExpansion (purchase state)
        g.fillStyle(isEnemy ? 0x6a2840 : 0x0c674f, isEnemy ? 0.2 : 0.23);
        g.fillRoundedRect(x, y, size, size, 8);
        g.lineStyle(1, isEnemy ? 0xfba2a3 : 0x86efc1, 0.45);
        g.strokeRoundedRect(x, y, size, size, 8);
      }
    }

    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#f1e4c8',
      stroke: '#0a1720',
      strokeThickness: 4,
    };
    for (let col = 0; col < BOARD_COLS; col += 1) {
      this.add
        .text(cellCenterX(col), BOARD_Y - 15, String.fromCharCode(65 + col), labelStyle)
        .setOrigin(0.5, 1);
    }
    for (let row = 0; row < BOARD_ROWS; row += 1) {
      this.add.text(BOARD_X - 20, cellCenterY(row), String(row + 1), labelStyle).setOrigin(0.5);
    }
  }

  private drawExpansion(): void {
    const g = this.expansionLayer;
    if (!g) return;
    g.clear();
    const snapshot = this.controller.getSnapshot();
    const profile = snapshot.activeProfile;
    const expansionCells = profile?.expansionCells ?? 0;
    const unlocked = new Set(unlockedExpansionColumns(expansionCells));

    // Third defender row: purchased cells are green, the rest stay locked and dimmed.
    for (let col = 0; col < BOARD_COLS; col += 1) {
      const x = BOARD_X + col * CELL + GAP;
      const y = BOARD_Y + EXPANSION_ROW * CELL + GAP;
      const size = CELL - GAP * 2;
      if (unlocked.has(col)) {
        g.fillStyle(0x0d3b2c, 0.34);
        g.fillRoundedRect(x, y, size, size, 14);
        g.lineStyle(1.5, 0x1b6c50, 0.85);
        g.strokeRoundedRect(x, y, size, size, 14);
      } else {
        g.fillStyle(0x0a1024, 0.72);
        g.fillRoundedRect(x, y, size, size, 14);
        g.lineStyle(1.5, 0x3a466a, 0.6);
        g.strokeRoundedRect(x, y, size, size, 14);
      }
    }

    const wave = profile && getWaveForProfile(profile.profileId, snapshot.battle?.waveId ?? snapshot.practiceWaveId ?? profile.currentWave);
    if (!wave || expansionCells === 0) return;
    const reinforcements = applyMirrorInvasion(wave, expansionCells).enemies.slice(
      wave.enemies.length,
    );
    for (const { col, row } of reinforcements) {
      const x = BOARD_X + col * CELL + GAP;
      const y = BOARD_Y + row * CELL + GAP;
      const size = CELL - GAP * 2;
      g.fillStyle(0xff5a7a, 0.2);
      g.fillRoundedRect(x, y, size, size, 14);
      g.lineStyle(2, 0xff5a7a, 0.75);
      g.strokeRoundedRect(x, y, size, size, 14);
    }
  }

  private clearUnitViews(): void {
    for (const view of this.unitViews.values()) {
      if (view.sprite && view.actionHandler) {
        view.sprite.off(view.actionHandler.event, view.actionHandler.handler);
      }
      view.deathCleanup?.();
      view.deathCleanup = null;
      view.laserRelease?.cancel();
      view.laserRelease = null;
      this.clearSpinAura(view);
      view.container.destroy(true);
    }
    this.unitViews.clear();
    for (const preview of this.previewViews) preview.destroy(true);
    this.previewViews = [];
  }

  private clearSpinAura(view: UnitView): void {
    if (!view.spinAura) return;
    this.tweens.killTweensOf(view.spinAura);
    view.spinAura.destroy(true);
    view.spinAura = null;
  }

  private prepareBattle(): void {
    this.clearUnitViews();
    this.highlightLayer?.clear();
    this.hoverLayer?.clear();
    this.clearDrag();
    this.controller.drainVisualEvents();
    const snapshot = this.controller.getSnapshot();
    this.waveLabel?.setText(
      t('canvasBattleTitle', { wave: snapshot.battle?.waveId ?? snapshot.practiceWaveId ?? snapshot.activeProfile?.currentWave ?? 1 }),
    );
    this.selectedWasSet = false;
  }

  private renderPrep(force = false): void {
    const view = this.controller.getPrepView();
    if (!force && view.version === this.lastPrepVersion) return;
    this.lastPrepVersion = view.version;
    this.clearUnitViews();
    this.highlightLayer?.clear();
    this.hoverLayer?.clear();
    this.selectedWasSet = false;
    this.drawExpansion();

    const snapshot = this.controller.getSnapshot();
    this.waveLabel?.setText(
      t('canvasWaveLabel', { wave: snapshot.battle?.waveId ?? snapshot.practiceWaveId ?? snapshot.activeProfile?.currentWave ?? 1 }),
    );

    const waveId = snapshot.practiceWaveId ?? snapshot.activeProfile?.currentWave;
    const challenge = waveId === undefined ? undefined : multiverseChallenge(waveId);
    this.worldLinks?.clear();
    if (challenge) {
      challengeMarks(challenge).forEach(({ cells }, index) => {
        const color = index === 0 ? 0xff9757 : 0xba91ff;
        for (const { col, row } of cells) {
          this.drawCellFill(col, row, color, 0.18);
          this.drawCellOutline(col, row, color, 0.95, 3);
        }
      });
      for (const [index, boss] of challenge.bosses?.entries() ?? []) {
        const color = challenge.ambush?.boss === index ? 0xba91ff
          : boss.rules?.includes('machines') ? 0x80eaff
          : boss.rules?.includes('growth') ? 0x8bffa8
          : boss.rules?.includes('ice') ? 0x99deff : undefined;
        if (color) this.drawCellOutline(boss.cell.col, boss.cell.row, color, 0.92, 3);
      }
      this.worldLinks?.lineStyle(2, 0xd8aaff, 0.8);
      for (const [first, second] of challenge.pairs ?? []) {
        const a = challenge.bosses?.[first]?.cell;
        const b = challenge.bosses?.[second]?.cell;
        if (!a || !b) continue;
        const start = gridToPixel(a.col + 0.5, a.row + 0.2);
        const end = gridToPixel(b.col + 0.5, b.row + 0.2);
        this.worldLinks?.lineBetween(start.px, start.py, end.px, end.py);
      }
    }

    const selected = view.characters.find((character) => character.id === view.selectedId);
    if (selected) {
      this.drawCellOutline(selected.col, selected.row, 0xffd447, 0.95, 3);
    }
    for (const cell of view.validMoveCells) {
      this.drawCellFill(cell.col, cell.row, 0x4cff9a, 0.11);
      this.drawCellOutline(cell.col, cell.row, 0x4cff9a, 0.65, 2);
    }
    for (const target of view.mergeTargets) {
      this.drawCellFill(target.col, target.row, 0xc067ff, 0.16);
      this.drawCellOutline(target.col, target.row, 0xc067ff, 0.95, 3);
    }

    for (const enemy of view.enemies) {
      const preview = this.createUnitVisual(
        {
          id: `preview-${enemy.typeId}-${enemy.col}-${enemy.row}`,
          team: 'enemy',
          typeId: enemy.typeId,
          level: enemy.level,
          mergeRank: 0,
          col: enemy.col + 0.5,
          row: enemy.row + 0.5,
        },
        { ghost: true },
      );
      preview.setAlpha(0.42);
      if (isFlyingCreature(enemy.typeId)) preview.setData('baseY', preview.y);
      this.previewLayer?.add(preview);
      this.previewViews.push(preview);
    }

    view.characters.forEach((character, index) => {
      const container = this.createUnitVisual(
        {
          id: character.id,
          team: 'ally',
          typeId: character.typeId,
          level: characterLevelFromXp(character.totalXp),
          mergeRank: character.mergeRank,
          col: character.col + 0.5,
          row: character.row + 0.5,
        },
        { selected: character.id === view.selectedId },
      );
      const health = container.getData('health') as Phaser.GameObjects.Graphics | undefined;
      health?.setVisible(false);
      this.unitsLayer?.add(container);
      const baseX = container.x;
      const baseY = container.y;
      const sprite = container.getData('animatedCharacterSprite') as
        Phaser.GameObjects.Sprite | undefined;
      const visual = container.getData('animatedCharacterVisual') as
        AnimatedCharacterVisual | undefined;
      const viewEntry: UnitView = {
        container,
        health: health ?? this.add.graphics(),
        team: 'ally',
        typeId: character.typeId,
        sprite: sprite ?? null,
        visual: visual ?? null,
        rig: (container.getData('rig') as CreatureRig | undefined) ?? null,
        baseX,
        baseY,
        phaseOffset: index * 0.9,
        locomotion: 'idle',
        action: null,
        actionHandler: null,
        laserRelease: null,
        deathCleanup: null,
        spinAura: null,
        animationOverride: null,
        pendingHurt: false,
        lastX: character.col + 0.5,
        lastY: character.row + 0.5,
        nextTrailAt: 0,
        lastHp: -1,
        lastWard: -1,
        displayHp: 1,
        alive: true,
      };
      this.unitViews.set(character.id, viewEntry);
    });
  }

  private createUnitVisual(
    spec: {
      id: string;
      team: 'ally' | 'enemy';
      typeId: CharacterTypeId | EnemyTypeId;
      level: number;
      mergeRank: number;
      col: number;
      row: number;
    },
    options: { ghost?: boolean; selected?: boolean } = {},
  ): Phaser.GameObjects.Container {
    const isBoss =
      spec.team === 'enemy' && (ENEMY_DEFINITIONS[spec.typeId as EnemyTypeId]?.isBoss ?? false);
    const { textureKey, displayWidth, idleFrame, tier } = definitiveAppearance(spec.typeId, spec.mergeRank);
    const visual: AnimatedCharacterVisual = {
      animationKey: (state) => `${textureKey}-${basicAnimationState(state)}`,
      idleFrame,
      deathKey: `${textureKey}-death`,
    };
    const animatedReady = this.textures.exists(textureKey) && this.anims.exists(visual.animationKey('idle'));
    const progressionLevel = spec.team === 'ally' ? spec.mergeRank : spec.level;
    const levelScale = 1 + Math.min(progressionLevel - 1, 9) * 0.03;
    const scale = (isBoss ? 1.32 : levelScale) * (options.ghost ? 0.82 : 1);
    const x = BOARD_X + spec.col * CELL;
    const y = BOARD_Y + spec.row * CELL;
    const container = this.add.container(x, y);
    container.setData('unitId', spec.id);
    container.setScale(scale);
    container.setDepth(100 + y);

    const art = this.add.graphics();
    if (options.selected) {
      art.fillStyle(0xffd447, 0.16);
      art.fillCircle(0, 0, 46);
      art.lineStyle(3, 0xffd447, 0.9);
      art.strokeCircle(0, 0, 46);
    }
    art.fillStyle(0x020617, 0.45);
    art.fillEllipse(0, 30, animatedReady ? 84 : 62, 14);

    const legendary = spec.team === 'ally' ? LEGENDARY_COLORS[spec.mergeRank] : undefined;
    if (legendary !== undefined) {
      const aura = this.add.graphics();
      aura.fillStyle(legendary, 0.21);
      aura.fillEllipse(0, 27, 97, 32);
      aura.lineStyle(5, legendary, 0.23);
      aura.strokeEllipse(0, 27, 99, 34);
      aura.lineStyle(2.5, legendary, 0.95);
      aura.strokeEllipse(0, 27, 92, 26);
      container.add(aura);
      container.setData('legendaryAura', aura);
    } else if (spec.team === 'ally') {
      this.drawAllyAura(art, spec.typeId as CharacterTypeId, tier);
    } else if (!options.ghost) {
      art.lineStyle(2, 0xff5a7a, 0.35);
      art.strokeCircle(0, 2, 44);
    }
    if (!animatedReady) drawCreatureArtToGraphics(art, spec.typeId);
    container.add(art);

    if (animatedReady) {
      const idleKey = visual.animationKey('idle');
      const sprite = this.add
        .sprite(0, UNIT_FEET_Y, textureKey, idleFrame)
        .setOrigin(DEFINITIVE_ORIGIN.x, DEFINITIVE_ORIGIN.y)
        .setDisplaySize(displayWidth, displayWidth);
      if (!this.prefersReducedMotion()) sprite.play(idleKey);
      container.add(sprite);
      container.setData('animatedCharacterSprite', sprite);
      container.setData('animatedCharacterVisual', visual);
      const rig = CreatureRig.attach(this, container, sprite, spec.typeId, spec.id, displayWidth, spec.team);
      container.setData('rig', rig);
    }

    const badge = this.add.graphics();
    badge.fillStyle(legendary ?? (spec.team === 'enemy' ? 0xffd447 : tier === 8 ? 0xffcf5a : tier === 4 ? 0x9be9d1 : 0xffe6a3), 1);
    badge.fillCircle(28, 24, isBoss ? 17 : 14);
    badge.lineStyle(2, 0x4a2c00, 1);
    badge.strokeCircle(28, 24, isBoss ? 17 : 14);
    container.add(badge);
    const badgeValue = spec.team === 'ally' ? spec.mergeRank : spec.level;
    const badgeText = this.add
      .text(28, 24, String(badgeValue), {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: isBoss ? '17px' : '15px',
        fontStyle: 'bold',
        color: '#3b2400',
      })
      .setOrigin(0.5);
    container.add(badgeText);

    if (spec.team === 'ally' && spec.mergeRank >= CAMPAIGN_MAX_MERGE_RANK) {
      const crown = this.add
        .text(0, -48, '★', {
          fontFamily: '"Trebuchet MS", sans-serif',
          fontSize: '20px',
          color: `#${(legendary ?? 0xffe86b).toString(16)}`,
        })
        .setOrigin(0.5);
      container.add(crown);
    }

    if (isBoss) {
      const bossTag = this.add
        .text(0, -54, t('canvasBoss'), {
          fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#ffe86b',
          stroke: '#3a0c33',
          strokeThickness: 4,
        })
        .setOrigin(0.5);
      container.add(bossTag);
    }

    const health = this.add.graphics();
    health.setVisible(false);
    container.add(health);
    container.setData('health', health);
    return container;
  }

  private drawAllyAura(
    g: Phaser.GameObjects.Graphics,
    typeId: CharacterTypeId,
    tier: number,
  ): void {
    if (tier === 1) return;
    const accent = CHARACTER_DEFINITIONS[typeId].colors.accent;
    g.fillStyle(accent, 0.16);
    g.fillEllipse(0, 29, 86, 20);
    g.lineStyle(2, accent, 0.75);
    g.strokeEllipse(0, 29, 84, 19);
    if (tier === 8) {
      g.lineStyle(2, 0xffd46b, 0.9);
      g.strokeEllipse(0, 29, 92, 26);
      g.fillStyle(0xffe7a3, 0.94);
      g.fillPoints([{ x: -47, y: 29 }, { x: -43, y: 25 }, { x: -39, y: 29 }, { x: -43, y: 33 }], true);
    }
  }

  private drawCellFill(col: number, row: number, color: number, alpha: number): void {
    const g = this.highlightLayer;
    if (!g) return;
    g.fillStyle(color, alpha);
    g.fillRoundedRect(
      BOARD_X + col * CELL + GAP,
      BOARD_Y + row * CELL + GAP,
      CELL - GAP * 2,
      CELL - GAP * 2,
      14,
    );
  }

  private drawCellOutline(
    col: number,
    row: number,
    color: number,
    alpha: number,
    width: number,
  ): void {
    const g = this.highlightLayer;
    if (!g) return;
    g.lineStyle(width, color, alpha);
    g.strokeRoundedRect(
      BOARD_X + col * CELL + GAP + 1,
      BOARD_Y + row * CELL + GAP + 1,
      CELL - GAP * 2 - 2,
      CELL - GAP * 2 - 2,
      14,
    );
  }

  private updatePrep(time: number, dt: number): void {
    const snapshot = this.controller.getSnapshot();
    if (snapshot.prepVersion !== this.lastPrepVersion) {
      this.renderPrep();
    }
    const reduced = this.prefersReducedMotion();
    for (const view of this.unitViews.values()) {
      view.rig?.update(dt, 0, 0, reduced);
      const aura = view.container.getData('legendaryAura') as Phaser.GameObjects.Graphics | undefined;
      aura?.setAlpha(reduced ? 1 : 0.86 + Math.sin(time * 0.002 + view.phaseOffset) * 0.12);
      // Grounded units stay visually anchored; only hovering creatures float gently.
      const flying = isFlyingCreature(view.typeId);
      view.container.y =
        reduced || !flying || view.rig
          ? view.baseY
          : view.baseY + Math.sin(time * 0.0016 + view.phaseOffset) * 1.5;
    }
    for (const [index, preview] of this.previewViews.entries()) {
      const rig = preview.getData('rig') as CreatureRig | undefined;
      rig?.update(dt, 0, 0, reduced);
      const baseY = preview.getData('baseY') as number | undefined;
      if (baseY !== undefined) {
        preview.y = reduced || rig ? baseY : baseY + Math.sin(time * 0.0018 + index) * 1.5;
      }
    }
    for (const event of this.controller.drainVisualEvents()) {
      this.playVisualEvent(event);
    }
    this.updateHover();
  }

  private updateBattle(dt: number): void {
    const events = this.controller.drainBattleEvents();
    const frame = this.controller.getBattleRenderFrame();
    if (!frame) return;
    this.syncBattleState(frame, dt);
    const links = this.worldLinks;
    links?.clear();
    if (links && frame.current.multiverse) {
      links.lineStyle(2, 0xd8aaff, 0.43);
      for (const unit of frame.current.units) {
        if (!unit.alive || !unit.linkedBossId || unit.linksActive === false || unit.id >= unit.linkedBossId) continue;
        const partner = this.unitViews.get(unit.linkedBossId);
        const first = this.unitViews.get(unit.id);
        if (!first?.alive || !partner?.alive) continue;
        links.lineBetween(first.container.x, first.container.y, partner.container.x, partner.container.y);
      }
    }
    for (const event of events) this.playBattleEvent(event);
  }

  private syncBattleState({ current, previous, fraction }: BattleRenderFrame, dt: number): void {
    if (previous !== this.previousBattleTick) {
      this.previousBattleTick = previous;
      this.previousUnits = new Map(previous.units.map((unit) => [unit.id, unit]));
    }
    const reduced = this.prefersReducedMotion();
    let orderChanged = false;
    for (const unit of current.units) {
      let view = this.unitViews.get(unit.id);
      if (!view) {
        const container = this.createUnitVisual({
          id: unit.id,
          team: unit.team,
          typeId: unit.typeId as CharacterTypeId | EnemyTypeId,
          level: unit.level,
          mergeRank: unit.mergeRank,
          col: unit.x,
          row: unit.y,
        });
        this.unitsLayer?.add(container);
        const health = container.getData('health') as Phaser.GameObjects.Graphics;
        const sprite = container.getData('animatedCharacterSprite') as
          Phaser.GameObjects.Sprite | undefined;
        const visual = container.getData('animatedCharacterVisual') as
          AnimatedCharacterVisual | undefined;
        view = {
          container,
          health,
          team: unit.team,
          typeId: unit.typeId as CharacterTypeId | EnemyTypeId,
          sprite: sprite ?? null,
          visual: visual ?? null,
          rig: (container.getData('rig') as CreatureRig | undefined) ?? null,
          baseX: container.x,
          baseY: container.y,
          phaseOffset: 0,
          locomotion: 'idle',
          action: null,
          actionHandler: null,
          laserRelease: null,
          deathCleanup: null,
          spinAura: null,
          animationOverride: null,
          pendingHurt: false,
          lastX: unit.x,
          lastY: unit.y,
          nextTrailAt: 0,
          lastHp: -1,
          lastWard: -1,
          displayHp: unit.hp,
          alive: unit.alive,
        };
        this.unitViews.set(unit.id, view);
        orderChanged = true;
        if (!unit.alive) {
          container.setVisible(false);
          health.setVisible(false);
        }
      }
      const before = this.previousUnits.get(unit.id) ?? unit;
      const deltaX = unit.x - before.x;
      const deltaY = unit.y - before.y;
      const moved = Math.abs(deltaX) > 1e-6 || Math.abs(deltaY) > 1e-6;
      const x = before.x + deltaX * fraction;
      const y = before.y + deltaY * fraction;
      orderChanged ||= y !== view.lastY;
      view.rig?.update(dt, (x - view.lastX) * CELL, (y - view.lastY) * CELL, reduced);
      const aura = view.container.getData('legendaryAura') as Phaser.GameObjects.Graphics | undefined;
      aura?.setAlpha(reduced ? 1 : 0.86 + Math.sin(current.elapsedSec * 2 + view.phaseOffset) * 0.12);
      view.lastX = x;
      view.lastY = y;
      const position = gridToPixel(x, y);
      view.container.setPosition(position.px, position.py);
      view.container.setDepth(100 + position.py);
      if (!unit.alive) {
        if (view.alive) {
          view.alive = false;
          view.health.setVisible(false);
          if (view.rig || view.visual?.deathKey) {
            this.startUnitDeath(view);
          } else {
            this.tweens.add({
              targets: view.container,
              alpha: 0,
              scaleX: view.container.scaleX * 0.7,
              scaleY: view.container.scaleY * 0.7,
              duration: 260,
              onComplete: () => view?.container.setVisible(false),
            });
          }
        }
        continue;
      }
      view.alive = true;
      this.updateAnimatedCharacterLocomotion(view, moved, deltaX, deltaY);
      this.drawHealth(view, unit);
    }
    if (orderChanged) this.unitsLayer?.sort('depth');
  }

  private drawHealth(view: UnitView, unit: BattleUnit): void {
    const ward = unit.guardianWard ?? 0;
    const display = easeDisplayHp(view.displayHp, unit.hp);
    if (display === view.displayHp && view.lastHp === unit.hp && view.lastWard === ward) return;
    view.displayHp = display;
    view.lastHp = unit.hp;
    view.lastWard = ward;
    const { hpRatio, flashRatio } = healthBarSegments(view.displayHp, unit.hp, unit.maxHp);
    const metrics = healthBarMetrics(unit.isBoss);
    const g = view.health;
    g.clear();
    g.setVisible(true);

    const x = -metrics.width / 2;
    const y = metrics.y;
    const b = metrics.border;

    g.fillStyle(0x060b1c, 0.92);
    g.fillRoundedRect(x - b, y - b, metrics.width + b * 2, metrics.height + b * 2, 4 + b);
    if (unit.isBoss) {
      g.lineStyle(b, 0xffd447, 0.95);
      g.strokeRoundedRect(x - b, y - b, metrics.width + b * 2, metrics.height + b * 2, 4 + b);
    }
    if (ward > 0) {
      g.lineStyle(2, 0x9df6ff, 0.9);
      g.strokeEllipse(0, 26, 77, 23);
      g.fillStyle(0x9df6ff, 0.95);
      g.fillRect(
        x,
        y - 5,
        metrics.width * Math.min(1, ward / (unit.maxHp * GUARDIAN_HP_FRACTION)),
        2,
      );
    }

    if (flashRatio > 0.001) {
      const flashStart = hpRatio * metrics.width;
      const flashWidth = Math.max(1, flashRatio * metrics.width);
      g.fillStyle(0xffffff, 0.92);
      g.fillRoundedRect(x + flashStart + 1, y + 1, flashWidth - 2, metrics.height - 2, 2);
    }

    const fillWidth = Math.max(0, hpRatio * metrics.width - 2);
    if (fillWidth > 0) {
      g.fillStyle(unit.team === 'ally' ? 0x54e58d : 0xff5a7a, 1);
      g.fillRoundedRect(x + 1, y + 1, fillWidth, metrics.height - 2, 2);
    }
  }

  private prefersReducedMotion(): boolean {
    return Boolean(this.controller.getSnapshot().activeProfile?.settings.reducedMotion ||
      this.systemReducedMotion.matches);
  }

  private updateAnimatedCharacterLocomotion(
    view: UnitView,
    moved: boolean,
    deltaX = 0,
    deltaY = 0,
  ): void {
    view.locomotion = moved ? 'walk' : 'idle';
    if (view.animationOverride && view.sprite && view.visual) {
      const overrideKey = view.visual.animationKey(view.animationOverride);
      if (!(view.sprite.anims.isPlaying && view.sprite.anims.currentAnim?.key === overrideKey)) {
        view.sprite.play(overrideKey);
      }
      return;
    }
    if (moved && view.typeId === ARMORED_SNAIL_ENEMY_ID) {
      const now = this.time.now;
      if (!this.prefersReducedMotion() && now >= view.nextTrailAt) {
        const distance = Math.max(1e-6, Math.sqrt(deltaX * deltaX + deltaY * deltaY));
        this.spawnOneShotEffect(
          {
            px: view.container.x - (deltaX / distance) * 24,
            py: view.container.y - (deltaY / distance) * 24,
          },
          ARMORED_SNAIL_EFFECTS.slimeTrail,
          56,
          { ground: true, alpha: 0.65 },
        );
        view.nextTrailAt = now + 360;
      }
    }
    if (!view.sprite || !view.visual || view.action) return;
    const key = view.visual.animationKey(view.locomotion);
    if (this.prefersReducedMotion()) {
      view.sprite.stop().setFrame(view.visual.idleFrame);
      return;
    }
    if (!(view.sprite.anims.isPlaying && view.sprite.anims.currentAnim?.key === key)) {
      view.sprite.play(key);
    }
  }

  private playAnimatedCharacterAction(unitId: string, action: UnitAction): void {
    const view = this.unitViews.get(unitId);
    if (!view || !view.sprite || !view.visual || !view.alive) return;
    const sprite = view.sprite;
    const visual = view.visual;
    const key = visual.animationKey(action);
    if (!this.anims.exists(key)) return;
    if (view.action === action && sprite.anims.isPlaying && sprite.anims.currentAnim?.key === key) {
      return;
    }
    if (view.actionHandler) {
      sprite.off(view.actionHandler.event, view.actionHandler.handler);
      view.actionHandler = null;
    }
    const event = `animationcomplete-${key}`;
    const handler = () => {
      if (view.actionHandler?.handler !== handler) return;
      view.actionHandler = null;
      view.action = null;
      if (view.pendingHurt && view.alive) {
        view.pendingHurt = false;
        this.playAnimatedCharacterAction(unitId, 'hurt');
        return;
      }
      const state = view.animationOverride ?? view.locomotion;
      const locomotionKey = visual.animationKey(state);
      if (!(sprite.anims.isPlaying && sprite.anims.currentAnim?.key === locomotionKey)) {
        sprite.play(locomotionKey);
      }
    };
    view.action = action;
    view.actionHandler = { event, handler };
    sprite.once(event, handler);
    if (!(sprite.anims.isPlaying && sprite.anims.currentAnim?.key === key)) sprite.play(key);
  }

  private setAnimationOverride(view: UnitView | undefined, state: UnitPlayableState): void {
    if (!view || !view.sprite || !view.visual || !view.alive) return;
    if (view.actionHandler) {
      view.sprite.off(view.actionHandler.event, view.actionHandler.handler);
      view.actionHandler = null;
    }
    view.action = null;
    view.pendingHurt = false;
    view.animationOverride = state;
    if (view.typeId === GREEN_VENOM_FALCON_ENEMY_ID) view.rig?.setGuard(state === 'spin');
    const key = view.visual.animationKey(state);
    if (!this.anims.exists(key)) return;
    if (!(view.sprite.anims.isPlaying && view.sprite.anims.currentAnim?.key === key)) {
      view.sprite.play(key);
    }
  }

  private clearAnimationOverride(view: UnitView | undefined): void {
    if (!view || !view.animationOverride) return;
    view.animationOverride = null;
    view.rig?.setGuard(false);
    if (!view.alive || !view.sprite || !view.visual) return;
    const key = view.visual.animationKey(view.locomotion);
    if (!(view.sprite.anims.isPlaying && view.sprite.anims.currentAnim?.key === key)) {
      view.sprite.play(key);
    }
  }

  private scheduleLaserShot(
    view: UnitView | undefined,
    fallbackFrom: { px: number; py: number },
    to: { px: number; py: number },
  ): void {
    if (view && !view.alive) return;
    const sprite = view?.sprite;
    const attackKey = view?.visual?.animationKey('attack');
    if (!sprite || !attackKey || !this.anims.exists(attackKey)) {
      this.spawnLaserBeam(fallbackFrom, to);
      return;
    }
    view.deathCleanup?.();
    view.deathCleanup = null;
    view.laserRelease?.cancel();
    const from = { px: view.container.x + sprite.x, py: view.container.y + sprite.y };
    view.laserRelease = new LaserAttackRelease({
      sprite,
      from,
      to,
      animationKey: attackKey,
      getOrigin: () => {
        const x = 55 * sprite.scaleX;
        const y = -76 * sprite.scaleY;
        if (view.rig) {
          const point = view.rig.worldPoint(x, y);
          return { px: point.x, py: point.y };
        }
        const point = sprite
          .getWorldTransformMatrix()
          .transformPoint(55 * (sprite.flipX ? -1 : 1), -76);
        return { px: point.x, py: point.y };
      },
      fire: (fireFrom, fireTo) => {
        view.laserRelease = null;
        this.spawnLaserBeam(fireFrom, fireTo);
        this.controller.playSound('laser');
      },
    });
  }

  private startUnitDeath(view: UnitView): void {
    view.rig?.act('death');
    view.deathCleanup?.();
    view.deathCleanup = null;
    view.laserRelease?.cancel();
    view.laserRelease = null;
    view.animationOverride = null;
    this.clearSpinAura(view);
    if (view.sprite && view.actionHandler) {
      view.sprite.off(view.actionHandler.event, view.actionHandler.handler);
      view.actionHandler = null;
    }
    view.action = null;
    view.pendingHurt = false;
    const deathKey = view.visual?.deathKey;
    if (view.rig && !this.prefersReducedMotion()) {
      // The mesh finishes its own fall. An invisible sprite need not run a death clip.
      view.deathCleanup = () => timer.remove();
      const timer = this.time.delayedCall(450, () => {
        view.container.setVisible(false);
        view.deathCleanup = null;
      });
    } else if (deathKey && view.sprite && !this.prefersReducedMotion()) {
      view.deathCleanup = playLaserCrocodileDeathOnce(
        view.sprite,
        deathKey,
        this.anims.exists(deathKey),
        () => {
          view.container.setVisible(false);
        },
      );
    } else {
      view.container.setVisible(false);
    }
  }

  private playBattleEvent(event: BattleEvent, released = false): void {
    const reduced = this.prefersReducedMotion();
    switch (event.type) {
      case 'attack': {
        const from = gridToPixel(event.from.x, event.from.y);
        const to = gridToPixel(event.to.x, event.to.y);
        const attacker = this.unitViews.get(event.attackerId);
        attacker?.rig?.act(event.kind === 'poison' ? 'poison' : 'attack', to.px - from.px);
        if (!reduced && event.kind !== 'laser' && event.kind !== 'lightning') {
          this.time.delayedCall(150, () => {
            if (this.mode === 'battle') this.spawnAttackLink(from, to, attackLinkColor(event.kind));
          });
        }
        if (event.kind === 'laser') {
          if (!reduced) {
            this.scheduleLaserShot(attacker, from, to);
          } else {
            this.controller.playSound('laser');
          }
        } else if (event.kind === 'lightning') {
          if (!reduced) {
            this.time.delayedCall(155, () => {
              if (!attacker?.container.active) return;
              const tip =
                attacker.typeId === 'lightning-scorpion' ? attacker.rig?.worldPoint(12, -79) : null;
              this.spawnLightning(tip ? { px: tip.x, py: tip.y } : from, to);
              this.controller.playSound('lightning');
            });
          } else {
            this.controller.playSound('lightning');
          }
        } else if (event.kind === 'poison') {
          if (!reduced && attacker?.typeId === GREEN_VENOM_FALCON_ENEMY_ID && attacker.rig) {
            this.time.delayedCall(150, () => {
              if (!attacker.container.active) return;
              const beak = attacker.rig?.worldPoint(-18, -57);
              this.spawnPoisonSpit(beak ? { px: beak.x, py: beak.y } : from, to);
            });
          } else if (!reduced) {
            this.spawnPoisonSpit(from, to);
          }
          this.controller.playSound('hit');
        } else if (event.kind === 'boss-smash') {
          if (!reduced) {
            this.spawnOneShotEffect(from, MEGA_BRAINROT_GORILLA_EFFECTS.charge, 96);
            this.time.delayedCall(170, () => {
              if (this.mode === 'battle') this.spawnOneShotEffect(to, MEGA_BRAINROT_GORILLA_EFFECTS.groundSlam, 128);
            });
          }
          this.controller.playSound('hit');
        } else {
          if (!reduced) {
            const impactColor =
              event.kind === 'frost'
                ? 0x8ad1ff
                : event.kind === 'ranged'
                  ? 0xffd166
                  : attacker?.typeId === 'green-venom-falcon'
                    ? 0x7dff5a
                    : 0xffa35a;
            this.time.delayedCall(170, () => {
              if (this.mode === 'battle') this.spawnImpact(to, impactColor);
            });
            if (attacker?.typeId === ARMORED_SNAIL_ENEMY_ID) {
              this.spawnOneShotEffect(to, ARMORED_SNAIL_EFFECTS.slimeSplash, 76, {
                ground: true,
                alpha: 0.85,
              });
            }
          }
          this.controller.playSound('hit');
        }
        this.playAnimatedCharacterAction(
          event.attackerId,
          event.kind === 'poison' ? 'poison' : 'attack',
        );
        break;
      }
      case 'chain': {
        if (!reduced) {
          const from = gridToPixel(event.from.x, event.from.y);
          const to = gridToPixel(event.to.x, event.to.y);
          this.time.delayedCall(180, () => {
            if (this.mode === 'battle') this.spawnLightning(from, to, false);
          });
        }
        break;
      }
      case 'damage': {
        if (!reduced && !released && event.attackKind) {
          const delay = event.attackKind === 'lightning' ? 160 : 170;
          this.time.delayedCall(delay, () => {
            if (this.mode === 'battle') this.playBattleEvent(event, true);
          });
          break;
        }
        const at = gridToPixel(event.at.x, event.at.y);
        const view = this.unitViews.get(event.unitId);
        if (event.blocked) {
          this.spawnFloatingText(at.px, at.py - 30, t('canvasShieldBlocked'), '#7dff5a', 16);
          break;
        }
        const damageColor =
          event.source === 'poison'
            ? '#7dff5a'
            : event.source === 'spin-aura'
              ? '#b6ff7a'
              : event.source === 'explode'
                ? '#ffae65'
                : undefined;
        const strong = event.source === 'attack' &&
          (event.amplified || event.amount >= Math.max(20, event.maxHp * 0.28));
        this.spawnDamageText(at, event.effectiveAmount ?? event.amount, reduced, damageColor, strong);
        if (event.amplified && !reduced) {
          this.spawnRing(at.px, at.py, 0xffda71, 34, 290);
        }
        if (!reduced) {
          view?.rig?.act('hurt');
          if (view?.sprite && !view.rig) this.flashSprite(view.sprite);
        }
        if (!reduced && view?.typeId === ARMORED_SNAIL_ENEMY_ID) {
          this.spawnUnitOneShotEffect(view, ARMORED_SNAIL_EFFECTS.shellHit, 64, 0.85);
        }
        if (view?.typeId === 'laser-crocodile' && view.alive && view.action === 'attack') {
          // Finish the committed firing pose before playing the hurt reaction.
          view.pendingHurt = true;
        } else {
          this.playAnimatedCharacterAction(event.unitId, 'hurt');
        }
        break;
      }
      case 'status': {
        const at = gridToPixel(event.at.x, event.at.y);
        const view = this.unitViews.get(event.unitId);
        if (event.status === 'poisoned') {
          this.spawnFloatingText(at.px, at.py - 40, t('canvasPoisoned'), '#7dff5a', 16);
          if (!reduced) {
            this.spawnDotBurst(at, 0x7dff5a, 6);
            if (view) {
              this.spawnUnitOneShotEffect(view, GREEN_VENOM_FALCON_EFFECTS.poisonImpact, 86, 0.75);
            }
          }
        } else if (event.status === 'spin-start') {
          this.spawnFloatingText(at.px, at.py - 62, t('canvasSpinStart'), '#b6ff7a', 17);
          this.setAnimationOverride(view, 'spin');
          if (!reduced && view) this.startSpinAura(view);
        } else if (event.status === 'spin-break') {
          this.spawnFloatingText(at.px, at.py - 62, t('canvasSpinBreak'), '#ffe86b', 18);
          this.setAnimationOverride(view, 'spin-break');
          if (!reduced && view) {
            this.clearSpinAura(view);
            this.spawnOneShotEffect(at, GREEN_VENOM_FALCON_EFFECTS.spinBreak, 170);
            this.spawnRing(at.px, at.py, 0x7dff5a, 70, 380);
          }
        } else if (event.status === 'spin-end' && view) {
          this.clearAnimationOverride(view);
          this.clearSpinAura(view);
        } else if (event.status === 'slow') {
          this.spawnFloatingText(at.px, at.py - 40, t('canvasSlowed'), '#8ad1ff', 15);
        } else if (event.status === 'stunned') {
          this.spawnFloatingText(at.px, at.py - 40, t('canvasStunned'), '#ffe86b', 16);
          if (!reduced) this.spawnRing(at.px, at.py, 0xffe86b, 40, 320);
        } else if (event.status === 'phase-start') {
          this.spawnFloatingText(at.px, at.py - 46, t('canvasPhaseStart'), '#c9b8ff', 15);
          if (!reduced) this.spawnRing(at.px, at.py, 0xc9b8ff, 46, 340);
        } else if (event.status === 'phase-break') {
          this.spawnFloatingText(at.px, at.py - 46, t('canvasPhaseBreak'), '#62e7ff', 16);
          if (!reduced) this.spawnRing(at.px, at.py, 0x62e7ff, 52, 380);
        } else if (event.status === 'phase-end') {
          this.spawnFloatingText(at.px, at.py - 46, t('canvasPhaseEnd'), '#c9b8ff', 14);
        } else if (event.status === 'enrage') {
          this.spawnFloatingText(at.px, at.py - 52, t('canvasEnrage'), '#ff6b3a', 17);
          if (!reduced) this.spawnRing(at.px, at.py, 0xff6b3a, 60, 420);
        }
        break;
      }
      case 'world-hazard': {
        const { px, py } = gridToPixel(event.col + 0.5, event.row + 0.5);
        const color = event.lightning ? 0x80eaff : 0xff9757;
        const tile = this.add.rectangle(px, py, CELL - 5, CELL - 5, color, 0.26)
          .setStrokeStyle(3, color, 0.95);
        this.groundEffectsLayer?.add(tile);
        this.time.delayedCall(2000, () => {
          if (!tile.active) return;
          tile.destroy();
          if (!reduced && this.controller.getSnapshot().phase === 'battle' &&
              this.controller.getSnapshot().battle?.status === 'running') {
            this.spawnRing(px, py, color, CELL / 2, 240);
          }
        });
        break;
      }
      case 'world-response': {
        const at = gridToPixel(event.at.x, event.at.y);
        const labels = {
          'regeneration-stopped': 'Regeneráció megállt',
          'shield-opened': 'Pajzs leállt',
          'ambush-stopped': 'Árnyugrás megállt',
          'ambush-strike': 'Árnyroham',
        };
        this.spawnFloatingText(at.px, at.py - 44, labels[event.kind], '#a6eaff', 14);
        break;
      }
      case 'world-blink': {
        const to = gridToPixel(event.to.x, event.to.y);
        this.spawnFloatingText(to.px, to.py - 38, 'Árnyugrás', '#d8aaff', 13);
        if (!reduced) {
          const from = gridToPixel(event.from.x, event.from.y);
          this.spawnRing(from.px, from.py, 0xbd82ee, 34, 260);
          this.spawnRing(to.px, to.py, 0xbd82ee, 52, 420);
        }
        break;
      }
      case 'heal': {
        const at = gridToPixel(event.at.x, event.at.y);
        this.spawnFloatingText(at.px, at.py - 34, `+${event.effectiveAmount ?? event.amount}`, '#8bffa8', 15);
        if (!reduced) this.spawnDotBurst(at, 0x8bffa8, 5);
        break;
      }
      case 'summon': {
        const at = gridToPixel(event.at.x, event.at.y);
        this.spawnFloatingText(at.px, at.py - 36, t('canvasSummon'), '#c98bff', 14);
        if (!reduced) this.spawnRing(at.px, at.py, 0xc98bff, 40, 360);
        break;
      }
      case 'explode': {
        const at = gridToPixel(event.at.x, event.at.y);
        if (event.typeId === 'bomb-imp') {
          this.spawnBombImpBlast(at, event.radius * CELL, reduced);
          this.controller.playSound('bomb-blast');
          break;
        }
        this.spawnFloatingText(at.px, at.py - 34, t('canvasExplode'), '#ff6b3a', 16);
        if (!reduced) {
          this.spawnRing(at.px, at.py, 0xff6b3a, 74, 420);
          this.spawnDeathBurst(at, 0xff6b3a, 12, 60);
        }
        this.controller.playSound('hit');
        break;
      }
      case 'earthquake': {
        const at = gridToPixel(event.at.x, event.at.y);
        this.spawnFloatingText(
          BOARD_X + BOARD_WIDTH / 2,
          BOARD_Y + BOARD_HEIGHT / 2 - 40,
          t('canvasEarthquake'),
          '#62e7ff',
          26,
        );
        if (!reduced) {
          this.cameras.main.shake(500, 0.008);
          this.spawnOneShotEffect(at, GREEN_VENOM_FALCON_EFFECTS.earthquake, 420, {
            ground: true,
          });
          this.spawnRing(at.px, at.py, 0x62e7ff, 220, 700);
          this.spawnRing(at.px, at.py, 0x7dff5a, 150, 520);
        }
        this.controller.playSound('hit');
        break;
      }
      case 'death': {
        if (!reduced) {
          const at = gridToPixel(event.at.x, event.at.y);
          const view = this.unitViews.get(event.unitId);
          const isBoss =
            view?.team === 'enemy' &&
            (ENEMY_DEFINITIONS[view.typeId as EnemyTypeId]?.isBoss ?? false);
          if (isBoss) {
            if (view?.typeId === MEGA_BRAINROT_GORILLA_ENEMY_ID) {
              this.spawnOneShotEffect(at, MEGA_BRAINROT_GORILLA_EFFECTS.defeat, 128);
            } else if (view?.typeId === GREEN_VENOM_FALCON_ENEMY_ID) {
              this.spawnOneShotEffect(at, GREEN_VENOM_FALCON_EFFECTS.defeat, 320);
            }
            this.spawnRing(at.px, at.py, 0xffd447, 92, 520);
            this.spawnRing(at.px, at.py, 0x7dff5a, 64, 380);
            this.spawnDeathBurst(at, 0xff7a8e, 16, 68);
          } else {
            this.spawnDeathBurst(at, event.team === 'ally' ? 0x6dffb0 : 0xff7a8e);
          }
        }
        break;
      }
      case 'battle-end': {
        if (event.outcome === 'victory') {
          this.spawnFloatingText(
            BOARD_X + BOARD_WIDTH / 2,
            BOARD_Y + BOARD_HEIGHT / 2,
            t('resultVictory'),
            '#ffe86b',
            30,
          );
          if (!reduced) {
            const state = this.controller.getBattleState();
            const encounter = state?.multiverse;
            const boss = state?.units.find(({ isBoss }) => isBoss);
            const major = encounter ? encounter.event || encounter.finale : boss;
            for (const view of this.unitViews.values()) {
              if (view.team === 'ally' && view.alive) view.rig?.act('celebrate');
            }
            if (boss && major) {
              const { accent, primary } = ENEMY_DEFINITIONS[boss.typeId as EnemyTypeId].colors;
              this.spawnVictoryBurst([0xffda71, accent, primary, 0xc98bff], encounter?.finale ? 36 : 22);
            } else {
              this.spawnVictoryBurst([0xffda71, 0x9dffc9], 12);
            }
          }
        }
        break;
      }
      default:
        break;
    }
  }

  private playVisualEvent(event: VisualEvent): void {
    const x = cellCenterX(event.col);
    const y = cellCenterY(event.row);
    const reduced = this.prefersReducedMotion();
    if (event.type === 'star') {
      const rank = event.mergeRank ?? 2;
      if (!reduced) {
        this.spawnRing(x, y, 0xffd353, 86, 560);
        this.spawnRing(x, y, 0xfff0a2, 54, 350);
        this.spawnSparkleBurst(x, y, 0xffd353, 15, true);
      }
      this.spawnFloatingText(x, y - 53, `${rank - 1}. → ${rank}. RANG!`, '#fff3aa', 22);
    } else if (event.type === 'merge') {
      if (!reduced) this.spawnRing(x, y, 0xc067ff, 70, 420);
      this.spawnFloatingText(x, y - 50, t('canvasMergeRank', { rank: event.mergeRank ?? 2 }), '#f3ccff', 20);
      if (!reduced) this.spawnSparkleBurst(x, y, 0xc067ff, 10);
    } else if (event.type === 'purchase' || event.type === 'expansion') {
      if (!reduced) this.spawnRing(x, y, 0x4cff9a, 54, 340);
      this.spawnFloatingText(x, y - 44, t(event.type === 'expansion' ?
        'canvasExpansionUnlocked' : 'canvasRecruited'), '#9dffc9', 17);
      if (!reduced) this.spawnSparkleBurst(x, y, 0x4cff9a, 7);
    } else if (event.type === 'sell') {
      if (!reduced) this.spawnRing(x, y, 0xffa35a, 46, 300);
      this.spawnFloatingText(x, y - 44, '-1', '#ffc98a', 18);
      if (!reduced) this.spawnSparkleBurst(x, y, 0xffa35a, 5);
    } else if (!reduced) {
      this.spawnRing(x, y, 0x7aa2ff, 36, 260);
    }
  }

  private spawnProjectileAttack(
    from: { px: number; py: number },
    to: { px: number; py: number },
    effects: AnimatedCharacterEffects,
    options: { showMuzzle?: boolean; duration?: number } = {},
  ): void {
    if (options.showMuzzle !== false) this.spawnOneShotEffect(from, effects.muzzle, 56);
    const projectileReady =
      this.anims.exists(effects.projectile) && this.textures.exists(effects.projectile);
    if (!projectileReady) {
      this.spawnImpact(to, effects.projectile.includes('poison') ? 0x7dff5a : 0xffa35a);
      return;
    }
    const bolt = this.add
      .sprite(from.px, from.py, effects.projectile, 0)
      .setOrigin(0.5)
      .setDisplaySize(52, 52)
      .setRotation(Math.atan2(to.py - from.py, to.px - from.px));
    this.effectsLayer?.add(bolt);
    bolt.play(effects.projectile);
    this.tweens.add({
      targets: bolt,
      x: to.px,
      y: to.py,
      duration: options.duration ?? 190,
      ease: 'Linear',
      onComplete: () => {
        bolt.destroy();
        if (!this.spawnOneShotEffect(to, effects.impact, 72)) {
          this.spawnImpact(to, effects.impact.includes('poison') ? 0x7dff5a : 0xffa35a);
        }
      },
    });
  }

  private spawnLaserBeam(from: { px: number; py: number }, to: { px: number; py: number }): void {
    const beam = this.add.graphics();
    for (const [width, color, alpha] of [
      [17, 0x54f72a, 0.22],
      [8, 0xaaff69, 0.85],
      [3, 0xe7fff1, 1],
    ] as const) {
      beam.lineStyle(width, color, alpha);
      beam.lineBetween(from.px, from.py, to.px, to.py);
    }
    this.effectsLayer?.add(beam);
    this.spawnOneShotEffect(from, LASER_CROCODILE_EFFECTS.muzzle, 52);
    this.spawnOneShotEffect(to, LASER_CROCODILE_EFFECTS.impact, 64);
    this.tweens.add({ targets: beam, alpha: 0, duration: 175, onComplete: () => beam.destroy() });
  }

  private spawnLightning(
    from: { px: number; py: number },
    to: { px: number; py: number },
    muzzle = true,
  ): void {
    const bolt = this.add.graphics();
    const dx = to.px - from.px;
    const dy = to.py - from.py;
    const length = Math.max(1, Math.hypot(dx, dy));
    const bends = [0, -0.8, 0.6, -1, 0.55, -0.65, 0];
    const points = bends.map((bend, index) => {
      const progress = index / (bends.length - 1);
      const offset = bend * Math.min(20, length * 0.13);
      return new Phaser.Math.Vector2(
        from.px + dx * progress - (dy / length) * offset,
        from.py + dy * progress + (dx / length) * offset,
      );
    });
    bolt.lineStyle(9, 0x7166f6, 0.35);
    bolt.strokePoints(points);
    bolt.lineStyle(3.2, 0xaaffff, 1);
    bolt.strokePoints(points);
    this.effectsLayer?.add(bolt);
    if (muzzle) this.spawnOneShotEffect(from, LIGHTNING_SCORPION_EFFECTS.muzzle, 45);
    this.spawnOneShotEffect(to, LIGHTNING_SCORPION_EFFECTS.impact, 61);
    this.tweens.add({ targets: bolt, alpha: 0, duration: 165, onComplete: () => bolt.destroy() });
  }

  private spawnPoisonSpit(from: { px: number; py: number }, to: { px: number; py: number }): void {
    if (
      this.anims.exists(GREEN_VENOM_FALCON_EFFECTS.poisonProjectile) &&
      this.textures.exists(GREEN_VENOM_FALCON_EFFECTS.poisonProjectile)
    ) {
      this.spawnProjectileAttack(from, to, GREEN_VENOM_FALCON_PROJECTILE_EFFECTS, {
        duration: 260,
      });
      return;
    }
    const bolt = this.add.circle(from.px, from.py, 10, 0x7dff5a, 0.95);
    this.effectsLayer?.add(bolt);
    this.tweens.add({
      targets: bolt,
      x: to.px,
      y: to.py,
      scale: 0.55,
      duration: 380,
      ease: 'Sine.easeIn',
      onComplete: () => {
        bolt.destroy();
        this.spawnImpact(to, 0x7dff5a);
        this.spawnDotBurst(to, 0x7dff5a, 5);
      },
    });
  }

  private spawnDotBurst(at: { px: number; py: number }, color: number, count: number): void {
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const dot = this.add.circle(at.px, at.py, 3, color, 0.85);
      this.effectsLayer?.add(dot);
      this.tweens.add({
        targets: dot,
        x: at.px + Math.cos(angle) * (16 + Math.random() * 18),
        y: at.py + Math.sin(angle) * (16 + Math.random() * 18),
        alpha: 0,
        duration: 380 + Math.random() * 180,
        onComplete: () => dot.destroy(),
      });
    }
  }

  private startSpinAura(view: UnitView): void {
    this.clearSpinAura(view);
    const aura = this.add.container(0, 0);
    const auraKey = GREEN_VENOM_FALCON_EFFECTS.spinAura;
    if (this.anims.exists(auraKey) && this.textures.exists(auraKey)) {
      const sprite = this.add.sprite(0, 0, auraKey, 0).setOrigin(0.5).setDisplaySize(180, 180);
      sprite.play(auraKey);
      aura.add(sprite);
    } else {
      for (let ring = 0; ring < 3; ring += 1) {
        const radius = 38 + ring * 9;
        const arc = this.add.graphics();
        arc.lineStyle(3, ring === 1 ? 0x7dff5a : 0x3fbf4a, 0.55 - ring * 0.1);
        arc.beginPath();
        arc.arc(0, 0, radius, ring * 1.2, ring * 1.2 + Math.PI * 1.1);
        arc.strokePath();
        aura.add(arc);
      }
      this.tweens.add({
        targets: aura,
        angle: 360,
        duration: 900,
        repeat: -1,
        ease: 'Linear',
      });
    }
    view.container.addAt(aura, 0);
    view.spinAura = aura;
  }

  private spawnUnitOneShotEffect(
    view: UnitView,
    key: string,
    size: number,
    alpha = 1,
  ): Phaser.GameObjects.Sprite | null {
    if (
      !view.sprite ||
      !UNIT_EFFECT_KEYS.has(key) ||
      !this.anims.exists(key) ||
      !this.textures.exists(key)
    ) {
      return null;
    }
    const sprite = this.add
      .sprite(0, 0, key, 0)
      .setOrigin(0.5)
      .setDisplaySize(size, size)
      .setAlpha(alpha);
    view.container.addAt(sprite, view.container.getIndex(view.sprite) + 1);
    const destroy = () => sprite.destroy();
    sprite.once(`animationcomplete-${key}`, destroy);
    sprite.play(key);
    return sprite;
  }

  private spawnOneShotEffect(
    at: { px: number; py: number },
    key: string,
    size: number,
    options: { ground?: boolean; alpha?: number } = {},
  ): Phaser.GameObjects.Sprite | null {
    if (
      !UNIT_EFFECT_KEYS.has(key) ||
      !this.anims.exists(key) ||
      !this.textures.exists(key)
    ) {
      return null;
    }
    const sprite = this.add
      .sprite(at.px, at.py, key, 0)
      .setOrigin(0.5)
      .setDisplaySize(size, size)
      .setAlpha(options.alpha ?? 1);
    (options.ground ? this.groundEffectsLayer : this.effectsLayer)?.add(sprite);
    const destroy = () => sprite.destroy();
    sprite.once(`animationcomplete-${key}`, destroy);
    sprite.play(key);
    return sprite;
  }

  private spawnDamageText(
    at: { px: number; py: number },
    amount: number,
    reduced = false,
    color?: string,
    strong = false,
  ): void {
    const stagger = Math.random() * 22 - 11;
    const text = this.add
      .text(at.px + stagger, at.py - 34, strong ? `✦ −${amount}` : `−${amount}`, {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: strong ? '24px' : '18px',
        fontStyle: 'bold',
        color: color ?? (strong ? '#ffe86b' : '#ffffff'),
        stroke: '#1c0a24',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.effectsLayer?.add(text);
    this.tweens.add({
      targets: text,
      y: reduced ? text.y : text.y - 34,
      alpha: 0,
      duration: reduced ? 320 : 650,
      ease: 'Cubic.easeOut',
      onComplete: () => text.destroy(),
    });
  }

  private spawnFloatingText(
    x: number,
    y: number,
    value: string,
    color: string,
    size: number,
    rise = 40,
  ): void {
    const text = this.add
      .text(x, y, value, {
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke: '#160b28',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.effectsLayer?.add(text);
    this.tweens.add({
      targets: text,
      y: y - rise,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.easeOut',
      onComplete: () => text.destroy(),
    });
  }

  private spawnImpact(at: { px: number; py: number }, color: number): void {
    const circle = this.add.circle(at.px, at.py, 8, color, 0.9);
    this.effectsLayer?.add(circle);
    this.tweens.add({
      targets: circle,
      scale: 2.4,
      alpha: 0,
      duration: 240,
      onComplete: () => circle.destroy(),
    });
  }

  private spawnRing(x: number, y: number, color: number, radius: number, duration: number): void {
    const circle = this.add.circle(x, y, 12, color, 0);
    circle.setStrokeStyle(3, color, 0.95);
    this.effectsLayer?.add(circle);
    const targetScale = radius / 12;
    this.tweens.add({
      targets: circle,
      scale: targetScale,
      alpha: 0,
      duration,
      ease: 'Cubic.easeOut',
      onComplete: () => circle.destroy(),
    });
  }

  private spawnBombImpBlast(at: { px: number; py: number }, radius: number, reduced: boolean): void {
    const blast = this.add.graphics({ x: at.px, y: at.py });
    this.groundEffectsLayer?.add(blast);
    const embers = reduced ? null : this.add.graphics({ x: at.px, y: at.py });
    if (embers) this.effectsLayer?.add(embers);
    const progress = { elapsed: 0 };
    const draw = () => {
      const time = progress.elapsed;
      const opacity = 1 - time;
      blast.clear();
      blast.lineStyle(2, 0xffc478, 0.62 * opacity);
      blast.strokeCircle(0, 0, radius);
      if (!embers) return;

      const expansion = 1 - (1 - time) ** 3;
      const shockRadius = Math.max(12, radius * expansion);
      blast.fillStyle(0xfa721e, 0.15 * opacity);
      blast.fillCircle(0, 0, shockRadius);
      blast.lineStyle(4, 0xffaa4c, 0.81 * opacity);
      blast.strokeCircle(0, 0, shockRadius);
      blast.fillStyle(0xffcc66, 0.55 * opacity ** 3);
      blast.fillCircle(0, 0, 14 + expansion * 38);

      blast.fillStyle(0x76504b, 0.44 * Math.sin(time * Math.PI) * opacity);
      for (let index = 0; index < 6; index += 1) {
        const angle = (index * Math.PI) / 3;
        const distance = radius * expansion * 0.37;
        blast.fillCircle(
          Math.cos(angle) * distance,
          Math.sin(angle) * distance,
          9 + expansion * (14 + (index % 2) * 7),
        );
      }

      embers.clear();
      embers.fillStyle(0xff9d42, 0.46 * opacity ** 4);
      embers.fillCircle(0, 0, 11 + expansion * 24);
      for (let index = 0; index < 9; index += 1) {
        const angle = (index * Math.PI * 2) / 9;
        const distance = 10 + radius * expansion * (0.32 + (index % 3) * 0.08);
        const trail = Math.max(4, distance - 15 * opacity);
        embers.lineStyle(2.5, index % 2 === 0 ? 0xffe6a3 : 0xff9140, 0.96 * opacity);
        embers.lineBetween(
          Math.cos(angle) * trail,
          Math.sin(angle) * trail,
          Math.cos(angle) * distance,
          Math.sin(angle) * distance,
        );
      }
    };
    draw();
    this.tweens.add({
      targets: progress,
      elapsed: 1,
      duration: 580,
      onUpdate: draw,
      onComplete: () => {
        blast.destroy();
        embers?.destroy();
      },
    });
    this.spawnFloatingText(
      at.px,
      at.py - 68,
      t('canvasBombImpBlast'),
      '#ffbf76',
      reduced ? 17 : 22,
      reduced ? 0 : 18,
    );
  }

  private spawnDeathBurst(
    at: { px: number; py: number },
    color: number,
    count = 8,
    radius = 44,
  ): void {
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * 2 * index) / count;
      const spark = this.add.circle(at.px, at.py, 4, color, 0.9);
      this.effectsLayer?.add(spark);
      this.tweens.add({
        targets: spark,
        x: at.px + Math.cos(angle) * radius,
        y: at.py + Math.sin(angle) * radius,
        alpha: 0,
        duration: 420,
        ease: 'Cubic.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }

  private spawnAttackLink(
    from: { px: number; py: number },
    to: { px: number; py: number },
    color: number,
  ): void {
    const g = this.add.graphics();
    g.lineStyle(2, color, 0.55);
    g.lineBetween(from.px, from.py, to.px, to.py);
    this.effectsLayer?.add(g);
    this.tweens.add({
      targets: g,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => g.destroy(),
    });
  }

  private flashSprite(sprite: Phaser.GameObjects.Sprite): void {
    sprite.setTint(0xffffff);
    this.time.delayedCall(110, () => sprite.clearTint());
  }

  private spawnVictoryBurst(colors: readonly number[], count: number): void {
    const centerX = BOARD_X + BOARD_WIDTH / 2;
    const centerY = BOARD_Y + BOARD_HEIGHT / 2;
    for (let index = 0; index < count; index += 1) {
      const color = colors[index % colors.length] ?? 0xffffff;
      const spark = this.add.circle(centerX, centerY, 5, color, 0.95);
      this.effectsLayer?.add(spark);
      const angle = Math.random() * Math.PI * 2;
      const distance = 120 + Math.random() * 160;
      this.tweens.add({
        targets: spark,
        x: centerX + Math.cos(angle) * distance,
        y: centerY + Math.sin(angle) * distance,
        alpha: 0,
        scale: 0.4,
        duration: 800 + Math.random() * 500,
        ease: 'Cubic.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }

  private spawnSparkleBurst(x: number, y: number, color: number, count: number, stars = false): void {
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * 2 * index) / count + Math.random() * 0.4;
      const spark = stars ? this.add.star(x, y, 5, 2.8, 6, color, 0.95) : this.add.circle(x, y, 3, color, 0.95);
      this.effectsLayer?.add(spark);
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * (30 + Math.random() * 25),
        y: y + Math.sin(angle) * (30 + Math.random() * 25),
        alpha: 0,
        duration: 420 + Math.random() * 180,
        onComplete: () => spark.destroy(),
      });
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    const snapshot = this.controller.getSnapshot();
    if (snapshot.phase !== 'preparation' || snapshot.modal || this.placementPointer) return;
    if (!pointer.wasTouch && pointer.button !== 0) return;
    const cell = this.pointerToCell(pointer);
    if (!cell) return;
    this.placementPointer = pointer;
    this.pointerDownAt = { x: pointer.worldX, y: pointer.worldY };
    this.isDragging = false;
    this.hoverLayer?.clear();

    const view = this.controller.getPrepView();
    const occupant = characterAt(view.characters, cell.col, cell.row);

    if (occupant) {
      this.selectedWasSet = view.selectedId === occupant.id;
      if (!this.selectedWasSet) {
        this.controller.selectCharacter(occupant.id);
      }
      this.draggingId = occupant.id;
      this.dragOrigin = cell;
    } else {
      this.pendingCellTap = cell;
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (pointer !== this.placementPointer || !this.draggingId || !this.pointerDownAt) return;
    const dx = pointer.worldX - this.pointerDownAt.x;
    const dy = pointer.worldY - this.pointerDownAt.y;
    if (!this.isDragging && Math.sqrt(dx * dx + dy * dy) < 9) return;
    this.isDragging = true;
    if (!this.dragMarker) {
      const container = this.add.container(pointer.worldX, pointer.worldY);
      const glow = this.add.circle(0, 0, 22, 0xffd447, 0.18);
      const ring = this.add.circle(0, 0, 18, 0xffd447, 0);
      ring.setStrokeStyle(3, 0xffd447, 0.95);
      const arrow = this.add
        .text(0, 0, '↔', {
          fontFamily: '"Trebuchet MS", sans-serif',
          fontSize: '24px',
          fontStyle: 'bold',
          color: '#ffe98a',
        })
        .setOrigin(0.5);
      container.add([glow, ring, arrow]);
      this.effectsLayer?.add(container);
      this.dragMarker = container;
    }
    this.dragMarker.setPosition(pointer.worldX, pointer.worldY);
    this.dragMarker.setDepth(1000);
    this.updateHover();
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (pointer !== this.placementPointer) return;
    const snapshot = this.controller.getSnapshot();
    if (snapshot.phase !== 'preparation' || snapshot.modal || pointer.wasCanceled) {
      this.clearDrag();
      return;
    }
    const cell = this.pointerToCell(pointer);

    if (this.draggingId) {
      const draggedId = this.draggingId;
      const origin = this.dragOrigin;
      const wasDragging = this.isDragging;
      const wasSelected = this.selectedWasSet;
      this.clearDrag();
      if (cell && origin) {
        if (!isCellEqual(cell, origin)) {
          this.controller.dragUnitToCell(draggedId, cell.col, cell.row);
        } else if (!wasDragging && wasSelected) {
          this.controller.handleUnitTap(draggedId);
        }
      }
      return;
    }

    if (this.pendingCellTap && cell) {
      const pending = this.pendingCellTap;
      this.pendingCellTap = null;
      if (isCellEqual(pending, cell)) {
        this.controller.handleCellTap(cell.col, cell.row);
      }
    }
    this.clearDrag();
  }

  private clearDrag(): void {
    this.placementPointer = null;
    this.draggingId = null;
    this.dragOrigin = null;
    this.pendingCellTap = null;
    this.pointerDownAt = null;
    this.isDragging = false;
    this.selectedWasSet = false;
    this.dragMarker?.destroy(true);
    this.dragMarker = null;
    this.hoverLayer?.clear();
  }

  private handleBoardPointerRelease = (event: PointerEvent): void => {
    if (event.isPrimary && event.button === 0 && this.placementPointer) {
      this.releaseOutsideCanvas(event.clientX, event.clientY);
    }
  };

  private handleBoardTouchRelease = (event: TouchEvent): void => {
    const pointer = this.placementPointer;
    if (!pointer?.wasTouch) return;
    const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === pointer.identifier);
    if (touch) this.releaseOutsideCanvas(touch.clientX, touch.clientY);
  };

  private releaseOutsideCanvas(clientX: number, clientY: number): void {
    const bounds = this.game.canvas.getBoundingClientRect();
    if (clientX >= bounds.left && clientX <= bounds.right &&
        clientY >= bounds.top && clientY <= bounds.bottom) return;

    // Touch events can still target the canvas where the gesture began.
    // Clear the placement before Phaser handles the release using its scene coordinates.
    const id = this.draggingId;
    this.clearDrag();
    if (id && this.isLuckyStarTarget?.(clientX, clientY)) this.controller.useLuckyStar(id);
  }

  private clearPointerStateOnWindow = (): void => this.clearDrag();

  private handleGameOut(): void {
    // The star dock sits beside the Phaser canvas, so the drag can cross the canvas edge.
    if (!this.isDragging || !this.controller.getLuckyStarOffer()) this.clearDrag();
  }

  private clearPointerState(): void {
    this.clearDrag();
  }

  private handlePointerOutside(pointer: Phaser.Input.Pointer): void {
    if (pointer === this.placementPointer) this.clearDrag();
  }

  private updateHover(): void {
    const g = this.hoverLayer;
    if (!g) return;
    g.clear();
    if (!this.isDragging || !this.draggingId || !this.placementPointer) return;
    const cell = this.pointerToCell(this.placementPointer);
    if (!cell || (this.dragOrigin && isCellEqual(cell, this.dragOrigin))) return;
    const view = this.controller.getPrepView();
    const occupant = characterAt(view.characters, cell.col, cell.row);
    const source = view.characters.find((character) => character.id === this.draggingId);
    if (!source) return;
    let color = 0xff5a7a;
    if (isPlayableAlliedCell(cell.col, cell.row, view.expansionCells)) {
      if (!occupant) color = 0x4cff9a;
      else color = canMergeCharacters(source, occupant, view.maxRank) ? 0xc067ff : 0x63d9ff;
    }
    g.lineStyle(4, color, 0.95);
    g.strokeRoundedRect(
      BOARD_X + cell.col * CELL + GAP + 2,
      BOARD_Y + cell.row * CELL + GAP + 2,
      CELL - GAP * 2 - 4,
      CELL - GAP * 2 - 4,
      14,
    );
  }

  private pointerToCell(pointer: Phaser.Input.Pointer): Cell | null {
    const x = pointer.worldX;
    const y = pointer.worldY;
    if (x < BOARD_X || x >= BOARD_X + BOARD_WIDTH) return null;
    if (y < BOARD_Y || y >= BOARD_Y + BOARD_HEIGHT) return null;
    const col = Math.floor((x - BOARD_X) / CELL);
    const row = Math.floor((y - BOARD_Y) / CELL);
    if (col < 0 || col >= BOARD_COLS || row < 0 || row >= BOARD_ROWS) return null;
    return { col, row };
  }
}
