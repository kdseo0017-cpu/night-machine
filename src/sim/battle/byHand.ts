/**
 * Turrets aimed by hand [director 2026-12-25]: the player sends a turret to one monster. It holds until that monster is dead
 * or out of the turret's range; whenever the turret does not see it, it aims by itself and comes back later. Which kinds of
 * turrets take such an order is a property of the weapon (`byHand`).
 */
import type { WeaponDef } from '../../config';
import type { CommandResult } from '../../core/types';
import type { TileIndex } from '../map/types';
import { at, type Battle, type Board } from './battle';
import { seen } from './derive';
import { allEyes } from './eyes';
import type { Monster } from './types';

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
export const forgetMonster = (g: Battle, id: number): void => drop(g, (monster) => monster === id);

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
