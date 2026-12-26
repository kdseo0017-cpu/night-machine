/**
 * What is aimed by hand, all in one shape: who aims, what the mouse means, what is drawn on the ground, and which order goes out.
 *
 * - The shockwave launcher of an otter (docs/design/raids-screen.md, 3.4): a tool in hand. The clock stands while the player
 *   aims; main.ts gives speed and pause back afterwards. A left click fires.
 * - Turrets whose config allows it (src/sim/battle/byHand.ts) [director 2026-12-25]: picked by a left click, sent by a right one.
 *   The clock goes on. Flame turrets can be pointed at a place on the ground outside as well [director 2026-12-26].
 * - Otters in combat gear [director 2026-12-26]: a right click on a monster has the chosen one shoot at it from where it stands,
 *   marked and taken back as with a turret; on a place it sends it there, as ever.
 */
import type { Board } from '../sim/battle/battle';
import { aimedAt, aimProblem, handWeapon, hasOrder, NOBODY, orderFor, placeOf, placeProblem, sentTo, shootProblem } from '../sim/battle/byHand';
import { blastTiles, coneTiles } from '../sim/battle/guns';
import { shockCatch, shockTiles, stepWalls } from '../sim/battle/shock';
import type { GameCommand } from '../sim/types';

export interface Aim {
  /** Who aims: an otter, and which way it holds its launcher, turrets by tile, or otters with their guns by id. */
  by: { otter: number; angle: number } | { turrets: readonly number[] } | { guns: readonly number[] };
  /** What it can be pointed at besides monsters: the outer walls that an otter can fire over, and the one the mouse means, or -1. */
  walls: readonly number[];
  wall: number;
  /** The ground it would sweep or burn, and the ids of the monsters that would be caught. */
  tiles: readonly number[];
  caught: readonly number[];
  /** Monsters with a ring: those the turrets or otters are sent to, and the one that the mouse means. */
  rings: readonly { monster: number; sent: boolean }[];
  /** The places on the ground that the turrets are pointed at, by tile. */
  places: readonly number[];
  /** What a click here orders; else why it orders nothing, or null when the mouse means nothing. */
  order: GameCommand | null;
  why: string | null;
}

/** The mouse means a wall when it is on it, or on the ground before it that its shock sweeps. */
export function launcherAim(board: Board, otter: number, hover: number): Aim | null {
  const o = board.b.otters.find((x) => x.id === otter);
  if (!o) return null;
  const { width } = board.d;
  const from = o.y * width + o.x;
  const walls = stepWalls(board, o);
  // Before a corner two of them overlap: there the nearer wall counts.
  const far = (wall: number): number => Math.hypot((wall % width) - (hover % width), Math.floor(wall / width) - Math.floor(hover / width));
  const wall = walls.length === 0 || hover < 0 ? -1 : (walls.filter((w) => w === hover || shockTiles(board, from, w).includes(hover)).sort((p, q) => far(p) - far(q) || p - q)[0] ?? -1);
  const to = wall >= 0 ? wall : (walls[0] ?? from);
  return {
    by: { otter, angle: Math.atan2(Math.floor(to / width) - o.y, (to % width) - o.x) },
    walls,
    wall,
    tiles: wall < 0 ? [] : shockTiles(board, from, wall),
    caught: wall < 0 ? [] : shockCatch(board, from, wall).map((m) => m.id),
    rings: [],
    places: [],
    order: wall < 0 ? null : { type: 'otter.shock', otter, wall },
    why: wall < 0 ? 'noWall' : null,
  };
}

/**
 * Turrets that are picked, with the mouse over a monster (its id) or over none (-1), and over a tile. On the monster they are
 * sent to already, or the place they are pointed at, the click takes the order back.
 */
export function turretAim(board: Board, turrets: readonly number[], monster: number, tile = -1): Aim | null {
  if (turrets.length === 0) return null;
  const { width } = board.d;
  const over = monster === NOBODY ? undefined : board.d.byId.get(monster);
  // What each of them would be told: who is too far from the monster burns at the place where it stands.
  const orders = new Map(turrets.flatMap((t) => {
    const order = over ? (aimProblem(board, t, monster) === null ? orderFor(board, t, over) : null) : tile >= 0 && placeProblem(board, t, tile) === null ? { place: tile } : null;
    return order ? [[t, order] as const] : [];
  }));
  const able = [...orders.keys()];
  const back = able.length > 0 && able.every((t) => hasOrder(board, t, orders.get(t) as { place: number }));
  const sent = new Set(turrets.flatMap((t) => sentTo(board, t)?.id ?? []));
  const swept = turrets.flatMap((t) => {
    const weapon = handWeapon(board, t);
    const order = orders.get(t);
    const target = order && over ? over : order && 'place' in order ? { x: order.place % width, y: Math.floor(order.place / width) } : (aimedAt(board, t) ?? placeOf(board, t));
    if (!weapon || !target) return [];
    return weapon.fire === 'flame' ? coneTiles(board, weapon, t, target) : weapon.fire === 'arc' ? blastTiles(board, weapon, target) : [];
  });
  const follows = able.some((t) => 'monster' in (orders.get(t) as object));
  return {
    by: { turrets },
    walls: [],
    wall: -1,
    tiles: [...new Set(swept)],
    caught: [],
    rings: [...[...sent].map((id) => ({ monster: id, sent: true })), ...(follows && !sent.has(monster) ? [{ monster, sent: false }] : [])],
    places: [...new Set(turrets.flatMap((t) => board.b.byPlace?.[String(t)] ?? []))],
    order: able.length === 0 ? null : back ? { type: 'turret.aim', tiles: able, monster: NOBODY } : follows ? { type: 'turret.aim', tiles: able, monster } : { type: 'turret.hold', tiles: able, place: over ? over.y * width + over.x : tile },
    // Beside a monster only ground that no flame reaches is refused; anything else there means nothing.
    why: able.length > 0 ? null : over ? aimProblem(board, turrets[0] as number, monster) : tile >= 0 && turrets.some((t) => placeProblem(board, t, tile) === 'noFire') ? 'noFire' : null,
  };
}

/** Otters in combat gear that are chosen, with the mouse on a monster (its id) or on none (-1): the same as with turrets. */
export function gunAim(board: Board, otters: readonly number[], monster: number): Aim | null {
  const chosen = board.b.otters.filter((o) => otters.includes(o.id) && o.outfit === 'gear');
  if (chosen.length === 0) return null;
  const over = monster !== NOBODY && board.d.byId.has(monster);
  const able = over ? chosen.filter((o) => shootProblem(board, o.id, monster) === null) : [];
  // Whom one shoots at already can always be let go, also while it is hidden.
  const has = over ? chosen.filter((o) => o.sentAt === monster) : [];
  const back = has.length > 0 && able.every((o) => o.sentAt === monster);
  const sent = new Set(chosen.map((o) => o.sentAt).filter((id) => id !== NOBODY));
  const takers = back ? has : able;
  return {
    by: { guns: chosen.map((o) => o.id) },
    walls: [],
    wall: -1,
    tiles: [],
    caught: [],
    rings: [...[...sent].map((id) => ({ monster: id, sent: true })), ...(able.length > 0 && !sent.has(monster) ? [{ monster, sent: false }] : [])],
    places: [],
    order: takers.length > 0 ? { type: 'otter.aim', otters: takers.map((o) => o.id), monster: back ? NOBODY : monster } : null,
    why: over && takers.length === 0 ? shootProblem(board, (chosen[0] as { id: number }).id, monster) : null,
  };
}

/** The order that leaves these turrets to themselves again, or null when none of them has one. */
export function letThemAim(board: Board, turrets: readonly number[]): GameCommand | null {
  const tiles = turrets.filter((t) => sentTo(board, t) || placeOf(board, t));
  return tiles.length > 0 ? { type: 'turret.aim', tiles, monster: NOBODY } : null;
}

/**
 * How far from the middle of a monster the mouse still means it, in tiles. They are small and they run, and a click beside one
 * would take the order back; but the tile next to one, where an otter may be sent, is not the monster.
 */
const NEAR = 0.95;

/** The same where the click could also send an otter to the tile: then the mouse has to be on the body. */
export const ON_BODY = 0.55;

/** The monster nearest to a place in the picture, or -1. */
export function monsterAt(monsters: ReadonlyMap<number, { x: number; y: number }>, x: number, y: number, within = NEAR): number {
  let best = NOBODY;
  let bestFar = within;
  for (const [id, m] of monsters) {
    const far = Math.hypot(m.x - x, m.y - y);
    if (far >= bestFar) continue;
    best = id;
    bestFar = far;
  }
  return best;
}
