/**
 * The otters' gauges: hunger and malnutrition, rest and exhaustion, mood with its memories, and what follows from them:
 * how fast they work and shoot, going down and getting up (docs/design/otters-day.md, 1 to 6 and 13;
 * docs/design/body-rooms-care.md, 1 and 2). Everything here runs on the colony clock, except what happens at once.
 */
import type { Effort, MoodStep, Skill } from '../../config';
import { at, halt, record, standingOtters, type Battle, type Board } from './battle';
import { calendarTick, dutyOf, hourTicks, onVigil, type Duty } from './calendar';
import { carePace, endCare, findBed, inHospital, mendTicks, sickRoom } from './care';
import { objectDef, roomAt } from './derive';
import { leaveMeal } from './goods';
import { leaveWork } from './jobs';
import { endRefill, giveBackCharge, putDownLoad } from './otters';
import { isOutside, layLoad } from './outside';
import { skillSpeed } from './skills';
import type { Otter } from './types';

const EDGE = 1e-9;

/** Keeps a gauge between its ends, and puts it on them when it is as good as there: "exactly 0" decides things. */
function gauge(value: number, most: number): number {
  if (value <= EDGE) return 0;
  return value >= most - EDGE ? most : value;
}

export function nowTick(g: Board): number {
  return calendarTick(g.b, g.clock);
}

export function dutyNow(g: Battle, o: Otter): Duty {
  return dutyOf(g.config, nowTick(g), o);
}

// ------------------------------------------------------------------------------------------------
// What the gauges do to it
// ------------------------------------------------------------------------------------------------

/** Share of its pace an otter loses to malnutrition. */
export function weakness(g: Board, o: Otter): number {
  let slower = 0;
  for (const s of g.cfg.day.malnutrition.steps) if (o.malnutrition >= s.from) slower = s.slower;
  return slower;
}

export function moodStep(g: Board, o: Otter): MoodStep {
  const { steps } = g.cfg.day.mood;
  return [...steps].reverse().find((s) => o.mood >= s.from) ?? (steps[0] as MoodStep);
}

/** How fast it works, 1 = as the tables say: its level and its hunger, never below a least speed, then its mood. */
export function workSpeed(g: Board, o: Otter, skill: Skill | ''): number {
  return Math.max(g.cfg.skills.leastSpeed, skillSpeed(g, o, skill) * (1 - weakness(g, o))) * moodStep(g, o).work;
}

/** How hard it works right now: the first that fits counts. */
export function effortOf(g: Board, o: Otter): Effort {
  if (o.down || o.asleep) return 'sleep';
  if (o.meal && o.meal.left > 0 && !o.care) return 'rest';
  // Passing the time is rest, on the way from place to place as well.
  if (o.idle) return 'rest';
  if (o.carry) return 'heavy';
  if (o.cost > 0) return 'light';
  if (o.care) return 'light';
  if (o.job >= 0 || o.plot >= 0 || o.dig) return 'heavy';
  const device = g.d.objects.get(o.device);
  if (device) return objectDef(g.cfg, device).device?.heavy ? 'heavy' : 'light';
  return 'rest';
}

// ------------------------------------------------------------------------------------------------
// Memories
// ------------------------------------------------------------------------------------------------

/** Does an otter still remember this? */
export function recalls(g: Board, o: Otter, id: string): boolean {
  return o.memories.some((m) => m.id === id && m.until > nowTick(g));
}

/**
 * Gives an otter a memory; having it again moves its end. `add` counts it up instead, to at most `most`. One that stands
 * under a stronger memory is not kept.
 */
export function remember(g: Battle, o: Otter, id: string, add = false, most = 1): void {
  const def = g.cfg.day.mood.memories[id];
  if (!def) return;
  if (def.under?.some((x) => recalls(g, o, x))) return;
  const until = nowTick(g) + Math.round(def.hours * hourTicks(g.config));
  const had = o.memories.find((m) => m.id === id);
  o.memories = o.memories.filter((m) => !def.replaces.includes(m.id));
  if (!had) o.memories.push({ id, until, count: 1 });
  else {
    had.until = until;
    if (add) had.count = Math.min(most, had.count + 1);
  }
}

/** Something that touches everybody: the mood moves at once, also while the clock stands still. */
export function shareMood(g: Battle, by: number, except?: Otter): void {
  for (const o of g.b.otters) if (o !== except) o.mood = gauge(o.mood + by, 100);
}

export interface MoodReason {
  /** Memory id, or the name of a state that holds. */
  id: string;
  mood: number;
  /** Calendar tick at which it is over, or -1 = as long as the state holds. */
  until: number;
}

/** What moves an otter's mood now: states first, then memories. */
export function moodReasons(g: Board, o: Otter): MoodReason[] {
  const { mood, malnutrition, hunger, rest } = g.cfg.day;
  const out: MoodReason[] = [];
  const holds = (id: string, by: number): void => {
    if (by !== 0) out.push({ id, mood: by, until: -1 });
  };
  if (o.rest === 0) holds('exhausted', mood.exhausted);
  else if (o.rest < rest.low) holds('tired', mood.tired);
  if (o.hunger === 0) holds('starving', mood.starving);
  else if (o.hunger < hunger.low) holds('hungry', mood.hungry);
  holds('malnourished', [...malnutrition.steps].reverse().find((s) => o.malnutrition >= s.from)?.mood ?? 0);
  holds('sickRoom', sickRoom(g, o)?.mood ?? 0);
  holds('down', mood.down * Math.min(mood.downMost, g.b.otters.filter((x) => x !== o && x.down).length));
  for (const m of o.memories) out.push({ id: m.id, mood: (mood.memories[m.id]?.mood ?? 0) * m.count, until: m.until });
  return out;
}

export function moodGoal(g: Board, o: Otter): number {
  return gauge(moodReasons(g, o).reduce((sum, r) => sum + r.mood, g.cfg.day.mood.start), 100);
}

// ------------------------------------------------------------------------------------------------
// Sleep
// ------------------------------------------------------------------------------------------------

/** Gets an otter up. `cut` = before its sleep was over: in its own bedtime it goes back when it can. */
export function wake(g: Battle, o: Otter, cut: boolean): void {
  const lay = o.asleep;
  const inBed = o.bed >= 0;
  o.bed = -1;
  o.asleep = false;
  o.lookAt = g.tick;
  if (!lay) return;
  o.forced = false;
  o.sleepCut = cut && dutyNow(g, o) === 'sleep';
  const { sleep, rooms } = g.cfg.day;
  let memory = '';
  if (!inBed) memory = sleep.floor;
  else if (o.rest === 100 && o.activity !== 'cure') {
    const use = rooms[roomAt(g.d, at(g, o))?.use ?? ''];
    memory = use?.sleepMemory || sleep.good;
  }
  if (memory !== '') remember(g, o, memory);
  g.ctx.emit({ type: 'otter.woke', otter: o.id, memory });
}

// ------------------------------------------------------------------------------------------------
// Down and up
// ------------------------------------------------------------------------------------------------

/** It lies helpless where it stands. The last one down ends the run. */
export function goDown(g: Battle, o: Otter): void {
  const cause = o.malnutrition >= 1 ? 'starved' : o.hp <= 0 ? 'hurt' : 'collapsed';
  leaveWork(g, o);
  o.idle = null;
  // Outside its load falls where it lies.
  if (isOutside(g, o)) layLoad(g, o);
  putDownLoad(g, o);
  o.errand = null;
  if (o.care) endCare(g, o);
  if (!o.asleep) o.bed = -1;
  else if (o.bed < 0) remember(g, o, g.cfg.day.sleep.floor);
  o.down = true;
  o.asleep = false;
  leaveMeal(g, o);
  o.armed = false;
  o.order = -1;
  o.post = -1;
  o.swapping = 0;
  endRefill(o);
  o.mending = 0;
  o.sleepCut = false;
  halt(o);
  record(g)?.downed.push(o.id);
  g.d.inStale = true;
  shareMood(g, g.b.otters.filter((x) => x.down).length <= g.cfg.day.mood.downMost ? g.cfg.day.mood.down : 0, o);
  g.ctx.emit({ type: 'otter.down', otter: o.id, cause });
  if (standingOtters(g.b).length === 0) g.ctx.end('lose', 'battle.lose.allDown');
}

function getUp(g: Battle, o: Otter): void {
  const { mood } = g.cfg.day;
  // Those who carry or feed it are done.
  for (const x of g.b.otters) if (x.care?.patient === o.id) endCare(g, x);
  o.down = false;
  o.bed = -1;
  o.lookAt = g.tick;
  g.d.inStale = true;
  if (g.b.otters.filter((x) => x.down).length < mood.downMost) shareMood(g, -mood.down, o);
  g.ctx.emit({ type: 'otter.up', otter: o.id });
}

/** May one that is down get up? Everything that can fell it must be well under its limit. */
export function mayGetUp(g: Board, o: Otter): boolean {
  const { malnutrition, exhaustion } = g.cfg.day;
  return o.hp > 0 && o.malnutrition < malnutrition.upBelow && o.exhaustion < exhaustion.restedBelow;
}

/** The beaten mend in a few seconds after a raid, and whoever is fit again gets up. On the real clock. */
export function mend(g: Battle): void {
  for (const o of g.b.otters) {
    if (!o.down) continue;
    // Its gear is back in the rack at once, wherever it lies (docs/design/body-rooms-care.md, 10.3).
    if (o.outfit === 'gear' && !g.b.leverDown) {
      o.outfit = 'work';
      giveBackCharge(g, o);
      g.ctx.emit({ type: 'otter.geared', otter: o.id, outfit: o.outfit });
    }
    if (o.mending > 0 && !g.b.raid) {
      // A room that has become a sick room meanwhile helps from now on.
      o.mending = Math.min(o.mending, mendTicks(g, o)) - 1;
      if (o.mending === 0) o.hp = g.cfg.otter.hp * g.cfg.otter.recoveredShare;
    }
    if (mayGetUp(g, o)) getUp(g, o);
  }
}

// ------------------------------------------------------------------------------------------------
// The clock
// ------------------------------------------------------------------------------------------------

function tell(g: Battle, o: Otter, about: 'mood' | 'overwork' | 'hungry' | 'tired', on: boolean, ready: boolean): void {
  if (on && !o.told.includes(about)) {
    o.told.push(about);
    g.ctx.emit({ type: 'otter.notice', otter: o.id, about });
  } else if (ready) o.told = o.told.filter((x) => x !== about);
}

/** Is it up and at leisure: nothing to do but eat? */
function rests(g: Battle, o: Otter): boolean {
  if (o.down || o.asleep || o.activity === 'cure' || o.outfit !== 'work' || o.armed || g.b.raid || onVigil(g.config, g.b, g.ctx.world.clock)) return false;
  return o.job < 0 && o.device < 0 && o.plot < 0 && !o.dig && !o.haul && !o.carry && !o.care && !o.errand && !isOutside(g, o);
}

/** One tick of the colony clock for every gauge. Every check uses the values from the start of the tick. */
export function runNeeds(g: Battle): void {
  const { b, cfg, config } = g;
  const { day } = cfg;
  const hour = hourTicks(config);
  const now = nowTick(g);
  for (const o of b.otters) {
    const { hunger, malnutrition, rest, exhaustion } = o;
    const lies = o.down || o.asleep;
    const faster = malnutrition > 0 && hunger > 0 ? day.hunger.recoveryFactor : 1;
    o.hunger = gauge(hunger - (day.hunger.perHour * day.hunger.effort[effortOf(g, o)] * faster) / hour, 100);
    o.malnutrition = gauge(malnutrition + (hunger === 0 ? 1 / day.malnutrition.fillHours : -1 / day.malnutrition.fadeHours) / hour, 1);
    const inBed = o.asleep && o.bed >= 0;
    const pace = carePace(g, o);
    o.rest = gauge(rest + (lies ? (inBed ? day.rest.bedPerHour : day.rest.floorPerHour) * pace : -day.rest.perHour) / hour, 100);
    const cured = o.down || (o.asleep && o.activity === 'cure');
    if (rest > 0) o.exhaustion = gauge(exhaustion - pace / (cured ? day.exhaustion.cureHours : day.exhaustion.fadeHours) / hour, 1);
    else if (!lies) o.exhaustion = gauge(exhaustion + 1 / day.exhaustion.fillHours / hour, 1);

    o.memories = o.memories.filter((m) => m.until > now);
    const duty = dutyOf(config, now, o);
    // Free time counts while it really is free. On overwork there is none [director 2026-12-23].
    if (duty !== 'free') o.leisure = 0;
    else if (rests(g, o)) {
      o.leisure++;
      if (o.leisure === Math.round(day.leisure.hours * hour)) remember(g, o, day.leisure.memory);
    }
    // Forced sleep that a meal has cut goes on by day as well.
    if (duty !== 'sleep' && !o.forced) o.sleepCut = false;
    // Worn out: it went too far, or its short night did not bring it back.
    if (o.activity !== 'overwork') o.wornOut = false;
    else if (o.exhaustion >= day.exhaustion.wornOutFrom || (duty !== 'sleep' && (o.asleep || dutyOf(config, now - 1, o) === 'sleep') && o.exhaustion >= day.exhaustion.restedBelow)) o.wornOut = true;
    else if (o.exhaustion < day.exhaustion.restedBelow) o.wornOut = false;

    if (o.activity === 'cure' && cureOver(o) && !o.down && !o.meal && !o.care && o.order < 0) endCure(g, o);

    tell(g, o, 'overwork', o.activity === 'overwork' && o.exhaustion >= day.exhaustion.noticeFrom, o.exhaustion < day.exhaustion.noticeAgain);
    const stance = o.armed && !b.raid && !o.down;
    tell(g, o, 'hungry', stance && o.hunger < day.hunger.low, !stance);
    tell(g, o, 'tired', stance && o.rest === 0, !stance);
    if (!o.down && (o.malnutrition >= 1 || o.exhaustion >= 1)) {
      goDown(g, o);
      if (g.ctx.world.over) return;
    }
  }
  if (now % day.mood.stepTicks !== 0) return;
  for (const o of b.otters) {
    const goal = moodGoal(g, o);
    const step = (day.mood.stepTicks / hour) * (goal > o.mood ? (sickRoom(g, o)?.upPerHour ?? day.mood.upPerHour) : day.mood.downPerHour);
    o.mood = Math.abs(goal - o.mood) <= step ? goal : o.mood + (goal > o.mood ? step : -step);
    tell(g, o, 'mood', o.mood < day.mood.low, o.mood >= day.mood.lowAgain);
  }
}

/** Is there nothing left that rest cure would cure? */
export function cureOver(o: Otter): boolean {
  return o.exhaustion === 0 && o.rest === 100;
}

/** Rest cure turns itself off. At night the otter stays in bed, and what follows is ordinary sleep. */
function endCure(g: Battle, o: Otter): void {
  // By day it gets up, and no good sleep comes from a cure. A hospital bed it leaves at night too, for one of the others.
  // Without a free one it stays up: it is rested, and need not lie on the floor.
  const hospital = inHospital(g, o);
  if (o.asleep && (hospital || dutyNow(g, o) !== 'sleep')) wake(g, o, hospital && findBed(g, o, false) !== null);
  else if (hospital) {
    o.bed = -1;
    o.lookAt = g.tick;
  }
  o.activity = 'normal';
}
