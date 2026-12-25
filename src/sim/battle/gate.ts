/**
 * Where a raid strikes (docs/OPEN_QUESTIONS.md, B3-D17): a monster that comes near the hull draws one place at the wall,
 * once, from those close to where it arrives and on the same straight stretch. Only on the side the raid comes from: who
 * gets to another one takes the nearest place, or the pull would open a second front round the corner. Every place has a
 * ticket; those across from the generator, doors and walls of a lower step have more. Never by the health of the moment.
 */
import type { TileIndex } from '../map/types';
import { DIAGONAL_STEP, STRAIGHT_STEP } from '../pathfinding/types';
import { at, type Battle, type Board } from './battle';
import { FOUR, around, nearCost, objectDef, placeId, type OuterPlace } from './derive';
import { stepOffsets, type StepOffset } from './field';
import { sideOf } from './raid';
import { stepOf } from './raise';
import type { Monster } from './types';

/** `Monster.aim` once it has drawn and has no use for the place any more: from then on it takes the nearest one with room. */
export const DRAWN = '-';

/** What the way to a place may cost more than over open ground before all the ground around it is looked at. */
const SLACK = 4 * STRAIGHT_STEP;

const at2 = (t: TileIndex, width: number): readonly [number, number] => [t % width, Math.floor(t / width)];

/** Walking costs between two tiles of open ground. */
function apart(a: TileIndex, b: TileIndex, width: number): number {
  const [ax, ay] = at2(a, width);
  const [bx, by] = at2(b, width);
  const [far, near] = [Math.max(Math.abs(ax - bx), Math.abs(ay - by)), Math.min(Math.abs(ax - bx), Math.abs(ay - by))];
  return (far - near) * STRAIGHT_STEP + near * DIAGONAL_STEP;
}

export const outerPlace = (g: Board, id: string): OuterPlace | undefined => g.d.placeBy.get(id);

/** The places on the same straight stretch of hull, in their order. */
function stretch(g: Board, from: OuterPlace): OuterPlace[] {
  const { width } = g.d;
  const along = Math.abs(from.tile - from.wall) === 1 ? width : 1;
  const out = [from];
  for (const way of [-along, along]) {
    for (let k = 1; ; k++) {
      const next = outerPlace(g, placeId(from.tile + k * way, from.wall + k * way));
      if (!next) break;
      if (way < 0) out.unshift(next);
      else out.push(next);
    }
  }
  return out;
}

/** The step that most walls of a stretch have; the lower one of equals. */
function commonStep(g: Board, places: readonly OuterPlace[]): number {
  const steps = places.map((p) => stepOf(g.cfg, g.map.base[String(p.wall)]?.def ?? ''));
  const count = (s: number): number => steps.filter((x) => x === s).length;
  return [...new Set(steps)].sort((a, b) => count(b) - count(a) || a - b)[0] ?? 0;
}

/** Tickets of each place, none of them with more than its capped share of all. */
export function ticketsOf(g: Board, places: readonly OuterPlace[], whole: readonly OuterPlace[]): number[] {
  const { axis, axisTiles, door, lower, cap } = g.cfg.gate;
  const { width } = g.d;
  const heart = g.b.objects.find((o) => objectDef(g.cfg, o).fuelStore);
  const common = commonStep(g, whole);
  const tickets = places.map((p) => {
    const def = g.map.base[String(p.wall)]?.def ?? '';
    let n = 1;
    if (heart) {
      const [hx, hy] = at2(heart.tile, width);
      const { w, h } = objectDef(g.cfg, heart);
      const [x, y] = at2(p.wall, width);
      const off = (Math.abs(p.tile - p.wall) === 1 ? y - hy - (h - 1) / 2 : x - hx - (w - 1) / 2) / axisTiles;
      if (off * off < 1) n += axis * (1 - off * off) ** 2;
    }
    if (g.config.buildings[def]?.door) n += door;
    if (stepOf(g.cfg, def) < common) n += lower;
    return g.d.breakable[p.wall] === 1 ? n : 0;
  });
  // What is cut off goes to the others by their tickets.
  const most = Math.max(cap, 1 / tickets.filter((n) => n > 0).length);
  const capped = new Set<number>();
  for (;;) {
    const free = tickets.reduce((n, x, i) => (capped.has(i) ? n : n + x), 0);
    const all = free / (1 - most * capped.size);
    const over = tickets.findIndex((x, i) => !capped.has(i) && x > most * all + 1e-9);
    if (over < 0 || most * (capped.size + 1) >= 1) return tickets.map((x, i) => (capped.has(i) ? most * all : x));
    capped.add(over);
  }
}

/** The place it draws, '' = it is still too far away, `DRAWN` = there is none to draw. */
export function drawPlace(g: Battle, m: Monster): string {
  const { window, nearTiles, leastPlaces } = g.cfg.gate;
  const here = at(g, m);
  const { box, width: across } = g.d;
  const [x, y] = at2(here, across);
  // Most of the way there is nothing to look for.
  if (Math.max(box.x - x, x - (box.x + box.w - 1), box.y - y, y - (box.y + box.h - 1)) > nearTiles + 1) return '';
  let arrival: OuterPlace | undefined;
  let least = Infinity;
  for (const p of g.d.outerPlaces) {
    const cost = g.d.breakable[p.wall] === 1 ? apart(here, p.tile, g.d.width) : Infinity;
    if (cost < least) [arrival, least] = [p, cost];
  }
  if (!arrival) return DRAWN;
  if (least > nearTiles * STRAIGHT_STEP) return '';
  const side = g.b.raid ? sideOf(g.b.raid) : -1;
  const [dx, dy] = FOUR.find(([dirX, dirY]) => sideOf({ dirX, dirY }) === side) ?? [0, 0];
  if (arrival.tile - arrival.wall !== dy * g.d.width + dx) return DRAWN;
  const whole = stretch(g, arrival);
  // A crowd fills a short side anyway: to draw there gathers nobody, it only spreads the crowd evenly.
  if (whole.length < leastPlaces) return DRAWN;
  const middle = whole.indexOf(arrival);
  const places = whole.slice(Math.max(0, middle - window), middle + window + 1);
  const tickets = ticketsOf(g, places, whole);
  let left = g.ctx.rng('gate').range(0, tickets.reduce((n, x) => n + x, 0));
  const i = tickets.findIndex((n) => (left -= n) < 0);
  return (places[i] ?? arrival).id;
}

/**
 * What a wall or door has left and what it has when it is whole, as those outside find it: a door of the hull is weaker than
 * its wall, by the damage it takes (`strikeWall` in ./monsters.ts), so this is less than what stands in the tables.
 */
export function strengthOf(g: Board, tile: TileIndex): { left: number; whole: number } {
  const base = g.map.base[String(tile)];
  const hp = base && !base.wrecked ? (g.cfg.structures[base.def]?.hp ?? 0) : 0;
  const hull = g.d.outer[tile] === 1 || g.d.inside[tile] !== 1;
  const share = hull && g.config.buildings[base?.def ?? '']?.door ? g.cfg.gate.doorHealth : 1;
  const whole = Math.round(hp * share);
  return { left: Math.min(whole, Math.ceil((hp - (g.b.damage[String(tile)] ?? 0)) * share)), whole };
}

/** The next step on the shortest way to a place, or null when there is none close by. */
export function stepTo(g: Battle, tile: TileIndex, goal: TileIndex): StepOffset | null {
  const { window, nearTiles } = g.cfg.gate;
  const near = around(g.d, goal, tile, apart(tile, goal, g.d.width) + SLACK, (nearTiles + window + 4) * DIAGONAL_STEP);
  const { outWalk, width } = g.d;
  let best = nearCost(near, width, tile);
  let steps: StepOffset[] = [];
  for (const s of stepOffsets(width)) {
    const there = nearCost(near, width, tile + s.offset);
    if (there < 0 || there + s.cost > best) continue;
    if (s.dx !== 0 && s.dy !== 0 && (outWalk[tile + s.dx] !== 1 || outWalk[tile + s.offset - s.dx] !== 1)) continue;
    if (there + s.cost < best) [best, steps] = [there + s.cost, []];
    steps.push(s);
  }
  return steps.length > 1 ? g.ctx.rng('gate').pick(steps) : (steps[0] ?? null);
}
