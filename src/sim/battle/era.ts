/**
 * The dark era (docs/DECISIONS.md, 2026-12-22, addenda 5 and 6): its warnings, the monsters it takes, the grace while
 * the machine stands still, and the light. The screen reacts to the events; nothing here waits for it.
 */
import type { Battle, Board } from './battle';
import { ticks } from './battle';
import { calendarTick, hourTicks, skyAt } from './calendar';
import { readFuel } from './devices';
import { endRaid } from './raid';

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
  const { store, elsewhere } = readFuel(g);
  if (sky.toDark === cfg.era.noticeHours * hour && store + elsewhere < cfg.era.darkDays * cfg.time.hoursPerDay) ctx.emit({ type: 'era.notice' });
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
    ctx.emit({ type: 'era.grace', ticks: b.era.grace });
    return;
  }
  b.era.grace--;
  if (b.era.grace <= 0) ctx.end('lose', 'battle.lose.swallowed');
}

/**
 * While the machine stands in the dark: ticks in which departing from a full stop still saves it; 0 = too late. The
 * screen counts these down, not the end of the grace (docs/design/raids-screen.md, 1.6.6).
 */
export function departLeft(g: Board): number {
  return Math.max(0, g.b.era.grace - ticks(g.config, g.cfg.travel.foldSeconds));
}

/** The dark takes every monster, inside too. They are gone at once; the screen lets them fade. */
function startDark(g: Battle): void {
  const { b, d } = g;
  b.era.dark = true;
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
  era.short = false;
  era.survived++;
  g.ctx.emit({ type: 'era.light', survived: era.survived });
}
