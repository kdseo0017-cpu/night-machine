/**
 * Food: what an otter eats and when, crops, spoiling and cold, the stock targets, and how long the food lasts
 * (docs/design/otters-day.md, 7, 8, 12 and 15; DECISIONS 2026-12-22, addendum 10 for the targets).
 */
import type { TileIndex } from '../map/types';
import { ticks, type Battle, type Board } from './battle';
import { assignCare } from './care';
import { hourTicks, type Sky } from './calendar';
import { objectDef } from './derive';
import { coldRacks, homePower } from './devices';
import { amountOf, available, change, keepsFor, kindsIn, objectAt, objectBusy, putDown, room, spread, takeFrom, total } from './goods';
import { nowTick, remember } from './needs';
import { awaited } from './turns';
import type { DeckObject, Goods, Otter } from './types';
import { FAR, approach, claimed, reachOf, offLimits, onTheRoad, placeTiles } from './ways';

// ------------------------------------------------------------------------------------------------
// Eating
// ------------------------------------------------------------------------------------------------

/** Does its food switch let it start a meal? Holds for the critical meal too. */
export function mealDue(g: Battle, o: Otter): boolean {
  const diet = g.cfg.day.diets[o.diet];
  return o.hunger <= diet.startAt && (o.lastMeal < 0 || diet.gapHours === 0 || nowTick(g) - o.lastMeal >= diet.gapHours * hourTicks(g.config));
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

/** The piece `eater` would eat, fetched by `walker`: by its switch, then the least fresh, then the nearest. */
export function chooseFood(g: Board, walker: Otter, eater: Otter): FoundFood | null {
  const diet = g.cfg.day.diets[eater.diet];
  const reach = reachOf(g, walker);
  const others = claimed(g, walker);
  const groups = diet.fallback.length > 0 && !someoneCooks(g) ? [...diet.eats, ...diet.fallback] : diet.eats;
  const { width } = g.d;
  for (const item of groups) {
    const keeps = keepsFor(g.cfg, item) !== null;
    const found = Object.keys(g.b.stock)
      .map(Number)
      .filter((t) => available(g, { at: 'tile', id: t }, item) >= 1 && !offLimits(g, t))
      .map((t) => ({ t, fresh: keeps ? (g.b.fresh[String(t)]?.[item] ?? 1) : 1, far: Math.abs((t % width) - walker.x) + Math.abs(Math.floor(t / width) - walker.y) }))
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

// ------------------------------------------------------------------------------------------------
// Crops
// ------------------------------------------------------------------------------------------------

/** Raw crops that are wanted: the player's number, or so many for each otter. */
export function cropGoal(g: Board): number {
  return g.b.cropLimit >= 0 ? g.b.cropLimit : g.cfg.day.cropLimit.perOtter * g.b.otters.length;
}

export function isRipe(g: Board, tile: TileIndex): boolean {
  const crop = g.b.crops[String(tile)];
  return crop !== undefined && crop.sown && crop.grown >= (g.cfg.day.crops[crop.def]?.hours ?? 0);
}

/** Pieces on racks, on the floor and in paws. */
export function onHand(g: Board, item: string): number {
  let sum = 0;
  for (const key of Object.keys(g.b.stock)) sum += amountOf(g.b.stock[key], item);
  for (const o of g.b.otters) if (o.carry?.item === item) sum += o.carry.amount;
  return sum;
}

/** Is there something to do on a crop tile: sow, or harvest while more is wanted and finds room? */
export function cropCalls(g: Board, tile: TileIndex): boolean {
  const crop = g.b.crops[String(tile)];
  const def = crop && g.cfg.day.crops[crop.def];
  if (!crop || !def) return false;
  if (!crop.sown) return true;
  if (!isRipe(g, tile)) return false;
  if (crop.work > 0) return true;
  // What others are about to harvest counts as well.
  const coming = g.b.otters.reduce((sum, o) => sum + (o.plot >= 0 && o.plot !== tile && isRipe(g, o.plot) ? (g.cfg.day.crops[g.b.crops[String(o.plot)]?.def ?? '']?.yield ?? 0) : 0), 0);
  if (onHand(g, def.item) + coming >= cropGoal(g)) return false;
  let fits = 0;
  for (const t of spread(g, tile)) {
    fits += room(g, { at: 'tile', id: t }, def.item);
    if (fits >= def.yield) return true;
  }
  return false;
}

/** One tick of sowing or harvesting. True when the tile is done. */
export function tendCrop(g: Battle, tile: TileIndex, speed: number): boolean {
  const crop = g.b.crops[String(tile)];
  const def = crop && g.cfg.day.crops[crop.def];
  if (!crop || !def) return true;
  crop.work += speed;
  if (crop.work < ticks(g.config, crop.sown ? def.harvestSeconds : def.sowSeconds)) return false;
  crop.work = 0;
  const harvested = crop.sown;
  crop.sown = !harvested;
  crop.grown = 0;
  if (harvested) {
    // On its own tile first, then where it fits, like everything that is put down.
    putDown(g, tile, { [def.item]: def.yield });
    change(g.b.made, def.item, def.yield);
  }
  g.ctx.emit({ type: 'crop.done', tile, def: crop.def, harvested });
  return true;
}

// ------------------------------------------------------------------------------------------------
// Cold, spoiling and growing, on the colony clock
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
  if (nowTick(g) % hour !== 0) return;
  for (const key of Object.keys(b.crops)) {
    const crop = b.crops[key];
    const def = crop && cfg.day.crops[crop.def];
    if (crop?.sown && def && crop.grown < def.hours) crop.grown++;
  }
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
// Targets
// ------------------------------------------------------------------------------------------------

/**
 * What counts against a stock target: racks, floor, paws, what lies in the machines and the pieces being made. Goods
 * brought to a building site are spoken for.
 */
export function stockOf(g: Board, item: string): number {
  let sum = finished(g, item);
  for (const o of g.b.objects) if (o.makes === item && underWay(g, o)) sum++;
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
  return lack === 0 ? 0 : Math.max(0, lack - g.b.objects.filter((o) => o.makes === item && o.on && underWay(g, o) && !objectBusy(g, o)).length);
}

/** Should another piece of a product be started? */
export function wanted(g: Board, item: string): boolean {
  const target = g.b.targets[item];
  if (!target || owed(g, item) > 0) return true;
  const all = dishes(g);
  if (all.includes(item) && plainOnly(g)) {
    if (item !== g.cfg.day.food.plain) return false;
    if (all.some((x) => g.b.targets[x]?.noLimit)) return true;
    return all.reduce((sum, x) => sum + stockOf(g, x), 0) < all.reduce((sum, x) => sum + (g.b.targets[x]?.amount ?? 0), 0);
  }
  return target.noLimit || (!target.resting && stockOf(g, item) < target.amount);
}

/** How many more pieces of a product are wanted now. */
export function moreWanted(g: Board, item: string): number {
  const target = g.b.targets[item];
  if (!wanted(g, item)) return 0;
  if (!target || target.noLimit) return Infinity;
  const all = dishes(g);
  if (!all.includes(item) || !plainOnly(g)) return Math.max(owed(g, item), target.amount - stockOf(g, item));
  return all.some((x) => g.b.targets[x]?.noLimit) ? Infinity : all.reduce((sum, x) => sum + (g.b.targets[x]?.amount ?? 0) - stockOf(g, x), 0);
}

/**
 * How much of its target there is of a product, 0-1: nothing while a plan waits for it. Without a limit it is measured by
 * the target it had at first.
 */
export function shareOf(g: Board, item: string): number {
  const target = g.b.targets[item];
  if (!target) return 1;
  if (awaited(g, item) > 0) return 0;
  const amount = target.noLimit ? (g.cfg.day.targets[item]?.amount ?? 0) : target.amount;
  return Math.min(1, stockOf(g, item) / Math.max(1, amount));
}

/**
 * Work stops at the target and starts again below a share of it [director]. The target is reached by finished pieces
 * only: a dish that is given up before it is begun does not count.
 */
export function runTargets(g: Battle): void {
  for (const item of Object.keys(g.b.targets)) {
    const t = g.b.targets[item];
    if (!t) continue;
    if (t.noLimit) t.resting = false;
    else if (finished(g, item) >= t.amount) t.resting = true;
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
function nutritionAboard(g: Board, road: boolean): number {
  let sum = 0;
  const worth = (goods: Goods | undefined): number => kindsIn(g.cfg, goods).reduce((all, item) => all + amountOf(goods, item) * (g.cfg.day.items[item]?.nutrition ?? 0), 0);
  for (const { carry } of g.b.otters) if (carry) sum += carry.amount * (g.cfg.day.items[carry.item]?.nutrition ?? 0);
  // What lies in a stove is a meal soon.
  for (const o of g.b.objects) if (objectDef(g.cfg, o).device?.dishes && (!road || onTheRoad(g, placeTiles(g, { at: 'object', id: o.id })))) sum += worth(o.holds);
  for (const key of Object.keys(g.b.stock)) if (!road || onTheRoad(g, [Number(key)])) sum += worth(g.b.stock[key]);
  return sum;
}

/** Days the food aboard lasts. On the road only what is within reach counts, as in the reading for the dark (`road`). */
export function foodDays(g: Board, road = g.b.travel.phase === 'moving'): number {
  return nutritionAboard(g, road) / (g.b.otters.length * g.cfg.day.food.perDay);
}

/** Days until the light comes back, and how many days of food are missing for them (0 or less = it lasts). Crops that ripen in time count. */
export function foodGap(g: Board, sky: Sky): { days: number; missing: number } {
  const { cfg } = g;
  const hour = hourTicks(g.config);
  const hours = sky.dark ? sky.toLight / hour : sky.toDark / hour + cfg.era.darkDays * cfg.time.hoursPerDay;
  let food = nutritionAboard(g, true);
  for (const [key, crop] of Object.entries(g.b.crops)) {
    const def = cfg.day.crops[crop.def];
    if (def && crop.sown && onTheRoad(g, [Number(key)]) && def.hours - crop.grown <= hours) food += def.yield * (cfg.day.items[def.item]?.nutrition ?? 0);
  }
  const days = hours / cfg.time.hoursPerDay;
  return { days, missing: days - food / (g.b.otters.length * cfg.day.food.perDay) };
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
