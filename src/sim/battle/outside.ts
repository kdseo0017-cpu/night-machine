/**
 * Work on the ground outside [director 2026-12-23]: what is marked for digging, digging it out by hand, and coming in
 * again. Who may go out and when is in ./ways.ts (`canGoOut`); when an otter comes in, in ./mind.ts.
 */
import type { TileIndex } from '../map/types';
import { inBounds } from '../map/tiles';
import type { CommandResult } from '../../core/types';
import { at, type Battle, type Board } from './battle';
import { bunkerBox, hullGap2, isGuarded } from './bunker';
import { hourTicks } from './calendar';
import { eachDeckTile, footprint, landAt, layGround, modulesOf, objectDef } from './derive';
import { addAll, addTo, change, fits, kindsIn, lay, lift, objectAt, rankOf, room, total, type Pile } from './goods';
import { jobTakes, leaveWork } from './jobs';
import { workSpeed } from './needs';
import { otterFloor, swapSpots } from './placement';
import { practise } from './skills';
import { crush, fieldKey, groundKey, richAt, tileOfGround } from './terrain';
import type { Otter } from './types';
import { FAR, canGoOut, claimed, isCutOff, mainDeck, mayStay, nearest, offDeck, offLimits, reachOf, sidesOf, type Reach, type Spot } from './ways';
import { workWaits } from './work';

// ------------------------------------------------------------------------------------------------
// The ground
// ------------------------------------------------------------------------------------------------

function keyOf(g: Board, tile: TileIndex): string {
  return groundKey(g.b, tile, g.d.width);
}

/** Pieces left in a rock or vein, 0 where none stands. */
export function leftIn(g: Board, tile: TileIndex): number {
  const def = landAt(g.d, g.cfg, tile);
  return def ? (g.b.land.left[keyOf(g, tile)] ?? def.amount) : 0;
}

/** What digging at a tile brings. */
export interface Ground {
  item: string;
  /** Pieces in a game hour, at the pace of the tables. */
  perHour: number;
  /** A rock or a vein is dug out one day; the bare ground never is. */
  ends: boolean;
  /** Bare ground on a field that still holds some. */
  rich: boolean;
}

/** What can be dug at a tile, near or far: the rock or vein that stands there, else the bare ground itself, as under a rig. null = the machine or an old bunker stands there. */
export function digAt(g: Board, tile: TileIndex): Ground | null {
  const { d, cfg, b } = g;
  const def = landAt(d, cfg, tile);
  if (def) return { item: def.item, perHour: def.perHour, ends: true, rich: false };
  if (!inBounds(g.map, tile) || d.deck[tile] === 1 || d.ground[tile] !== 1 || d.bunker.has(tile)) return null;
  const { item, perHour, fieldPace } = cfg.land.bare;
  const rich = richAt(cfg, d.seed, b, (tile % d.width) + b.travel.x, Math.floor(tile / d.width) + b.travel.y, d.known);
  return { item, perHour: perHour * (rich ? fieldPace : 1), ends: false, rich };
}

export function isMarked(g: Board, tile: TileIndex): boolean {
  return g.b.land.marked[keyOf(g, tile)] === true;
}

/** Is this a place to dig that has a panel: a rock, a vein, or bare ground that is marked? */
export function hasSpot(g: Board, tile: TileIndex): boolean {
  return (g.d.land[tile] ?? 0) !== 0 || isMarked(g, tile);
}

/** Is the tile near enough to the machine to be dug at? */
export function inDigReach(g: Board, tile: TileIndex): boolean {
  if (g.d.enclosed[tile] === 1) return false;
  const x = tile % g.d.width;
  const y = Math.floor(tile / g.d.width);
  const last = g.b.deck.size - 1;
  const by = (v: number, from: number): number => Math.max(from - v, 0, v - from - last);
  return modulesOf(g.b).some((m) => by(x, m.x) ** 2 + by(y, m.y) ** 2 <= g.cfg.land.digTiles ** 2);
}

/**
 * Everything that can be dug and hangs together with this tile, of one kind; a great lode is one thing even where a trench
 * cuts it in two. A click marks all of it. Bare ground is one tile, or as much as is marked there on or off a field.
 */
export function patchOf(g: Board, tile: TileIndex): TileIndex[] {
  const kind = g.d.land[tile] ?? 0;
  if (kind === 0) return spotOf(g, tile);
  const inLode = g.d.lode[tile] === 1;
  const out = [tile];
  for (const t of out) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = t + dy * g.d.width + dx;
        if ((inLode ? g.d.lode[n] === 1 : g.d.land[n] === kind) && !out.includes(n)) out.push(n);
      }
    }
  }
  return inLode ? out.filter((t) => g.d.land[t] === kind) : out;
}

function spotOf(g: Board, tile: TileIndex): TileIndex[] {
  const here = digAt(g, tile);
  if (!here) return [];
  const out = new Set([tile]);
  if (!isMarked(g, tile)) return [tile];
  for (const t of out) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = t + dy * g.d.width + dx;
        if (out.has(n) || !isMarked(g, n)) continue;
        const there = digAt(g, n);
        if (there && !there.ends && there.rich === here.rich) out.add(n);
      }
    }
  }
  return [...out];
}

/** Tiles that are marked, always in the same order. */
export function markedTiles(g: Board): TileIndex[] {
  return Object.keys(g.b.land.marked).map((key) => tileOfGround(g.b, key, g.d.width, g.d.height)).sort((p, q) => p - q);
}

/** Marks rocks, veins and bare ground for digging, or takes the marks off. Of many tiles those count that can be marked. */
export function markDig(g: Battle, tiles: readonly TileIndex[], on: boolean): CommandResult {
  const no = (reason: string): CommandResult => ({ ok: false, reason });
  const { marked } = g.b.land;
  if (on && g.b.travel.phase !== 'anchored' && g.b.travel.phase !== 'lowering') return no('notAnchored');
  const there = tiles.filter((t) => digAt(g, t) !== null);
  if (there.length === 0) return no('noRock');
  const near = on ? there.filter((t) => inDigReach(g, t)) : there;
  if (near.length === 0) return no('tooFar');
  // Nobody goes near monsters that stand around a bunker.
  const safe = on ? near.filter((t) => !isGuarded(g, t)) : near;
  if (safe.length === 0) return no('guards');
  const changed = safe.filter((t) => isMarked(g, t) !== on);
  if (changed.length === 0) return no('unchanged');
  for (const t of changed) {
    if (on) marked[keyOf(g, t)] = true;
    else delete marked[keyOf(g, t)];
  }
  dropOrders(g);
  return { ok: true };
}

/** An order to dig somewhere ends with the mark there. */
export function dropOrders(g: Battle): void {
  for (const o of g.b.otters) if (o.errand?.at === 'dig' && !isMarked(g, o.errand.id)) o.errand = null;
}

/** The machine rolls off: what lies outside stays behind at its place, and nothing is marked any more. */
export function leaveBehind(g: Battle): void {
  g.b.land.marked = {};
  dropOrders(g);
  for (const key of Object.keys(g.b.stock)) {
    if (!offDeck(g, Number(key))) continue;
    leaveHeap(g, Number(key));
  }
}

/** What lies on a tile of the ground is no longer the machine's: it stays there with what was left there before. */
function leaveHeap(g: Battle, tile: TileIndex): void {
  const pile = lift(g, tile);
  addAll(g.b.used, pile.goods);
  const heap = (g.b.land.heaps[keyOf(g, tile)] ??= { goods: {}, fresh: {} });
  for (const item of kindsIn(g.cfg, pile.goods)) addTo(heap, g.cfg, item, pile.goods[item] ?? 0, pile.fresh[item] ?? 1);
}

/** Goods for which there is no bare floor at all on the machine: they fall on the ground beside it, and stay behind when it drives. */
export function fallsOff(g: Battle, around: TileIndex, pile: Pile): void {
  const { width, height, enclosed, bunker } = g.d;
  const far = (t: TileIndex): number => ((t % width) - (around % width)) ** 2 + (Math.floor(t / width) - Math.floor(around / width)) ** 2;
  let to = -1;
  for (let t = 0; t < width * height; t++) {
    if (offDeck(g, t) && enclosed[t] !== 1 && !bunker.has(t) && !landAt(g.d, g.cfg, t)?.blocksMove && (to < 0 || far(t) < far(to))) to = t;
  }
  for (const item of kindsIn(g.cfg, pile.goods)) lay(g, to, item, pile.goods[item] ?? 0, pile.fresh[item] ?? 1);
  if (g.b.travel.phase === 'moving') leaveHeap(g, to);
}

/** Nobody gets to ground that the deck has closed in: what lies there is left behind until the machine has moved on. */
export function leaveEnclosed(g: Battle): void {
  for (const key of Object.keys(g.b.stock)) if (g.d.enclosed[Number(key)] === 1) leaveHeap(g, Number(key));
}

/** The machine stands: what was left on the ground around it is there again, but for what it stands on or closes in. */
export function findAgain(g: Battle): void {
  for (const key of Object.keys(g.b.land.heaps).sort()) {
    const tile = tileOfGround(g.b, key, g.d.width, g.d.height);
    const pile = g.b.land.heaps[key];
    if (!pile || tile < 0 || !offDeck(g, tile) || g.d.enclosed[tile] === 1) continue;
    for (const item of kindsIn(g.cfg, pile.goods)) {
      const n = pile.goods[item] ?? 0;
      lay(g, tile, item, n, pile.fresh[item] ?? 1);
      change(g.b.used, item, -n);
    }
    delete g.b.land.heaps[key];
  }
}

/** The machine crushes the rocks and the empty bunkers in its way. */
export function crushRocks(g: Battle): void {
  const { b, cfg, d } = g;
  b.rescue.empty = b.rescue.empty.filter((at) => {
    const box = bunkerBox(cfg, at);
    if (hullGap2(b, box) > cfg.land.clearance ** 2) return true;
    for (let i = 0; i < box.w * box.h; i++) {
      const tile = tileOfGround(b, `${box.x + (i % box.w)},${box.y + Math.floor(i / box.w)}`, d.width, d.height);
      if (tile >= 0) g.ctx.emit({ type: 'land.crushed', tile });
    }
    return false;
  });
  for (const tile of crush(g.cfg, g.d.seed, g.b, g.d.width, g.d.known)) {
    delete g.b.land.marked[keyOf(g, tile)];
    g.ctx.emit({ type: 'land.crushed', tile });
  }
}

/** Nobody digs under the machine, or in ground that it closes in. */
export function unmarkUnder(g: Battle): void {
  for (const tile of markedTiles(g)) if (g.d.deck[tile] === 1 || g.d.enclosed[tile] === 1) delete g.b.land.marked[keyOf(g, tile)];
  dropOrders(g);
}

// ------------------------------------------------------------------------------------------------
// Who is outside
// ------------------------------------------------------------------------------------------------

export function isOutside(g: Board, o: Otter): boolean {
  return offDeck(g, at(g, o));
}

/**
 * For one on a part of the deck from which only the way over the ground leads to the generator: the nearest place to go
 * to there, else -1. While the machine drives it would be cut off from food and bed.
 */
export function wayBack(g: Board, o: Otter): TileIndex {
  if (isOutside(g, o) || g.b.travel.phase !== 'anchored') return -1;
  const heart = g.b.objects.find((x) => objectDef(g.cfg, x).fuelStore);
  if (!heart || !isCutOff(g, at(g, o))) return -1;
  const beside = sidesOf(g, footprint(objectDef(g.cfg, heart), heart.tile, heart.turned, g.d.width)).filter((t) => otterFloor(g, t, 'ordered'));
  const others = claimed(g, o);
  const near = nearest(g, o, beside.filter((t) => !others.has(t)));
  // Beside the generator everything is taken: anywhere else over there.
  return near >= 0 ? near : nearest(g, o, [...mainDeck(g).floor].filter((t) => mayStay(g, t) && !others.has(t)));
}

/** Has it to come over the ground to be inside? */
export function isAway(g: Board, o: Otter): boolean {
  return isOutside(g, o) || wayBack(g, o) >= 0;
}

/** Those who are off the machine or cut off from the inside, or are just stepping off it. */
export function outsiders(g: Board): Otter[] {
  return g.b.otters.filter((o) => isAway(g, o) || (o.cost > 0 && offDeck(g, o.toY * g.d.width + o.toX)));
}

/** The nearest floor behind the hull, or -1 when there is no way in. Before the machine leaves, floor that is not cut off. */
export function homeSpot(g: Board, o: Otter): TileIndex {
  const others = claimed(g, o);
  const floor: TileIndex[] = [];
  eachDeckTile(g.d, (t) => {
    if (g.d.inside[t] === 1 && g.d.outer[t] !== 1 && otterFloor(g, t, 'auto') && !g.map.base[String(t)] && !others.has(t)) floor.push(t);
  });
  const main = g.b.travel.leaving ? nearest(g, o, floor.filter((t) => !isCutOff(g, t))) : -1;
  return main >= 0 ? main : nearest(g, o, floor);
}

/** Floor that loads keep clear of while there is other floor: before doors, and beside whatever is used from there. */
function keptClear(g: Board): Set<TileIndex> {
  const out = new Set<TileIndex>();
  for (const o of g.b.objects) {
    const def = objectDef(g.cfg, o);
    if (def.onHull) continue;
    if (def.bed || def.device || def.fuelStore || def.tankVolume > 0) for (const t of sidesOf(g, footprint(def, o.tile, o.turned, g.d.width))) out.add(t);
    if (def.gearRack) for (const t of swapSpots(g, o)) out.add(t);
  }
  for (const key of Object.keys(g.map.base)) if (g.map.base[key]?.door) for (const t of sidesOf(g, [Number(key)])) out.add(t);
  return out;
}

/**
 * Where an otter lays what it carries when no rack and no plan takes it: the nearest bare floor that takes as much of it
 * as an empty tile would. Floor behind the hull that nothing is used from comes first. -1 = there are only corners left.
 */
export function laySpot(g: Board, o: Otter): TileIndex {
  const { carry } = o;
  if (!carry) return -1;
  const reach = reachOf(g, o);
  const others = claimed(g, o);
  const clear = keptClear(g);
  const most = Math.min(carry.amount, Math.floor(g.cfg.goods.floorVolume / (g.cfg.items[carry.item]?.volume ?? 1)));
  let best = { tile: -1, rank: Infinity, cost: FAR };
  eachDeckTile(g.d, (tile) => {
    const cost = reach.of(tile);
    const rank = (clear.has(tile) ? 2 : 0) + (g.d.inside[tile] === 1 ? 0 : 1);
    if (cost >= FAR || rank > best.rank || (rank === best.rank && cost >= best.cost)) return;
    if (!mayStay(g, tile) || objectAt(g, tile) || others.has(tile) || offLimits(g, tile) || room(g, { at: 'tile', id: tile }, carry.item) < most) return;
    best = { tile, rank, cost };
  });
  return best.tile;
}

// ------------------------------------------------------------------------------------------------
// Digging
// ------------------------------------------------------------------------------------------------

/** Pieces an otter still takes on top of its load. */
function spare(g: Board, o: Otter, item: string): number {
  const most = Math.floor(g.cfg.goods.carryVolume / (g.cfg.items[item]?.volume ?? 1));
  if (!o.carry) return most;
  return o.carry.item === item ? most - o.carry.amount : 0;
}

/** Those who dig, or are on their way in with a load that has no place yet: each may bring as much as it can carry. */
function loadsComing(g: Board, except?: Otter): number {
  return g.b.otters.filter((x) => x !== except && (x.dig || (x.carry && !x.haul && isOutside(g, x)))).length;
}

/**
 * Does a plan aboard wait for this, or is there room on the deck, in racks or on bare floor, for one more full load
 * beside those that are coming already? Else nobody goes out for it. What the player marks is dug, full racks or not
 * [director 2026-12-25]. `except` = the otter that asks.
 */
export function hasPlace(g: Board, item: string, except?: Otter): boolean {
  if (g.b.jobs.some((j) => room(g, { at: 'job', id: j.id }, item) > 0 && jobTakes(g, j))) return true;
  return fits(g, item, (loadsComing(g, except) + 1) * Math.floor(g.cfg.goods.carryVolume / (g.cfg.items[item]?.volume ?? 1)));
}

/**
 * Why nothing that is marked gets dug although otters may go out: no room for one more load on the whole deck, or no
 * way to anything marked that has room. null = nothing is marked, somebody is at it, or somebody could go.
 */
export function digStop(g: Board): 'noRoom' | 'noWay' | null {
  const marked = markedTiles(g);
  const up = g.b.otters.filter((o) => !o.down);
  if (marked.length === 0 || up.length === 0 || !canGoOut(g) || loadsComing(g) > 0) return null;
  const items = new Set(marked.flatMap((t) => digAt(g, t)?.item ?? []));
  if (![...items].some((item) => hasPlace(g, item))) return 'noRoom';
  return up.some((o) => findDig(g, o, reachOf(g, o))) ? null : 'noWay';
}

/** Where to dig and where to stand for it. */
type Dig = Spot & Pick<Ground, 'ends' | 'rich'> & { dig: TileIndex };

/** Rocks and veins, then a field, then the rest of the bare ground. */
const turnOf = ({ ends, rich }: Pick<Ground, 'ends' | 'rich'>): number => (ends ? 0 : rich ? 1 : 2);

/**
 * The nearest marked place an otter can dig at, and where it stands for it. `item` = only what gives this. Rocks and veins
 * come before the bare ground: that never ends, and whatever else is marked would wait for ever [Claude, for testing];
 * a field, which keeps its place among the other work, before the ground off it.
 * What another one was sent to is left to that one. `told` = this tile and no other: whoever digs there makes room.
 */
export function findDig(g: Board, o: Otter, reach: Reach, item?: string, told?: TileIndex): Dig | null {
  if (!canGoOut(g)) return null;
  const others = claimed(g, o);
  const sitter = told === undefined ? undefined : g.b.otters.find((x) => x !== o && x.dig?.tile === told);
  if (sitter) others.delete(sitter.post);
  const taken = (dig: TileIndex): boolean => told === undefined && g.b.otters.some((x) => x !== o && (x.dig?.tile === dig || (x.errand?.at === 'dig' && x.errand.id === dig)));
  const places: Record<string, boolean> = {};
  let best: Dig | null = null;
  for (const dig of told === undefined ? markedTiles(g) : [told]) {
    const def = digAt(g, dig);
    if (!def || !isMarked(g, dig) || (best && turnOf(best) < turnOf(def)) || (item !== undefined && def.item !== item) || taken(dig)) continue;
    if (item === undefined && !(places[def.item] ??= hasPlace(g, def.item, o))) continue;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tile = dig + dy * g.d.width + dx;
        const cost = reach.of(tile);
        if (cost < (!best || turnOf(def) < turnOf(best) ? FAR : best.cost) && offDeck(g, tile) && !others.has(tile)) best = { tile, cost, dig, ends: def.ends, rich: def.rich };
      }
    }
  }
  return best;
}

/**
 * One tick at a rock, a vein or the bare ground. Piece by piece goes into the load; when that is full, or nothing marked is
 * left, it lets go. Bare ground would hold it all day: there it brings in what it has after the hours of a stint, with the
 * piece it is at, and looks again at what there is to do [Claude, for testing]; off a field after any piece, when other
 * work waits [ops 2026-12-26, for testing].
 */
export function digOn(g: Battle, o: Otter): void {
  const { dig } = o;
  const { b, d } = g;
  const def = dig && digAt(g, dig.tile);
  if (!dig || !def || !isMarked(g, dig.tile)) return moveOn(g, o);
  const { mining: skill } = g.cfg.skills.columns;
  practise(g, o, skill);
  if (!def.ends) o.stint--;
  dig.progress += Math.round(1000 * workSpeed(g, o, skill));
  if (dig.progress < Math.round(hourTicks(g.config) / def.perHour) * 1000) return;
  dig.progress = 0;
  o.carry = { item: def.item, amount: (o.carry?.amount ?? 0) + 1, fresh: 1 };
  change(b.made, def.item, 1);
  change(b.dug, def.item, 1);
  if (!def.ends) {
    if (def.rich) change(b.land.pumped, fieldKey(g.cfg, (dig.tile % d.width) + b.travel.x, Math.floor(dig.tile / d.width) + b.travel.y), 1);
    if (o.stint <= 0 || (!def.rich && workWaits(g, o))) {
      leaveWork(g, o);
      o.lookAt = g.tick;
    } else if (spare(g, o, def.item) < 1) moveOn(g, o);
    return;
  }
  const key = keyOf(g, dig.tile);
  const left = leftIn(g, dig.tile) - 1;
  b.land.left[key] = left;
  if (left === 0) {
    delete b.land.marked[key];
    dropOrders(g);
    layGround(d, b, g.config);
    g.ctx.emit({ type: 'land.dug', tile: dig.tile, item: def.item });
  }
  if (spare(g, o, def.item) < 1 || left === 0) moveOn(g, o);
}

/** The next place with more of the same, while there is room in its load; else it is done outside. */
function moveOn(g: Battle, o: Otter): void {
  const item = o.carry?.item;
  const next = item !== undefined && spare(g, o, item) > 0 ? findDig(g, o, reachOf(g, o), item) : null;
  leaveWork(g, o);
  o.lookAt = g.tick;
  if (!next) return;
  o.dig = { tile: next.dig, progress: 0 };
  o.post = next.tile;
}

/** Outside a load falls where its otter stands. */
export function layLoad(g: Battle, o: Otter): void {
  if (!o.carry) return;
  lay(g, at(g, o), o.carry.item, o.carry.amount, o.carry.fresh);
  o.carry = null;
}
