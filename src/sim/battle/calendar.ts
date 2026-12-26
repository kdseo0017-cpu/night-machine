/**
 * The calendar: hours, days, the otters' day and the ten-day cycle of light and dark. Pure functions of the
 * clock, so nothing of it is stored but the moment at which the run began.
 */
import type { GameConfig } from '../../config';
import type { Clock } from '../../core/types';
import type { BattleState, Otter } from './types';

export function hourTicks(config: GameConfig): number {
  return Math.round(config.battle.time.hourSeconds * config.tickRate);
}

export function dayTicks(config: GameConfig): number {
  return hourTicks(config) * config.battle.time.hoursPerDay;
}

/** Calendar tick: 0 = midnight before day 1. */
export function calendarTick(b: BattleState, clock: Clock): number {
  return b.startTick + clock.tick;
}

export interface Sky {
  /** 1-based. */
  day: number;
  /** Hour of the day, with its fraction. */
  hour: number;
  dark: boolean;
  /** Ticks to the next dark era; 0 while it is dark, infinite when it never comes. */
  toDark: number;
  /** Ticks to the light; 0 while it is light. */
  toLight: number;
  /** Inside the time in which no raid starts: the last hours before the dark era, the dark era and the first hours after it. */
  quiet: boolean;
  /** Ticks until that time ends; 0 outside it. */
  quietLeft: number;
}

export function skyAt(config: GameConfig, tick: number): Sky {
  const { era, time, raids } = config.battle;
  const hour = hourTicks(config);
  const perDay = dayTicks(config);
  const out: Sky = {
    day: Math.floor(tick / perDay) + 1,
    hour: (tick % perDay) / hour,
    dark: false,
    toDark: Number.POSITIVE_INFINITY,
    toLight: 0,
    quiet: false,
    quietLeft: 0,
  };
  if (!era.on) return out;
  const cycle = (era.lightDays + era.darkDays) * perDay;
  const into = tick % cycle;
  const darkFrom = era.lightDays * perDay;
  out.dark = into >= darkFrom;
  out.toDark = out.dark ? 0 : darkFrom - into;
  out.toLight = out.dark ? cycle - into : 0;
  const after = raids.quietHours * hour;
  if (into >= darkFrom - raids.quietBeforeHours * hour) out.quietLeft = cycle - into + after;
  else if (tick >= cycle && into < after) out.quietLeft = after - into;
  out.quiet = out.quietLeft > 0;
  return out;
}

/** Ordinary sleep is off and work goes on at any hour: a raid with the lever up, and the time between the warning and the dark while the machine stands. */
export function onVigil(config: GameConfig, b: BattleState, clock: Clock): boolean {
  if (b.raid) return !b.leverDown;
  if (b.travel.phase === 'moving' || b.travel.phase === 'folding') return false;
  const { toDark, dark } = skyAt(config, calendarTick(b, clock));
  return !dark && toDark <= config.battle.era.warningHours * hourTicks(config);
}

export type Duty = 'work' | 'free' | 'sleep';

/** Hour of an otter's own day: the night shift lives the same day some hours later [director]. */
export function ownHour(config: GameConfig, tick: number, o: Otter): number {
  const { time, day } = config.battle;
  const hour = (tick % dayTicks(config)) / hourTicks(config);
  return o.shift === 'night' ? (hour - day.nightShift + time.hoursPerDay) % time.hoursPerDay : hour;
}

/** What the clock tells one otter to do. On overwork there is no free time. */
export function dutyOf(config: GameConfig, tick: number, o: Otter): Duty {
  const { time, day } = config.battle;
  const hour = ownHour(config, tick, o);
  if (o.activity === 'overwork') return hour >= day.overwork.bed && hour < day.overwork.wake ? 'sleep' : 'work';
  if (hour >= time.bed || hour < time.wake) return 'sleep';
  return hour >= time.workFrom && hour < time.workTo ? 'work' : 'free';
}

/** May it take work from the table at this hour (docs/design/work-goods-building.md, 2.3)? */
export function takesWork(config: GameConfig, b: BattleState, clock: Clock, o: Otter): boolean {
  if (o.activity === 'cure') return false;
  const duty = dutyOf(config, calendarTick(b, clock), o);
  if (duty === 'work' || onVigil(config, b, clock)) return true;
  // Its bedtime has begun and it is not sleepy yet.
  return duty === 'sleep' && o.activity === 'normal' && o.rest >= config.battle.day.rest.bedtimeBelow && !o.sleepCut;
}

/** The hour at which the first of these otters takes work again; -1 = none of them does within a day. */
export function workHour(config: GameConfig, tick: number, crew: readonly Otter[]): number {
  const hour = hourTicks(config);
  const { hoursPerDay } = config.battle.time;
  const now = Math.floor(tick / hour);
  for (let h = now + 1; h <= now + hoursPerDay; h++) {
    if (crew.some((o) => o.activity !== 'cure' && dutyOf(config, h * hour, o) === 'work')) return h % hoursPerDay;
  }
  return -1;
}
