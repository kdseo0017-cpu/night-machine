/** Which way a door stands, for both painters. */
import type { Board } from '../sim/battle/battle';
import { modulesOf } from '../sim/battle/derive';

/** Does the wall that a door belongs to run up and down on the screen? One that stands alone goes with the edge of its module. */
export function runsUp({ map, b, d }: Board, tile: number): boolean {
  const built = (t: number): boolean => map.base[String(t)] !== undefined;
  if (built(tile - d.width) || built(tile + d.width)) return true;
  if (built(tile - 1) || built(tile + 1)) return false;
  const x = tile % d.width;
  const y = Math.floor(tile / d.width);
  const last = b.deck.size - 1;
  return modulesOf(b).some((m) => (x === m.x || x === m.x + last) && y > m.y && y < m.y + last);
}
