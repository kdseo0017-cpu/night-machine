/**
 * Driving: anchored or moving, with a few seconds in between. The machine stays on its map tiles; every whole tile it
 * drives, the ground outside passes one tile toward smaller x, and with it every monster that is on its feet there.
 * Monsters that hold on to the hull, push behind those that do, or are inside move along with the machine.
 */
import type { CommandResult } from '../../core/types';
import { halt, ticks, type Battle, type Board } from './battle';
import { layGround } from './derive';
import { hasFuel } from './devices';
import { forgetGround, leaveBehind, outsiders } from './outside';
import type { Monster, Travel } from './types';

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });

/** The way the machine drives. */
export function heading(_: Battle['b']): readonly [number, number] {
  return [1, 0];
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
  if (moving) {
    clearLane(g);
    setPhase(g, 'folding', foldTicks(g));
  } else setPhase(g, 'lowering', travel.phase === 'folding' ? Math.max(1, Math.round((lower * (fold - travel.left)) / fold)) : lower);
}

/** The lane grows with the machine: from now on no rock stands in the way of a module joined since the last drive. */
function clearLane(g: Battle): void {
  const { b, d } = g;
  const to = { from: Math.min(b.lane.from, d.box.y), to: Math.max(b.lane.to, d.box.y + d.box.h) };
  if (to.from === b.lane.from && to.to === b.lane.to) return;
  b.lane = to;
  layGround(d, b, g.config);
}

/** Does the machine drive, or is it about to (`moving`)? Or does it stand, or is about to? */
export function isBound({ phase, leaving }: Travel, moving: boolean): boolean {
  return (phase === 'moving' || phase === 'folding' || leaving) === moving;
}

/** Calls everybody in before the anchors fold, or calls that off again. */
function setLeaving(g: Battle, on: boolean): void {
  g.b.travel.leaving = on;
  g.ctx.emit({ type: 'travel.leaving', on });
}

/** The player departs or anchors. */
export function setTravel(g: Battle, moving: boolean): CommandResult {
  if (isBound(g.b.travel, moving)) return no('unchanged');
  if (moving && g.b.leverDown) return no('leverDown');
  if (moving && !hasFuel(g)) return no('noFuel');
  // The machine never leaves with an otter outside: the anchors wait for the last one [director 2026-12-23].
  if (moving && outsiders(g).length > 0) setLeaving(g, true);
  else if (!moving && g.b.travel.leaving) setLeaving(g, false);
  else turn(g, moving);
  return OK;
}

/** The machine is to stand: the lever went down, or the fuel ran out. */
export function anchorNow(g: Battle): void {
  if (g.b.travel.leaving) setLeaving(g, false);
  else if (isBound(g.b.travel, true)) turn(g, false);
}

/** One tick of folding, driving or lowering, on the real clock. */
export function runTravel(g: Battle): void {
  const { travel } = g.b;
  if (travel.phase === 'anchored') {
    if (!travel.leaving || outsiders(g).length > 0) return;
    setLeaving(g, false);
    return turn(g, true);
  }
  if (travel.phase !== 'moving') {
    travel.left--;
    if (travel.left > 0) return;
    if (travel.phase === 'folding') leaveBehind(g);
    setPhase(g, travel.phase === 'folding' ? 'moving' : 'anchored', 0);
    return;
  }
  const before = Math.floor(travel.gone / 1000);
  travel.gone += Math.round((g.cfg.travel.speed * 1000) / g.config.tickRate);
  const tiles = Math.floor(travel.gone / 1000) - before;
  for (let i = 0; i < tiles; i++) passGround(g);
}

/** Does the ground carry this monster away? Not one that holds on, stands in a crowd, or is on the machine. */
export function onGround(g: { b: Battle['b']; d: Battle['d'] }, m: Monster): boolean {
  return m.role === 'walk' && g.d.deck[m.y * g.d.width + m.x] !== 1 && g.d.deck[m.toY * g.d.width + m.toX] !== 1;
}

/** The ground moves on by one tile. */
function passGround(g: Battle): void {
  const { b, d } = g;
  const carried = b.monsters.filter((m) => onGround(g, m));
  forgetGround(g);
  layGround(d, b, g.config);
  for (const m of carried) {
    if (d.deck[m.y * d.width + m.x - 1] === 1 || d.deck[m.toY * d.width + m.toX - 1] === 1) {
      // The bow has caught up with it: it holds on where it stands.
      halt(m);
      continue;
    }
    m.x--;
    m.toX--;
    if (m.x >= 1 && m.toX >= 1) continue;
    // Left behind past the edge of the map: it comes on from there.
    m.x = 1;
    for (let k = 0; k < d.height; k++) {
      const y = [m.y + k, m.y - k].find((v) => v >= 1 && v < d.height - 1 && d.outWalk[v * d.width + 1] === 1);
      if (y === undefined) continue;
      m.y = y;
      break;
    }
    halt(m);
  }
}
