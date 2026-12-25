/**
 * The way to shale [director 2026-12-25, a trial]: while Drive is in hand a small sign stands at the edge of the screen,
 * toward the nearest field that still holds something. No number and no text; none while that field can be seen.
 */
import type { Board } from '../sim/battle/battle';
import { inField, nearestField, type Field } from '../sim/battle/terrain';
import { swatch } from './bits';
import type { Camera } from './camera';

/** Part of the page, in its pixels. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Half the sign with its tip, and the air around it, in pixels of the page. [Claude, for testing] */
const HALF = 25;
const AIR = 6;
/** Pixels from one try to the next on the way back from the edge. */
const STEP = 4;
/** So many places along and across a field are looked at to tell whether it is in view. */
const LOOKS = 12;

const clear = (x: number, y: number, room: number, panels: readonly Box[]): boolean => panels.every((p) => x + room <= p.left || x - room >= p.right || y + room <= p.top || y - room >= p.bottom);

/**
 * Where the sign stands: at the edge of the screen, straight from the middle toward the field. Where a panel lies there,
 * the nearest place that is free, along the edge or on the way back to the middle. Null = nowhere.
 */
export function signSpot(width: number, height: number, panels: readonly Box[], dx: number, dy: number): { x: number; y: number } | null {
  const long = Math.hypot(dx, dy);
  if (long === 0) return null;
  const [ux, uy] = [dx / long, dy / long];
  const room = HALF + AIR;
  const [midX, midY] = [width / 2, height / 2];
  const [wide, high] = [midX - room, midY - room];
  const most = Math.min(wide / Math.abs(ux), high / Math.abs(uy));
  const ideal = { x: midX + ux * most, y: midY + uy * most };
  let best: { x: number; y: number } | null = null;
  let least = Number.POSITIVE_INFINITY;
  const look = (x: number, y: number): void => {
    const off = Math.hypot(x - ideal.x, y - ideal.y);
    if (off < least && clear(x, y, room, panels)) [best, least] = [{ x, y }, off];
  };
  look(ideal.x, ideal.y);
  // Not over to the other side: what stands there would point across the whole screen.
  const ahead = (x: number, y: number): boolean => (x - midX) * ux + (y - midY) * uy > 0;
  for (let x = -wide; x <= wide; x += STEP) for (const y of [-high, high]) if (ahead(midX + x, midY + y)) look(midX + x, midY + y);
  for (let y = -high; y <= high; y += STEP) for (const x of [-wide, wide]) if (ahead(midX + x, midY + y)) look(midX + x, midY + y);
  for (let far = most - STEP; far > 2 * room; far -= STEP) look(midX + ux * far, midY + uy * far);
  return best;
}

/** Is any of the field on the screen, and not under a panel? */
export function inView(f: Field, width: number, height: number, panels: readonly Box[], screen: (x: number, y: number) => { x: number; y: number }): boolean {
  for (let i = 0; i <= LOOKS; i++) {
    for (let k = 0; k <= LOOKS; k++) {
      const gx = (f.midX - f.w + 1) / 2 + ((f.w - 1) * i) / LOOKS;
      const gy = (f.midY - f.h + 1) / 2 + ((f.h - 1) * k) / LOOKS;
      if (!inField(f, gx, gy)) continue;
      const { x, y } = screen(gx, gy);
      if (x >= 0 && x <= width && y >= 0 && y <= height && clear(x, y, 0, panels)) return true;
    }
  }
  return false;
}

/** Whatever may lie over the picture. */
const PANELS = '#bar, #top > *, #left > *, #right > *, #hud > footer > *, #hud > .panel, #showResult';

export class FieldSign {
  private readonly root = document.createElement('div');
  private readonly tip: SVGElement;
  private field: Field | null = null;
  /** The game and the tick it was looked for in. */
  private of = '';

  constructor(hud: HTMLElement) {
    this.root.id = 'toField';
    this.root.hidden = true;
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = `<svg viewBox="-25 -25 50 50"><path d="M8 -12L24 0L8 12z"/><circle r="15"/></svg>${swatch('shale')}`;
    this.tip = this.root.firstElementChild as SVGElement;
    hud.prepend(this.root);
  }

  /** Once for each picture. `inHand` = Drive is what the player holds. */
  update(board: Board, tick: number, camera: Camera, inHand: boolean): void {
    const spot = inHand ? this.spot(board, tick, camera) : null;
    this.root.hidden = spot === null;
    if (!spot) return;
    this.root.style.transform = `translate(${Math.round(spot.x - HALF)}px, ${Math.round(spot.y - HALF)}px)`;
    this.tip.style.transform = `rotate(${spot.angle.toFixed(3)}rad)`;
  }

  private spot(board: Board, tick: number, camera: Camera): { x: number; y: number; angle: number } | null {
    const { b, d, cfg } = board;
    const now = `${d.seed},${tick}`;
    if (now !== this.of) this.field = nearestField(cfg, d.seed, b, d.box);
    this.of = now;
    const f = this.field;
    if (!f) return null;
    const panels = [...document.querySelectorAll<HTMLElement>(PANELS)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    const [width, height] = [camera.width / camera.dots, camera.height / camera.dots];
    const screen = (x: number, y: number): { x: number; y: number } => ({ x: camera.screenX(x - b.travel.x + 0.5) / camera.dots, y: camera.screenY(y - b.travel.y + 0.5) / camera.dots });
    if (inView(f, width, height, panels, screen)) return null;
    const to = screen(f.midX / 2, f.midY / 2);
    const at = signSpot(width, height, panels, to.x - width / 2, to.y - height / 2);
    return at && { ...at, angle: Math.atan2(to.y - at.y, to.x - at.x) };
  }
}
