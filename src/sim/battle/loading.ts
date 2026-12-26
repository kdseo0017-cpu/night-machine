/**
 * Who brings a turret its ammunition [ops 2026-12-26, for testing]. Between raids that is the first of all hauling after the
 * generator's fuel (./work.ts); in a raid one otter is sent for it at a time or a few of them (./mind.ts); and the player can
 * send any otter (./errands.ts). What is in the stores: ./rounds.ts.
 */
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { available, room } from './goods';
import { readAmmo, type AmmoReading } from './rounds';
import type { Otter, Place } from './types';
import { approach, mayLoad, placeTiles, reachOf, type Reach } from './ways';
import { gather, load, type Trip } from './work';

const storeOf = (tile: TileIndex): Place => ({ at: 'mount', id: tile });

/** Is it bringing a turret its rounds, or loading it? */
export function loadsTurret(o: Otter): boolean {
  return o.haul?.to.at === 'mount';
}

/** The turrets that wait for somebody, the emptiest first: too little is left, nobody is on the way, and something may go in. */
export function callingTurrets(g: Board): AmmoReading[] {
  return Object.keys(g.b.magazines)
    .map((key) => readAmmo(g, Number(key)))
    .filter((x): x is AmmoReading => x !== null && x.calls && x.coming === 0 && room(g, storeOf(x.tile), x.item) > 0)
    .sort((p, q) => p.share - q.share || p.tile - q.tile);
}

/** The trip that brings this turret all it has room for, as far as it lies within reach and one can carry it. */
export function loadTrip(g: Board, o: Otter, { tile, item }: AmmoReading, reach: Reach = reachOf(g, o)): Trip | null {
  const to = storeOf(tile);
  // It is loaded from inside: the way there has to be open too.
  if (!approach(g, reach, placeTiles(g, to), (t) => mayLoad(g, t))) return null;
  return gather(g, reach, to, item, Math.min(room(g, to, item), load(g, item)), () => true);
}

/** The nearest trip to one of the turrets that wait; an empty one goes first. */
export function findLoading(g: Board, o: Otter, reach: Reach): Trip | null {
  let best: { trip: Trip; empty: boolean } | null = null;
  for (const turret of callingTurrets(g)) {
    const trip = loadTrip(g, o, turret, reach);
    const empty = turret.shots === 0;
    if (trip && (!best || (empty && !best.empty) || (empty === best.empty && trip.spot.cost < best.trip.spot.cost))) best = { trip, empty };
  }
  return best?.trip ?? null;
}

/** Is there any of what this turret fires that an otter could fetch? For the notice; whether the way is open is asked when somebody goes. */
export function ammoLies(g: Board, item: string): boolean {
  return Object.keys(g.b.stock).some((t) => available(g, { at: 'tile', id: Number(t) }, item) > 0) || g.b.objects.some((o) => available(g, { at: 'object', id: o.id }, item) > 0);
}
