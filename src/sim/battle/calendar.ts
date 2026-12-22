/**
 * The calendar: hours, days, the otters' day and the ten-day cycle of light and dark. Pure functions of the colony
 * clock, so nothing of it is stored but the moment at which the run began.
 */
import type { GameConfig } from '../../config';
import type { Clock } from '../../core/types';
import type { BattleState } from './types';

export function hourTicks(config: GameConfig): number {
  return Math.round(config.battle.time.hourSeconds * config.tickRate);
}

export function dayTicks(config: GameConfig): number {
  return hourTicks(config) * config.battle.time.hoursPerDay;
}

/** Calendar tick: 0 = midnight before day 1. */
export function calendarTick(b: BattleState, clock: Clock): number {
  return b.startTick + clock.colonyTick;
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
  /** Inside the time in which no raid starts: the warning, the dark era and the first hours after it. */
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
  if (into >= darkFrom - era.warningHours * hour) out.quietLeft = cycle - into + after;
  else if (tick >= cycle && into < after) out.quietLeft = after - into;
  out.quiet = out.quietLeft > 0;
  return out;
}

export type Duty = 'work' | 'free' | 'sleep' | 'alarm';

/**
 * What otters do at this time. A raid keeps everyone up; so does the warning before the dark, in which work goes on
 * whatever the hour.
 */
export function dutyAt(config: GameConfig, b: BattleState, clock: Clock): Duty {
  if (b.raid) return 'alarm';
  const { time, era } = config.battle;
  const sky = skyAt(config, calendarTick(b, clock));
  if (!sky.dark && sky.toDark <= era.warningHours * hourTicks(config)) return 'work';
  if (sky.hour >= time.bed || sky.hour < time.wake) return 'sleep';
  return sky.hour >= time.workFrom && sky.hour < time.workTo ? 'work' : 'free';
}
