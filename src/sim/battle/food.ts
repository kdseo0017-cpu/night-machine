/**
 * Food: what an otter eats and when, spoiling and cold, the orders for what machines make, and how long the food lasts
 * (docs/design/otters-day.md, 7, 8, 12 and 15; DECISIONS 2026-12-22, addendum 10, and 2026-12-25, addendum 37 for the orders).
 */
import type { TileIndex } from '../map/types';
import { ticks, type Battle, type Board } from './battle';
import { assignCare } from './care';
import { hourTicks, type Sky } from './calendar';
import { growCrops, lightCrops } from './crops';
import { objectDef } from './derive';
import { batchOf, coldRacks, homePower, litCrops } from './devices';
import { amountOf, available, change, keepsFor, kindsIn, objectAt, objectBusy, takeFrom, total } from './goods';
import { nowTick, recalls, remember } from './needs';
import { awaited } from './turns';
import type { DeckObject, Goods, Otter } from './types';
import { FAR, approach, claimed, reachOf, offLimits, onTheRoad, placeTiles } from './ways';

// ------------------------------------------------------------------------------------------------
// Eating
// ------------------------------------------------------------------------------------------------

/** Does its food switch let it start a meal? Holds for the critical meal too. */
export function mealDue(g: Board, o: Otter): boolean {
  const diet = g.cfg.day.diets[o.diet];
  if (o.hunger > diet.startAt) return !o.asleep && treat(g, o) !== null;
  return o.lastMeal < 0 || diet.gapHours === 0 || nowTick(g) - o.lastMeal >= diet.gapHours * hourTicks(g.config);
}

/** The dish it looks forward to and eats before it is hungry: only when there is one, and no memory of the last. */
function treat(g: Board, o: Otter): FoundFood | null {
  const { early } = g.cfg.day.diets[o.diet];
  if (!early || o.hunger > early.at) return null;
  const memory = g.cfg.day.items[early.item]?.memory;
  return memory && recalls(g, o, memory) ? null : findFood(g, o, [{ item: early.item }]);
}

/** Is a dish on its way? Then nobody falls back on what is only eaten in need. A stove that gets too little power does not count. */
export function someoneCooks(g: Board): boolean {
  return !g.b.leverDown && g.b.otters.some((o) => {
    const stove = g.d.objects.get(o.device);
    return stove !== undefined && objectDef(g.cfg, stove).device?.dishes === true && (o.since < 0 || homePower(g).powered.has(stove.id));
  });
}

export interface FoundFood {
  item: string;
  from: TileIndex;
  /** Where to stand for it. */
  spot: TileIndex;
}

/**
 * The piece `eater` would eat, fetched by `walker`: by its switch, then the least fresh, then the nearest. Raw food comes
 * last, and what is about to spoil of it before what is fresher (docs/design/otters-day.md, 17.6).
 */
export function chooseFood(g: Board, walker: Otter, eater: Otter): FoundFood | null {
  const diet = g.cfg.day.diets[eater.diet];
  const groups = diet.fallback.length > 0 && !someoneCooks(g) ? [...diet.eats, ...diet.fallback] : diet.eats;
  const { items, oldRaw } = g.cfg.day;
  const raw = groups.filter((item) => items[item]?.raw);
  return findFood(g, walker, [...groups.filter((item) => !items[item]?.raw).map((item) => ({ item })), ...raw.map((item) => ({ item, to: oldRaw })), ...raw.map((item) => ({ item }))]);
}

/** The first of these kinds that can be had; `to` = only pieces that fresh at most. */
function findFood(g: Board, walker: Otter, kinds: readonly { item: string; to?: number }[]): FoundFood | null {
  const reach = reachOf(g, walker);
  const others = claimed(g, walker);
  const { width } = g.d;
  for (const { item, to } of kinds) {
    const keeps = keepsFor(g.cfg, item) !== null;
    const found = Object.keys(g.b.stock)
      .map(Number)
      .filter((t) => available(g, { at: 'tile', id: t }, item) >= 1 && !offLimits(g, t))
      .map((t) => ({ t, fresh: keeps ? (g.b.fresh[String(t)]?.[item] ?? 1) : 1, far: Math.abs((t % width) - walker.x) + Math.abs(Math.floor(t / width) - walker.y) }))
      .filter((x) => to === undefined || x.fresh <= to)
      .sort((p, q) => p.fresh - q.fresh || p.far - q.far || p.t - q.t);
    for (const { t } of found) {
      if (reach.of(t) < FAR && !others.has(t)) return { item, from: t, spot: t };
      const spot = approach(g, reach, [t], (x) => !others.has(x));
      if (spot) return { item, from: t, spot: spot.tile };
    }
  }
  return null;
}

/** An otter has finished a piece. */
export function swallow(g: Battle, eater: Otter, item: string): void {
  const food = g.cfg.day.items[item];
  if (!food) return;
  eater.hunger = Math.min(100, eater.hunger + food.nutrition);
  change(g.b.used, item, 1);
  if (food.memory) remember(g, eater, food.memory);
  g.ctx.emit({ type: 'otter.ate', otter: eater.id, item });
}

/** One tick at the table: there is none, it eats where the food lies. A meal cut short leaves the whole piece there. */
export function eat(g: Battle, o: Otter): void {
  const { meal } = o;
  if (!meal) return;
  const place = { at: 'tile', id: meal.from } as const;
  const bite = ticks(g.config, g.cfg.day.hunger.biteSeconds);
  const done = (): void => {
    o.meal = null;
    o.post = -1;
    o.lookAt = g.tick;
  };
  if (amountOf(g.b.stock[String(meal.from)], meal.item) < 1) return done();
  if (meal.left === 0) {
    meal.left = bite;
  }
  meal.left--;
  if (meal.left > 0) return;
  takeFrom(g, meal.from, meal.item, 1);
  // The clock of the sparing ones runs from the start of a meal; one that was cut before the first piece is none.
  const began = nowTick(g) - bite + 1;
  if (o.lastMeal < 0 || began - o.lastMeal > hourTicks(g.config)) o.lastMeal = began;
  swallow(g, o, meal.item);
  // Somebody who is down waits for one piece, not for a whole meal (docs/design/body-rooms-care.md, 4.5).
  assignCare(g);
  if (!o.meal) return;
  if (o.hunger >= g.cfg.day.hunger.enough || available(g, place, meal.item) < 0) done();
}

/** Pieces on racks, on the floor and in paws. */
export function onHand(g: Board, item: string): number {
  let sum = 0;
  for (const key of Object.keys(g.b.stock)) sum += amountOf(g.b.stock[key], item);
  for (const o of g.b.otters) if (o.carry?.item === item) sum += o.carry.amount;
  return sum;
}

// ------------------------------------------------------------------------------------------------
// Cold and spoiling, on the colony clock
// ------------------------------------------------------------------------------------------------

function isCold(o: DeckObject | undefined): boolean {
  return o !== undefined && o.cold > 0;
}

export function runFood(g: Battle): void {
  const { b, cfg, config } = g;
  const hour = hourTicks(config);
  const { freezer } = cfg.day;
  let cooled: Set<number> | null = null;
  for (const o of b.objects) {
    if (objectDef(cfg, o).coolDraw === 0) continue;
    cooled ??= coldRacks(g).cooled;
    const next = o.cold + (cooled.has(o.id) ? 1 / freezer.coldHours : -1 / freezer.warmHours) / hour;
    o.cold = next < 1e-9 ? 0 : Math.min(1, next);
  }
  lightCrops(g);
  if (nowTick(g) % hour !== 0) return;
  growCrops(g);
  const lost: Record<string, number> = {};
  for (const key of Object.keys(b.fresh)) {
    if (isCold(objectAt(g, Number(key)))) continue;
    const fresh = b.fresh[key] as Record<string, number>;
    for (const item of kindsIn(cfg, b.stock[key])) {
      const keeps = keepsFor(cfg, item);
      if (keeps === null) continue;
      const left = (fresh[item] ?? 1) - 1 / keeps;
      if (left > 1e-9) {
        fresh[item] = left;
        continue;
      }
      const amount = amountOf(b.stock[key], item);
      takeFrom(g, Number(key), item, amount);
      change(b.used, item, amount);
      lost[item] = (lost[item] ?? 0) + amount;
      for (const o of b.otters) if (o.meal?.from === Number(key) && o.meal.item === item) o.meal = null;
    }
  }
  for (const item of Object.keys(lost)) g.ctx.emit({ type: 'food.spoiled', item, amount: lost[item] ?? 0 });
}

// ------------------------------------------------------------------------------------------------
// Orders
// ------------------------------------------------------------------------------------------------

/**
 * What counts against a stock target: racks, floor, paws, what lies in the machines and the pieces being made. Goods
 * brought to a building site are spoken for.
 */
export function stockOf(g: Board, item: string): number {
  let sum = finished(g, item);
  for (const o of g.b.objects) if (o.makes === item && underWay(g, o)) sum += batchOf(g.cfg, item);
  return sum;
}

/** The finished pieces among them. */
function finished(g: Board, item: string): number {
  return total(g.b, item) - g.b.jobs.reduce((sum, j) => sum + amountOf(j.got, item), 0);
}

/** Is a piece begun, or has somebody set out to make one? */
export function underWay(g: Board, o: DeckObject): boolean {
  if (o.progress > 0) return true;
  return objectDef(g.cfg, o).device?.dishes === true && g.b.otters.some((x) => x.device === o.id);
}

/** Stock below which work starts again. */
export function restartAt(g: Board, amount: number): number {
  return Math.ceil(amount * g.cfg.day.restartShare - 1e-9);
}

/** The dishes of the stoves, in the order in which they are looked at. */
function dishes(g: Board): string[] {
  return Object.values(g.cfg.objects).find((def) => def.device?.dishes)?.device?.makes ?? [];
}

export function isDish(g: Board, item: string): boolean {
  return dishes(g).includes(item);
}

/** While food is short only the plain dish is made, until there is as much of all dishes together as is wanted. */
export function plainOnly(g: Board): boolean {
  return foodDays(g) < g.cfg.day.food.shortDays;
}

/**
 * Pieces of a product that plans wait for and that no machine is about to finish. They are made whatever the target is. A
 * piece begun in a machine that is switched off, or about to be taken down, is not counted on.
 */
export function owed(g: Board, item: string): number {
  const lack = awaited(g, item);
  return lack === 0 ? 0 : Math.max(0, lack - batchOf(g.cfg, item) * g.b.objects.filter((o) => o.makes === item && o.on && underWay(g, o) && !objectBusy(g, o)).length);
}

/** Is nothing ordered of a product? */
export function asksNothing(g: Board, item: string): boolean {
  const target = g.b.targets[item];
  return target !== undefined && (target.way === 'count' ? target.count === 0 : target.way === 'stock' && target.amount === 0);
}

/** Is the order of a product not laid aside? */
const runs = (g: Board, item: string): boolean => g.b.targets[item]?.paused !== true;

const sumOf = (items: readonly string[], of: (item: string) => number): number => items.reduce((sum, item) => sum + of(item), 0);

/** Pieces of a product that machines have begun. */
function begun(g: Board, item: string): number {
  return stockOf(g, item) - finished(g, item);
}

/** Pieces that are still to make of an order for so many. */
function countOf(g: Board, item: string): number {
  const target = g.b.targets[item];
  return target?.way === 'count' ? target.count : 0;
}

/**
 * How much of all dishes together their targets ask for beyond the finished ones, while only the plain one is made. What
 * some of the otters leave alone does not stand in for it.
 */
function dishesShort(g: Board): number {
  const { diets } = g.cfg.day;
  // One that is laid aside asks for nothing, but what there is of it is eaten all the same.
  const forAll = dishes(g).filter((x) => g.b.otters.every((o) => diets[o.diet].eats.includes(x)));
  return Math.max(0, sumOf(dishes(g), (x) => (runs(g, x) && g.b.targets[x]?.way === 'stock' ? g.b.targets[x].amount : 0)) - sumOf(forAll, (x) => finished(g, x)));
}

/** Pieces that the order of a product still asks for beyond those that are begun for it. */
function asked(g: Board, item: string): number {
  const target = g.b.targets[item];
  if (!target) return Infinity;
  if (target.paused) return 0;
  const all = dishes(g);
  if (all.includes(item) && plainOnly(g)) {
    // The plain dish stands for all of them.
    const { plain } = g.cfg.day.food;
    if (item !== plain) return 0;
    if (all.some((x) => runs(g, x) && g.b.targets[x]?.way === 'endless')) return Infinity;
    return dishesShort(g) + sumOf(all, (x) => (runs(g, x) ? countOf(g, x) : 0)) - begun(g, plain);
  }
  if (target.way === 'endless') return Infinity;
  if (target.way === 'stock') return target.resting ? 0 : target.amount - stockOf(g, item);
  return target.count - Math.max(0, begun(g, item) - awaited(g, item));
}

/** How many more pieces of a product are wanted now, whatever comes out at a time: what plans wait for whatever is ordered, and what the order asks for. */
export function moreWanted(g: Board, item: string): number {
  const more = Math.max(0, asked(g, item));
  // A piece that a plan waits for counts for a stock too, but never for an order for so many.
  return g.b.targets[item]?.way === 'count' ? owed(g, item) + more : Math.max(owed(g, item), more);
}

/** Should another piece of a product be started? */
export function wanted(g: Board, item: string): boolean {
  return moreWanted(g, item) > 0;
}

/**
 * A piece is finished: one less to make of an order for so many, unless a plan waits for it. A plain dish that is made
 * while food is short stands for one of the others.
 */
export function tickOff(g: Battle, item: string): void {
  if (awaited(g, item) > 0) return;
  const all = dishes(g);
  const stands = all.includes(item) && plainOnly(g) && dishesShort(g) === 0;
  const target = g.b.targets[[item, ...(stands ? all : [])].find((x) => countOf(g, x) > 0) ?? ''];
  if (target) target.count = Math.max(0, target.count - batchOf(g.cfg, item));
}

/**
 * The orders of a bench in the order in which it takes them up [Claude, for testing]: those with an end as they were
 * given, then those without end, first what there is least of, or one of them would keep the others waiting for ever.
 */
export function inOrder(g: Board, items: readonly string[]): string[] {
  const rank = (item: string): [number, number] => {
    const target = g.b.targets[item];
    return target?.way === 'endless' ? [1, stockOf(g, item)] : [0, target?.turn ?? 0];
  };
  return items.map((item) => ({ item, rank: rank(item) })).sort((p, q) => p.rank[0] - q.rank[0] || p.rank[1] - q.rank[1]).map((x) => x.item);
}

/**
 * How much of its target there is of a product, 0-1: nothing while a plan waits for it, or while so many of it are
 * ordered. Without end it is measured by the target it had at first.
 */
export function shareOf(g: Board, item: string): number {
  const target = g.b.targets[item];
  if (!target) return 1;
  if (awaited(g, item) > 0 || target.way === 'count') return 0;
  const amount = target.way === 'endless' ? (g.cfg.day.targets[item]?.amount ?? 0) : target.amount;
  return Math.min(1, stockOf(g, item) / Math.max(1, amount));
}

/**
 * Work for a stock stops at the target and starts again below a share of it [director]. The target is reached by finished pieces
 * only: a dish that is given up before it is begun does not count.
 */
export function runTargets(g: Battle): void {
  for (const item of Object.keys(g.b.targets)) {
    const t = g.b.targets[item];
    if (!t) continue;
    if (t.way !== 'stock') t.resting = false;
    else if (t.amount <= 0 || finished(g, item) >= t.amount) t.resting = true;
    else if (stockOf(g, item) < restartAt(g, t.amount)) t.resting = false;
  }
}

// ------------------------------------------------------------------------------------------------
// How long it lasts
// ------------------------------------------------------------------------------------------------

/**
 * Of the food on racks and floor, in the stoves, and of what is being carried: otherwise a base that carries its stores inside seems to starve.
 * `road` = only what is within reach while the machine drives.
 */
function nutritionAboard(g: Board, road: boolean): Record<string, number> {
  const out: Record<string, number> = {};
  // Asked for in every tick: whatever nobody eats is passed over.
  const add = (item: string, n: number): void => {
    const each = g.cfg.day.items[item]?.nutrition ?? 0;
    if (each > 0) out[item] = (out[item] ?? 0) + n * each;
  };
  const all = (goods: Goods | undefined): void => {
    for (const item in goods) add(item, amountOf(goods, item));
  };
  for (const { carry } of g.b.otters) if (carry) add(carry.item, carry.amount);
  // What lies in a stove is a meal soon.
  for (const o of g.b.objects) if (objectDef(g.cfg, o).device?.dishes && (!road || onTheRoad(g, placeTiles(g, { at: 'object', id: o.id })))) all(o.holds);
  for (const key of Object.keys(g.b.stock)) if (!road || onTheRoad(g, [Number(key)])) all(g.b.stock[key]);
  return out;
}

/**
 * Days for which everybody has something that it eats by its food switch [ops 2026-12-25]: a luxury meal feeds nobody who
 * leaves it alone. However the food is shared out, some of the switches together have only what one of them takes, so the
 * scarcest group of them decides.
 */
function lastsFor(g: Board, food: Record<string, number>): number {
  const { diets, food: need } = g.cfg.day;
  const chosen = [...new Set(g.b.otters.map((o) => o.diet))];
  let least = Infinity;
  for (let group = 1; group < 1 << chosen.length; group++) {
    const mine = chosen.filter((_, i) => group & (1 << i));
    const eaten = new Set(mine.flatMap((diet) => [...diets[diet].eats, ...diets[diet].fallback]));
    const there = Object.keys(food).reduce((sum, item) => sum + (eaten.has(item) ? (food[item] ?? 0) : 0), 0);
    least = Math.min(least, there / (g.b.otters.filter((o) => mine.includes(o.diet)).length * need.perDay));
  }
  return least;
}

/** Days the food aboard lasts. On the road only what is within reach counts, as in the reading for the dark (`road`). */
export function foodDays(g: Board, road = g.b.travel.phase === 'moving'): number {
  return lastsFor(g, nutritionAboard(g, road));
}

/**
 * Days until the light comes back, and how many days of food are missing for them (0 or less = it lasts). Crops that ripen
 * in time count. Until the notice nobody stores food for all the days before the dark: then it is that day and the dark.
 */
export function foodGap(g: Board, sky: Sky): { days: number; missing: number } {
  const { cfg } = g;
  const hour = hourTicks(g.config);
  const hours = sky.dark ? sky.toLight / hour : Math.min(sky.toDark / hour, cfg.era.noticeHours) + cfg.era.darkDays * cfg.time.hoursPerDay;
  const food = nutritionAboard(g, true);
  const lit = litCrops(g);
  for (const [key, crop] of Object.entries(g.b.crops)) {
    const def = cfg.day.crops[crop.def];
    if (def && crop.sown && (def.draw === 0 || lit.has(Number(key))) && onTheRoad(g, [Number(key)]) && def.hours - crop.grown <= hours) food[def.item] = (food[def.item] ?? 0) + def.yield * (cfg.day.items[def.item]?.nutrition ?? 0);
  }
  const days = hours / cfg.time.hoursPerDay;
  return { days, missing: days - lastsFor(g, food) };
}

/** The two words about food: less than a day of it, and not enough until the light. */
export function tellAboutFood(g: Battle, sky: Sky): void {
  const { food } = g.cfg.day;
  const { foodTold } = g.b;
  const days = foodDays(g);
  if (days < food.crisisDays) foodTold.crisis = true;
  else if (days >= food.crisisOverDays) foodTold.crisis = false;
  if (!sky.dark && sky.toDark > g.cfg.era.noticeHours * hourTicks(g.config)) {
    foodTold.short = '';
    return;
  }
  const { missing } = foodGap(g, sky);
  // Told quietly the day before, and once more in the dark, where it slows the game (docs/design/raids-screen.md, 2.3).
  const told = sky.dark ? 'dark' : 'soon';
  if (missing > 0 && foodTold.short !== told) {
    foodTold.short = told;
    g.ctx.emit({ type: 'food.short', dark: sky.dark });
  } else if (missing <= -g.cfg.era.shortAgainHours / g.cfg.time.hoursPerDay) foodTold.short = '';
}
