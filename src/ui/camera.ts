/** Tiles the view may go beyond the edge of the map (docs/design/raids-screen.md, 1.12.3). */
const BEYOND = 2;

function held(at: number, seen: number, map: number): number {
  const least = seen / 2 - BEYOND;
  const most = map + BEYOND - seen / 2;
  return least > most ? map / 2 : Math.max(least, Math.min(most, at));
}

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

  /** Stops the view a little beyond the edge of the map; a map smaller than the screen stands in the middle. */
  keepOn(width: number, height: number): void {
    this.x = held(this.x, this.width / this.scale, width);
    this.y = held(this.y, this.view, height);
  }
}
