/**
 * Game state, commands and events.
 *
 * Rules for this file:
 * - The state is plain data (JSON-serializable: no classes, Maps, functions, undefined or NaN).
 *   Saves, hashes and replays depend on it.
 * - Add the smallest state a rule needs, when the rule is added. Do not pre-build big entities.
 *
 * FOUNDATION STATE (2026-12-18): a demo journey.
 * 2026-12-19: the base grid (src/sim/map): tiles, walls, doors, turrets, wrecks; path grids and rooms
 * are derived data.
 * 2026-12-22: build 1 (src/sim/battle): goods and devices, raids by the base signal, driving, the dark era.
 */
import type { BattleDerived } from './battle/derive';
import type { Newcomer } from './battle/crew';
import type { BattleState, FuelChoice, JobKind, MonsterRole, Travel } from './battle/types';
import type { Activity, Column, Diet, MakeWay, Mark, Shift } from '../config';
import type { BuildingLayer, MapDerived, MapState, TileIndex } from './map/types';

export type DriveMode = 'stop' | 'cruise' | 'flank';

export interface GameState {
  journey: {
    drive: DriveMode;
    /** Tiles travelled. */
    distance: number;
    /** 0-based zone index. */
    zone: number;
  };
  /** The base grid. Empty (0 x 0) until a map is made. */
  map: MapState;
  /** Build 1's base, raids and journey through the dark; null in the 'foundation' scenario. */
  battle: BattleState | null;
}

/**
 * Data derived from the state and kept outside the world (never saved or hashed). The engine builds it
 * on first use for each world object (`SimDefinition.derive`); the game keeps it up to date.
 */
export interface GameDerived {
  map: MapDerived;
  battle: BattleDerived | null;
}

// ---------------------------------------------------------------------------------------------
// Commands: everything a player (or a bot) can do. The UI and the bots use the same commands.
// ---------------------------------------------------------------------------------------------
// Every handler first checks its payload's shape and JSON types (booleans, numbers, arrays of numbers,
// known strings) and rejects a malformed command with `badPayload`, changing nothing (src/sim/commands.ts).
// The reasons listed below come after that check.

export type GameCommand =
  | { type: 'drive'; mode: DriveMode }
  /**
   * Lock or unlock a door (director decision 2026-12-19: a lock toggle is required; the UI toggles by
   * sending the opposite of the current state). Rejects: outOfBounds, noDoor, wrecked.
   */
  | { type: 'door.lock'; tile: TileIndex; locked: boolean }
  // --- Build 1. All of these reject with `noBattle` outside the battle scenario; inside it, `drive` and the debug
  // commands except debug.wreck, debug.raid and debug.goods reject with `inBattle`.
  /** The otters the run begins with, one for each of the fixed ones, before anything else has happened. Rejects: begun (time has passed, or they are chosen already). */
  | { type: 'crew.choose'; crew: Newcomer[] }
  /**
   * Pull the lever. Down is possible only while a raid is active; it changes nothing about the way of the machine. Rejects: leverLocked, unchanged.
   */
  | { type: 'lever.set'; down: boolean }
  /**
   * Depart (fold the anchor, then drive) or anchor. Changing one's mind half way takes back only the time already
   * spent. With somebody outside the anchors wait for the last one to be aboard. Rejects: unchanged, noFuel.
   */
  /** Off in the direction it last had, or on along the way it kept when the fuel ran out in a raid; or to a stop. */
  | { type: 'travel.set'; moving: boolean }
  /** To a place, in tiles east and south of where the run began, and to a stop there; or as near to it as the monsters around a bunker let it (./battle/bunker.ts, `goalBefore`). */
  | { type: 'travel.go'; x: number; y: number }
  /** Off in this direction without an end. */
  | { type: 'travel.steer'; dx: number; dy: number }
  /** Send an otter in combat gear, or about to put it on, to a deck tile; it holds that tile. Rejects: noOtter, otterDown, notArmed, notFloor, unreachable. */
  | { type: 'otter.move'; otter: number; tile: TileIndex }
  /** Combat gear for one otter whatever the lever; it does no other work. Rejects: noOtter, otterDown, unchanged. */
  | { type: 'otter.arm'; otter: number; on: boolean }
  /**
   * A shockwave from the firing step the otter stands on, straight out from this outer wall tile (docs/design/raids-screen.md,
   * 3.4), let off as soon as time passes: ordered in a pause it moves nobody yet. Rejects, in this order and at no cost: noOtter, otterDown, notGeared (also while it changes), stopping (its own bleeding), noStep, noCharge, noWall.
   */
  | { type: 'otter.shock'; otter: number; wall: TileIndex }
  /**
   * Turrets that can be aimed by hand are sent to one monster, by its id, until it is dead or out of their range; a flame turret
   * that is too far from it is pointed at the place where it stands (`turret.hold`); -1 = they aim by themselves again. All of the named ones that can take the order do. Rejects only when none can, with the reason of the
   * first: noRaid, noMount, wrecked, notByHand, noMonster, outOfRange, noFire; and unchanged.
   */
  | { type: 'turret.aim'; tiles: TileIndex[]; monster: number }
  /**
   * Flame turrets are pointed at a place on the ground outside, however far away, and burn that way whenever a monster stands
   * in the cone, until they get another order or `turret.aim` with -1. All of the named ones that can take the order do. Rejects
   * only when none can, with the reason of the first: noRaid, noMount, wrecked, notByHand, monstersOnly, notGround, noFire
   * (it can heat no ground that way); and unchanged.
   */
  | { type: 'turret.hold'; tiles: TileIndex[]; place: TileIndex }
  /**
   * Otters in combat gear shoot at one monster, by its id, from where they stand or are on their way to, until it is dead or
   * out of their range; -1 = they aim by themselves again. All of the named ones that can take the order do. Rejects only when
   * none can, with the reason of the first: noOtter, otterDown, notGeared, leverUp, noMonster, outOfRange, noSight; and unchanged.
   */
  | { type: 'otter.aim'; otters: number[]; monster: number }
  /** Back to a combat rack for another charge, and to its place again. Rejects: noOtter, otterDown, notGeared, hasCharge, noCharge (in no rack), unreachable. */
  | { type: 'otter.charge'; otter: number }
  /** All otters: 'inside' = fall back from the walls, 'post' = back to the firing steps. Clears every order. */
  | { type: 'crew.stance'; stance: 'post' | 'inside' }
  /**
   * Plan a building, a device, a rack or a firing step; otters carry what it costs to the site. Rejects:
   * unknownDef, notBuildable, needsResearch, notDeck, occupied, noMountBase, baseWrecked, noOuterWall, sealsWay.
   * A better wall or door over a standing one raises it in place (./battle/raise.ts). Rejects as well: noBetter (it is as good
   * already), wreckFirst (the wreck of a lower step has to be raised or cleared first).
   */
  /** `flipped`: turned by another half; it counts only for what has a front. */
  | { type: 'build.place'; def: string; tile: TileIndex; turned: boolean; flipped?: boolean; /** One stroke of the mouse with the one before it. */ more?: boolean }
  /** Move a turret to another wall, free of charge. Rejects: noMount, wrecked, jobHere, and as build.place. */
  | { type: 'mount.move'; from: TileIndex; to: TileIndex }
  /** Move a piece of furniture, with what is in it. Rejects: noObject, notMovable, jobHere, occupied, notDeck, sealsWay, noSwapSpot. */
  | { type: 'object.move'; object: number; tile: TileIndex; turned: boolean; flipped?: boolean }
  /**
   * Demolish what is on top of the tile (turret, furniture, then inner wall or door), or clear its wreck.
   * Rejects: empty, demolishOrdered, jobHere (another job), notBuildable, outerWall.
   */
  | { type: 'demolish.order'; tile: TileIndex; /** As with `build.place`. */ more?: boolean }
  /** Repair a tile: the wall or door first, then the turret on it; `part` = only one of them. Rejects: notDamaged, repairOrdered, jobHere (another job). */
  | { type: 'repair.order'; tile: TileIndex; part?: 'base' | 'mount' }
  /** Are wrecks raised again without an order? Off also calls off those nobody has begun with. Rejects: unchanged. */
  | { type: 'rebuild.set'; on: boolean }
  /** Give up a job; what was brought to it is put down around it. Rejects: noJob, sealsWay. */
  | { type: 'job.cancel'; job: number; /** As with `build.place`. */ more?: boolean }
  /**
   * Takes back the last batch of orders: what it placed is called off, as far as it is not finished, and what it called
   * off is planned again, where that is still possible. Rejects: nothingToUndo.
   */
  | { type: 'order.undo' }
  /** Choose what a device makes; a workbench takes what is wanted by itself. Rejects: noObject, unknownItem, choosesItself, unchanged. */
  | { type: 'device.make'; object: number; item: string }
  /** A device that stops when there is enough of its product: how much is enough. Rejects: noObject, unchanged. */
  /**
   * How a product is ordered for the whole base, beside what plans wait for: `count` = `amount` pieces more and then none,
   * `stock` = until there are `amount` aboard, `endless` = without end, where `amount` says nothing. What is begun is
   * finished whatever is set. Raising the target of a stock starts work at once. Rejects: unknownItem, needsResearch, unchanged.
   */
  | { type: 'target.set'; item: string; way: MakeWay; amount: number }
  /** Lay the order for a product aside, with its number, or take it up again. What a plan waits for is made all the same. Rejects: unknownItem, unchanged. */
  | { type: 'target.pause'; item: string; on: boolean }
  /**
   * Work at this project now: it goes to the head of the line, and what stood there comes after it.
   * Rejects: unknownProject (also one that is not offered yet), researched, needsProject (another one has to be done first), unchanged.
   */
  | { type: 'research.choose'; project: string }
  /** Put a project at the end of the line, or (off) take it out; its progress is kept. Rejects: as `research.choose`. */
  | { type: 'research.line'; project: string; on: boolean }
  /** Switch a device on or off. Rejects: noObject (also for what draws no power). */
  | { type: 'device.power'; object: number; on: boolean }
  /** One otter's mark in one column of the work table. Rejects: noOtter, unknownColumn, unknownMark. */
  | { type: 'otter.mark'; otter: number; column: Column; mark: Mark }
  /** Its settings, for one otter or (-1) for all. Rejects: noOtter, nothingToCure. */
  | { type: 'otter.shift'; otter: number; shift: Shift }
  /** Rejects: noOtter, needsResearch. */
  | { type: 'otter.diet'; otter: number; diet: Diet }
  | { type: 'otter.activity'; otter: number; activity: Activity }
  /** This otter does what is on the tile first: a plan, a repair, a stint at a machine. */
  | { type: 'otter.do'; otter: number; tile: number }
  /** Send an otter to help another, past doors and monsters: it stops its bleeding, or, when there is none, carries one that is down to a bed. Rejects: noOtter (also itself), otterDown, notDown, inBed, noBed, unreachable. */
  | { type: 'otter.help'; otter: number; patient: number }
  /** An otter on its feet stops its own bleeding. Rejects: noOtter, otterDown, notBleeding, unchanged (it is at it). */
  | { type: 'otter.stop'; otter: number }
  /** Order racks for a crop on these tiles, those that can take one. Rejects: unknownDef, needsResearch, and as the first tile when none can: notDeck, occupied, edge. */
  /** `more` = goes on with the stroke of the command before, so undo takes both back together. */
  | { type: 'crop.mark'; tiles: TileIndex[]; def: string; more?: boolean }
  /**
   * Mark rocks and veins outside for digging, or take the marks off. Of many tiles those count that can be marked.
   * Rejects: noRock, tooFar, guards (monsters stand there), unchanged, notAnchored (marking while the machine drives or is about to).
   */
  | { type: 'dig.mark'; tiles: TileIndex[]; on: boolean }
  /** Pieces of a raw crop wanted aboard; -1 = by the number of otters, -2 = without end. Rejects: unknownDef, badAmount, unchanged. */
  | { type: 'crop.limit'; def: string; amount: number }
  /** Switch the lamps over these crops on or off, all of them or none. Rejects: noCrop (also for one without lamps), unchanged. */
  | { type: 'crop.power'; tiles: TileIndex[]; on: boolean }
  /** Harvest these crops as they are, those of them that give something, or take that back. Rejects: empty (one of them is no rack for a crop), tooSoon (none gives anything yet), jobHere (they are about to go), unchanged. */
  | { type: 'crop.harvest'; tiles: TileIndex[]; on: boolean }
  /** Join a module whose top-left tile this is. Rejects: tier, notAnchored, noJoint, overlap, rock, guards (too near to monsters that stand there), occupied (one is being joined). */
  | { type: 'module.place'; tile: TileIndex }
  /** Raise the generator to its next tier: a plan that otters carry the goods for and work on. Rejects: topTier, upgradeOrdered, needsResearch. */
  | { type: 'generator.upgrade' }
  /** Let a rack, and every rack touching it, take an item or not. Rejects: noRack, unknownItem. */
  | { type: 'rack.accept'; tile: TileIndex; item: string; on: boolean; /** Only this one rack, not those that touch it. */ alone?: boolean }
  /** Fill the generator's store now, before any other work, or stop doing so. Rejects: unchanged, storeFull. */
  | { type: 'fuel.fill'; on: boolean }
  /**
   * Which fuel the otters bring to a generator that takes both, and which it burns first. Rejects: oneFuel (at its tier it
   * takes raw fuel only), unchanged.
   */
  | { type: 'fuel.choose'; choice: FuelChoice }
  /** Start the generator again after it ran out of fuel. Nothing else starts it, and nothing turns it off. Rejects: unchanged (it runs), noFuel (there is none in it). */
  | { type: 'generator.start' }
  /** Debug only: a raid now, with `count` monsters (0 = as many as the signal calls for). Rejects: raidActive, leverDown, quietTime. */
  | { type: 'debug.raid'; count: number }
  /** Debug only: somebody calls for help now. Rejects: crewFull, unchanged (one is called for or on its way already), raidActive, notAnchored, quietTime. */
  | { type: 'debug.rescue' }
  /** Debug only: put goods into the racks. Rejects: unknownItem. */
  | { type: 'debug.goods'; item: string; amount: number }
  /**
   * Debug only: replace the map with an empty width x height grid whose buildable tiles are `buildable`
   * (the general input that stands in for an expansion method). Rejects: badSize (also width or height
   * above `config.map.maxSide`), outOfBounds.
   */
  | { type: 'debug.map'; width: number; height: number; buildable: TileIndex[] }
  /** Debug only: make tiles buildable or not. Rejects (whole command): outOfBounds, occupied (off on a built tile). */
  | { type: 'debug.buildable'; tiles: TileIndex[]; on: boolean }
  /**
   * Debug only: place a building instantly (real construction comes later).
   * Rejects: outOfBounds, unknownDef, notBuildable, then for a base: occupied; for a mount: noMountBase,
   * baseWrecked, occupied. In a battle only a turret, on walls that stand (its top-left tile): it rejects anything else with
   * `inBattle`, and before the rest leverDown, needsResearch, jobHere.
   */
  | { type: 'debug.build'; tile: TileIndex; def: string }
  /** Debug only: remove a building instantly. Rejects: outOfBounds, empty, mountAttached (base under a mount). */
  | { type: 'debug.remove'; tile: TileIndex; layer: BuildingLayer }
  /** Debug only: wreck the base building of a tile (its mount is wrecked with it). Rejects: outOfBounds, empty, alreadyWrecked. */
  | { type: 'debug.wreck'; tile: TileIndex }
  /** Debug only: repair one step, the base first, then the mount. Rejects: outOfBounds, empty, notWrecked. */
  | { type: 'debug.repair'; tile: TileIndex }
  /** Debug only: open or close a door (until otters exist to open doors by passing). Rejects: outOfBounds, noDoor, wrecked. */
  | { type: 'debug.door'; tile: TileIndex; open: boolean };

export type CommandType = GameCommand['type'];
export type CommandOf<T extends CommandType> = Extract<GameCommand, { type: T }>;

// ---------------------------------------------------------------------------------------------
// Events: what happened this tick. The UI, the log, the metrics and the tests read them.
// ---------------------------------------------------------------------------------------------

export type GameEventBody =
  /**
   * `command` is the rejected command's type: a `CommandType` when a handler rejected it, or, for an
   * unknown command, its `type` field written as a string (e.g. 'nope', 'undefined', '3').
   */
  | { type: 'command.rejected'; command: string; reason: string }
  | { type: 'journey.zone'; zone: number }
  | { type: 'raid.alarm'; raid: number; dirX: number; dirY: number }
  /** The first monster reached a wall. */
  | { type: 'raid.contact'; raid: number }
  | { type: 'raid.cleared'; raid: number }
  /** A fault: nothing moved in this raid any more, and it was ended with these monsters left. */
  | { type: 'raid.stuck'; raid: number; monsters: { id: number; x: number; y: number; role: MonsterRole }[] }
  /** Somebody calls for help from a bunker; the call has gone out unanswered; its door opens after the fight; that otter is aboard. */
  | { type: 'rescue.called' }
  | { type: 'rescue.missed' }
  | { type: 'rescue.opened' }
  | { type: 'rescue.joined'; otter: number }
  | { type: 'lever.changed'; down: boolean }
  /** A line shot. `shooter` = the mount's tile, or the otter's id for the otters' gun. */
  | { type: 'shot'; weapon: string; shooter: number; fromX: number; fromY: number; target: number; x: number; y: number; hit: boolean }
  /** A burst of a flame turret on tile `shooter`, toward the monster at (x, y): one after the other while it burns. */
  | { type: 'flame'; weapon: string; shooter: TileIndex; fromX: number; fromY: number; x: number; y: number; /** Its rest begins. */ last: boolean }
  /** A turret was switched on or off: every turret with a target, the most urgent first. */
  | { type: 'turrets.power'; turrets: TurretPower[] }
  /** `ground`: it stays with the ground, which passes while the machine drives. */
  | { type: 'shell.fired'; tile: TileIndex; x: number; y: number; land: number; ground: boolean }
  | { type: 'shell.landed'; x: number; y: number; hits: number }
  | { type: 'monster.died'; id: number; x: number; y: number; weapon: string }
  | { type: 'wall.struck'; tile: TileIndex; from: TileIndex; crowd: number; damage: number }
  | { type: 'structure.wrecked'; tile: TileIndex; mount: string }
  /** A standing wall or door was raised to a better one, or a door was cut into it. */
  | { type: 'wall.raised'; tile: TileIndex; from: string; def: string }
  /** A shockwave straight out (dx, dy) from a wall tile: everyone it caught, from where to where. */
  | { type: 'shock'; otter: number; wall: TileIndex; dx: number; dy: number; caught: { id: number; fromX: number; fromY: number; x: number; y: number }[] }
  /** A wall fell and opened a way in; `entered` of the `outside` monsters go for it. */
  | { type: 'breach'; tile: TileIndex; entered: number; outside: number }
  | { type: 'otter.struck'; otter: number; damage: number }
  | { type: 'otter.down'; otter: number; cause: 'starved' | 'hurt' | 'collapsed' }
  | { type: 'otter.up'; otter: number }
  /** A hit gave it a major injury. */
  | { type: 'otter.injured'; otter: number; injury: string }
  /** Its bleeding was stopped, by `by`: itself or another. */
  | { type: 'otter.stopped'; otter: number; by: number }
  /** A word about one otter: very low mood, close to exhaustion, or hungry or tired in its own combat stance. */
  | { type: 'otter.notice'; otter: number; about: 'mood' | 'overwork' | 'hungry' | 'tired' }
  | { type: 'otter.ate'; otter: number; item: string }
  /** It got up: in a bed or not, and the memory it took along ('' = none). */
  | { type: 'otter.woke'; otter: number; memory: string }
  | { type: 'food.spoiled'; item: string; amount: number }
  /** Food will not last until the light. */
  | { type: 'food.short'; dark: boolean }
  | { type: 'crop.done'; tile: TileIndex; def: string; harvested: boolean }
  /** A module was joined; hours of running on the fuel in the generator before and after. */
  | { type: 'module.joined'; before: number; after: number }
  /** The last fuel in the generator is burnt: no power for anybody until the player starts it again. */
  | { type: 'generator.stopped' }
  | { type: 'generator.started' }
  /** The generator is at this tier from now on. */
  | { type: 'generator.upgraded'; tier: number }
  /** Walls and doors have closed it. */
  | { type: 'module.closed'; index: number }
  | { type: 'otter.geared'; otter: number; outfit: 'work' | 'gear' }
  | { type: 'job.done'; kind: JobKind; tile: TileIndex }
  /** A device finished a piece. */
  | { type: 'device.made'; object: number; item: string }
  /** A research project is finished; `next` = the one that is worked at now, '' = none. */
  | { type: 'research.done'; project: string; next: string }
  /** An otter picked up (`put` false) or put down goods. `tile` = the rack or floor tile, -1 for a tray, a store or a plan. */
  | { type: 'goods.moved'; otter: number; item: string; amount: number; put: boolean; tile: TileIndex }
  | { type: 'travel.changed'; phase: Travel['phase'] }
  /** In a raid: a machine that ran dry has the fuel to go on, and waits for the player's word. Said once each time. */
  | { type: 'travel.fueled' }
  /** Depart was pressed with somebody outside: everybody is called in, and the anchors wait; or that is over. */
  | { type: 'travel.leaving'; on: boolean }
  /** A rock or vein has been dug out. */
  | { type: 'land.dug'; tile: TileIndex; item: string }
  /** The machine drove over a rock. */
  | { type: 'land.crushed'; tile: TileIndex }
  /** The store ran dry while the machine was moving. */
  | { type: 'fuel.empty' }
  /** Hour of the clock at which otters wake; the screen saves here. */
  | { type: 'day.dawn'; day: number }
  /** A day before the dark: the fuel at hand will not do. */
  | { type: 'era.notice' }
  /** Two hours before the dark: the alarm. */
  | { type: 'era.warning' }
  | { type: 'era.dark'; standing: boolean; swallowed: { x: number; y: number }[] }
  /** The machine stands still in the dark: `ticks` until it is swallowed. */
  | { type: 'era.grace'; ticks: number }
  /** In the dark: what fuel there is will not last to the light. */
  | { type: 'era.short' }
  /** Two hours before the light. */
  | { type: 'era.lightSoon' }
  | { type: 'era.light'; survived: number }
  | { type: 'run.over'; result: 'win' | 'lose'; reason: string };

/**
 * How a turret with a target came out when the power was given away. held = still inside its hold time, kept = on
 * before and past it, fresh = switched on now, off = no power for it.
 */
export interface TurretPower {
  tile: TileIndex;
  /** Squared distance in tiles to the outer walls from the nearest it would hit, 0 inside. */
  away: number;
  /** Damage it would do in a second for its power, in whole numbers. */
  worth: number;
  power: 'held' | 'kept' | 'fresh' | 'off';
}

export type GameEvent = GameEventBody & { tick: number };
