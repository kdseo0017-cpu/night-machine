/** Whose eyes the guns have: a turret's own, an otter's over the wall, and for what fires over walls everybody's. */
import type { TileIndex } from '../map/types';
import { at, standingOtters, type Board } from './battle';
import { eyes } from './derive';
import { gunPlace } from './mounts';
import type { Otter } from './types';

/** From where the machine's side sees, as `seen` takes it: every working turret and every otter on its feet. */
export function allEyes(g: Board): TileIndex[] {
  const out = new Set<TileIndex>();
  for (const key of Object.keys(g.map.mount)) if (!g.map.mount[key]?.wrecked) out.add(gunPlace(g, Number(key)).eye);
  for (const o of standingOtters(g.b)) for (const t of otterEyes(g, o)) out.add(t);
  return [...out];
}

/** An otter looks over the outer walls only while it stands on the step, not while it walks across. */
export function otterEyes(g: Board, o: Otter): TileIndex[] {
  return o.cost > 0 ? [at(g, o)] : eyes(g.d, g.b, g.cfg, at(g, o));
}
