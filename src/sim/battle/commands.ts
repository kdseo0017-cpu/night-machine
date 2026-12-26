/** Handlers of the battle's commands. Payload shapes first (`badPayload`), then the rules. */
import type { CommandHandlers, CommandResult, StepContext } from '../../core/types';
import type { CommandType } from '../types';
import { at, openBattle, type Battle, type Board } from './battle';
import { cancelJob, leaveWork, orderBuild, orderCrops, orderDemolish, orderMountMove, orderObjectMove, orderRepair, setRebuild } from './jobs';
import { COLUMNS, MARKS, type Activity, type Column, type Diet, type MakeWay, type Mark, type Shift } from '../../config';
import { fuelTrip, orderHelp } from './care';
import { orderAim, orderPlace, orderShots } from './byHand';
import { CROP_LIMIT, orderHarvest, switchCrops } from './crops';
import { enter, isCrew } from './crew';
import { orderErrand } from './errands';
import { asksNothing } from './food';
import { placeModule } from './modules';
import { cureOver, wake } from './needs';
import { orderStop } from './wounds';
import { endRefill, interrupt, outfitFor, putDownLoad, sendForCharge } from './otters';
import { orderShock } from './shock';
import { markDig } from './outside';
import { columnOf, columnOfErrand } from './work';
import { canFollow } from './ways';
import { cancelProblem, demolishTarget, otterFloor } from './placement';
import { callRaid, orderTravel, setLever } from './raid';
import { callRescue } from './rescue';
import { steer } from './travel';
import { fuelAtHand, full, heartOf } from './devices';
import { chooseFuel, startGenerator } from './generator';
import { change, putDown, rackAt, rackGroup } from './goods';
import { objectDef } from './derive';
import { recheckHauls } from './jobs';
import { chooseProject, isOpen, lineUp } from './research';
import { orderUpgrade } from './tier';
import type { CalledOff, Job, Otter } from './types';
import { inBounds } from '../map/tiles';

type BattleCommand = Extract<
  CommandType,
  | 'crew.choose'
  | 'lever.set'
  | 'travel.set'
  | 'travel.go'
  | 'travel.steer'
  | 'otter.arm'
  | 'device.make'
  | 'rack.accept'
  | 'fuel.fill'
  | 'fuel.choose'
  | 'generator.start'
  | 'debug.raid'
  | 'debug.goods'
  | 'debug.rescue'
  | 'otter.move'
  | 'crew.stance'
  | 'build.place'
  | 'mount.move'
  | 'object.move'
  | 'demolish.order'
  | 'repair.order'
  | 'rebuild.set'
  | 'job.cancel'
  | 'order.undo'
  | 'target.set'
  | 'target.pause'
  | 'device.power'
  | 'research.choose'
  | 'research.line'
  | 'otter.mark'
  | 'otter.shift'
  | 'otter.diet'
  | 'otter.activity'
  | 'otter.do'
  | 'otter.help'
  | 'otter.stop'
  | 'crop.mark'
  | 'dig.mark'
  | 'crop.limit'
  | 'crop.power'
  | 'crop.harvest'
  | 'module.place'
  | 'otter.shock'
  | 'otter.charge'
  | 'turret.aim'
  | 'turret.hold'
  | 'otter.aim'
  | 'generator.upgrade'
>;

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });
const BAD = no('badPayload');
/** Tiles from where the run began, farther than anybody drives. */
const FARTHEST = 1_000_000;
const isPlace = (v: unknown): v is number => isInt(v) && Math.abs(v) <= FARTHEST;

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isMore = (v: unknown): boolean => v === undefined || typeof v === 'boolean';

/** Runs a rule on the open battle. */
function inBattle(ctx: StepContext, rule: (g: Battle) => CommandResult): CommandResult {
  const g = openBattle(ctx);
  if (!g) return no('noBattle');
  return rule(g);
}

/**
 * An order that places something: undo takes its jobs back, and plans again what they took the place of
 * (docs/design/work-goods-building.md, 8.5). One that placed nothing changes nothing. A raid does not stand in the way: the plan is worked on once the lever is up (docs/design/raids-screen.md, 1.10.4).
 */
function placing(ctx: StepContext, rule: (g: Battle) => CommandResult, more = false): CommandResult {
  return inBattle(ctx, (g) => {
    const first = g.b.nextId;
    const before = g.b.jobs.filter((j) => j.kind === 'build' || j.kind === 'move');
    const result = rule(g);
    const fresh = g.b.jobs.filter((j) => j.id >= first);
    const jobs = fresh.map((j) => j.id);
    // What the same stroke had placed itself is not wanted back.
    const gone = before.filter((j) => !g.b.jobs.includes(j) && !(more && g.b.batch.includes(j.id))).map(calledOff);
    if (jobs.length > 0 || gone.length > 0) {
      strokeOf(g, fresh, more);
      const off = [...((more && g.b.off) || []), ...gone];
      if (off.length > 0) g.b.off = off;
      else delete g.b.off;
      g.b.batch = more ? [...g.b.batch, ...jobs] : jobs;
    }
    return result;
  });
}

/** What one stroke of the mouse has placed stands together in the line of the plans (./turns.ts), behind its first one. */
function strokeOf(g: Battle, fresh: readonly Job[], more: boolean): void {
  for (const j of fresh) {
    const mate = g.b.jobs.find((x) => x.id < j.id && x.kind === j.kind && x.layer === j.layer && x.def === j.def && (fresh.includes(x) || (more && g.b.batch.includes(x.id))));
    if (mate) j.stroke = mate.stroke ?? mate.id;
  }
}

/** An order that calls a plan off, and with it all that waits for it: undo plans them again. */
function callingOff(g: Battle, id: number, more: boolean): CommandResult {
  const before = g.b.jobs.filter((x) => x.id === id || x.kind === 'build' || x.kind === 'move');
  const result = cancelJob(g, id);
  if (!result.ok) return result;
  if (!more) g.b.batch = [];
  g.b.off = [...((more && g.b.off) || []), ...before.filter((x) => !g.b.jobs.includes(x)).map(calledOff)];
  return result;
}

/** What undo needs to plan it again. */
function calledOff({ kind, layer, tile, def, turned, flipped, from }: Job): CalledOff {
  return { kind, layer, tile, def, turned, flipped, from };
}

/** Plans again what was called off. Goods that were there already lie where they were put down, and are brought again. */
function planAgain(g: Battle, { kind, layer, tile, def, turned, flipped, from }: CalledOff): CommandResult {
  if (kind === 'repair') return orderRepair(g, tile);
  if (kind === 'move') return layer === 'mount' ? orderMountMove(g, from, tile) : orderObjectMove(g, from, tile, turned, flipped);
  if (kind === 'demolish') {
    // Something else may stand there by now.
    const target = demolishTarget(g, tile);
    return typeof target !== 'string' && target.layer === layer && target.def === def ? orderDemolish(g, tile) : no('empty');
  }
  if (layer === 'deck') return placeModule(g, tile);
  return layer === 'crop' ? orderCrops(g, [tile], def) : orderBuild(g, def, tile, turned, flipped);
}

/** The plans undo would call off now: those of the last orders that are neither finished nor called off. */
function standing(g: Board): number[] {
  return g.b.batch.filter((id) => g.b.jobs.some((j) => j.id === id && cancelProblem(g, j) === null));
}

/** Is there something for undo to take back? */
export function undoable(g: Board): boolean {
  return g.b.off !== undefined || standing(g).length > 0;
}

function undo(g: Battle): CommandResult {
  const jobs = standing(g);
  for (const id of jobs) cancelJob(g, id);
  let left = g.b.off ?? [];
  let planned = 0;
  // A wall may be allowed only once the door beside it is planned again: as often as it gets any further.
  for (let before = -1; before !== left.length; ) {
    before = left.length;
    left = left.filter((x) => !planAgain(g, x).ok);
    planned += before - left.length;
  }
  if (jobs.length + planned === 0) return no('nothingToUndo');
  g.b.batch = [];
  delete g.b.off;
  return OK;
}

/** Only an otter called to fight goes where the player clicks [director]: armed by hand, or by the lever. */
export function commandable(g: Board, o: Otter): boolean {
  return !o.down && outfitFor(o, g.b.leverDown) === 'gear';
}

/** Can the player send this otter to the tile? The screen asks the same before it offers it. */
export function maySend(g: Board, id: number, tile: number): CommandResult {
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return no('noOtter');
  if (o.down) return no('otterDown');
  if (!commandable(g, o)) return no('notArmed');
  if (!inBounds(g.map, tile) || !otterFloor(g, tile, 'ordered')) return no('notFloor');
  return canFollow(g, o, tile) ? OK : no('unreachable');
}

function moveOtter(g: Battle, id: number, tile: number): CommandResult {
  const may = maySend(g, id, tile);
  const o = g.b.otters.find((x) => x.id === id);
  if (!may.ok || !o) return may;
  interrupt(g, o);
  if (o.outfit === outfitFor(o, g.b.leverDown)) o.post = -1;
  // Whoever was sent there before makes room.
  for (const x of g.b.otters) if (x.order === tile) x.order = -1;
  o.order = tile;
  return OK;
}

function armOtter(g: Battle, id: number, on: boolean): CommandResult {
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return no('noOtter');
  if (o.down) return no('otterDown');
  if (o.armed === on) return no('unchanged');
  o.armed = on;
  endRefill(o);
  // One that is released finishes the walk it was sent on, as when the lever goes up [director].
  if (on || o.order === at(g, o)) o.order = -1;
  // With the lever down it wears its gear anyway.
  if (!g.b.leverDown) interrupt(g, o);
  return OK;
}

function chooseMake(g: Battle, id: number, item: string): CommandResult {
  const o = g.d.objects.get(id);
  const device = o && objectDef(g.cfg, o).device;
  if (!o || !device) return no('noObject');
  if (!device.makes.includes(item)) return no('unknownItem');
  if (device.picks && !device.dishes) return no('choosesItself');
  if (o.makes === item) return no('unchanged');
  o.makes = item;
  o.progress = 0;
  return OK;
}

/** Touching racks are set together [approved]. */
function setRacks(g: Battle, tile: number, item: string, on: boolean, alone: boolean): CommandResult {
  const rack = inBounds(g.map, tile) ? rackAt(g, tile) : undefined;
  if (!rack) return no('noRack');
  // Fuel is for tanks.
  const items = Object.keys(g.cfg.items).filter((i) => !g.cfg.items[i]?.fuel);
  if (!items.includes(item)) return no('unknownItem');
  for (const o of alone ? [rack] : rackGroup(g, tile, true)) o.accepts = items.filter((i) => (i === item ? on : o.accepts.includes(i)));
  recheckHauls(g);
  return OK;
}

function fillUp(g: Battle, on: boolean): CommandResult {
  const { fuel } = g.b;
  if (fuel.ordered === on) return no('unchanged');
  if (on && full(g)) return no('storeFull');
  if (on && !fuelAtHand(g)) return no('noFuelToFetch');
  fuel.ordered = on;
  return OK;
}

function giveGoods(g: Battle, item: string, amount: number): CommandResult {
  if (!Object.prototype.hasOwnProperty.call(g.cfg.items, item)) return no('unknownItem');
  const heart = heartOf(g);
  if (!heart) return no('noObject');
  putDown(g, heart.tile, { [item]: amount });
  change(g.b.made, item, amount);
  return OK;
}

const WAYS: readonly string[] = ['count', 'stock', 'endless'] satisfies MakeWay[];

function setTarget(g: Battle, item: string, way: MakeWay, amount: number): CommandResult {
  const target = Object.prototype.hasOwnProperty.call(g.b.targets, item) ? g.b.targets[item] : undefined;
  const def = g.cfg.day.targets[item];
  if (!target || !def) return no('unknownItem');
  if (amount > def.most) return BAD;
  if (!isOpen(g, item)) return no('needsResearch');
  if (target.way === way && (way === 'endless' || (way === 'count' ? target.count : target.amount) === amount)) return no('unchanged');
  // Raising it starts work at once, without waiting for the restart line [director].
  if (target.way !== way || amount > target.amount) target.resting = false;
  // A new order stands behind all others; one that is only changed keeps its place.
  if (asksNothing(g, item)) target.turn = Math.max(...Object.values(g.b.targets).map((x) => x.turn)) + 1;
  target.way = way;
  if (way === 'count') target.count = amount;
  if (way === 'stock') target.amount = amount;
  return OK;
}

function pauseTarget(g: Battle, item: string, on: boolean): CommandResult {
  const target = Object.prototype.hasOwnProperty.call(g.b.targets, item) ? g.b.targets[item] : undefined;
  if (!target) return no('unknownItem');
  if ((target.paused === true) === on) return no('unchanged');
  if (on) target.paused = true;
  else delete target.paused;
  return OK;
}

function switchDevice(g: Battle, id: number, on: boolean): CommandResult {
  const o = g.d.objects.get(id);
  const device = o && objectDef(g.cfg, o).device;
  if (!o || !device || device.draw <= 0) return no('noObject');
  if (o.on === on) return no('unchanged');
  o.on = on;
  return OK;
}

function markOtter(g: Battle, id: number, column: Column, mark: Mark): CommandResult {
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return no('noOtter');
  if (!COLUMNS.includes(column)) return no('unknownColumn');
  if (!MARKS.includes(mark)) return no('unknownMark');
  o.marks[column] = mark;
  // Never means now, even with goods in its paws, and for an order by hand that waits for the end of a meal. Fuel and
  // care are above the table.
  if (mark === 'never' && columnOfErrand(g, o.errand) === column) o.errand = null;
  if (mark === 'never' && column !== 'care' && columnOf(g, o) === column && !fuelTrip(g, o)) {
    o.errand = null;
    leaveWork(g, o);
    putDownLoad(g, o);
    o.lookAt = g.tick;
  }
  return OK;
}

/** One otter, or with -1 all of them. */
function crew(g: Battle, id: number): Otter[] {
  return id === -1 ? g.b.otters : g.b.otters.filter((o) => o.id === id);
}

function setFor(g: Battle, id: number, change: (o: Otter) => void): CommandResult {
  const chosen = crew(g, id);
  if (chosen.length === 0) return no('noOtter');
  for (const o of chosen) change(o);
  return OK;
}

function setActivity(g: Battle, id: number, activity: Activity): CommandResult {
  const chosen = crew(g, id);
  if (chosen.length === 0) return no('noOtter');
  const able = chosen.filter((o) => activity !== 'cure' || !cureOver(g, o));
  if (able.length === 0) return no('nothingToCure');
  for (const o of able) {
    if (o.activity === activity) continue;
    const cure = o.activity === 'cure' || activity === 'cure';
    // It gets up as the one it was: rest cure leaves no memory of a good sleep.
    if (cure && o.asleep && !o.down) wake(g, o, true);
    o.activity = activity;
    // It is told at once what overwork will do to one that is spent already.
    if (activity === 'overwork' && o.exhaustion >= g.cfg.day.exhaustion.noticeFrom) o.told = o.told.filter((x) => x !== 'overwork');
    if (activity !== 'overwork' && o.wornOut) {
      o.wornOut = false;
      if (o.rest > 0) o.forced = false;
    }
    if (activity === 'cure') o.errand = null;
    if (cure && !o.down) {
      if (o.bed >= 0 && !o.care) o.bed = -1;
      // Rest cure takes it off its work, but it brings a load to its place first.
      if (activity === 'cure' && !o.haul && !o.care) leaveWork(g, o);
      o.lookAt = g.tick;
    }
  }
  return OK;
}

function setCropLimit(g: Battle, def: string, amount: number): CommandResult {
  if (!Object.prototype.hasOwnProperty.call(g.cfg.day.crops, def)) return no('unknownDef');
  if (amount > g.cfg.day.cropMost) return no('badAmount');
  if ((g.b.cropLimits[def] ?? CROP_LIMIT.crew) === amount) return no('unchanged');
  if (amount === CROP_LIMIT.crew) delete g.b.cropLimits[def];
  else g.b.cropLimits[def] = amount;
  return OK;
}

function setDiet(g: Battle, id: number, diet: Diet): CommandResult {
  const { needs } = g.cfg.day.diets[diet];
  if (needs && !g.b.research.done.includes(needs)) return no('needsResearch');
  return setFor(g, id, (o) => (o.diet = diet));
}

const SHIFTS: readonly Shift[] = ['day', 'night'];
const DIETS: readonly Diet[] = ['normal', 'sparing', 'luxury'];
const ACTIVITIES: readonly Activity[] = ['normal', 'overwork', 'cure'];
/** The most tiles one command may name: a guard like the next one, more than a frame over all the ground within reach. */
const MOST_TILES = 20000;
const tilesOk = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.length <= MOST_TILES && v.every(isInt);

/** The most monsters a debug raid may have: a guard against commands no machine could run. */
const MOST_MONSTERS = 500;

export const battleHandlers: Pick<CommandHandlers, BattleCommand> = {
  'debug.raid': (ctx, cmd) => (!isInt(cmd.count) || cmd.count < 0 || cmd.count > MOST_MONSTERS ? BAD : inBattle(ctx, (g) => callRaid(g, cmd.count))),
  'debug.rescue': (ctx) => inBattle(ctx, callRescue),
  'debug.goods': (ctx, cmd) => (typeof cmd.item !== 'string' || !isInt(cmd.amount) || cmd.amount < 1 ? BAD : inBattle(ctx, (g) => giveGoods(g, cmd.item, cmd.amount))),
  'travel.set': (ctx, cmd) => (typeof cmd.moving !== 'boolean' ? BAD : inBattle(ctx, (g) => orderTravel(g, { moving: cmd.moving }))),
  'travel.go': (ctx, cmd) => (!isPlace(cmd.x) || !isPlace(cmd.y) ? BAD : inBattle(ctx, (g) => orderTravel(g, { x: cmd.x, y: cmd.y }))),
  'travel.steer': (ctx, cmd) => (!isPlace(cmd.dx) || !isPlace(cmd.dy) || (cmd.dx === 0 && cmd.dy === 0) ? BAD : inBattle(ctx, (g) => orderTravel(g, { dx: cmd.dx, dy: cmd.dy }))),
  'otter.arm': (ctx, cmd) => (!isInt(cmd.otter) || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => armOtter(g, cmd.otter, cmd.on))),
  'device.make': (ctx, cmd) => (!isInt(cmd.object) || typeof cmd.item !== 'string' ? BAD : inBattle(ctx, (g) => chooseMake(g, cmd.object, cmd.item))),
  'rack.accept': (ctx, cmd) =>
    !isInt(cmd.tile) || typeof cmd.item !== 'string' || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => setRacks(g, cmd.tile, cmd.item, cmd.on, cmd.alone === true)),
  'fuel.fill': (ctx, cmd) => (typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => fillUp(g, cmd.on))),
  'fuel.choose': (ctx, cmd) => (cmd.choice !== 'refinedFirst' && cmd.choice !== 'rawOnly' ? BAD : inBattle(ctx, (g) => chooseFuel(g, cmd.choice))),
  'generator.start': (ctx) => inBattle(ctx, startGenerator),
  'crew.choose': (ctx, cmd) =>
    inBattle(ctx, (g) => {
      const crew: unknown = cmd.crew;
      if (!isCrew(g.cfg.skills, crew, g.b.otters.length)) return BAD;
      if (ctx.world.clock.tick > 0 || g.b.otters.some((o) => o.trade !== undefined)) return no('begun');
      enter(g, crew);
      return OK;
    }),
  'lever.set': (ctx, cmd) => (typeof cmd.down !== 'boolean' ? BAD : inBattle(ctx, (g) => setLever(g, cmd.down))),
  'otter.shock': (ctx, cmd) => (!isInt(cmd.otter) || !isInt(cmd.wall) ? BAD : inBattle(ctx, (g) => orderShock(g, cmd.otter, cmd.wall))),
  'otter.charge': (ctx, cmd) => (!isInt(cmd.otter) ? BAD : inBattle(ctx, (g) => sendForCharge(g, cmd.otter))),
  'turret.aim': (ctx, cmd) => (!tilesOk(cmd.tiles) || !isInt(cmd.monster) ? BAD : inBattle(ctx, (g) => orderAim(g, cmd.tiles, cmd.monster))),
  'turret.hold': (ctx, cmd) => (!tilesOk(cmd.tiles) || !isInt(cmd.place) ? BAD : inBattle(ctx, (g) => orderPlace(g, cmd.tiles, cmd.place))),
  'otter.aim': (ctx, cmd) => (!tilesOk(cmd.otters) || !isInt(cmd.monster) ? BAD : inBattle(ctx, (g) => orderShots(g, cmd.otters, cmd.monster))),
  'otter.move': (ctx, cmd) => (!isInt(cmd.otter) || !isInt(cmd.tile) ? BAD : inBattle(ctx, (g) => moveOtter(g, cmd.otter, cmd.tile))),
  'crew.stance'(ctx, cmd) {
    if (cmd.stance !== 'post' && cmd.stance !== 'inside') return BAD;
    return inBattle(ctx, (g) => {
      g.b.stance = cmd.stance;
      for (const o of g.b.otters) {
        endRefill(o);
        o.order = -1;
        // Whoever is changing clothes finishes that first.
        if (o.outfit === 'gear' && g.b.leverDown) o.post = -1;
      }
      return OK;
    });
  },
  'build.place': (ctx, cmd) =>
    typeof cmd.def !== 'string' || !isInt(cmd.tile) || typeof cmd.turned !== 'boolean' || !['boolean', 'undefined'].includes(typeof cmd.flipped)
      ? BAD
      : placing(ctx, (g) => orderBuild(g, cmd.def, cmd.tile, cmd.turned, cmd.flipped), cmd.more === true),
  'mount.move': (ctx, cmd) => (!isInt(cmd.from) || !isInt(cmd.to) ? BAD : placing(ctx, (g) => orderMountMove(g, cmd.from, cmd.to))),
  'object.move': (ctx, cmd) =>
    !isInt(cmd.object) || !isInt(cmd.tile) || typeof cmd.turned !== 'boolean' || !['boolean', 'undefined'].includes(typeof cmd.flipped)
      ? BAD
      : placing(ctx, (g) => orderObjectMove(g, cmd.object, cmd.tile, cmd.turned, cmd.flipped)),
  'demolish.order': (ctx, cmd) => (!isInt(cmd.tile) || !isMore(cmd.more) ? BAD : placing(ctx, (g) => orderDemolish(g, cmd.tile), cmd.more === true)),
  'repair.order': (ctx, cmd) => (!isInt(cmd.tile) || ![undefined, 'base', 'mount'].includes(cmd.part) ? BAD : placing(ctx, (g) => orderRepair(g, cmd.tile, cmd.part))),
  'rebuild.set': (ctx, cmd) => (typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => setRebuild(g, cmd.on))),
  'target.set': (ctx, cmd) =>
    typeof cmd.item !== 'string' || !isInt(cmd.amount) || cmd.amount < 0 || !WAYS.includes(cmd.way) ? BAD : inBattle(ctx, (g) => setTarget(g, cmd.item, cmd.way, cmd.amount)),
  'target.pause': (ctx, cmd) => (typeof cmd.item !== 'string' || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => pauseTarget(g, cmd.item, cmd.on))),
  'device.power': (ctx, cmd) => (!isInt(cmd.object) || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => switchDevice(g, cmd.object, cmd.on))),
  'research.choose': (ctx, cmd) => (typeof cmd.project !== 'string' ? BAD : inBattle(ctx, (g) => chooseProject(g, cmd.project))),
  'research.line': (ctx, cmd) => (typeof cmd.project !== 'string' || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => lineUp(g, cmd.project, cmd.on))),
  'otter.mark': (ctx, cmd) => (!isInt(cmd.otter) ? BAD : inBattle(ctx, (g) => markOtter(g, cmd.otter, cmd.column, cmd.mark))),
  'otter.shift': (ctx, cmd) =>
    !isInt(cmd.otter) || !SHIFTS.includes(cmd.shift) ? BAD : inBattle(ctx, (g) => setFor(g, cmd.otter, (o) => (o.shift = cmd.shift))),
  'otter.diet': (ctx, cmd) => (!isInt(cmd.otter) || !DIETS.includes(cmd.diet) ? BAD : inBattle(ctx, (g) => setDiet(g, cmd.otter, cmd.diet))),
  'otter.activity': (ctx, cmd) => (!isInt(cmd.otter) || !ACTIVITIES.includes(cmd.activity) ? BAD : inBattle(ctx, (g) => setActivity(g, cmd.otter, cmd.activity))),
  'otter.do': (ctx, cmd) => (!isInt(cmd.otter) || !isInt(cmd.tile) ? BAD : inBattle(ctx, (g) => orderErrand(g, cmd.otter, cmd.tile))),
  'otter.stop': (ctx, cmd) =>
    !isInt(cmd.otter)
      ? BAD
      : inBattle(ctx, (g) => {
          const reason = orderStop(g, cmd.otter);
          return reason ? { ok: false, reason } : OK;
        }),
  'otter.help': (ctx, cmd) =>
    !isInt(cmd.otter) || !isInt(cmd.patient)
      ? BAD
      : inBattle(ctx, (g) => {
          const why = orderHelp(g, cmd.otter, cmd.patient);
          const o = g.b.otters.find((x) => x.id === cmd.otter);
          if (!why && o) endRefill(o);
          return why ? no(why) : OK;
        }),
  'crop.mark': (ctx, cmd) => 
    !tilesOk(cmd.tiles) || typeof cmd.def !== 'string' || !isMore(cmd.more) ? BAD : placing(ctx, (g) => orderCrops(g, cmd.tiles, cmd.def), cmd.more === true),
  'dig.mark': (ctx, cmd) => (!tilesOk(cmd.tiles) || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => markDig(g, cmd.tiles, cmd.on))),
  'crop.limit': (ctx, cmd) => (typeof cmd.def !== 'string' || !isInt(cmd.amount) || cmd.amount < CROP_LIMIT.endless ? BAD : inBattle(ctx, (g) => setCropLimit(g, cmd.def, cmd.amount))),
  'crop.power': (ctx, cmd) => (!tilesOk(cmd.tiles) || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => switchCrops(g, cmd.tiles, cmd.on))),
  'crop.harvest': (ctx, cmd) => (!tilesOk(cmd.tiles) || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, (g) => orderHarvest(g, cmd.tiles, cmd.on))),
  'module.place': (ctx, cmd) => (!isInt(cmd.tile) ? BAD : placing(ctx, (g) => placeModule(g, cmd.tile))),
  'generator.upgrade': (ctx) => placing(ctx, orderUpgrade),
  'order.undo': (ctx) => inBattle(ctx, undo),
  'job.cancel': (ctx, cmd) => (!isInt(cmd.job) || !isMore(cmd.more) ? BAD : inBattle(ctx, (g) => callingOff(g, cmd.job, cmd.more === true))),
};
