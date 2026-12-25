/**
 * Whose turn it is to get goods [director 2026-12-25]. The plans stand in one line: what an otter was told to do first,
 * then repairs, then in the order in which they were placed, whether a bench has to make something for them or not. Those
 * that can be finished with all that is aboard, one after the other, are sure of it. Whoever stands behind them gets what
 * they leave, and hands back what they lack; so plans that wait for more never keep each other from being finished.
 */
import type { TileIndex } from '../map/types';
import { nobodyMay, type Board } from './battle';
import { objectDef } from './derive';
import { inputsOf } from './devices';
import { amountOf, atHand, available, awaited, change, inside, kindsIn, missing, plansLack, plansTake, promised, recipeOf, rooted } from './goods';
import { jobTakes, rankOfJob } from './jobs';
import { isOpen } from './research';
import type { DeckObject, Goods, Job } from './types';
import { canGoOut } from './ways';

export interface Turns {
  /** The plans that can be finished with what is aboard, by their ids. */
  sure: ReadonlySet<number>;
  /** What benches have to make for them, in the order in which it is needed. */
  products: string[];
  /** What was counted for this line already. It holds as long as nobody moves anything, so for one decision. */
  known: Map<string, number>;
}

const nobody = (): Turns => ({ sure: new Set(), products: [], known: new Map() });

/** Counts something for a line once. */
function once(turns: Turns, key: string, count: () => number): number {
  let n = turns.known.get(key);
  if (n === undefined) turns.known.set(key, (n = count()));
  return n;
}

/** Does this device use up goods that plans could have as well? */
const isBench = (g: Board, o: DeckObject): boolean => {
  const { device } = objectDef(g.cfg, o);
  return device?.recipes != null && !device.dishes;
};

/** Is there a bench that makes this, switched on, and somebody who may work there? */
function makeable(g: Board, item: string): boolean {
  return isOpen(g, item) && g.b.objects.some((o) => isBench(g, o) && o.on && objectDef(g.cfg, o).device?.makes.includes(item) && !nobodyMay(g, 'crafting'));
}

/** All that plans could be given, wherever it is: a piece that is begun and has all it takes counts as made. */
function pool(g: Board, line: readonly Job[]): Goods {
  const { b, cfg } = g;
  const out: Goods = {};
  const add = (goods: Goods | undefined, may: (item: string) => boolean = () => true): void => {
    for (const item of kindsIn(cfg, goods)) if (may(item)) change(out, item, amountOf(goods, item));
  };
  for (const key of Object.keys(b.stock)) if (g.d.deck[Number(key) as TileIndex] === 1 || canGoOut(g)) add(b.stock[key]);
  for (const j of line) add(j.got);
  for (const o of b.otters) if (o.carry) change(out, o.carry.item, o.carry.amount);
  for (const o of b.objects) {
    const def = objectDef(cfg, o);
    if (def.fuelStore) continue;
    add(o.holds, (item) => !def.device || isBench(g, o) || !inputsOf(def.device, o.makes).some((x) => x.item === item));
    if (!def.device || !rooted(g, o)) continue;
    for (const input of inputsOf(def.device, o.makes)) change(out, input.item, -input.per);
    if (o.on) change(out, o.makes, 1);
  }
  return out;
}

/** Takes pieces out of the pool, or what they are made of. False, and the pool half used, when there is too little. */
function draw(g: Board, left: Goods, item: string, amount: number, products: string[]): boolean {
  const have = Math.min(amount, Math.max(0, amountOf(left, item)));
  change(left, item, -have);
  if (have === amount) return true;
  const takes = recipeOf(g.cfg, item);
  const inputs = Object.keys(takes);
  if (inputs.length === 0 || !makeable(g, item) || !inputs.every((x) => draw(g, left, x, (amount - have) * (takes[x] ?? 0), products))) return false;
  if (!products.includes(item)) products.push(item);
  return true;
}

/** The line as it is, or as it would be with this plan at its head. */
export function turnsOf(g: Board, ahead = -1): Turns {
  const line = g.b.jobs.filter((j) => jobTakes(g, j) && kindsIn(g.cfg, j.cost).some((item) => missing(j, item) > 0));
  if (line.length === 0) return nobody();
  const told = (j: Job): number => (j.id === ahead ? -1 : g.b.otters.some((o) => o.errand?.at === 'job' && o.errand.id === j.id) ? 0 : 1);
  line.sort((p, q) => told(p) - told(q) || rankOfJob(g, p) - rankOfJob(g, q) || p.id - q.id);
  let left = pool(g, line);
  const sure = new Set<number>();
  const products: string[] = [];
  for (const j of line) {
    const after = { ...left };
    const made = [...products];
    if (!kindsIn(g.cfg, j.cost).every((item) => draw(g, after, item, amountOf(j.cost, item), made))) continue;
    left = after;
    sure.add(j.id);
    products.splice(0, products.length, ...made);
  }
  return { sure, products, known: new Map() };
}

/** Pieces of an item that the plans which are sure still lack, in their places and for what is made for them. */
export function claimOf(g: Board, item: string, turns = turnsOf(g)): number {
  if (turns.sure.size === 0) return 0;
  const sure = (j: Job): boolean => turns.sure.has(j.id);
  return once(turns, `claim ${item}`, () => plansLack(g, item, sure) + plansTake(g, item, sure));
}

/** Pieces that benches hold back, or are being brought, for what they make for sure plans. */
function heldFor(g: Board, item: string, sure: (j: Job) => boolean): number {
  let sum = 0;
  for (const o of g.b.objects) {
    if (!isBench(g, o) || !recipeOf(g.cfg, o.makes)[item] || awaited(g, o.makes, sure) === 0) continue;
    const place = { at: 'object', id: o.id } as const;
    sum += Math.max(0, inside(g, o, item) - Math.max(0, available(g, place, item))) + promised(g, place, item, 'in');
  }
  return sum;
}

/** Pieces that sure plans lack beyond what lies free: plans further back have to hand them on. */
function shortFor(g: Board, item: string, turns: Turns): number {
  const claim = claimOf(g, item, turns);
  return claim === 0 ? 0 : once(turns, `short ${item}`, () => Math.max(0, claim - atHand(g, item) - heldFor(g, item, (j) => turns.sure.has(j.id))));
}

/** Pieces that lie free and that no sure plan lacks: for the others in the line. */
export function spareOf(g: Board, item: string, turns = turnsOf(g)): number {
  return once(turns, `spare ${item}`, () => {
    const free = atHand(g, item);
    const claim = free > 0 ? claimOf(g, item, turns) : 0;
    return claim === 0 ? free : Math.max(0, Math.min(free, free + heldFor(g, item, (j) => turns.sure.has(j.id)) - claim));
  });
}

/** Pieces that a sure plan may have now: what lies free, and what others hand on to it. */
export function dueOf(g: Board, item: string, turns: Turns): number {
  return once(turns, `due ${item}`, () => atHand(g, item) + lentAll(g, item, turns));
}

/** Does this plan wait for more than there is, so that what it has got may go to others? */
const lends = (g: Board, j: Job, turns: Turns): boolean => !turns.sure.has(j.id) && jobTakes(g, j) && kindsIn(g.cfg, j.cost).some((item) => missing(j, item) > 0);

/** Pieces that a plan has got but has to hand on, because one that is sure lacks them and they lie nowhere else. */
export function lent(g: Board, j: Job, item: string): number {
  const got = amountOf(j.got, item);
  if (got === 0) return 0;
  const turns = turnsOf(g);
  return turns.sure.size > 0 && lends(g, j, turns) ? Math.min(got, shortFor(g, item, turns)) : 0;
}

/** All of an item that plans have to hand on. */
export function lentAll(g: Board, item: string, turns = turnsOf(g)): number {
  if (turns.sure.size === 0 || shortFor(g, item, turns) === 0) return 0;
  const there = g.b.jobs.reduce((sum, j) => sum + (amountOf(j.got, item) > 0 && lends(g, j, turns) ? amountOf(j.got, item) - promised(g, { at: 'job', id: j.id }, item, 'out') : 0), 0);
  return Math.max(0, Math.min(there, shortFor(g, item, turns)));
}
