/**
 * The one table of what things look like, by def id. To give a thing a better model, change its line here: nothing else
 * knows how a thing is built. Its flat likeness for the plain painter is in ../../looks.ts.
 */
import { collector, drill, smelter } from './devices';
import { door } from './door';
import { bed, firingStep, gearRack, materialRack } from './furniture';
import { GOODS, PLAIN_GOODS } from './goods';
import { heart } from './heart';
import { shard } from './monster';
import { mortar } from './mortar';
import { otter } from './otter';
import { tallRock } from './rock';
import { turret } from './turret';
import type { KitModule } from './types';
import { wall } from './wall';

export const KIT: Record<string, KitModule> = {
  // structures
  wall, door,
  // on top of a wall
  turret, mortar,
  // objects on the deck
  firingStep, gearRack, heart, bed, drill, smelter, collector, materialRack,
  // outside
  tallRock, shard,
};

/** Everyone aboard. */
export const CREW: KitModule = otter;

/** An id without a line of its own still shows as something. */
export const kitOf = (def: string): KitModule => KIT[def] ?? materialRack;
export const goodsOf = (item: string): KitModule => GOODS[item] ?? PLAIN_GOODS;
