/** What part of the map the screen shows. Positions are in tiles; a tile (x, y) covers x to x + 1. */
export class Camera {
  /** Middle of the screen, in tiles. */
  x = 0;
  y = 0;
  /** Tiles from top to bottom. */
  view = 20;
  width = 1;
  height = 1;
  /** Shake, in pixels. */
  shakeX = 0;
  shakeY = 0;

  /** Pixels per tile. */
  get scale(): number {
    return this.height / this.view;
  }

  screenX(x: number): number {
    return (x - this.x) * this.scale + this.width / 2;
  }

  screenY(y: number): number {
    return (y - this.y) * this.scale + this.height / 2;
  }

  tileX(px: number): number {
    return (px - this.width / 2) / this.scale + this.x;
  }

  tileY(py: number): number {
    return (py - this.height / 2) / this.scale + this.y;
  }

  /** Zooms around a point of the screen. */
  zoom(factor: number, px: number, py: number): void {
    const x = this.tileX(px);
    const y = this.tileY(py);
    this.view = Math.max(11, Math.min(46, this.view * factor));
    this.x += x - this.tileX(px);
    this.y += y - this.tileY(py);
  }

  keepNear(x: number, y: number, reach: number): void {
    this.x = Math.max(x - reach, Math.min(x + reach, this.x));
    this.y = Math.max(y - reach, Math.min(y + reach, this.y));
  }
}
