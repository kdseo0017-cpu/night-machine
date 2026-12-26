/**
 * The ways to shale and to iron [director 2026-12-25, a trial]: while Drive is in hand small signs stand at the edge of
 * the screen, toward the nearest field of shale and the nearest great lode that still hold something. No number and no
 * text; none toward what can be seen. A third one stands there for as long as somebody calls for help, whatever is in
 * hand (docs/design/raids-screen.md, 6).
 */
import type { Board } from '../sim/battle/battle';
import { inField, nearestField, nearestLode, type Field } from '../sim/battle/terrain';
import { swatch } from './bits';
import type { Camera } from './camera';
import { CALL_SIGN, callOf } from './rescueCall';
import type { Show } from './show';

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

type Screen = (x: number, y: number) => { x: number; y: number };

/**
 * Where the middle of a tile of the endless ground is seen, in pixels of the page. `ground` = where the machine has driven
 * to in the picture (`Show.ground`): the rules count whole tiles, and a sign that did would jump from one to the next.
 */
export const onScreen = (camera: Camera, ground: { x: number; y: number }): Screen => (x, y) => ({ x: camera.screenX(x - ground.x + 0.5) / camera.dots, y: camera.screenY(y - ground.y + 0.5) / camera.dots });

/** Is any of these tiles of ground on the screen, and not under a panel? */
export function inView(tiles: readonly { x: number; y: number }[], width: number, height: number, panels: readonly Box[], screen: Screen): boolean {
  return tiles.some((tile) => {
    const { x, y } = screen(tile.x, tile.y);
    return x >= 0 && x <= width && y >= 0 && y <= height && clear(x, y, 0, panels);
  });
}

/** Places all over a field, to look whether it is in view. */
export function placesIn(f: Field): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= LOOKS; i++) {
    for (let k = 0; k <= LOOKS; k++) {
      const x = Math.round((f.midX - f.w + 1) / 2 + ((f.w - 1) * i) / LOOKS);
      const y = Math.round((f.midY - f.h + 1) / 2 + ((f.h - 1) * k) / LOOKS);
      if (inField(f, x, y)) out.push({ x, y });
    }
  }
  return out;
}

/** Whatever may lie over the picture. */
export const COVERS = '#left > *, #top > *, #news > *, #corner > *, #tabs, #gizmos > *, #replay, #hud > .panel, #showResult';

/** The room a sign takes; the air to the next one comes on top of it. */
export const boxOf = (at: { x: number; y: number }): Box => ({ left: at.x - HALF, top: at.y - HALF, right: at.x + HALF, bottom: at.y + HALF });

/** `signSpot`, and where another sign (`first`) stands in that place already, beside it. */
export function spotBeside(width: number, height: number, panels: readonly Box[], first: { x: number; y: number } | null, dx: number, dy: number): { x: number; y: number } | null {
  const own = signSpot(width, height, panels, dx, dy);
  if (!own || !first || clear(own.x, own.y, HALF, [boxOf(first)])) return own;
  const next = 2 * HALF + AIR;
  const room = HALF + AIR;
  let best: { x: number; y: number } | null = null;
  let least = Number.POSITIVE_INFINITY;
  for (const [ax, ay] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const [x, y] = [first.x + ax * next, first.y + ay * next];
    const off = Math.hypot(x - own.x, y - own.y);
    if (off < least && x >= room && x <= width - room && y >= room && y <= height - room && clear(x, y, HALF, panels)) [best, least] = [{ x, y }, off];
  }
  return best ?? signSpot(width, height, [...panels, boxOf(first)], dx, dy);
}

/** What a sign points at: its middle on the ground, and places on it. */
interface Goal {
  x: number;
  y: number;
  places: readonly { x: number; y: number }[];
}
type Find = (board: Board) => Goal | null;

const toShale: Find = ({ b, d, cfg }) => {
  const f = nearestField(cfg, d.seed, b, d.box);
  return f && { x: f.midX / 2, y: f.midY / 2, places: placesIn(f) };
};
const toIron: Find = ({ b, d, cfg }) => {
  const lode = nearestLode(cfg, d.seed, b, d.box);
  return lode && { x: lode.x + (lode.w - 1) / 2, y: lode.y + (lode.h - 1) / 2, places: lode.tiles };
};

const toCall: Find = (board) => {
  const at = callOf(board);
  if (!at) return null;
  const { w, h } = board.cfg.rescue.bunker;
  const places = Array.from({ length: w * h }, (_, i) => ({ x: at.x + (i % w), y: at.y + Math.floor(i / w) }));
  return { x: at.x + (w - 1) / 2, y: at.y + (h - 1) / 2, places };
};

/** One sign: what it shows, and where it points now. */
class WaySign {
  private readonly root = document.createElement('div');
  private readonly tip: SVGElement;
  private goal: Goal | null = null;

  constructor(hud: HTMLElement, id: string, sign: string, private readonly find: Find, readonly always = false) {
    this.root.id = id;
    this.root.className = 'waySign';
    this.root.hidden = true;
    this.root.setAttribute('aria-hidden', 'true');
    this.root.innerHTML = `<svg viewBox="-25 -25 50 50"><path d="M8 -12L24 0L8 12z"/><circle r="15"/></svg>${sign}`;
    this.tip = this.root.firstElementChild as SVGElement;
    hud.prepend(this.root);
  }

  look(board: Board): void {
    this.goal = this.find(board);
  }

  hide(): void {
    this.root.hidden = true;
  }

  /** Puts it up clear of the panels and beside `first`, and gives its place; null = it has nothing to show, or no place. */
  show(width: number, height: number, panels: readonly Box[], first: { x: number; y: number } | null, screen: Screen): { x: number; y: number } | null {
    this.hide();
    const { goal } = this;
    if (!goal || inView(goal.places, width, height, panels, screen)) return null;
    const to = screen(goal.x, goal.y);
    const at = spotBeside(width, height, panels, first, to.x - width / 2, to.y - height / 2);
    if (!at) return null;
    this.root.hidden = false;
    this.root.style.transform = `translate(${Math.round(at.x - HALF)}px, ${Math.round(at.y - HALF)}px)`;
    this.tip.style.transform = `rotate(${Math.atan2(to.y - at.y, to.x - at.x).toFixed(3)}rad)`;
    return at;
  }
}
export class WaySigns {
  private readonly signs: readonly WaySign[];
  /** The game and the tick they were looked for in. */
  private of = '';

  constructor(hud: HTMLElement) {
    this.signs = [new WaySign(hud, 'toCall', CALL_SIGN, toCall, true), new WaySign(hud, 'toField', swatch('shale'), toShale), new WaySign(hud, 'toLode', swatch('ore'), toIron)];
  }

  /** Once for each picture. `on` = a game is on the screen, `inHand` = Drive is what the player holds in it. */
  update(board: Board, tick: number, { camera, ground }: Pick<Show, 'camera' | 'ground'>, on: boolean, inHand: boolean): void {
    const calls = callOf(board) !== null;
    const signs = on ? this.signs.filter((sign) => (sign.always ? calls : inHand)) : [];
    for (const sign of this.signs) if (!signs.includes(sign)) sign.hide();
    if (signs.length === 0) return;
    const now = `${board.d.seed},${tick},${inHand}`;
    if (now !== this.of) for (const sign of signs) sign.look(board);
    this.of = now;
    const panels = [...document.querySelectorAll<HTMLElement>(COVERS)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    const [width, height] = [camera.width / camera.dots, camera.height / camera.dots];
    const screen = onScreen(camera, ground);
    // Where two point the same way, the later one stands beside the earlier, and never on another.
    const up: { x: number; y: number }[] = [];
    for (const sign of signs) {
      const at = sign.show(width, height, [...panels, ...up.slice(0, -1).map(boxOf)], up.at(-1) ?? null, screen);
      if (at) up.push(at);
    }
  }
}
