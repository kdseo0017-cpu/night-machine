/**
 * Ammunition: the stores of the turrets, what a shot takes out of them, and which of them wait for an otter
 * [director 2026-12-26]. Power is the condition to fire, ammunition is how long one can fire. Who brings it: ./loading.ts.
 */
import type { BattleConfig, WeaponDef } from '../../config';
import type { MapState, TileIndex } from '../map/types';
import type { Battle, Board } from './battle';
import { change } from './goods';
import { mountAt } from './mounts';
import type { BattleState, Goods, Magazine } from './types';

type Known = Pick<Board, 'cfg' | 'b'>;

/** What a turret of this kind fires, or null when it needs no ammunition. */
export function ammoOf(cfg: BattleConfig, def: string): WeaponDef['ammo'] {
  return cfg.weapons[def]?.ammo ?? null;
}

/** Whole pieces in a store. */
export function piecesIn(magazine: Magazine | undefined, item: string): number {
  return magazine?.holds[item] ?? 0;
}

export interface AmmoReading {
  /** The turret, by its top-left tile, and what it fires. */
  tile: TileIndex;
  item: string;
  /** Whole pieces in its store, and how many it holds. */
  pieces: number;
  holds: number;
  /** Shots (for a flame: bursts) that are left, and those of a full store. */
  shots: number;
  most: number;
  /** `shots` of `most`, 0-1. */
  share: number;
  /** Too little is left: it waits for an otter. */
  calls: boolean;
  /** Pieces on their way to it. */
  coming: number;
}

/** Is there a fight, or are the otters called to one? Before that there is time to fill every store. */
export function isFight(b: BattleState): boolean {
  return b.leverDown || b.raid?.begun === true;
}

/** The store of the turret that takes this tile; null when there is none, for a wreck, and for one that needs no ammunition. */
export function readAmmo(g: Board, tile: TileIndex): AmmoReading | null {
  const mount = mountAt(g, tile);
  const ammo = mount && !mount.wrecked ? ammoOf(g.cfg, mount.def) : null;
  if (!mount || !ammo) return null;
  const magazine = g.b.magazines[String(mount.tile)];
  const pieces = piecesIn(magazine, ammo.item);
  const shots = pieces * ammo.shots + (magazine?.begun ?? 0);
  const most = ammo.holds * ammo.shots;
  const coming = g.b.otters.reduce((sum, { haul }) => sum + (haul?.to.at === 'mount' && haul.to.id === mount.tile ? haul.amount : 0), 0);
  const { callBelow, raidCallBelow } = g.cfg.ammo;
  return { tile: mount.tile, item: ammo.item, pieces, holds: ammo.holds, shots, most, share: Math.min(1, shots / most), calls: pieces < ammo.holds * (isFight(g.b) ? raidCallBelow : callBelow), coming };
}

/** Pieces of an item in the stores of all turrets: they are spoken for and count for no stock. */
export function inMagazines(b: BattleState, item: string): number {
  return Object.values(b.magazines).reduce((sum, m) => sum + piecesIn(m, item), 0);
}

/** Can the turret on this tile fire once more, as far as its store goes? */
export function hasShot({ cfg, b }: Known, tile: TileIndex, def: string): boolean {
  const ammo = ammoOf(cfg, def);
  if (!ammo) return true;
  const magazine = b.magazines[String(tile)];
  return magazine !== undefined && (magazine.begun > 0 || piecesIn(magazine, ammo.item) > 0);
}

/** One shot of the turret on this tile: a new piece is begun when none is in use, and is off the books with that. */
export function spendShot(g: Battle, tile: TileIndex, def: string): void {
  const ammo = ammoOf(g.cfg, def);
  const magazine = g.b.magazines[String(tile)];
  if (!ammo || !magazine) return;
  if (magazine.begun === 0) {
    change(magazine.holds, ammo.item, -1);
    change(g.b.used, ammo.item, 1);
    magazine.begun = ammo.shots;
  }
  magazine.begun--;
  if (!hasShot(g, tile, def)) g.ctx.emit({ type: 'turret.empty', tile });
}

/** A turret that has just been built or raised again gets its store: empty, unless the config says otherwise. */
export function newMagazine(g: Battle, tile: TileIndex, def: string, full = g.cfg.ammo.newIsFull): void {
  const ammo = ammoOf(g.cfg, def);
  if (!ammo) return;
  const holds: Goods = full ? { [ammo.item]: ammo.holds } : {};
  change(g.b.made, ammo.item, holds[ammo.item] ?? 0);
  g.b.magazines[String(tile)] = { holds, begun: 0 };
}

/** The turret on this tile falls, and its rounds with it. */
export function loseMagazine(g: Battle, tile: TileIndex): void {
  const lost = g.b.magazines[String(tile)];
  if (!lost) return;
  for (const item of Object.keys(lost.holds)) change(g.b.used, item, lost.holds[item] ?? 0);
  delete g.b.magazines[String(tile)];
}

/** The stores of these turrets, as they are when all are full. */
export function fullStores(cfg: BattleConfig, mount: MapState['mount']): BattleState['magazines'] {
  const out: BattleState['magazines'] = {};
  for (const key of Object.keys(mount).sort((x, y) => Number(x) - Number(y))) {
    const m = mount[key];
    const ammo = m && !m.wrecked ? ammoOf(cfg, m.def) : null;
    if (ammo) out[key] = { holds: { [ammo.item]: ammo.holds }, begun: 0 };
  }
  return out;
}

/**
 * Gives every turret that stands on this map a full store and takes away the stores of those that do not, for whoever puts
 * turrets up without an otter: the layouts of the tools, and tests.
 */
export function fillStores(cfg: BattleConfig, mount: MapState['mount'], b: BattleState): void {
  const book = (sign: number): void => Object.values(b.magazines).forEach((m) => Object.keys(m.holds).forEach((item) => change(b.made, item, sign * (m.holds[item] ?? 0))));
  book(-1);
  b.magazines = fullStores(cfg, mount);
  book(1);
}
