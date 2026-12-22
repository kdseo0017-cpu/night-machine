/**
 * The dark era (docs/DECISIONS.md, 2026-12-22, addenda 5 and 6): its warnings and the fuel it takes, the monsters it
 * swallows, the grace while the machine stands still, and the light. The screen reacts to the events; nothing here waits for it.
 */
import type { Battle, Board } from './battle';
import { ticks } from './battle';
import { calendarTick, hourTicks, skyAt, type Sky } from './calendar';
import { readFuel } from './devices';
import { tellAboutFood } from './food';
import { endRaid } from './raid';
import { isBound } from './travel';

/** Everything that hangs on the time of day. Runs on the colony clock, which gives every moment exactly once. */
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
  if (sky.toDark === cfg.era.noticeHours * hour && store + elsewhere < fuelGoal(cfg)) ctx.emit({ type: 'era.notice' });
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
 * While the machine stands in the dark: ticks in which departing from a full stop still saves it; 0 = too late. The
 * screen counts these down, not the end of the grace (docs/design/raids-screen.md, 1.6.6).
 */
export function departLeft(g: Board): number {
  return Math.max(0, standLeft(g) - ticks(g.config, g.cfg.travel.foldSeconds));
}

/** Hours of driving to have aboard for the dark era: all of it, and the hours between the warning and its beginning. */
export function fuelGoal({ era, time }: Board['cfg']): number {
  return era.darkDays * time.hoursPerDay + era.warningHours;
}

export interface FuelPlan {
  /** Hours of driving aboard. */
  have: number;
  /** Hours it takes to reach the light from here. */
  need: number;
  /**
   * What to do about the coming dark, if anything: `leave` now; `wait` for `ticks`, since leaving now would use up fuel
   * that is needed later; `short` = too little fuel even at the last moment, which is `ticks` away; `anchor` = the
   * machine drives, and only standing still until shortly before the dark saves enough.
   */
  advice: 'leave' | 'wait' | 'short' | 'anchor' | null;
  ticks: number;
}

/**
 * Fuel against the way to the light. Driving burns it now, standing does not, so a machine that leaves early needs
 * more. Folding is counted as if it burnt fuel: a few seconds to spare.
 */
export function fuelPlan(g: Board, sky: Sky): FuelPlan {
  const { b, cfg, config } = g;
  const { era, travel } = cfg;
  const hour = hourTicks(config);
  const { store, elsewhere } = readFuel(g);
  const have = store + elsewhere;
  if (sky.dark) return { have, need: sky.toLight / hour, advice: null, ticks: 0 };
  const fold = ticks(config, travel.foldSeconds);
  const dark = era.darkDays * cfg.time.hoursPerDay;
  const now = dark + sky.toDark / hour;
  const last = dark + fold / hour;
  if (isBound(b.travel, true)) {
    const worth = sky.toDark <= era.noticeHours * hour && sky.toDark > ticks(config, travel.lowerSeconds) + fold;
    return { have, need: now, advice: worth && have < now && have >= last ? 'anchor' : null, ticks: 0 };
  }
  if (sky.toDark > era.warningHours * hour) return { have, need: fuelGoal(cfg), advice: null, ticks: 0 };
  const left = Math.max(0, sky.toDark - fold);
  if (have >= now || left === 0) return { have, need: last, advice: 'leave', ticks: left };
  if (have >= last) return { have, need: last, advice: 'wait', ticks: Math.ceil((now - have) * hour) };
  return { have, need: last, advice: left <= ticks(config, era.lastCallSeconds) ? 'leave' : 'short', ticks: left };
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
