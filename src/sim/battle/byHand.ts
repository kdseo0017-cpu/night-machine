/**
 * Turrets aimed by hand [director 2026-12-25]: the player sends a turret to one monster. It holds until that monster is dead
 * or out of the turret's range; whenever the turret does not see it, it aims by itself and comes back later. Which kinds of
 * turrets take such an order is a property of the weapon (`byHand`).
 *
 * A flame turret heats further than it looks for targets, so it can be pointed at a place on the ground as well [director
 * 2026-12-26]: it burns that way whenever a monster stands in the cone, and aims by itself while none does. Sent to a monster
 * that is out of its range, it is pointed at the place where that one stands.
 *
 * Orders hold on the move as well, and while the turrets are silent [Claude, for testing]. The place of a flame turret is one
 * beside the hull, so it is a direction and does not fall behind.
 *
 * Otters in combat gear take the same order [director 2026-12-26], and hold it in the same way from the place where they
 * stand. They never leave it for this; one that is sent elsewhere takes its target along, if it can hit it from there.
 */
import type { WeaponDef } from '../../config';
import type { CommandResult } from '../../core/types';
import { inBounds } from '../map/tiles';
import type { TileIndex } from '../map/types';
import { at, type Battle, type Board } from './battle';
import { isCalled } from './care';
import { eyes, seen } from './derive';
import { allEyes } from './eyes';
import { heatsGround } from './guns';
import { gunPlace, mountAt } from './mounts';
import type { BattleState, Monster, Otter } from './types';

/** In a command: no monster, the turrets aim by themselves again. */
export const NOBODY = -1;

const no = (reason: string): CommandResult => ({ ok: false, reason });

/** Is this place in a weapon's range from where it stands? */
export function inRange(weapon: WeaponDef, from: { x: number; y: number }, { x, y }: { x: number; y: number }): boolean {
  const [dx, dy] = [x - from.x, y - from.y];
  const d2 = dx * dx + dy * dy;
  return d2 <= weapon.range * weapon.range && d2 >= weapon.minRange * weapon.minRange;
}

/** How far from its shooter a weapon does something, in tiles: a flame heats further than it looks for targets. */
export const reachOf = (weapon: WeaponDef): number => (weapon.fire === 'flame' ? weapon.heatRange : weapon.range);

/** The weapon of the working turret on a tile, if that kind can be aimed by hand. */
export function handWeapon(g: Board, tile: TileIndex): WeaponDef | null {
  const mount = g.map.mount[String(tile)];
  const weapon = mount && !mount.wrecked ? g.cfg.weapons[mount.def] : undefined;
  return weapon?.byHand ? weapon : null;
}

/** Every turret of the base of the same kind as the one on `tile`, itself included, by tile. */
export function sameKind(g: Board, tile: TileIndex): TileIndex[] {
  const def = g.map.mount[String(tile)]?.def;
  return Object.keys(g.map.mount).filter((key) => g.map.mount[key]?.def === def && handWeapon(g, Number(key))).map(Number);
}

/** The monster a turret was sent to, or null. */
export function sentTo(g: Board, tile: TileIndex): Monster | null {
  const id = g.b.byHand?.[String(tile)];
  return id === undefined ? null : (g.d.byId.get(id) ?? null);
}

/**
 * The monster a turret was sent to, as long as it is seen: it goes before whatever the turret would choose. What fires over
 * walls needs only somebody's eyes on it.
 */
export function aimedAt(g: Board, tile: TileIndex): Monster | null {
  const m = sentTo(g, tile);
  if (!m) return null;
  const from = handWeapon(g, tile)?.fire === 'arc' ? allEyes(g) : [gunPlace(g, tile).eye];
  return from.some((t) => seen(g.d, t, at(g, m))) ? m : null;
}

/** The place on the ground that a turret was pointed at, or null. */
export function placeOf(g: Board, tile: TileIndex): { x: number; y: number } | null {
  const place = g.b.byPlace?.[String(tile)];
  return place === undefined ? null : { x: place % g.d.width, y: Math.floor(place / g.d.width) };
}

/** Why the turret on a tile takes no orders at all, or null. */
function deaf(g: Board, tile: TileIndex): string | null {
  if (!g.b.raid) return 'noRaid';
  const mount = g.map.mount[String(tile)];
  if (!mount) return 'noMount';
  if (mount.wrecked) return 'wrecked';
  return handWeapon(g, tile) ? null : 'notByHand';
}

/** Why the turret on a tile cannot be sent to a monster, or null. */
export function aimProblem(g: Board, tile: TileIndex, monster: number): string | null {
  const problem = deaf(g, tile);
  if (problem || monster === NOBODY) return problem;
  const m = g.d.byId.get(monster);
  if (!m) return 'noMonster';
  if (orderFor(g, tile, m)) return null;
  return handWeapon(g, tile)?.fire === 'flame' && g.d.deck[at(g, m)] !== 1 ? 'noFire' : 'outOfRange';
}

/** What becomes of an order at this monster: the turret is sent to it, or pointed at the place where it stands; null = neither. One that has broken in stands on no such place, nor does one behind the machine. */
export function orderFor(g: Board, tile: TileIndex, m: Monster): { monster: number } | { place: TileIndex } | null {
  const weapon = handWeapon(g, tile);
  if (weapon && inRange(weapon, gunPlace(g, tile), m)) return { monster: m.id };
  return weapon?.fire === 'flame' && g.d.deck[at(g, m)] !== 1 && heatsGround(g, weapon, tile, m) ? { place: at(g, m) } : null;
}

/** Why the turret on a tile cannot be pointed at a place, or null. How far away it is does not matter: it gives the direction, and that way there has to be ground it can heat. */
export function placeProblem(g: Board, tile: TileIndex, place: TileIndex): string | null {
  const problem = deaf(g, tile);
  if (problem) return problem;
  const weapon = handWeapon(g, tile);
  if (weapon?.fire !== 'flame') return 'monstersOnly';
  if (!inBounds(g.map, place) || g.d.deck[place] === 1) return 'notGround';
  return heatsGround(g, weapon, tile, { x: place % g.d.width, y: Math.floor(place / g.d.width) }) ? null : 'noFire';
}

/** Does a turret have this very order? `NOBODY` = it aims by itself. */
export function hasOrder(g: Board, tile: TileIndex, order: { monster: number } | { place: TileIndex }): boolean {
  const { byHand, byPlace } = g.b;
  const key = String(tile);
  return 'place' in order ? byPlace?.[key] === order.place : (byHand?.[key] ?? NOBODY) === order.monster && byPlace?.[key] === undefined;
}

/** The turrets that these tiles name, each once and by its top-left tile. */
const named = (g: Board, tiles: readonly TileIndex[]): TileIndex[] => [...new Set(tiles.map((t) => mountAt(g, t)?.tile ?? t))];

/** Points every one of these flame turrets that can at a place on the ground. Refused only when none of them can. */
export function orderPlace(g: Battle, at: readonly TileIndex[], place: TileIndex): CommandResult {
  const tiles = named(g, at);
  const problems = tiles.map((t) => placeProblem(g, t, place));
  return give(g, tiles.filter((_, i) => problems[i] === null), () => ({ place }), problems[0]);
}

/** Sends every one of these turrets that can to a monster, or takes their orders back. Refused only when none of them can. */
export function orderAim(g: Battle, at: readonly TileIndex[], monster: number): CommandResult {
  const tiles = named(g, at);
  const problems = tiles.map((t) => aimProblem(g, t, monster));
  const m = g.d.byId.get(monster);
  return give(g, tiles.filter((_, i) => problems[i] === null), (t) => (m && orderFor(g, t, m)) || { monster: NOBODY }, problems[0]);
}

function give(g: Battle, able: readonly TileIndex[], order: (tile: TileIndex) => { monster: number } | { place: TileIndex }, problem: string | null | undefined): CommandResult {
  if (able.length === 0) return no(problem ?? 'noMount');
  if (able.every((t) => hasOrder(g, t, order(t)))) return no('unchanged');
  const { b } = g;
  // An order takes the place of the one before, of whichever kind.
  for (const t of able) forgetTurret(g, t);
  for (const t of able) {
    const o = order(t);
    if ('place' in o) (b.byPlace ??= {})[String(t)] = o.place;
    else if (o.monster !== NOBODY) (b.byHand ??= {})[String(t)] = o.monster;
  }
  return { ok: true };
}

/** Takes back the orders at monsters that are over. */
function drop({ b }: Battle, gone: (monster: number, tile: TileIndex) => boolean): void {
  const { byHand } = b;
  if (!byHand) return;
  for (const key of Object.keys(byHand)) if (gone(byHand[key] as number, Number(key))) delete byHand[key];
  if (Object.keys(byHand).length === 0) delete b.byHand;
}

/** A monster is gone, and with it every order for it. */
export function forgetMonster(g: Battle, id: number): void {
  drop(g, (monster) => monster === id);
  for (const o of g.b.otters) if (o.sentAt === id) o.sentAt = NOBODY;
}

/** A turret is gone or gets another order: the one it has is over, of whichever kind. */
export function forgetTurret(g: Battle, tile: TileIndex): void {
  drop(g, (_, t) => t === tile);
  const { byPlace } = g.b;
  if (!byPlace) return;
  delete byPlace[String(tile)];
  if (Object.keys(byPlace).length === 0) delete g.b.byPlace;
}

/** The raid is over: no turret has an order any more. */
export function forgetOrders(b: BattleState): void {
  delete b.byHand;
  delete b.byPlace;
}

/** Orders for whoever has left the range are over: the turret does not come back to it. */
export function forgetFar(g: Battle): void {
  drop(g, (id, tile) => {
    const m = g.d.byId.get(id);
    const weapon = handWeapon(g, tile);
    return !m || !weapon || !inRange(weapon, gunPlace(g, tile), m);
  });
}

// ------------------------------------------------------------------------------------------------
// Otters
// ------------------------------------------------------------------------------------------------

/** Where an otter in combat gear fights from: the place it is on its way to, else the one where it is. */
function standOf(g: Board, o: Otter): TileIndex {
  return o.order >= 0 ? o.order : o.refill >= 0 ? o.refill : o.post >= 0 ? o.post : at(g, o);
}

/** Why an otter's gun does not reach a monster from a tile, or null. */
function shotProblem(g: Board, from: TileIndex, m: Monster): 'outOfRange' | 'noSight' | null {
  const weapon = g.cfg.weapons[g.cfg.otter.weapon];
  if (!weapon || !inRange(weapon, { x: from % g.d.width, y: Math.floor(from / g.d.width) }, m)) return 'outOfRange';
  return eyes(g.d, g.b, g.cfg, from).some((t) => seen(g.d, t, at(g, m))) ? null : 'noSight';
}

/** Why an otter cannot be told to shoot at a monster, or null. One that is on its way is asked about the place it goes to. */
export function shootProblem(g: Board, id: number, monster: number): string | null {
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return 'noOtter';
  if (o.down) return 'otterDown';
  if (o.outfit !== 'gear') return 'notGeared';
  if (!isCalled(g, o)) return 'leverUp';
  if (monster === NOBODY) return null;
  const m = g.d.byId.get(monster);
  return m ? shotProblem(g, standOf(g, o), m) : 'noMonster';
}

/** Has every one of these otters that can shoot at a monster, or lets them aim by themselves. Refused only when none of them can. */
export function orderShots(g: Battle, ids: readonly number[], monster: number): CommandResult {
  const problems = ids.map((id) => shootProblem(g, id, monster));
  const able = g.b.otters.filter((o) => ids.some((id, i) => id === o.id && problems[i] === null));
  if (able.length === 0) return no(problems[0] ?? 'noOtter');
  if (able.every((o) => o.sentAt === monster)) return no('unchanged');
  for (const o of able) o.sentAt = monster;
  return { ok: true };
}

/**
 * After an otter's tick: its target is forgotten once it is out of range of the place where it stands. One that has just come
 * to a place (`arrived`) keeps it only if it can hit it from there.
 */
export function keepTarget(g: Battle, o: Otter, arrived: boolean): void {
  if (o.sentAt === NOBODY || o.cost > 0 || standOf(g, o) !== at(g, o)) return;
  const m = g.d.byId.get(o.sentAt);
  const problem = m ? shotProblem(g, at(g, o), m) : 'noMonster';
  if (problem && (arrived || problem !== 'noSight')) o.sentAt = NOBODY;
}
