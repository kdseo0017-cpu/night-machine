/**
 * The one table of what things look like, by def id. To give a thing a better model, change its line here: nothing else
 * knows how a thing is built. Its flat likeness for the plain painter is in ../../looks.ts.
 */
import { tallRock } from './rock';
import {
  bed, collector, door, drill, fiberwood, field, firingStep, freezerRack, gearRack, goodsKit, heart, hospital, lever, materialRack, monster, mortar, mushroom, oreVein, otter, potato, refinery, research, rig, smelter, stove, turret, wall, workbench,
} from './things';
import type { KitModule, KitThing } from './types';

export const KIT: Record<string, KitModule> = {
  // structures
  wall, door,
  // on top of a wall
  turret, mortar,
  // objects on the deck
  firingStep, gearRack, heart, bed, hospital, drill, smelter, refinery, collector, stove, workbench, research, materialRack, freezerRack, lever,
  // crops
  mushroom, potato, fiberwood,
  // outside; `rock` in ./things.ts is there to take the place of the tall one, see ../models/README.md
  tallRock, oreVein, field, rig, shard: monster,
};

const GOODS: Record<string, KitThing> = { shale: goodsKit('shale'), ore: goodsKit('ore'), stone: goodsKit('stone'), steel: goodsKit('steel'), mushroom: goodsKit('mushrooms'), fineMeal: goodsKit('fineMeal'), simpleMeal: goodsKit('simpleMeal'), preservedMeal: goodsKit('preservedMeal') };

export const ITEMS: readonly KitThing[] = Object.values(GOODS);

/** Everyone aboard. */
export const CREW: KitThing = otter;

/** An id without a line of its own still shows as something. */
export const kitOf = (def: string): KitModule => KIT[def] ?? materialRack;
export const goodsOf = (item: string): KitThing => GOODS[item] ?? (GOODS.stone as KitThing);
