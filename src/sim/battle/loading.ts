/**
 * Who brings a turret its ammunition [ops 2026-12-26, for testing]. Between raids that is the first of all hauling after the
 * generator's fuel, and for a turret with little left it comes before other work (./work.ts). From the alarm on everybody who
 * is up and may haul goes for it, and once the fight begins one otter at a time or a few of them (./mind.ts). The player can
 * send any otter (./errands.ts). What is in the stores: ./rounds.ts.
 */
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { objectDef } from './derive';
import { amountOf, atHand, room } from './goods';
import { ammoOf, readAmmo, type AmmoReading } from './rounds';
import { turnsOf } from './turns';
import type { Job, Otter, Place } from './types';
import { approach, mayLoad, placeTiles, reachOf, type Reach } from './ways';
import { gather, load, type Trip } from './work';

const storeOf = (tile: TileIndex): Place => ({ at: 'mount', id: tile });

/** Is it bringing a turret its rounds, or loading it? */
export function loadsTurret(o: Otter): boolean {
  return o.haul?.to.at === 'mount';
}

/** Has the player told somebody to load it, who may still finish a bite or a change of clothes? */
const toldTo = (g: Board, tile: TileIndex): boolean => g.b.otters.some((o) => !o.down && o.errand?.at === 'mount' && o.errand.id === tile);

/** The turrets that wait for somebody, the emptiest first: too little is left, nobody is on the way or told to go, and something may go in. */
export function callingTurrets(g: Board): AmmoReading[] {
  return Object.keys(g.b.magazines)
    .map((key) => readAmmo(g, Number(key)))
    .filter((x): x is AmmoReading => x !== null && x.calls && x.coming === 0 && !toldTo(g, x.tile) && room(g, storeOf(x.tile), x.item) > 0)
    .sort((p, q) => p.share - q.share || p.tile - q.tile);
}

/** The trip that brings this turret all it has room for, as far as it lies within reach and one can carry it; no more than `most`. */
export function loadTrip(g: Board, o: Otter, { tile, item }: AmmoReading, reach: Reach = reachOf(g, o), most = Infinity): Trip | null {
  const to = storeOf(tile);
  // It is loaded from inside: the way there has to be open too.
  if (!approach(g, reach, placeTiles(g, to), (t) => mayLoad(g, t))) return null;
  return gather(g, reach, to, item, Math.min(most, room(g, to, item), load(g, item)), () => true);
}

/**
 * Is this a turret that will soon want rounds? Somebody works on it, goods for it have come, or all that it takes is aboard and
 * its own by the line of plans (./turns.ts). A plan that lacks something may wait for ever.
 */
export function comesSoon(g: Board, j: Job): boolean {
  if (j.layer !== 'mount' || (j.kind !== 'build' && j.kind !== 'repair')) return false;
  if (j.otter >= 0 || j.done > 0 || Object.values(j.got).some((n) => n > 0)) return true;
  const { gets, lacks } = turnsOf(g);
  const lack = lacks.get(j.id);
  if (!lack || Object.keys(lack).length > 0) return false;
  // What is still to be made for it needs a machine that stands.
  return Object.keys(j.cost).every((item) => amountOf(gets.get(j.id), item) >= amountOf(j.cost, item) || g.b.objects.some((o) => objectDef(g.cfg, o).device?.makes.includes(item)));
}

/**
 * Rounds that are held back for the other turrets that have nothing: a part of a store for each that stands empty with nobody on
 * the way, and between raids for each that is being built or raised, since it will come empty [ops 2026-12-26, for testing].
 */
export function heldBack(g: Board, { tile, item }: AmmoReading): number {
  const part = (def: string): number => {
    const ammo = ammoOf(g.cfg, def);
    return ammo?.item === item ? Math.ceil(ammo.holds * g.cfg.ammo.scarceShare) : 0;
  };
  let sum = 0;
  for (const key of Object.keys(g.b.magazines)) {
    const x = Number(key) === tile ? null : readAmmo(g, Number(key));
    if (x && x.shots === 0 && x.coming === 0) sum += part(g.map.mount[key]?.def ?? '');
  }
  if (!g.b.raid) for (const j of g.b.jobs) if (comesSoon(g, j)) sum += part(j.def);
  return sum;
}

/** The trip that an otter makes unasked: all that fits, but where there is too little for all, a part of a store before the others have theirs. */
export function sharedTrip(g: Board, o: Otter, turret: AmmoReading, reach: Reach = reachOf(g, o)): Trip | null {
  const { item, pieces, holds } = turret;
  const part = Math.ceil(holds * g.cfg.ammo.scarceShare) - pieces;
  return loadTrip(g, o, turret, reach, Math.max(part, atHand(g, item) - heldBack(g, turret)));
}

/** The nearest trip to one of the turrets that wait and have less than this share left; an empty one goes first. */
export function findLoading(g: Board, o: Otter, reach: Reach, below = Infinity): Trip | null {
  let best: { trip: Trip; empty: boolean } | null = null;
  for (const turret of callingTurrets(g)) {
    if (turret.share >= below) continue;
    const trip = sharedTrip(g, o, turret, reach);
    const empty = turret.shots === 0;
    if (trip && (!best || (empty && !best.empty) || (empty === best.empty && trip.spot.cost < best.trip.spot.cost))) best = { trip, empty };
  }
  return best?.trip ?? null;
}

/** Is there any of what this turret fires that an otter could fetch? For the notice; whether the way is open is asked when somebody goes. */
export function ammoLies(g: Board, item: string): boolean {
  return atHand(g, item) > 0;
}
