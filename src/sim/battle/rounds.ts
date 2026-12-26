/**
 * Ammunition: the stores of the turrets, what a shot takes out of them, and which of them wait for an otter
 * [director 2026-12-26]. Power is the condition to fire, ammunition is how long one can fire. Who brings it: ./loading.ts.
 */
import type { BattleConfig, WeaponDef } from '../../config';
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { mountAt } from './mounts';
import type { BattleState, Magazine } from './types';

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
  return { tile: mount.tile, item: ammo.item, pieces, holds: ammo.holds, shots, most, share: Math.min(1, shots / most), calls: pieces < ammo.holds * (g.b.raid ? raidCallBelow : callBelow), coming };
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
