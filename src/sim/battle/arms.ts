/**
 * The otters' weapons: which one an otter has chosen, and which one it holds. Both are left out of the state while they
 * are the ordinary one (`BattleConfig.otter.weapon`), so a save from before there was a choice means the same as ever.
 * The rack has every kind for everybody; a weapon changes hands only there, with the gear or in the time of a swap.
 */
import type { BattleConfig, WeaponDef } from '../../config';
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { eyes, seen } from './derive';
import type { Otter } from './types';

/** What it takes from the rack the next time. */
export function chosenWeapon(cfg: BattleConfig, o: Otter): string {
  return o.weapon ?? cfg.otter.weapon;
}

/** What it holds while it wears combat gear. */
export function heldWeapon(cfg: BattleConfig, o: Otter): string {
  return o.holds ?? cfg.otter.weapon;
}

/** Does it wear its gear with another weapon than the chosen one? */
export function wantsOther(cfg: BattleConfig, o: Otter): boolean {
  return o.outfit === 'gear' && chosenWeapon(cfg, o) !== heldWeapon(cfg, o);
}

/** Puts the gear on, or changes the weapon of one that wears it. */
export function takeGear(cfg: BattleConfig, o: Otter): void {
  o.outfit = 'gear';
  const weapon = chosenWeapon(cfg, o);
  if (weapon === cfg.otter.weapon) delete o.holds;
  else o.holds = weapon;
}

export function leaveGear(o: Otter): void {
  o.outfit = 'work';
  delete o.holds;
}

const FOUR = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/**
 * What a flame would find on this firing step: the monsters that stand at the hull within its reach. Before the first of
 * them is there, the places in front of the walls that face the raid, each the more the straighter it does.
 */
export function stepWorth(g: Board, weapon: WeaponDef, step: TileIndex): number {
  const { b, d, cfg } = g;
  const from = eyes(d, b, cfg, step);
  const [x, y] = [step % d.width, Math.floor(step / d.width)];
  const reaches = (t: TileIndex): boolean => {
    const [dx, dy] = [(t % d.width) - x, Math.floor(t / d.width) - y];
    return dx * dx + dy * dy <= weapon.range * weapon.range && from.some((v) => seen(d, v, t));
  };
  if (b.places.length > 0) return b.places.reduce((sum, p) => sum + (reaches(p.tile) ? 1 + p.pushers.length : 0), 0);
  if (!b.raid) return 0;
  let worth = 0;
  const reach = Math.floor(weapon.range);
  for (let ty = Math.max(1, y - reach); ty <= Math.min(d.height - 2, y + reach); ty++) {
    for (let tx = Math.max(1, x - reach); tx <= Math.min(d.width - 2, x + reach); tx++) {
      const t = ty * d.width + tx;
      if (d.outWalk[t] !== 1) continue;
      const facing = Math.max(0, ...FOUR.map(([dx, dy]) => (d.outer[t - dy * d.width - dx] === 1 ? dx * (b.raid?.dirX ?? 0) + dy * (b.raid?.dirY ?? 0) : 0)));
      if (facing > 0 && reaches(t)) worth += facing;
    }
  }
  return worth;
}
