import type { Board } from '../sim/battle/battle';

/** Tiles the view may go beyond the edge of the map (docs/design/raids-screen.md, 1.12.3). */
const BEYOND = 2;

function held(at: number, seen: number, map: number): number {
  const least = seen / 2 - BEYOND;
  const most = map + BEYOND - seen / 2;
  return least > most ? map / 2 : Math.max(least, Math.min(most, at));
}

/**
 * What part of the map the screen shows. Positions are in tiles; a tile (x, y) covers x to x + 1. The plain picture
 * looks straight down; the look leans back a little, so that a thing's height moves it up the screen.
 */
export class Camera {
  /** Middle of the screen, in tiles, on the ground. */
  x = 0;
  y = 0;
  /** Tiles from left to right that fit in the screen's height: the zoom. */
  view = 20;
  width = 1;
  height = 1;
  /** Pixels of the picture per pixel of the page. */
  dots = 1;
  /** Sine and cosine of the camera's angle over the ground: 1 and 0 = straight down. */
  flat = 1;
  lift = 0;

  /** Sets the angle over the ground, in degrees. */
  lean(degrees: number): void {
    this.flat = degrees === 90 ? 1 : Math.sin((degrees * Math.PI) / 180);
    this.lift = degrees === 90 ? 0 : Math.cos((degrees * Math.PI) / 180);
  }

  /** Pixels per tile. */
  get scale(): number {
    return this.height / this.view;
  }

  screenX(x: number): number {
    return (x - this.x) * this.scale + this.width / 2;
  }

  /** `up` = how high the point is over the deck, in tiles. */
  screenY(y: number, up = 0): number {
    return ((y - this.y) * this.flat - up * this.lift) * this.scale + this.height / 2;
  }

  tileX(px: number): number {
    return (px - this.width / 2) / this.scale + this.x;
  }

  /** The place at height `up` that this pixel shows. */
  tileY(py: number, up = 0): number {
    return ((py - this.height / 2) / this.scale + up * this.lift) / this.flat + this.y;
  }

  /** Moves the picture with the mouse, in pixels. */
  pan(dx: number, dy: number): void {
    this.x -= dx / this.scale;
    this.y -= dy / this.scale / this.flat;
  }

  /** Zooms around a point of the screen. */
  zoom(factor: number, px: number, py: number): void {
    const x = this.tileX(px);
    const y = this.tileY(py);
    this.view = Math.max(11, Math.min(46, this.view * factor));
    this.x += x - this.tileX(px);
    this.y += y - this.tileY(py);
  }

  /** Is anything of this rectangle of tiles on the screen, or all of it? */
  sees(box: { x: number; y: number; w: number; h: number }, whole = false): boolean {
    const [left, right, top, bottom] = [this.screenX(box.x), this.screenX(box.x + box.w), this.screenY(box.y), this.screenY(box.y + box.h)];
    return whole ? left >= 0 && right <= this.width && top >= 0 && bottom <= this.height : right > 0 && left < this.width && bottom > 0 && top < this.height;
  }

  /** Is the window large enough for a rectangle of tiles of this size? */
  fits(box: { w: number; h: number }): boolean {
    return box.w * this.scale <= this.width && box.h * this.flat * this.scale <= this.height;
  }

  /** How many tiles the view can still move each way before it is stopped. */
  room(width: number, height: number): Record<'x' | 'y', { before: number; behind: number }> {
    const [w, h] = [this.width / this.scale, this.view / this.flat];
    return {
      x: { before: this.x - held(-Infinity, w, width), behind: held(Infinity, w, width) - this.x },
      y: { before: this.y - held(-Infinity, h, height), behind: held(Infinity, h, height) - this.y },
    };
  }

  /** Stops the view a little beyond the edge of the map; a map smaller than the screen stands in the middle. */
  keepOn(width: number, height: number): void {
    this.x = held(this.x, this.width / this.scale, width);
    this.y = held(this.y, this.view / this.flat, height);
  }
}

/** Is nothing of the whole machine left on the screen? */
export function outOfSight(camera: Camera, { box }: Board['d']): boolean {
  return !camera.sees(box);
}
