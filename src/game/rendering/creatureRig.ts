import Phaser from 'phaser';
import { isFlyingCreature, type CreatureKind } from './creatureArt';
import { CreatureCanvasMesh } from './creatureCanvasMesh';
import { actionPose, anatomyFor, ease, footSwing, motionPhase, type Bone } from './creatureMotion';
import { DEFINITIVE_ORIGIN } from './definitiveSprites';

type Action = 'attack' | 'poison' | 'hurt' | 'death' | 'celebrate';
type Point = { x: number; y: number };
type Transform = { x: number; y: number; cos: number; sin: number; squash: number };
type Influence = { bone: Bone; index: number; weight: number };

const TWO_PI = Math.PI * 2;

export class CreatureRig {
  private readonly anatomy;
  private readonly phase;
  private readonly transforms: Transform[];
  private readonly points: {
    x: number;
    y: number;
    influences: Influence[];
    outX: number;
    outY: number;
  }[];
  private readonly pointIndices: number[];
  private readonly drawable: Phaser.GameObjects.Plane | Phaser.GameObjects.Image;
  private readonly restFacing: number;
  private readonly originY: number;
  private readonly groundY: number;
  private readonly airborne: boolean;
  private facing = 1;
  private facingBlend = 1;
  private mirroredPlane: Phaser.GameObjects.Plane | null = null;
  private age = 0;
  private wingPhase: number;
  private guarding = false;
  private guardBlend = 0;
  private walkBlend = 0;
  private travelled: number;
  private direction: Point = { x: 1, y: 0 };
  private action: Action | null = null;
  private actionTime = 0;

  static attach(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    sprite: Phaser.GameObjects.Sprite,
    kind: CreatureKind,
    id: string,
    displayWidth: number,
    team: 'ally' | 'enemy',
  ): CreatureRig {
    if (scene.renderer.type !== Phaser.WEBGL) {
      const mesh = new CreatureCanvasMesh(scene, sprite, displayWidth);
      parent.addAt(mesh.image, parent.getIndex(sprite) + 1);
      sprite.setVisible(false);
      return new CreatureRig(null, mesh, 5, kind, id, displayWidth, team, sprite.originY);
    }
    const grid = 8;
    const plane = scene.add.plane(
      sprite.x,
      sprite.y + (0.5 - sprite.originY) * displayWidth,
      sprite.texture.key,
      sprite.frame.name,
      grid,
      grid,
    );
    plane.setSize(displayWidth, displayWidth);
    plane.setOrtho(1, 1);
    plane.ignoreDirtyCache = true;
    parent.addAt(plane, parent.getIndex(sprite) + 1);
    sprite.setVisible(false);
    return new CreatureRig(plane, null, grid, kind, id, displayWidth, team, sprite.originY);
  }

  private constructor(
    private readonly plane: Phaser.GameObjects.Plane | null,
    private readonly canvas: CreatureCanvasMesh | null,
    private readonly grid: number,
    kind: CreatureKind,
    id: string,
    private readonly displayWidth: number,
    team: 'ally' | 'enemy',
    originY: number,
  ) {
    this.restFacing = team === 'ally' ? 1 : -1;
    this.originY = originY;
    this.drawable = plane ?? canvas!.image;
    this.groundY = this.drawable.y;
    this.airborne = isFlyingCreature(kind);
    const form = anatomyFor(kind);
    this.anatomy = {
      ...form,
      body: form.body.map((bone) => ({
        ...bone,
        x: this.restFacing > 0 ? bone.x : 1 - bone.x,
        y: bone.y + originY - DEFINITIVE_ORIGIN.y,
        offset: bone.channel === 'wing' ? bone.offset * this.restFacing : bone.offset,
      })),
    };
    this.phase = motionPhase(id);
    this.wingPhase = this.phase;
    this.travelled = (this.anatomy.stride * this.phase) / TWO_PI;
    this.transforms = this.anatomy.body.map(() => ({ x: 0, y: 0, cos: 1, sin: 0, squash: 1 }));
    this.points = Array.from({ length: (grid + 1) ** 2 }, (_, index) => {
      const x = (index % (grid + 1)) / grid;
      const y = Math.floor(index / (grid + 1)) / grid;
      const influences: Influence[] = [];
      let total = 0;
      for (const [boneIndex, bone] of this.anatomy.body.entries()) {
        const distance = Math.hypot((x - bone.x) / bone.reachX, (y - bone.y) / bone.reachY);
        let weight = ease(1 - distance);
        if (bone.channel === 'wing') {
          const span = bone.offset * (x - 0.5);
          weight = ease((span - 0.035) / 0.24) * (1 - ease((y - 0.55) / 0.27));
        }
        if (bone.channel === 'foot') {
          weight *= ease((y - bone.y + 0.17) / 0.16);
        }
        if (weight <= 0.001) continue;
        influences.push({ bone, index: boneIndex, weight });
        total += weight;
      }
      if (total > 1) {
        for (const influence of influences) influence.weight /= total;
      }
      return { x, y, influences, outX: x - 0.5, outY: 0.5 - y };
    });
    this.pointIndices = plane?.vertices.map((vertex) => {
      const col = Math.round((vertex.x + 0.5) * grid);
      const row = Math.round((0.5 - vertex.y) * grid);
      return row * (grid + 1) + col;
    }) ?? [];
  }

  act(action: Action, targetDeltaX = 0): void {
    if (this.action === 'death') return;
    if (
      (this.action === 'attack' || this.action === 'poison') &&
      this.actionTime < 0.26 &&
      action === 'hurt'
    )
      return;
    if ((action === 'attack' || action === 'poison') && Math.abs(targetDeltaX) > 5) {
      this.facing = Math.sign(targetDeltaX) * this.restFacing;
    }
    this.action = action;
    this.actionTime = action === 'celebrate' ? -0.12 * this.phase / TWO_PI : 0;
  }

  setGuard(active: boolean): void {
    this.guarding = active;
  }

  worldPoint(x: number, y: number): Point {
    const grid = this.grid;
    const column = Phaser.Math.Clamp(0.5 + x / this.displayWidth, 0, 1) * grid;
    const row = Phaser.Math.Clamp(this.originY + y / this.displayWidth, 0, 1) * grid;
    const left = Math.min(grid - 1, Math.floor(column));
    const top = Math.min(grid - 1, Math.floor(row));
    const start = top * (grid + 1) + left;
    const upperLeft = this.points[start]!;
    const upperRight = this.points[start + 1]!;
    const lowerLeft = this.points[start + grid + 1]!;
    const lowerRight = this.points[start + grid + 2]!;
    const u = column - left;
    const v = row - top;
    const lerp = Phaser.Math.Linear;
    const modelX = lerp(
      lerp(upperLeft.outX, upperRight.outX, u),
      lerp(lowerLeft.outX, lowerRight.outX, u),
      v,
    );
    const modelY = lerp(
      lerp(upperLeft.outY, upperRight.outY, u),
      lerp(lowerLeft.outY, lowerRight.outY, u),
      v,
    );
    return this.drawable
      .getWorldTransformMatrix()
      .transformPoint(
        modelX * this.displayWidth * (this.facingBlend < 0 ? -1 : 1),
        -modelY * this.displayWidth,
      );
  }

  update(dt: number, dx: number, dy: number, reduced: boolean): void {
    if (reduced || (dt === 0 && dx === 0 && dy === 0)) {
      if (this.plane) this.plane.ignoreDirtyCache = false;
      if (this.mirroredPlane) this.mirroredPlane.ignoreDirtyCache = false;
      return;
    }
    this.age += dt;
    this.actionTime += dt;
    const distance = Math.hypot(dx, dy);
    const isWalking = distance > 0.015;
    this.walkBlend += ((isWalking ? 1 : 0) - this.walkBlend) * (1 - Math.exp(-dt * 13));
    if (isWalking) {
      if (Math.abs(dx) > distance * 0.44 && this.action !== 'attack') {
        this.facing = Math.sign(dx) * this.restFacing;
      }
      this.travelled += distance / (this.drawable.parentContainer?.scaleX ?? 1);
      const turnBlend = 1 - Math.exp(-dt * 12);
      this.direction.x += ((dx / distance) * this.facing - this.direction.x) * turnBlend;
      this.direction.y += (dy / distance - this.direction.y) * turnBlend;
    }
    this.facingBlend += (this.facing - this.facingBlend) * (1 - Math.exp(-dt * 27));
    this.guardBlend += ((this.guarding ? 1 : 0) - this.guardBlend) * (1 - Math.exp(-dt * 10));
    const duration = this.action === 'celebrate' ? 0.78 : 0.46;
    if (this.action !== 'death' && this.actionTime >= duration) this.action = null;
    const pose = actionPose(this.action, this.actionTime);
    const stride = this.anatomy.stride;
    const breath = Math.sin(this.age * 2.25 + this.phase);
    this.wingPhase = (this.wingPhase + dt * (5.8 + this.walkBlend * 4)) % TWO_PI;
    const wave = Math.sin(this.wingPhase);
    if (this.airborne) this.drawable.y = this.groundY + breath * 1.7 + this.guardBlend * 1.8;
    const step = stride > 0 ? this.travelled / stride : 0;
    const direction = this.restFacing;
    const scale = this.displayWidth;
    const swing = pose.release * 0.22 - pose.windup * 0.13;
    const spit = this.action === 'poison' ? pose.release : 0;
    const blinkPhase = (this.age + this.phase * 0.67) % 4.1;
    const blink = ease(blinkPhase / 0.065) * (1 - ease((blinkPhase - 0.065) / 0.09));

    for (const [index, bone] of this.anatomy.body.entries()) {
      const transform = this.transforms[index]!;
      let x = 0;
      let y = 0;
      let rotation = 0;
      transform.squash = 1;
      switch (bone.channel) {
        case 'foot': {
          const gait = footSwing(step + bone.offset);
          const slide = gait.displacement * stride * this.walkBlend;
          x = slide * this.direction.x;
          y = slide * this.direction.y - gait.lift * this.anatomy.lift * this.walkBlend;
          rotation = gait.lift * direction * 0.1 * this.walkBlend;
          break;
        }
        case 'head':
          rotation = direction * (breath * 0.038 - swing - pose.hurt * 0.16 - spit * 0.17 - pose.cheer * 0.19);
          x = direction * (pose.release * 6 - pose.windup * 3 + spit * 5);
          y = -breath * 0.85 + this.guardBlend * 5 - pose.cheer * 3.4;
          break;
        case 'tail':
          rotation = direction * (wave * (0.057 + this.walkBlend * 0.06) + swing * 0.8 - pose.cheer * 0.24);
          x = direction * pose.windup * 4;
          break;
        case 'arm':
          rotation =
            direction *
            (0.05 * Math.sin(step * TWO_PI + bone.offset * Math.PI) * this.walkBlend - swing * 1.8 - pose.cheer * 0.24);
          x = direction * (pose.release * 10 - pose.windup * 6);
          y = -(pose.windup * 7 + pose.release * 2 + pose.cheer * 5);
          break;
        case 'wing':
          rotation =
            bone.offset *
            ((1 - this.guardBlend) * (wave * (0.24 + this.walkBlend * 0.13) - pose.windup * 0.3 - pose.cheer * 0.34) +
              this.guardBlend * 0.62);
          x = -bone.offset * this.guardBlend * 13;
          y = -wave * (1 - this.guardBlend) * 1.3 + this.guardBlend * 4;
          break;
        case 'body':
          y = -breath * 1.35 - pose.windup * 1.2;
          x = direction * (pose.release * 2.8 - pose.hurt * 3);
          break;
        case 'eye':
          y = 0.9 * blink;
          transform.squash = 1 - 0.7 * blink;
          break;
      }
      transform.x = x / scale;
      transform.y = y / scale;
      transform.cos = Math.cos(rotation);
      transform.sin = Math.sin(rotation);
    }

    for (const point of this.points) {
      let x = point.x;
      let y = point.y;
      for (const { bone, index, weight } of point.influences) {
        const { x: tx, y: ty, cos, sin, squash } = this.transforms[index]!;
        const localX = point.x - bone.x;
        const localY = point.y - bone.y;
        x += weight * (tx + localX * (cos - 1) - localY * sin);
        y += weight * (ty + localX * sin + localY * (squash * cos - 1));
      }
      point.outX = x - 0.5;
      point.outY = (0.5 - y) * (1 - pose.death * 0.27) - pose.death * 0.11;
    }
    const alpha = 1 - pose.death;
    const mirrored = ease((1 - this.facingBlend) / 2);
    this.canvas?.update(dt, this.grid, this.points, mirrored, alpha);
    const plane = this.plane;
    if (!plane) return;
    this.drawPose(plane, 1, (1 - mirrored) * alpha);
    if (mirrored > 0.01) {
      if (!this.mirroredPlane) {
        const mirror = plane.scene.add.plane(
          plane.x,
          plane.y,
          plane.texture.key,
          plane.frame.name,
          this.grid,
          this.grid,
        );
        mirror.setSize(this.displayWidth, this.displayWidth);
        mirror.setOrtho(1, 1);
        const parent = plane.parentContainer;
        parent.addAt(mirror, parent.getIndex(plane) + 1);
        this.mirroredPlane = mirror;
      }
      this.mirroredPlane.y = plane.y;
      this.drawPose(this.mirroredPlane, -1, mirrored * alpha);
    } else if (this.mirroredPlane) {
      this.mirroredPlane.setVisible(false);
      this.mirroredPlane.ignoreDirtyCache = false;
    }
  }

  private drawPose(plane: Phaser.GameObjects.Plane, direction: number, alpha: number): void {
    plane.setVisible(alpha > 0.01).setAlpha(alpha);
    plane.ignoreDirtyCache = plane.visible;
    if (!plane.visible) return;
    for (const [index, vertex] of plane.vertices.entries()) {
      const point = this.points[this.pointIndices[index]!]!;
      vertex.x = point.outX * direction;
      vertex.y = point.outY;
    }
  }
}
