/**
 * The dark era (docs/DECISIONS.md, 2026-12-22, addenda 5 and 6): its warnings and the fuel it takes, the monsters it
 * swallows, the grace while the machine stands still, and the light. The screen reacts to the events; nothing here waits for it.
 */
import type { Battle, Board } from './battle';
import { ticks } from './battle';
import { calendarTick, hourTicks, skyAt, type Sky } from './calendar';
import { readFuel, standingShare } from './devices';
import { tellAboutFood } from './food';
import { endRaid } from './raid';
import { foldTicks, goalOf, isBound, ticksToGoal } from './travel';

/** Everything that hangs on the time of day. Every moment comes exactly once. */
export function runEra(g: Battle): void {
  const { b, cfg, config, ctx } = g;
  const now = calendarTick(b, ctx.world.clock);
  const sky = skyAt(config, now);
  const hour = hourTicks(config);
  if (sky.hour === cfg.time.wake) {
    b.signalLog.push(Math.round(b.signal));
    ctx.emit({ type: 'day.dawn', day: sky.day });
  }
  if (!cfg.era.on) return;
  tellAboutFood(g, sky);
  const { store, elsewhere } = readFuel(g);
  // Until the warning the generator burns on.
  const goal = fuelGoal(cfg) + standingShare(g) * (cfg.era.noticeHours - cfg.era.warningHours);
  if (sky.toDark === cfg.era.noticeHours * hour && store + elsewhere < goal) ctx.emit({ type: 'era.notice' });
  if (sky.toDark === cfg.era.warningHours * hour) ctx.emit({ type: 'era.warning' });
  if (sky.dark && !b.era.dark) startDark(g);
  else if (!sky.dark && b.era.dark) startLight(g);
  if (!b.era.dark) return;
  if (sky.toLight === cfg.era.warningHours * hour) ctx.emit({ type: 'era.lightSoon' });

  // Once said, it is said again only after there was clearly enough in between.
  const spare = store + elsewhere - sky.toLight / hour;
  if (spare < 0 && !b.era.short) ctx.emit({ type: 'era.short' });
  if (spare < 0) b.era.short = true;
  else if (spare >= cfg.era.shortAgainHours) b.era.short = false;

  if (b.travel.phase === 'moving') {
    b.era.grace = -1;
    return;
  }
  if (b.era.grace < 0) {
    b.era.grace = ticks(config, cfg.era.graceSeconds);
    ctx.emit({ type: 'era.grace', ticks: standLeft(g) });
    return;
  }
  b.era.grace--;
  b.era.credit--;
  if (standLeft(g) <= 0) ctx.end('lose', 'battle.lose.swallowed');
}

/**
 * While the machine stands in the dark: ticks until it is swallowed. A stretch has its own limit and the whole dark era
 * another [director]; folding and lowering the anchor count as standing.
 */
export function standLeft({ b }: Board): number {
  return Math.min(b.era.grace, b.era.credit);
}

/**
 * While the machine stands in the dark: ticks in which pressing depart still saves it; 0 = too late. The screen counts
 * these down, not the end of the grace (docs/design/raids-screen.md, 1.6.6).
 */
export function departLeft(g: Board): number {
  const stand = standLeft(g);
  const { travel } = g.b;
  const down = Math.max(0, stand - ticks(g.config, g.cfg.travel.foldSeconds));
  if (travel.phase !== 'lowering' || down >= travel.left) return down;
  // The anchor would reach the ground too late to come up again: until then every tick lengthens the way back.
  let left = 0;
  while (left < travel.left && stand - left > foldTicks({ ...g, b: { ...g.b, travel: { ...travel, left: travel.left - left } } })) left++;
  return left;
}

/** Hours of driving to have aboard for the dark era: all of it, and the hours between the warning and its beginning. */
export function fuelGoal({ era, time }: Board['cfg']): number {
  return era.darkDays * time.hoursPerDay + era.warningHours;
}

/**
 * Will the fuel aboard not last until the light (docs/design/raids-screen.md, 1.8)? Looked at in the dark, and from a day
 * before it, whether the machine drives or stands; what the generator burns until then is counted. `told` = it did not when last looked at: then it takes some hours more.
 */
export function fuelFallsShort(g: Board, sky: Sky, told: boolean): boolean {
  const { era, time } = g.cfg;
  if (sky.dark) return g.b.era.short;
  if (!era.on || sky.toDark > era.noticeHours * hourTicks(g.config)) return false;
  const { store, elsewhere } = readFuel(g);
  return store + elsewhere < era.darkDays * time.hoursPerDay + (standingShare(g) * sky.toDark) / hourTicks(g.config) + (told ? era.shortAgainHours : 0);
}

export interface FuelPlan {
  /** Hours of driving aboard. */
  have: number;
  /** Hours to have, and what they are for. */
  need: number;
  /**
   * `goal` = the dark era and the hours before it; `driving` = all the way to the light without a stop; `last` = from
   * the last moment before the dark; `light` = the rest of the dark era.
   */
  needFor: 'goal' | 'driving' | 'last' | 'light';
  /**
   * What to do about the coming dark, if anything: `leave` now, with fuel to spare; `wait` for `ticks` until there will
   * be some to spare; `tight` = it suffices, but no waiting spares any: leave between `from` and `ticks` from now;
   * `short` = too little fuel even at the last moment, which is `ticks` away. While the machine
   * drives: `anchor` = only standing still until shortly before the dark saves enough; `anchorDig` = not even that, so
   * it must stand and dig.
   */
  advice: 'leave' | 'wait' | 'tight' | 'short' | 'anchor' | 'anchorDig' | null;
  ticks: number;
  from: number;
}

/**
 * Fuel against the way to the light. Driving burns much more of it than standing, so a machine that leaves early needs
 * more. Folding is counted as if the engine burnt fuel: a few seconds to spare. Before a machine leaves it is to have more to spare
 * than that (`era.spareHours`); one that is on its way is measured without it.
 */
export function fuelPlan(g: Board, sky: Sky): FuelPlan {
  const { b, cfg, config } = g;
  const { era, travel } = cfg;
  const hour = hourTicks(config);
  const { store, elsewhere } = readFuel(g);
  const have = store + elsewhere;
  if (sky.dark) return { have, need: sky.toLight / hour, needFor: 'light', advice: null, ticks: 0, from: 0 };
  const fold = ticks(config, travel.foldSeconds);
  const dark = era.darkDays * cfg.time.hoursPerDay;
  const share = standingShare(g);
  /** Hours of driving that it takes with so many ticks of driving before the dark, if it stands until then. */
  const needs = (ticks: number): number => dark + (ticks + share * Math.max(0, sky.toDark - ticks)) / hour;
  const now = needs(sky.toDark);
  const last = needs(fold);
  if (isBound(b.travel, true)) {
    // Until it rolls the engine burns nothing.
    const still = b.travel.phase === 'moving' ? 0 : b.travel.phase === 'folding' ? b.travel.left : fold;
    // Far from the dark nobody means to drive all the way there.
    if (sky.toDark > era.noticeHours * hour) return { have, need: fuelGoal(cfg), needFor: 'goal', advice: null, ticks: 0, from: 0 };
    // With a goal it reaches in the light it stands there again until shortly before the dark. Slightly later it would drive on.
    const trip = goalOf(b.travel) ? ticksToGoal(g) + still : Infinity;
    const stands = sky.toDark - trip;
    if (stands > era.warningHours * hour) return { have, need: fuelGoal(cfg), needFor: 'goal', advice: null, ticks: 0, from: 0 };
    const total = stands > fold + ticks(config, travel.lowerSeconds) ? needs(fold + ticksToGoal(g)) : now;
    // Later than this there is no time to stop and be rolling again. It is also later than the last call to leave.
    const worth = sky.toDark > fold + Math.max(ticks(config, travel.lowerSeconds), ticks(config, era.lastCallSeconds));
    return { have, need: total, needFor: 'driving', advice: !worth || have + ((1 - share) * still) / hour >= total ? null : have >= last ? 'anchor' : 'anchorDig', ticks: 0, from: 0 };
  }
  if (sky.toDark > era.warningHours * hour) return { have, need: fuelGoal(cfg), needFor: 'goal', advice: null, ticks: 0, from: 0 };
  const left = Math.max(0, sky.toDark - fold);
  // Each hour that it stands spares what the engine would have burnt. The slack keeps the count from stumbling over what dividing may have lost.
  const until = (hours: number): number => Math.max(0, Math.ceil(((hours - have) / (1 - share)) * hour - 1e-6));
  if (have >= now + era.spareHours || left === 0) return { have, need: last, needFor: 'last', advice: 'leave', ticks: left, from: 0 };
  if (have >= last + era.spareHours) return { have, need: last, needFor: 'last', advice: 'wait', ticks: until(now + era.spareHours), from: 0 };
  if (have >= last) return { have, need: last, needFor: 'last', advice: 'tight', ticks: left, from: until(now) };
  return { have, need: last, needFor: 'last', advice: left <= ticks(config, era.lastCallSeconds) ? 'leave' : 'short', ticks: left, from: 0 };
}

/** The dark takes every monster, inside too. They are gone at once; the screen lets them fade. */
function startDark(g: Battle): void {
  const { b, d } = g;
  b.era.dark = true;
  b.era.credit = ticks(g.config, g.cfg.era.creditSeconds);
  const swallowed = b.monsters.map((m) => ({ x: m.x, y: m.y }));
  b.monsters.length = 0;
  b.places.length = 0;
  d.byId.clear();
  for (const t of d.stood) d.standing[t] = -1;
  d.stood.length = 0;
  endRaid(g, false);
  g.ctx.emit({ type: 'era.dark', standing: b.travel.phase !== 'moving', swallowed });
}

function startLight(g: Battle): void {
  const { era } = g.b;
  era.dark = false;
  era.grace = -1;
  era.credit = 0;
  era.short = false;
  era.survived++;
  g.ctx.emit({ type: 'era.light', survived: era.survived });
}
