/**
 * Turrets aimed by hand [director 2026-12-25]: the player sends a turret to one monster. It holds until that monster is dead
 * or out of the turret's range; whenever the turret does not see it, it aims by itself and comes back later. Which kinds of
 * turrets take such an order is a property of the weapon (`byHand`).
 *
 * Otters in combat gear take the same order [director 2026-12-26], and hold it in the same way from the place where they
 * stand. They never leave it for this; one that is sent elsewhere takes its target along, if it can hit it from there.
 */
import type { WeaponDef } from '../../config';
import type { CommandResult } from '../../core/types';
import type { TileIndex } from '../map/types';
import { at, type Battle, type Board } from './battle';
import { isCalled } from './care';
import { eyes, seen } from './derive';
import { allEyes } from './eyes';
import type { Monster, Otter } from './types';

/** In a command: no monster, the turrets aim by themselves again. */
export const NOBODY = -1;

const no = (reason: string): CommandResult => ({ ok: false, reason });

/** Is this place in a weapon's range from a tile? */
export function inRange(g: Board, weapon: WeaponDef, tile: TileIndex, { x, y }: { x: number; y: number }): boolean {
  const [dx, dy] = [x - (tile % g.d.width), y - Math.floor(tile / g.d.width)];
  const d2 = dx * dx + dy * dy;
  return d2 <= weapon.range * weapon.range && d2 >= weapon.minRange * weapon.minRange;
}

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
  const from = handWeapon(g, tile)?.fire === 'arc' ? allEyes(g) : [tile];
  return from.some((t) => seen(g.d, t, at(g, m))) ? m : null;
}

/** Why the turret on a tile cannot be sent to a monster, or null. */
export function aimProblem(g: Board, tile: TileIndex, monster: number): string | null {
  if (!g.b.leverDown || !g.b.raid) return 'leverUp';
  const mount = g.map.mount[String(tile)];
  if (!mount) return 'noMount';
  if (mount.wrecked) return 'wrecked';
  const weapon = handWeapon(g, tile);
  if (!weapon) return 'notByHand';
  if (monster === NOBODY) return null;
  const m = g.d.byId.get(monster);
  if (!m) return 'noMonster';
  return inRange(g, weapon, tile, m) ? null : 'outOfRange';
}

/** Sends every one of these turrets that can to a monster, or takes their orders back. Refused only when none of them can. */
export function orderAim(g: Battle, tiles: readonly TileIndex[], monster: number): CommandResult {
  const problems = tiles.map((t) => aimProblem(g, t, monster));
  const able = tiles.filter((_, i) => problems[i] === null);
  if (able.length === 0) return no(problems[0] ?? 'noMount');
  const { b } = g;
  const now = (t: TileIndex): number => b.byHand?.[String(t)] ?? NOBODY;
  if (able.every((t) => now(t) === monster)) return no('unchanged');
  if (monster === NOBODY) drop(g, (_, tile) => able.includes(tile));
  else for (const t of able) (b.byHand ??= {})[String(t)] = monster;
  return { ok: true };
}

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

/** A turret is gone, and its order with it. */
export const forgetTurret = (g: Battle, tile: TileIndex): void => drop(g, (_, t) => t === tile);

/** Orders for whoever has left the range are over: the turret does not come back to it. */
export function forgetFar(g: Battle): void {
  drop(g, (id, tile) => {
    const m = g.d.byId.get(id);
    const weapon = handWeapon(g, tile);
    return !m || !weapon || !inRange(g, weapon, tile, m);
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
  if (!weapon || !inRange(g, weapon, from, m)) return 'outOfRange';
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
