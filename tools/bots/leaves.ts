/**
 * What a bot means to do without, so that the watchman (../bench/watchman.ts) does not take it for asleep. The report names
 * these things all the same: they are what its numbers say nothing about. A thing that is new in the rules belongs here
 * only after somebody has decided that a bot need not know it.
 */
import type { BotName } from './battlebots';

/** The bots from before the steps of the walls ask one question each and leave the walls as they are. */
const WALLS = ['boundWall', 'boundDoor', 'concreteWall', 'concreteDoor'] as const;
/** The flame turret no bot but the people has learned to order; the pebble board comes so late on their list that many games end before it. */
const NEW = ['flame', 'pebbleBoard'] as const;
const OWN: Partial<Record<BotName, readonly string[]>> = {
  banded: ['concreteWall', 'concreteDoor', ...NEW],
  // Straight to the second step.
  concrete: ['boundWall', 'boundDoor', ...NEW],
  // Nothing but turrets once the opening stands.
  turrets: [...WALLS, ...NEW, 'researchBench', 'module', 'refinery', 'mortar'],
  guns: [...WALLS, ...NEW, 'researchBench', 'module', 'refinery', 'mortar'],
  noResearch: [...WALLS, ...NEW, 'researchBench', 'refinery', 'mortar'],
  wallsOnly: ['turret', 'mortar', 'flame', 'module'],
  bound: ['concreteWall', 'concreteDoor', 'turret', 'mortar', 'flame', 'module'],
  standardWalls: ['module', 'flame', 'mortar'],
  standardTurrets: [...WALLS, 'module', 'flame', 'mortar'],
  standard: [...WALLS, 'module'],
  standardLate: [...WALLS, 'module'],
  // Walls and what else is new come to its mind late or never.
  novice: [...WALLS, 'module', 'flame', 'mortar'],
  exploiter: [...WALLS, 'module', 'mortar'],
};

export const LEAVES = (bot: BotName): readonly string[] => OWN[bot] ?? [...WALLS, ...NEW];
