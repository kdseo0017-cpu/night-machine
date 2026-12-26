/**
 * Goods: where they lie, how much room is left, what is already promised to an otter, and the books. A trip under way
 * (`Otter.haul`) is the reservation: `available` and `room` leave out what trips have been promised, so nothing is
 * promised twice.
 */
import type { BattleConfig, DeviceDef, RecipeDef } from '../../config';
import type { TileIndex } from '../map/types';
import { at, counted, type Battle, type Board } from './battle';
import { FOUR, eachDeckTile, objectDef } from './derive';
import { jobTakes } from './jobs';
import { jobTiles, otterFloor } from './placement';
import { broughtFuels, givesUp } from './devices';
import { dueOf, lent, trayShare, turnsOf } from './turns';
import { fallsOff } from './outside';
import { canGoOut } from './ways';
import type { BattleState, DeckObject, Goods, Haul, Job, Otter, Place } from './types';

export function amountOf(goods: Goods | undefined, item: string): number {
  return goods?.[item] ?? 0;
}

/** Adds (or with a negative number takes away) and leaves no zero entries. */
export function change(goods: Goods, item: string, by: number): void {
  const left = (goods[item] ?? 0) + by;
  if (left === 0) delete goods[item];
  else goods[item] = left;
}

/** Hours until an item is spoilt, or null when it never spoils. */
export function keepsFor(cfg: BattleConfig, item: string): number | null {
  return cfg.day.items[item]?.keeps ?? null;
}

/** Goods without a place, with the freshness of the food among them. */
export interface Pile {
  goods: Goods;
  fresh: Record<string, number>;
}

/** Adds goods to a pile. Food put together takes the average freshness by pieces. */
export function addTo(pile: Pile, cfg: BattleConfig, item: string, amount: number, fresh: number): void {
  const had = amountOf(pile.goods, item);
  change(pile.goods, item, amount);
  if (keepsFor(cfg, item) !== null && had + amount > 0) pile.fresh[item] = had === 0 ? fresh : (had * (pile.fresh[item] ?? 1) + amount * fresh) / (had + amount);
}

/** Puts goods on a tile. */
export function lay(g: Board, tile: TileIndex, item: string, amount: number, fresh: number): void {
  if (amount <= 0) return;
  const key = String(tile);
  const pile: Pile = { goods: (g.b.stock[key] ??= {}), fresh: g.b.fresh[key] ?? {} };
  addTo(pile, g.cfg, item, amount, fresh);
  if (Object.keys(pile.fresh).length > 0) g.b.fresh[key] = pile.fresh;
}

/** Freshness of what lies at a place: 1 for everything that never spoils. */
export function freshAt(g: Board, place: Place, item: string): number {
  if (place.at === 'tile') return g.b.fresh[String(place.id)]?.[item] ?? 1;
  return place.at === 'object' ? (g.d.objects.get(place.id)?.fresh[item] ?? 1) : 1;
}

/** Everything on a tile, taken off it. */
export function lift(g: Board, tile: TileIndex): Pile {
  const key = String(tile);
  const pile: Pile = { goods: g.b.stock[key] ?? {}, fresh: g.b.fresh[key] ?? {} };
  delete g.b.stock[key];
  delete g.b.fresh[key];
  return pile;
}

export function volumeOf(cfg: BattleConfig, goods: Goods | undefined): number {
  let sum = 0;
  if (goods) for (const item of Object.keys(goods)) sum += (goods[item] ?? 0) * (cfg.items[item]?.volume ?? 0);
  return sum;
}

/**
 * The kinds in a pile, in the config's order. Never walk the keys of a pile itself where the order matters: they stand
 * in the order in which the goods came, and a saved game has them sorted by name.
 */
export function kindsIn(cfg: BattleConfig, goods: Goods | undefined): string[] {
  const kinds = goods ? Object.keys(goods) : [];
  if (kinds.length < 2) return kinds.filter((item) => goods?.[item] !== 0 && cfg.items[item] !== undefined);
  return goods ? Object.keys(cfg.items).filter((item) => (goods[item] ?? 0) !== 0) : [];
}

export const samePlace = (p: Place, q: Place): boolean => p.at === q.at && p.id === q.id;

export function hauls(g: Board): Haul[] {
  const out: Haul[] = [];
  for (const o of g.b.otters) if (o.haul) out.push(o.haul);
  return out;
}

export function objectAt(g: Board, tile: TileIndex): DeckObject | undefined {
  return g.d.objects.get(g.d.objectOn[tile] as number);
}

export function rackAt(g: Board, tile: TileIndex): DeckObject | undefined {
  const o = objectAt(g, tile);
  return o && objectDef(g.cfg, o).rackVolume > 0 ? o : undefined;
}

/**
 * Is this object given up already? One that is to be taken down is; everything else works at its old place until a move
 * is done (docs/design/work-goods-building.md, 2.10 and 9.7).
 */
export function objectBusy(g: Board, o: DeckObject): boolean {
  return g.b.jobs.some((j) => j.layer === 'object' && j.kind === 'demolish' && j.tile === o.tile);
}

/** Volume a deck tile can hold: a rack, or bare floor nobody has plans for. A rack for a crop is no store. */
export function tileVolume(g: Board, tile: TileIndex): number {
  if (g.d.deck[tile] !== 1 || g.d.outer[tile] === 1 || g.d.edge[tile] === 1) return 0;
  const o = objectAt(g, tile);
  if (o) return objectDef(g.cfg, o).rackVolume;
  if (g.map.base[String(tile)] || g.b.crops[String(tile)] || g.b.jobs.some((j) => j.layer !== 'deck' && jobTiles(g, j).includes(tile))) return 0;
  return g.cfg.goods.floorVolume;
}

/** Everything lying at a place. */
export function goodsAt(g: Board, place: Place): Goods | undefined {
  if (place.at === 'tile') return g.b.stock[String(place.id)];
  if (place.at === 'object') return g.d.objects.get(place.id)?.holds;
  if (place.at === 'mount') return g.b.magazines[String(place.id)]?.holds;
  return g.b.jobs.find((j) => j.id === place.id)?.got;
}

/** Pieces on their way to a place, or promised from it. */
export function promised(g: Board, place: Place, item: string, way: 'out' | 'in', except?: Haul): number {
  let sum = 0;
  for (const o of g.b.otters) {
    const h = o.haul;
    if (!h || h === except || h.item !== item) continue;
    if (way === 'in') sum += samePlace(h.to, place) ? h.amount : 0;
    else for (const p of h.picks) if (samePlace(p.from, place)) sum += p.amount;
  }
  if (way === 'out' && place.at === 'tile') for (const o of g.b.otters) if (o.meal && o.meal.from === place.id && o.meal.item === item) sum++;
  return sum;
}

/** How far goods drive the machine, counted in pieces of shale. */
export function fuelWorth(cfg: BattleConfig, goods: Goods | undefined): number {
  return kindsIn(cfg, goods).reduce((sum, item) => sum + amountOf(goods, item) * (cfg.items[item]?.fuel ?? 0), 0);
}

/** What goes into one piece of a product after its recipe; nothing for what no recipe makes. */
export function recipeOf(cfg: BattleConfig, item: string): Goods {
  for (const def of Object.values(cfg.objects)) {
    const recipe = def.device?.recipes?.[item];
    if (recipe) return recipe.takes;
  }
  return {};
}

/** Goods with the finished parts among them counted as what they are made of. */
export function materials(cfg: BattleConfig, goods: Goods): Goods {
  const out: Goods = {};
  for (const item of Object.keys(goods)) {
    const made = cfg.items[item]?.piece ? recipeOf(cfg, item) : { [item]: 1 };
    for (const x of Object.keys(made)) change(out, x, (made[x] ?? 0) * (goods[item] ?? 0));
  }
  return out;
}

/** Pieces of an item that a recipe takes, in the one way or the other. */
function mostTaken(recipe: RecipeDef | undefined, item: string): number {
  return Math.max(recipe?.takes[item] ?? 0, recipe?.or?.[item] ?? 0);
}

/** What a recipe takes, of its two ways the first for which all lies in the tray; undefined when neither does. */
export function inTheTray(o: DeckObject, recipe: RecipeDef | undefined): Goods | undefined {
  return recipe && [recipe.takes, ...(recipe.or ? [recipe.or] : [])].find((way) => Object.keys(way).every((item) => amountOf(o.holds, item) >= (way[item] ?? 0)));
}

/**
 * Pieces of an item that a device holds to make something out of them: at least as many as a piece takes of those products
 * that count, which are all of them when nothing is said.
 */
export function trayRoom(device: DeviceDef | null | undefined, item: string, counts: (product: string) => boolean = () => true): number {
  if (!device) return 0;
  const room = device.takes?.item === item ? device.takes.room : (device.parts[item] ?? 0);
  return device.makes.reduce((most, x) => Math.max(most, counts(x) ? mostTaken(device.recipes?.[x], item) : 0), room);
}

/** A stove or a bench that is switched off: what lies in it may be taken out again, but for what a begun dish needs. */
export function givesBack(g: Board, o: DeckObject): boolean {
  return !o.on && objectDef(g.cfg, o).device?.recipes != null;
}

/** Has a bench begun a piece, with all that it takes in its tray? */
export function rooted(g: Board, o: DeckObject): boolean {
  const { device } = objectDef(g.cfg, o);
  return o.progress > 0 && !device?.dishes && inTheTray(o, device?.recipes?.[o.makes]) !== undefined;
}

/**
 * Pieces of an item that stay in a device: all that it takes in, or what is in the dish or the piece that was begun.
 * Nobody takes that away, also when the otter has gone to eat [director 2026-12-25]. Out of the rest of the tray of a
 * workbench or a refinery plans get their steel and the generator its shale: while an otter works there all but what is
 * kept to make something for the plans there (./turns.ts).
 */
function kept(g: Board, o: DeckObject, item: string): number {
  const device = objectDef(g.cfg, o).device;
  if (!device || trayRoom(device, item) === 0) return 0;
  const recipe = device.recipes?.[o.makes];
  const per = o.progress > 0 ? ((inTheTray(o, recipe) ?? recipe?.takes)?.[item] ?? 0) : mostTaken(recipe, item);
  if (device.recipes && !device.dishes) {
    if (per === 0) return 0;
    // A piece begun that lacks something keeps what only the bench itself can make, or nobody could finish it.
    const begun = rooted(g, o) || (o.progress > 0 && device.makes.includes(item) && !givesUp(g, o)) ? 1 : 0;
    return per * begun + (g.b.otters.some((x) => x.device === o.id) ? Math.max(0, trayShare(g, o, item)) : 0);
  }
  if (!givesBack(g, o)) return Infinity;
  return o.progress > 0 ? per : 0;
}

/** What a device has in its tray for its next pieces: not what somebody is on the way to fetch out of it. */
export function inside(g: Board, o: DeckObject, item: string): number {
  return amountOf(o.holds, item) - promised(g, { at: 'object', id: o.id }, item, 'out');
}

/** Pieces that can still be promised from a place: what lies on tiles or is in tanks, and what devices have made. Nobody takes rounds out of a turret. */
export function available(g: Board, place: Place, item: string, except?: Haul): number {
  if (place.at === 'mount') return 0;
  if (place.at === 'job') {
    // Only what the plan has to hand on; a trip that has set out for it gets it.
    const j = g.b.jobs.find((x) => x.id === place.id);
    if (!j) return 0;
    return except?.picks.some((p) => samePlace(p.from, place)) ? amountOf(j.got, item) - promised(g, place, item, 'out', except) : jobTakes(g, j) ? lent(g, j, item) : 0;
  }
  // What lies outside is fetched only at a time for going out.
  if (place.at === 'tile' && g.d.deck[place.id] !== 1 && !canGoOut(g)) return 0;
  if (place.at === 'object') {
    const o = g.d.objects.get(place.id);
    if (!o || objectDef(g.cfg, o).fuelStore) return 0;
    return Math.max(0, amountOf(o.holds, item) - kept(g, o, item) - promised(g, place, item, 'out', except));
  }
  return amountOf(goodsAt(g, place), item) - promised(g, place, item, 'out', except);
}

/** Volume still free on a tile, whatever the rack accepts. */
export function freeVolume(g: Board, tile: TileIndex, except?: Haul): number {
  let free = tileVolume(g, tile) - volumeOf(g.cfg, g.b.stock[String(tile)]);
  for (const o of g.b.otters) {
    const h = o.haul;
    if (h && h !== except && h.to.at === 'tile' && h.to.id === tile) free -= h.amount * (g.cfg.items[h.item]?.volume ?? 0);
  }
  return free;
}

export function missing(j: Job, item: string): number {
  return (j.cost[item] ?? 0) - (j.got[item] ?? 0);
}

/** Everything a job needs is there. */
export function supplied(j: Job): boolean {
  return Object.keys(j.cost).every((item) => missing(j, item) <= 0);
}

/** Does a plan wait for this product, or has the player ordered any of it? */
function asksFor({ b }: Board, product: string): boolean {
  const target = b.targets[product];
  return b.jobs.some((j) => missing(j, product) > 0) || (target !== undefined && (target.way === 'endless' || target.amount > 0 || target.count > 0));
}

/** How many pieces of an item a device holds to make something of them, as things stand: more while a piece that takes more is made, planned or ordered. */
export function trayNow(g: Board, o: DeckObject, item: string): number {
  return trayRoom(objectDef(g.cfg, o).device, item, (x) => x === o.makes || asksFor(g, x));
}

/** Pieces of an item that can still be promised to a place. */
export function room(g: Board, place: Place, item: string, except?: Haul): number {
  const volume = g.cfg.items[item]?.volume;
  if (!volume) return 0;
  if (place.at === 'tile') {
    const rack = objectAt(g, place.id);
    if (rack && (!rack.accepts.includes(item) || objectBusy(g, rack))) return 0;
    return Math.max(0, Math.floor(freeVolume(g, place.id, except) / volume));
  }
  if (place.at === 'job') {
    const j = g.b.jobs.find((x) => x.id === place.id);
    const lacks = j ? missing(j, item) : 0;
    return lacks > 0 ? Math.max(0, lacks - promised(g, place, item, 'in', except)) : 0;
  }
  const coming = promised(g, place, item, 'in', except);
  if (place.at === 'mount') {
    const mount = g.map.mount[String(place.id)];
    const ammo = mount && !mount.wrecked ? g.cfg.weapons[mount.def]?.ammo : null;
    // One that is to be taken down gets nothing more.
    if (ammo?.item !== item || g.b.jobs.some((j) => j.layer === 'mount' && j.kind === 'demolish' && j.tile === place.id)) return 0;
    return Math.max(0, ammo.holds - amountOf(goodsAt(g, place), item) - coming);
  }
  const o = g.d.objects.get(place.id);
  if (!o) return 0;
  const def = objectDef(g.cfg, o);
  if (def.tankVolume > 0) {
    if (!g.cfg.items[item]?.fuel || objectBusy(g, o)) return 0;
    const onTheWay = hauls(g).reduce((sum, h) => sum + (h !== except && samePlace(h.to, place) ? h.amount * (g.cfg.items[h.item]?.volume ?? 0) : 0), 0);
    return Math.max(0, Math.floor((def.tankVolume - volumeOf(g.cfg, o.holds) - onTheWay) / volume));
  }
  if (def.fuelStore) {
    const worth = broughtFuels(g).includes(item) ? (g.cfg.items[item]?.fuel ?? 0) : 0;
    const onTheWay = hauls(g).reduce((sum, h) => sum + (h !== except && samePlace(h.to, place) ? h.amount * (g.cfg.items[h.item]?.fuel ?? 0) : 0), 0);
    return worth > 0 ? Math.max(0, Math.floor((g.cfg.fuel.capacity - fuelWorth(g.cfg, o.holds) - onTheWay) / worth)) : 0;
  }
  const most = objectBusy(g, o) ? 0 : trayNow(g, o, item);
  return Math.max(0, most - amountOf(o.holds, item) - coming);
}

/** Does a turret of this base fire it, wrecks included? */
function isAmmo(g: Board, item: string): boolean {
  return counted(g, `is ammunition ${item}`, () => Object.values(g.map.mount).some((m) => g.cfg.weapons[m.def]?.ammo?.item === item));
}

/** What turrets fire is better off behind the walls: nobody fetches it from the open deck in a raid [ops 2026-12-26, for testing]. */
export function ammoInside(g: Board, tile: TileIndex, item: string): boolean {
  return g.d.inside[tile] === 1 && isAmmo(g, item);
}

/**
 * Where that lies which turrets are loaded with, for the screen: 'none' = nowhere aboard, 'inside' = at least some of it behind
 * the walls, where otters get at it in a raid; else all of it lies outside, and 'noRack' = no rack or tank inside takes it, full or not.
 */
export function ammoLiesWhere(g: Board, item: string): 'none' | 'inside' | 'outside' | 'noRack' {
  const inside = (tile: TileIndex): boolean => g.d.inside[tile] === 1;
  let any = false;
  for (const key of Object.keys(g.b.stock)) {
    if (available(g, { at: 'tile', id: Number(key) }, item) < 1) continue;
    if (inside(Number(key))) return 'inside';
    any = true;
  }
  for (const o of g.b.objects) {
    if (available(g, { at: 'object', id: o.id }, item) < 1) continue;
    if (inside(o.tile)) return 'inside';
    any = true;
  }
  if (!any) return 'none';
  const takes = (o: DeckObject): boolean => o.accepts.includes(item) || (objectDef(g.cfg, o).tankVolume > 0 && (g.cfg.items[item]?.fuel ?? 0) > 0);
  return g.b.objects.some((o) => inside(o.tile) && takes(o)) ? 'outside' : 'noRack';
}

/** How good a place is for an item (docs/design/work-goods-building.md, 5.4): it only ever moves to a better one. */
export function rankOf(g: Board, tile: TileIndex, item: string): number {
  const rack = rackAt(g, tile);
  if (!rack?.accepts.includes(item)) return 0;
  return (keepsFor(g.cfg, item) !== null && objectDef(g.cfg, rack).coolDraw > 0) || ammoInside(g, tile, item) ? 2 : 1;
}

/** Pieces of an item that lie around and that nobody has been promised. */
export function atHand(g: Board, item: string): number {
  return counted(g, `at hand ${item}`, () => {
    let sum = 0;
    for (const t of Object.keys(g.b.stock)) if (g.b.stock[t]?.[item]) sum += available(g, { at: 'tile', id: Number(t) }, item);
    for (const o of g.b.objects) if (o.holds[item]) sum += available(g, { at: 'object', id: o.id }, item);
    return sum;
  });
}

/** The kinds a plan still lacks beyond what is on its way to it and what it may have (./turns.ts). */
export function lacking(g: Board, j: Job, turns = turnsOf(g)): string[] {
  return kindsIn(g.cfg, j.cost).filter((item) => room(g, { at: 'job', id: j.id }, item) > dueOf(g, j, item, turns));
}

/** Does the trip still make sense? */
export function haulStands(g: Board, h: Haul): boolean {
  return h.picks.every((p) => available(g, p.from, h.item, h) >= p.amount) && room(g, h.to, h.item, h) >= h.amount;
}

// ------------------------------------------------------------------------------------------------
// Putting down
// ------------------------------------------------------------------------------------------------

/** Inner tiles in the order in which goods spread from a tile: by the way there, over floor that can be walked. */
export function spread(g: Board, around: TileIndex, without: readonly TileIndex[] = [], most = Infinity, fits: (t: TileIndex) => boolean = () => true): TileIndex[] {
  const { width } = g.d;
  const inner = (t: TileIndex): boolean => g.d.deck[t] === 1 && g.d.outer[t] !== 1 && g.d.edge[t] !== 1;
  const floor = (t: TileIndex): boolean => inner(t) && !without.includes(t) && otterFloor(g, t, 'auto');
  const cx = around % width;
  const cy = Math.floor(around / width);
  const far = (t: TileIndex): number => ((t % width) - cx) ** 2 + (Math.floor(t / width) - cy) ** 2;
  let from = around;
  if (!floor(from)) {
    // From inside a wall or a machine: the floor nearest to it.
    from = -1;
    eachDeckTile(g.d, (t) => {
      if (floor(t) && (from < 0 || far(t) < far(from))) from = t;
    });
    if (from < 0) return [];
  }
  const seen = [from];
  const out: TileIndex[] = [];
  for (const t of seen) {
    if (fits(t)) out.push(t);
    if (out.length >= most) break;
    for (const [dx, dy] of FOUR) {
      const next = t + dy * width + dx;
      if (!seen.includes(next) && floor(next)) seen.push(next);
    }
  }
  return out;
}

/** Every inner tile, the nearest to a tile first. */
function innerTiles(g: Board, around: TileIndex): TileIndex[] {
  const { width } = g.d;
  const out: TileIndex[] = [];
  eachDeckTile(g.d, (t) => {
    if (g.d.outer[t] !== 1 && g.d.edge[t] !== 1) out.push(t);
  });
  const far = (t: TileIndex): number => ((t % width) - (around % width)) ** 2 + (Math.floor(t / width) - Math.floor(around / width)) ** 2;
  return out.sort((p, q) => far(p) - far(q) || p - q);
}

/**
 * Puts goods down around a tile. Goods never vanish: what one tile cannot take goes to the next, first where one can
 * walk, then anywhere on the machine. Only when every tile is full does the first bare floor tile take more than fits;
 * a rack never does. Without any free floor the pile lies where a plan is, and is carried away before that is built
 * (./clearing.ts). Never on anything that is built: when there is nothing else at all, it falls beside the machine.
 */
export function putDown(g: Battle, around: TileIndex, goods: Goods, fresh: Record<string, number> = {}): void {
  const left: Goods = { ...goods };
  const items = (): string[] => kindsIn(g.cfg, left);
  if (items().length === 0) return;
  const reached = spread(g, around);
  const tiles = [...reached, ...innerTiles(g, around).filter((t) => !reached.includes(t))];
  const put = (tile: TileIndex, item: string, amount: number): void => {
    if (amount <= 0) return;
    lay(g, tile, item, amount, fresh[item] ?? 1);
    change(left, item, -amount);
  };
  for (const tile of tiles) {
    for (const item of items()) put(tile, item, Math.min(left[item] ?? 0, room(g, { at: 'tile', id: tile }, item)));
    if (items().length === 0) return;
  }
  const bare = tiles.filter((t) => !objectAt(g, t) && !g.map.base[String(t)] && !g.b.crops[String(t)]);
  const heap = bare.find((t) => tileVolume(g, t) > 0) ?? bare[0];
  if (heap === undefined) return fallsOff(g, around, { goods: left, fresh });
  for (const item of items()) put(heap, item, left[item] ?? 0);
}

/** Is there room for this much somewhere on the machine, so that no tile takes more than it holds? */
export function fits(g: Board, item: string, amount: number): boolean {
  const { x, y, w, h } = g.d.box;
  let left = amount;
  for (let ty = y; ty < y + h; ty++) {
    for (let t = ty * g.d.width + x; t < ty * g.d.width + x + w; t++) {
      left -= room(g, { at: 'tile', id: t }, item);
      if (left <= 0) return true;
    }
  }
  return false;
}

/** Gives up a meal. A piece that is in the paws already is put down; one at a table stays there. */
export function leaveMeal(g: Battle, o: Otter): void {
  if (o.meal && o.meal.from < 0) putDown(g, at(g, o), { [o.meal.item]: 1 }, { [o.meal.item]: o.meal.fresh });
  o.meal = null;
}

export function addAll(to: Goods, goods: Goods): void {
  for (const item of Object.keys(goods)) change(to, item, goods[item] ?? 0);
}

/** Takes goods off a tile. */
export function takeFrom(g: Battle, tile: TileIndex, item: string, amount: number): void {
  const key = String(tile);
  const stock = g.b.stock[key];
  if (!stock) return;
  change(stock, item, -amount);
  const fresh = g.b.fresh[key];
  if (fresh && !stock[item]) delete fresh[item];
  if (fresh && Object.keys(fresh).length === 0) delete g.b.fresh[key];
  if (Object.keys(stock).length === 0) delete g.b.stock[key];
}

/** Everything of an item on the machine, wherever it is, but for what is in the stores of the turrets (./rounds.ts): that is spoken for. */
export function total(b: BattleState, item: string): number {
  let sum = 0;
  for (const key of Object.keys(b.stock)) sum += amountOf(b.stock[key], item);
  for (const o of b.objects) sum += amountOf(o.holds, item);
  for (const j of b.jobs) sum += amountOf(j.got, item);
  for (const o of b.otters) {
    if (o.carry?.item === item) sum += o.carry.amount;
    if (o.meal && o.meal.from < 0 && o.meal.item === item) sum++;
  }
  return sum;
}

/** Why goods find no rack: `none` takes them, or all that do are `full`, mostly of `filler`. null = there is room. */
export function rackLack(g: Board, item: string): { why: 'none' | 'full'; filler: string } | null {
  const racks = g.b.objects.filter((o) => rackAt(g, o.tile) && o.accepts.includes(item));
  if (racks.length === 0) return { why: 'none', filler: '' };
  if (racks.some((o) => room(g, { at: 'tile', id: o.tile }, item) >= 1)) return null;
  const volume = (x: string): number => racks.reduce((sum, o) => sum + amountOf(g.b.stock[String(o.tile)], x), 0) * (g.cfg.items[x]?.volume ?? 0);
  return { why: 'full', filler: Object.keys(g.cfg.items).reduce((best, x) => (volume(x) > volume(best) ? x : best)) };
}

/**
 * Racks touching each other, through chains, starting from one of them: they are opened as one block. `alike` = only
 * those of the same kind, which are set together.
 */
export function rackGroup(g: Board, tile: TileIndex, alike = false): DeckObject[] {
  const out: DeckObject[] = [];
  const start = rackAt(g, tile);
  if (start) out.push(start);
  for (const o of out) {
    for (const by of [1, -1, g.d.width, -g.d.width]) {
      const next = rackAt(g, o.tile + by);
      if (next && (!alike || next.def === o.def) && !out.includes(next)) out.push(next);
    }
  }
  return out;
}
