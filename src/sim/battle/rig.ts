/**
 * The rig that pumps shale: a derrick on the outside of the hull [director 2026-12-23]. It takes no tile and needs no
 * otter; what it brings up goes into the fuel tanks by itself. How it runs is in ./devices.ts, like every device. Each
 * module has room for one [director]: which one it belongs to follows from the tile of the hull it hangs on.
 */
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { FOUR, boxOf, enclosedBy, modulesOf, objectDef, onDeck, type Modules } from './derive';
import { richAt } from './terrain';
import type { DeckObject, Job } from './types';

type Side = readonly [number, number];

function outwardIn(b: Modules, width: number, tile: TileIndex): Side | null {
  const out = FOUR.filter(([dx, dy]) => !onDeck(b, width, tile + dy * width + dx));
  return out.length === 1 ? (out[0] as Side) : null;
}

/** The way out from a tile of the hull that is no corner, or null. */
export function outward(g: Board, tile: TileIndex): Side | null {
  return outwardIn(g.b, g.d.width, tile);
}

/** The tile of the ground before a tile of the hull; without an outer side the tile itself. */
export function beforeHull(g: Board, tile: TileIndex): TileIndex {
  const [dx, dy] = outward(g, tile) ?? [0, 0];
  return tile + dy * g.d.width + dx;
}

/** The tile outside before which something hangs on the hull: there it is seen, and clicked. */
export function hangsAt(g: Board, o: DeckObject): TileIndex {
  return beforeHull(g, o.tile);
}

/** What hangs before the hull on this tile, if anything. */
export function hungBefore(g: Board, tile: TileIndex): DeckObject | undefined {
  return g.b.objects.find((o) => objectDef(g.cfg, o).onHull && hangsAt(g, o) === tile);
}

/** Everything that hangs on the hull, and on which side of it. */
export function hungOn(g: Board): { o: DeckObject; side: Side }[] {
  return g.b.objects.filter((o) => objectDef(g.cfg, o).onHull).map((o) => ({ o, side: outward(g, o.tile) ?? [1, 0] }));
}

/** Is this the work on something that hangs on the hull? */
export function isHung(g: Board, j: Job): boolean {
  return j.layer === 'object' && g.cfg.objects[j.def]?.onHull === true;
}

/** The tiles of the hull where something hangs, or is planned to; `except` = without this plan. */
function hullTaken(g: Board, except?: Job): TileIndex[] {
  return [...hungOn(g).map(({ o }) => o.tile), ...g.b.jobs.filter((j) => j !== except && j.kind === 'build' && isHung(g, j)).map((j) => j.tile)];
}

/** Does something hang on this tile of the hull, or is it planned to? */
export function hangsOn(g: Board, tile: TileIndex): boolean {
  return hullTaken(g).includes(tile);
}

/** The place of the module a tile belongs to in `modulesOf`, or -1. */
function moduleAt(b: Modules, width: number, tile: TileIndex): number {
  const x = tile % width;
  const y = Math.floor(tile / width);
  return modulesOf(b).findIndex((m) => x >= m.x && y >= m.y && x < m.x + b.deck.size && y < m.y + b.deck.size);
}

/** Is there a door on this tile, standing, fallen or planned? */
function doorAt(g: Board, tile: TileIndex): boolean {
  const { buildings } = g.config;
  return buildings[g.map.base[String(tile)]?.def ?? '']?.blocksMove === false || g.b.jobs.some((j) => j.kind === 'build' && j.layer === 'base' && j.tile === tile && buildings[j.def]?.blocksMove === false);
}

/** Why nothing can hang on this tile of the hull, or null. `except` = the plan that asks for itself. */
export function hangProblem(g: Board, tile: TileIndex, except?: Job): string | null {
  const { b, d } = g;
  if (d.deck[tile] !== 1 || !outward(g, tile) || d.enclosed[beforeHull(g, tile)] === 1) return 'noOuterSide';
  const taken = hullTaken(g, except);
  if (taken.some((t) => moduleAt(b, d.width, t) === moduleAt(b, d.width, tile))) return 'onePerModule';
  // In the inner corner of an L two tiles of the hull have the same ground before them.
  return doorAt(g, tile) || taken.some((t) => beforeHull(g, t) === beforeHull(g, tile)) ? 'occupied' : null;
}

/**
 * Where everything goes that would hang between two modules, or into ground that is closed in, with a module joined at
 * `tile`: straight on to the outer wall beyond. If nothing can hang there, to the nearest place of the new module that is
 * free; if that has one already, to the nearest place of any module. `door` = the tile of the new module that gets a door,
 * or -1.
 */
export function hangAgain(g: Board, tile: TileIndex, door: TileIndex): { o: DeckObject; tile: TileIndex }[] {
  const { width } = g.d;
  const then: Modules = { deck: g.b.deck, joined: [...g.b.joined, { x: tile % width, y: Math.floor(tile / width), closed: false }] };
  const closed = new Set(enclosedBy(then, width));
  const before = (t: TileIndex): TileIndex | null => {
    const side = outwardIn(then, width, t);
    const ground = side && t + side[1] * width + side[0];
    return ground === null || closed.has(ground) ? null : ground;
  };
  const hung = hungOn(g);
  const moving = hung.filter(({ o }) => before(o.tile) === null);
  if (moving.length === 0) return [];
  const taken = hung.filter((x) => !moving.includes(x)).map(({ o }) => o.tile);
  const fits = (t: TileIndex): boolean => {
    const ground = onDeck(then, width, t) ? before(t) : null;
    return ground !== null && t !== door && !doorAt(g, t) && !taken.some((x) => moduleAt(then, width, x) === moduleAt(then, width, t) || before(x) === ground);
  };
  const box = boxOf(then);
  const deck = Array.from({ length: box.w * box.h }, (_, i) => (box.y + Math.floor(i / box.w)) * width + box.x + (i % box.w)).filter((t) => onDeck(then, width, t));
  const nearest = (to: TileIndex, [dx, dy]: Side, among: readonly TileIndex[]): TileIndex | undefined => {
    const far = (t: TileIndex): number => ((t % width) - (to % width)) ** 2 + (Math.floor(t / width) - Math.floor(to / width)) ** 2;
    // Of two that are as near, the one on the side it had.
    const turns = (t: TileIndex): number => (before(t) === t + dy * width + dx ? 0 : 1);
    return among.filter(fits).sort((p, q) => far(p) - far(q) || turns(p) - turns(q) || p - q)[0];
  };
  const last = modulesOf(then).length - 1;
  return moving.map(({ o, side }) => {
    const [dx, dy] = side;
    let straight = o.tile;
    for (let t = straight + dy * width + dx; onDeck(then, width, t) || closed.has(t); t += dy * width + dx) straight = t;
    const to = fits(straight) ? straight : (nearest(straight, side, deck.filter((t) => moduleAt(then, width, t) === last)) ?? nearest(o.tile, side, deck) ?? o.tile);
    taken.push(to);
    return { o, tile: to };
  });
}

/**
 * Does this one hang over a field that still gives something, or would it after moving so many tiles east and south, past
 * the edge of the map too? Only the tile right before it counts [director 2026-12-25], and each rig counts by itself.
 */
export function overField(g: Board, o: DeckObject, dx = 0, dy = 0): boolean {
  const { x, y } = groundBefore(g, o);
  return richAt(g.cfg, g.d.seed, g.b, x + dx, y + dy, g.d.fields);
}

/** The tile of the ground a rig pumps from. */
export function groundBefore(g: Board, o: DeckObject): { x: number; y: number } {
  const tile = hangsAt(g, o);
  return { x: (tile % g.d.width) + g.b.travel.x, y: Math.floor(tile / g.d.width) + g.b.travel.y };
}

/** Does any rig? */
export function onField(g: Board, dx = 0, dy = 0): boolean {
  return hungOn(g).some(({ o }) => overField(g, o, dx, dy));
}
