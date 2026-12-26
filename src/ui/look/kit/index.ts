/**
 * The one table of what things look like, by def id. To give a thing a better model, change its line here: nothing else
 * knows how a thing is built. Its flat likeness for the plain painter is in ../../looks.ts.
 */
import {
  autocannon, bunker, boundDoor, boundWall, concreteDoor, concreteWall, bed, door, fiberwood, field, firingStep, freezerRack, fuelTank, gearRack, goodsKit, gunKit, flame, heart, hospital, lever, materialRack, monster, mortar, mushroom, oreVein, otter, pebble, pebbleBoard, potato, refinery, research, richVein, rig, rock, shelled, smelter, spent, stackKit, stove, turret, wall, workbench,
} from './things';
import { stack } from '../models';
import type { KitModule, KitThing } from './types';

export const KIT: Record<string, KitModule> = {
  // structures
  wall, door, boundWall, boundDoor, concreteWall, concreteDoor,
  // on top of a wall
  turret, mortar, flame, autocannon,
  // objects on the deck
  firingStep, gearRack, heart, bed, hospital, smelter, refinery, stove, workbench, researchBench: research, materialRack, freezerRack, fuelTank, pebbleBoard, lever,
  // crops
  mushroom, potato, fiberwood,
  // outside
  tallRock: rock, oreVein, richVein, field, rig, shard: monster, shelled,
};

const GOODS: Record<string, KitThing> = { shale: goodsKit('shale'), ore: goodsKit('ore'), stone: goodsKit('stone'), steel: goodsKit('steel'), mushroom: goodsKit('mushrooms'), fineMeal: goodsKit('fineMeal', 0.15), simpleMeal: goodsKit('simpleMeal'), preservedMeal: goodsKit('preservedMeal'), component: goodsKit('component', 0.15), chemfuel: goodsKit('chemfuel', 0.18), steelRound: goodsKit('steelRound', 0.24), explosiveShell: goodsKit('explosiveShell', 0.33), turret: gunKit('turret'), mortar: gunKit('mortar'), flame: gunKit('flame'), autocannon: gunKit('autocannon', 0.6) };

export const ITEMS: readonly KitThing[] = Object.values(GOODS);

const STACKS: Record<string, KitThing> = Object.fromEntries(stack.KINDS.map((kind) => [kind, stackKit(kind)]));
/** What lies on the floor by the tile; null = a kind that comes only by the piece. */
export const stackOf = (item: string): KitThing | null => STACKS[item] ?? null;

/** Everyone aboard, and the stone some of them toss. */
export const CREW: KitThing = otter;
export const PEBBLE: KitThing = pebble;
/** Empty cases that lie about. */
export const SPENT_CASES: KitThing = spent;
/** Where the fourth otter waits. */
export const BUNKER: KitThing = bunker;

/** An id without a line of its own still shows as something. */
export const kitOf = (def: string): KitModule => KIT[def] ?? materialRack;
export const goodsOf = (item: string): KitThing => GOODS[item] ?? (GOODS.stone as KitThing);
