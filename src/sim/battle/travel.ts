/**
 * Driving: anchored or moving, with a few seconds in between, in which its turrets are silent. The lever has no say in it: the
 * machine drives, starts and anchors with it up or down [director 2026-12-26]. It stays on its map tiles and never turns; it
 * drives along a straight line in steps from tile to tile, and with every step the ground outside passes one tile the
 * other way, and with it every monster that is on its feet there. Monsters that hold on to the hull, push behind those
 * that do, or are inside move along with the machine. A shell in the air belongs to the one or the other (guns.ts).
 */
import type { CommandResult } from '../../core/types';
import type { TileIndex } from '../map/types';
import { DIAGONAL_STEP, STRAIGHT_STEP } from '../pathfinding/types';
import { halt, ticks, type Battle, type Board } from './battle';
import { shutsOff } from './bunker';
import { calendarTick, hourTicks, skyAt, type Sky } from './calendar';
import { layGround } from './derive';
import { fuelAtHand, hasFuel, readFuel } from './devices';
import { crushRocks, findAgain, leaveBehind, outsiders, unmarkUnder } from './outside';
import type { Monster, Travel } from './types';

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });

/** The way the machine drives, or drove last. */
export function heading({ travel: { step } }: Battle['b']): readonly [number, number] {
  return [step.dx, step.dy];
}

export function setPhase(g: Battle, phase: Travel['phase'], left: number): void {
  g.b.travel.phase = phase;
  g.b.travel.left = left;
  g.ctx.emit({ type: 'travel.changed', phase });
}

/** Ticks from pressing depart to rolling. While the anchor is still going down, only the way it has come goes back. */
export function foldTicks({ b: { travel }, cfg, config }: Board): number {
  const fold = ticks(config, cfg.travel.foldSeconds);
  const lower = ticks(config, cfg.travel.lowerSeconds);
  return travel.phase === 'lowering' ? Math.max(1, Math.round((fold * (lower - travel.left)) / lower)) : fold;
}

/** Turns toward driving or toward the anchor. Half way there, going back takes as long as it took so far. */
function turn(g: Battle, moving: boolean): void {
  const { travel } = g.b;
  const fold = ticks(g.config, g.cfg.travel.foldSeconds);
  const lower = ticks(g.config, g.cfg.travel.lowerSeconds);
  if (moving) return setPhase(g, 'folding', foldTicks(g));
  travel.way = null;
  setPhase(g, 'lowering', travel.phase === 'folding' ? Math.max(1, Math.round((lower * (fold - travel.left)) / fold)) : lower);
}

/** Does the machine drive, or is it about to (`moving`)? Or does it stand, or is about to? */
export function isBound({ phase, leaving }: Travel, moving: boolean): boolean {
  return (phase === 'moving' || phase === 'folding' || leaving) === moving;
}

/** Does it stand only until somebody has brought fuel, with a way still to go? */
export function awaitsFuel(travel: Travel): boolean {
  return travel.way !== null && !isBound(travel, true);
}

/** In a raid a machine that ran dry goes on only at the player's order: folding costs seconds in which no turret fires [ops 2026-12-26, for testing]. */
function awaitsOrder(g: Board): boolean {
  return g.b.raid !== null && awaitsFuel(g.b.travel);
}

/** Does the anchor fold or go down? In these seconds no turret fires; otters do [director 2026-12-26]. */
export function anchorMoves({ phase }: Travel): boolean {
  return phase === 'folding' || phase === 'lowering';
}

/** Calls everybody in before the anchors fold, or calls that off again. */
function setLeaving(g: Battle, on: boolean): void {
  g.b.travel.leaving = on;
  g.ctx.emit({ type: 'travel.leaving', on });
}

// ------------------------------------------------------------------------------------------------
// The way
// ------------------------------------------------------------------------------------------------

/** Where the machine is once the step under way is done: from there every new way begins. */
export function nextStop({ x, y, step }: Travel): { x: number; y: number } {
  return step.done > 0 ? { x: x + step.dx, y: y + step.dy } : { x, y };
}

/** Where the way leads, or null when it leads nowhere or has no end. */
export function goalOf({ way }: Travel): { x: number; y: number } | null {
  return way && !way.on ? { x: way.x + way.dx, y: way.y + way.dy } : null;
}

/** How far a straight way is after some steps along its longer side, along one side. Halves always go the same way. */
function along(side: number, made: number, steps: number): number {
  return Math.floor((2 * made * side + steps) / (2 * steps));
}

/** Thousandths of a tile the machine drives for a way: slanting steps are longer, as for all who walk. */
export function lengthOf(dx: number, dy: number): number {
  const [long, short] = [Math.max(Math.abs(dx), Math.abs(dy)), Math.min(Math.abs(dx), Math.abs(dy))];
  return (long - short) * stepLength(1, 0) + short * stepLength(1, 1);
}

function stepLength(dx: number, dy: number): number {
  return dx !== 0 && dy !== 0 ? (1000 * DIAGONAL_STEP) / STRAIGHT_STEP : 1000;
}

/** Ticks of driving left to the goal, or 0 without one. */
export function ticksToGoal({ b: { travel }, cfg, config }: Board): number {
  const goal = goalOf(travel);
  if (!goal) return 0;
  const { step } = travel;
  const from = nextStop(travel);
  const under = step.done > 0 ? stepLength(step.dx, step.dy) - step.done : 0;
  return Math.ceil(((lengthOf(goal.x - from.x, goal.y - from.y) + under) * config.tickRate) / (1000 * cfg.travel.speed));
}

/** Has the machine the fuel aboard for the way from where it is to there? */
export function reaches(g: Board, x: number, y: number): boolean {
  const from = nextStop(g.b.travel);
  const { store, elsewhere } = readFuel(g);
  return lengthOf(x - from.x, y - from.y) / 1000 / g.cfg.travel.speed <= (store + elsewhere) * g.cfg.time.hourSeconds;
}

function skyNow(g: Battle): Sky {
  return skyAt(g.config, calendarTick(g.b, g.ctx.world.clock));
}

/** Is it dark, or so near to it that the anchors could not go down and up again before? */
function noRest(g: Board, sky: Sky): boolean {
  return sky.dark || sky.toDark <= ticks(g.config, g.cfg.travel.lowerSeconds + g.cfg.travel.foldSeconds);
}

/** At the goal in the dark: on along the same direction. */
function goBeyond(travel: Travel, way: NonNullable<Travel['way']>): void {
  way.on = true;
  // A way of no length has no direction: it keeps the one it had.
  if (way.dx === 0 && way.dy === 0) ({ dx: way.dx, dy: way.dy } = travel.course);
}

/** Begins the next step of the way. False = the machine is where it was to go, and stops there; in the dark it goes on. */
function aim(g: Battle): boolean {
  const { travel } = g.b;
  const { way } = travel;
  if (!way) return false;
  const steps = Math.max(Math.abs(way.dx), Math.abs(way.dy));
  if (way.made >= steps && !way.on) {
    if (!noRest(g, skyNow(g))) return false;
    goBeyond(travel, way);
  }
  const all = Math.max(Math.abs(way.dx), Math.abs(way.dy));
  const dx = along(way.dx, way.made + 1, all) - along(way.dx, way.made, all);
  const dy = along(way.dy, way.made + 1, all) - along(way.dy, way.made, all);
  // In the dark nothing stops it.
  if (!noRest(g, skyNow(g)) && shutsOff(g, travel, { x: travel.x + dx, y: travel.y + dy })) return false;
  way.made++;
  travel.step.dx = dx;
  travel.step.dy = dy;
  return true;
}

/** The last place on the straight way to a goal to which the machine may go: it stops before the monsters around a bunker (./bunker.ts, `shutsOff`), but for nothing in the dark. */
export function goalBefore(g: Board, sky: Sky, x: number, y: number): { x: number; y: number } {
  const from = nextStop(g.b.travel);
  if (!g.b.rescue.signal || noRest(g, sky)) return { x, y };
  const [dx, dy] = [x - from.x, y - from.y];
  const all = Math.max(Math.abs(dx), Math.abs(dy));
  let last = from;
  for (let made = 1; made <= all; made++) {
    const next = { x: from.x + along(dx, made, all), y: from.y + along(dy, made, all) };
    if (shutsOff(g, last, next)) return last;
    last = next;
  }
  return last;
}

/** Why a machine that stands cannot set out at all, or null. */
function startProblem(g: Board): string | null {
  if (isBound(g.b.travel, true)) return null;
  return hasFuel(g) ? null : 'noFuel';
}

/** Sets out on a way, or takes it instead of the one it is on. */
function take(g: Battle, dx: number, dy: number, on: boolean): CommandResult {
  const { travel } = g.b;
  const problem = startProblem(g);
  if (problem) return no(problem);
  travel.way = { ...nextStop(travel), dx: dx + 0, dy: dy + 0, made: 0, on };
  if (dx !== 0 || dy !== 0) travel.course = { dx: dx + 0, dy: dy + 0 };
  if (!isBound(travel, true)) setOut(g);
  return OK;
}

/** The machine never leaves with an otter outside: the anchors wait for the last one [director 2026-12-23]. */
function setOut(g: Battle): void {
  if (outsiders(g).length > 0) setLeaving(g, true);
  else turn(g, true);
}

/** Is this where the machine is, or comes to in a moment? */
function isHere(travel: Travel, x: number, y: number): boolean {
  const next = nextStop(travel);
  return (travel.x === x && travel.y === y) || (next.x === x && next.y === y);
}

/** Why the machine does not set out for a place, or null: it is there already, or its fuel does not reach. In the dark it only has to get away. */
export function goalProblem(g: Board, sky: Sky, toX: number, toY: number): string | null {
  const { travel } = g.b;
  const { x, y } = goalBefore(g, sky, toX, toY);
  const goal = goalOf(travel);
  if (goal?.x === x && goal.y === y && !awaitsOrder(g)) return 'unchanged';
  // Pointing at the machine itself means to stop there. In the dark it does not stop.
  if (isHere(travel, x, y)) return travel.way && !noRest(g, sky) ? null : 'unchanged';
  return startProblem(g) ?? (!noRest(g, sky) && !reaches(g, x, y) ? 'fuelShort' : null);
}

/** The player points at a place. */
export function setGoal(g: Battle, toX: number, toY: number): CommandResult {
  const from = nextStop(g.b.travel);
  const { x, y } = goalBefore(g, skyNow(g), toX, toY);
  if (isHere(g.b.travel, x, y)) {
    anchorNow(g);
    return OK;
  }
  return take(g, x - from.x, y - from.y, false);
}

/** The player gives a direction. */
export function steer(g: Battle, dx: number, dy: number): CommandResult {
  return take(g, dx, dy, true);
}

/** Why an order to drive or to stop changes nothing, or null. Asked before anything is touched. */
export function orderProblem(g: Battle, order: { x: number; y: number } | { dx: number; dy: number } | { moving: boolean }): string | null {
  const { travel } = g.b;
  if ('x' in order) return goalProblem(g, skyNow(g), order.x, order.y);
  if ('moving' in order) return isBound(travel, order.moving) && !(awaitsFuel(travel) && !order.moving) ? 'unchanged' : order.moving ? startProblem(g) : null;
  const { way } = travel;
  return way?.on && way.dx === order.dx && way.dy === order.dy && !awaitsOrder(g) ? 'unchanged' : startProblem(g);
}

/** The player departs in the direction the machine last had, or has it go on with the way it kept when the fuel ran out in a raid, or anchors. */
export function setTravel(g: Battle, moving: boolean): CommandResult {
  const { dx, dy } = g.b.travel.course;
  if (moving && awaitsOrder(g)) {
    setOut(g);
    return OK;
  }
  if (moving) return take(g, dx, dy, true);
  anchorNow(g);
  return OK;
}

/** The machine is to stand. */
export function anchorNow(g: Battle): void {
  const { travel } = g.b;
  if (travel.leaving) setLeaving(g, false);
  else if (isBound(travel, true)) turn(g, false);
  travel.way = null;
}

/** The generator is empty. The machine stands, but it does not forget its goal; in the dark not its direction either. */
export function runDry(g: Battle): void {
  const { travel } = g.b;
  const { way } = travel;
  anchorNow(g);
  if (!way) return;
  const arrives = !way.on && way.made >= Math.max(Math.abs(way.dx), Math.abs(way.dy));
  const dark = noRest(g, skyNow(g));
  if ((way.on || arrives) && !dark) return;
  if (arrives) goBeyond(travel, way);
  travel.way = way;
}

/** Is there enough in the generator again to go on: for the rest of the way, or until somebody can bring more? In the dark any piece will do. */
function goesOn(g: Battle): boolean {
  if (!hasFuel(g)) return false;
  const rest = ticksToGoal(g) / hourTicks(g.config);
  return noRest(g, skyNow(g)) || readFuel(g).store >= Math.min(rest, g.cfg.fuel.urgentHours) || !fuelAtHand(g);
}

// ------------------------------------------------------------------------------------------------
// Rolling
// ------------------------------------------------------------------------------------------------

/** One tick of folding, driving or lowering, on the real clock. */
export function runTravel(g: Battle): void {
  const { travel } = g.b;
  if (!awaitsFuel(travel)) delete travel.fueled;
  else if (goesOn(g)) {
    if (!g.b.raid) {
      delete travel.fueled;
      return setOut(g);
    }
    if (!travel.fueled) {
      travel.fueled = true;
      g.ctx.emit({ type: 'travel.fueled' });
    }
  }
  if (travel.phase === 'anchored') {
    if (!travel.leaving || outsiders(g).length > 0) return;
    setLeaving(g, false);
    return turn(g, true);
  }
  if (travel.phase === 'moving') {
    if ((travel.step.done === 0 && !aim(g)) || !roll(g)) turn(g, false);
    return;
  }
  // The last step before a stop is still driven to its end: the machine always stands on whole tiles.
  if (travel.step.done > 0) roll(g);
  travel.left--;
  if (travel.left > 0) return;
  if (travel.phase === 'folding') {
    leaveBehind(g);
    return setPhase(g, 'moving', 0);
  }
  while (travel.step.done > 0) roll(g);
  setPhase(g, 'anchored', 0);
  findAgain(g);
}

/** Drives on for one tick. False = it has come to the end of its way. */
function roll(g: Battle): boolean {
  const { travel } = g.b;
  const { step } = travel;
  const by = Math.round((g.cfg.travel.speed * 1000) / g.config.tickRate);
  travel.gone += by;
  step.done += by;
  for (;;) {
    const over = step.done - stepLength(step.dx, step.dy);
    if (over < 0) return true;
    step.done = 0;
    passGround(g);
    // With nothing over, the next step begins with the next tick.
    if (over === 0 || travel.phase !== 'moving') return true;
    if (!aim(g)) return false;
    step.done = over;
  }
}

/** Does the ground carry this monster away? Not one that holds on, stands in a crowd, or is on the machine. */
export function onGround(g: { b: Battle['b']; d: Battle['d'] }, m: Monster): boolean {
  return m.role === 'walk' && g.d.deck[m.y * g.d.width + m.x] !== 1 && g.d.deck[m.toY * g.d.width + m.toX] !== 1;
}

/** The ground moves on by the step that was driven. */
function passGround(g: Battle): void {
  const { b, d } = g;
  const { dx, dy } = b.travel.step;
  const by = dy * d.width + dx;
  const carried = b.monsters.filter((m) => onGround(g, m));
  b.travel.x += dx;
  b.travel.y += dy;
  for (const s of b.shells) {
    if (!s.ground) continue;
    s.x -= dx;
    s.y -= dy;
  }
  crushRocks(g);
  unmarkUnder(g);
  layGround(d, b, g.config);
  const shut = (t: TileIndex): boolean => d.deck[t] === 1 || d.enclosed[t] === 1;
  for (const m of carried) {
    if (shut(m.y * d.width + m.x - by) || shut(m.toY * d.width + m.toX - by)) {
      // The bow has caught up with it, or a corner of the hull that it would be carried in behind: it holds on where it stands.
      halt(m);
      continue;
    }
    m.x -= dx;
    m.toX -= dx;
    m.y -= dy;
    m.toY -= dy;
    if (![m.x, m.toX].every((x) => x >= 1 && x < d.width - 1) || ![m.y, m.toY].every((y) => y >= 1 && y < d.height - 1)) comeBack(g, m);
  }
}

/** Left behind past the edge of the map, a monster comes on from the nearest ground there. */
function comeBack({ d }: Battle, m: Monster): void {
  const x = Math.min(d.width - 2, Math.max(1, m.x));
  const y = Math.min(d.height - 2, Math.max(1, m.y));
  m.x = x;
  m.y = y;
  for (let k = 0; k < Math.max(d.width, d.height); k++) {
    const free = [[x, y + k], [x, y - k], [x + k, y], [x - k, y]].find(([tx, ty]) => tx! >= 1 && ty! >= 1 && tx! < d.width - 1 && ty! < d.height - 1 && d.outWalk[ty! * d.width + tx!] === 1);
    if (!free) continue;
    [m.x, m.y] = free as [number, number];
    break;
  }
  halt(m);
}
