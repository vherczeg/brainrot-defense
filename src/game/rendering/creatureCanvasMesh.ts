import Phaser from 'phaser';

type Vertex = { readonly outX: number; readonly outY: number };
type Point = { readonly x: number; readonly y: number };

// Canvas cannot render Phaser Planes. Warp the same triangle mesh into a small texture
// so the Canvas renderer uses the same weighted pose, skin and timing as WebGL.
export class CreatureCanvasMesh {
  private readonly texture: Phaser.Textures.CanvasTexture;
  readonly image: Phaser.GameObjects.Image;
  private readonly source: HTMLCanvasElement;
  private mirror: Phaser.GameObjects.Image | null = null;
  private elapsed = 0;

  constructor(scene: Phaser.Scene, sprite: Phaser.GameObjects.Sprite, displayWidth: number) {
    const frame = sprite.frame;
    this.source = document.createElement('canvas');
    this.source.width = frame.cutWidth;
    this.source.height = frame.cutHeight;
    const context = this.source.getContext('2d')!;
    context.drawImage(
      frame.source.image as CanvasImageSource,
      frame.cutX,
      frame.cutY,
      frame.cutWidth,
      frame.cutHeight,
      0,
      0,
      frame.cutWidth,
      frame.cutHeight,
    );
    const key = Phaser.Utils.String.UUID();
    this.texture = scene.textures.createCanvas(key, frame.cutWidth, frame.cutHeight)!;
    this.texture.context.drawImage(this.source, 0, 0);
    this.image = scene.add
      .image(sprite.x, sprite.y + (0.5 - sprite.originY) * displayWidth, key)
      .setDisplaySize(displayWidth, displayWidth);
    this.image.once(Phaser.GameObjects.Events.DESTROY, () => scene.textures.remove(key));
  }

  update(dt: number, grid: number, vertices: readonly Vertex[], mirrored: number, alpha: number) {
    this.image.setAlpha((1 - mirrored) * alpha);
    if (mirrored > 0.01 && !this.mirror) {
      const { scene, parentContainer, x, y, displayWidth, displayHeight } = this.image;
      this.mirror = scene.add
        .image(x, y, this.texture.key)
        .setDisplaySize(displayWidth, displayHeight)
        .setFlipX(true);
      parentContainer.addAt(this.mirror, parentContainer.getIndex(this.image) + 1);
    }
    this.mirror
      ?.setY(this.image.y)
      .setAlpha(mirrored * alpha)
      .setVisible(mirrored > 0.01);
    this.elapsed += dt;
    if (this.elapsed < 1 / 30 || alpha <= 0.01) return;
    this.elapsed %= 1 / 30;
    const { width, height } = this.source;
    const context = this.texture.context;
    context.clearRect(0, 0, width, height);
    const points = vertices.map(({ outX, outY }) => ({
      x: (outX + 0.5) * width,
      y: (0.5 - outY) * height,
    }));
    const cellWidth = width / grid;
    const cellHeight = height / grid;
    const rowSize = grid + 1;
    for (let row = 0; row < grid; row += 1) {
      for (let column = 0; column < grid; column += 1) {
        const index = row * rowSize + column;
        const a = points[index]!;
        const b = points[index + 1]!;
        const c = points[index + rowSize]!;
        const d = points[index + rowSize + 1]!;
        const sx = column * cellWidth;
        const sy = row * cellHeight;
        this.triangle(a, b, c, sx, sy, cellWidth, cellHeight);
        this.triangle(d, c, b, sx + cellWidth, sy + cellHeight, -cellWidth, -cellHeight);
      }
    }
  }

  private triangle(
    origin: Point,
    across: Point,
    down: Point,
    sx: number,
    sy: number,
    w: number,
    h: number,
  ) {
    const context = this.texture.context;
    const xx = (across.x - origin.x) / w;
    const xy = (across.y - origin.y) / w;
    const yx = (down.x - origin.x) / h;
    const yy = (down.y - origin.y) / h;
    const centerX = (origin.x + across.x + down.x) / 3;
    const centerY = (origin.y + across.y + down.y) / 3;
    // Clip with a small overlap so antialiased adjacent triangles do not leave seams.
    const overlap = 1.035;
    context.save();
    context.beginPath();
    context.moveTo(
      centerX + (origin.x - centerX) * overlap,
      centerY + (origin.y - centerY) * overlap,
    );
    context.lineTo(
      centerX + (across.x - centerX) * overlap,
      centerY + (across.y - centerY) * overlap,
    );
    context.lineTo(centerX + (down.x - centerX) * overlap, centerY + (down.y - centerY) * overlap);
    context.closePath();
    context.clip();
    context.setTransform(
      xx,
      xy,
      yx,
      yy,
      origin.x - xx * sx - yx * sy,
      origin.y - xy * sx - yy * sy,
    );
    context.drawImage(this.source, 0, 0);
    context.restore();
  }
}
