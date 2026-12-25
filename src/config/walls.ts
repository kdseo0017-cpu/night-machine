/**
 * The steps of the wall (docs/DECISIONS.md, 2026-12-24, addenda 22, 24, 25 and 29): one list, in order. Every wall and
 * door of the game stands in it once; systems ask the list which of two is the better one and what lies between them, and
 * never look at a name.
 */
import type { StructureDef } from './battle';
import type { BuildingDef } from './index';

/** Amounts of goods by item id, as in ./battle.ts. */
type Goods = Record<string, number>;

export interface WallStep {
  /** Building ids. */
  wall: string;
  door: string;
  /** What this step costs on top of the one before it; for the first one, a wall on bare floor. */
  adds: Goods;
  /** Damage a wall of this step takes before it is wrecked. */
  hp: number;
  /** Seconds one otter works to raise a standing wall of any lower step to this one. */
  raiseSeconds: number;
  /** The research project that opens it; '' = none. */
  needs: string;
  /** Goods for raising a wreck of it again, and seconds of one otter's work on that in a raid; null = as for every other wreck. */
  mend: { cost: Goods; seconds: number } | null;
}

export interface WallsConfig {
  steps: WallStep[];
  /** What a door costs on top of a wall of its step. */
  door: Goods;
  /** Health of a door, as a share of that of a wall of its step. */
  doorShare: number;
  /** Seconds to build a wall or door of the first step, and to cut a door into a standing wall. */
  buildSeconds: number;
  /** `back` of every one of them, see `StructureDef`. */
  back: Record<string, number>;
}

export const walls: WallsConfig = {
  steps: [
    // Granite. Price [director 2026-12-24, for testing]; health [test] (lab REF4: 300).
    { wall: 'wall', door: 'door', adds: { stone: 15 }, hp: 500, raiseSeconds: 0, needs: '', mend: null },
    // Stone bound with iron: price, health, no research [director 2026-12-24, for testing]; the time [Claude, for testing].
    { wall: 'boundWall', door: 'boundDoor', adds: { steel: 5 }, hp: 800, raiseSeconds: 6, needs: '', mend: null },
    // Both raising times are the least that keep the director's rule at `buildSeconds`, also by way of a lower step.
    // Reinforced concrete: price, health, research and the goods for its wreck [director 2026-12-24, for testing]; the times
    // [Claude, for testing]: by its health a wreck would be 296 s of work in a raid, and nobody would begin with it.
    { wall: 'concreteWall', door: 'concreteDoor', adds: { stone: 20, steel: 35 }, hp: 2000, raiseSeconds: 30, needs: 'concrete', mend: { cost: { stone: 20, steel: 8 }, seconds: 150 } },
  ],
  door: { steel: 5 }, // [director 2026-12-24, for testing]
  doorShare: 0.85, // [director 2026-12-25, for testing]
  // Quick enough to close the machine on the first day, and slow enough that tearing a wall down and building it anew is never quicker than repairing it [director].
  buildSeconds: 10,
  back: { stone: 0, steel: 1 }, // all its steel and none of its stone [director 2026-12-24]
};

const sum = (...parts: Goods[]): Goods => {
  const out: Goods = {};
  for (const part of parts) for (const item of Object.keys(part)) out[item] = (out[item] ?? 0) + (part[item] ?? 0);
  return out;
};

/** Health and whole price of every wall and door: the sum of the steps up to it. */
export const wallStructures: Record<string, StructureDef> = Object.fromEntries(
  walls.steps.flatMap((step, i) => {
    const cost = sum(...walls.steps.slice(0, i + 1).map((s) => s.adds));
    const def = { hp: step.hp, buildSeconds: walls.buildSeconds + step.raiseSeconds, needs: step.needs, back: walls.back };
    return [
      [step.wall, { ...def, cost }],
      [step.door, { ...def, hp: Math.round(step.hp * walls.doorShare), cost: sum(cost, walls.door) }],
    ];
  }),
);

// One wall type for rooms and defense lines alike. Turrets are built on top of walls.
const WALL: BuildingDef = { layer: 'base', blocksMove: true, blocksSight: true, roomBoundary: true, door: false, mountable: true };
// Otters pass a door they may open; closed doors block sight, open doors do not. Doors cannot hold a turret.
const DOOR: BuildingDef = { layer: 'base', blocksMove: false, blocksSight: true, roomBoundary: true, door: true, mountable: false };

/** What all of them do: a better step is only harder to break. */
export const wallBuildings: Record<string, BuildingDef> = Object.fromEntries(walls.steps.flatMap((step) => [[step.wall, WALL], [step.door, DOOR]]));
