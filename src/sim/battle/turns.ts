/**
 * Whose turn it is [director 2026-12-25]. The plans stand in one line: what an otter was told to do first, then repairs,
 * then in the order in which they were placed. From the front each keeps what it lacks of all that is aboard and of all that
 * comes, for itself and for what a machine has to make for it first; a plan further back gets what those before it do not
 * need, kind by kind. The otters work along the same line. There is one exception: when nothing can make what a plan
 * lacks and the machine for it is planned too, that machine goes right before it, or both would wait forever. For the
 * same reason what a plan waits for in its place (./waiting.ts), such as the wall under a turret, comes before it.
 * Before the whole line stands what a turret with little or nothing in its store is to fire, as far as it is ordered [ops 2026-12-26, for
 * testing]: without it the plans and the parts would keep the turret silent for days.
 */
import type { BattleConfig } from '../../config';
import type { TileIndex } from '../map/types';
import { counted, type Board } from './battle';
import { objectDef } from './derive';
import { batchesFor, batchOf, inputsNow } from './devices';
import { amountOf, available, change, inside, kindsIn, missing, objectBusy, promised, recipeOf, rooted, total, trayRoom } from './goods';
import { jobShut, jobTakes, rankOfJob } from './jobs';
import { isOpen } from './research';
import { readAmmo } from './rounds';
import type { DeckObject, Goods, Job } from './types';
import { waitsFor } from './waiting';
import { canGoOut } from './ways';

export interface Turns {
  /** Where each plan stands in the line. Those of one stroke of the mouse stand together: among them the nearest is worked on first. */
  place: ReadonlyMap<number, number>;
  /** What each plan that still lacks goods gets of the finished goods aboard, with what it has got already. */
  gets: ReadonlyMap<number, Goods>;
  /** What is not aboard for each of them, down to what the bench would make its parts of. */
  lacks: ReadonlyMap<number, Goods>;
  /** The plan further ahead that takes a kind of goods before it. */
  behind: ReadonlyMap<number, Readonly<Record<string, number>>>;
  /** What machines have to make for the plans, in the order in which it is needed. */
  products: readonly string[];
  /** Pieces that the plans wait for and that nobody has begun, and those that lie begun in a machine. */
  toMake: Goods;
  begun: Goods;
  /** Pieces that turrets with little or nothing left wait for and that nobody has begun: they are made before all others. */
  urgent: Goods;
  /** What is kept to make each product of. */
  parts: Readonly<Record<string, Goods>>;
  /** What no plan needs. */
  left: Goods;
}

/** Can what lies in the tray of this device be used for something else as well? */
const isBench = (g: Board, o: DeckObject): boolean => {
  const { device } = objectDef(g.cfg, o);
  return device?.recipes != null && !device.dishes;
};

/** What a piece of something is made of. */
interface Make {
  /** After a recipe, or else out of what a machine is fed with: nobody counts that as a part of it. */
  recipe: boolean;
  /** Kinds and how much of each. What has to be made itself comes first, or it would find nothing left to make it of. */
  takes: readonly (readonly [string, number])[];
}

function makeOf(cfg: BattleConfig, item: string): Make {
  const recipe = recipeOf(cfg, item);
  const made = (x: string): boolean => Object.keys(recipeOf(cfg, x)).length > 0;
  const kinds = kindsIn(cfg, recipe);
  if (kinds.length > 0) return { recipe: true, takes: kinds.sort((p, q) => Number(made(q)) - Number(made(p))).map((x) => [x, amountOf(recipe, x)]) };
  const fed = Object.values(cfg.objects).find(({ device }) => device?.takes && !device.recipes && device.makes.includes(item))?.device?.takes;
  return { recipe: false, takes: fed ? [[fed.item, fed.per]] : [] };
}

interface Pool {
  /** All that plans could be given, wherever it is. */
  left: Goods;
  /** Pieces that are begun and have all they take. */
  soon: Goods;
  /** What lies in machines that make only one thing of it. */
  trays: Goods;
}

function pool(g: Board, line: readonly Job[]): Pool {
  const { b, cfg } = g;
  const out: Pool = { left: {}, soon: {}, trays: {} };
  const add = (goods: Goods | undefined, to = out.left): void => {
    if (goods) for (const item of Object.keys(goods)) change(to, item, amountOf(goods, item));
  };
  const outside = canGoOut(g);
  for (const key of Object.keys(b.stock)) if (outside || g.d.deck[Number(key) as TileIndex] === 1) add(b.stock[key]);
  for (const j of line) if (Object.keys(j.got).length > 0 && jobTakes(g, j)) add(j.got);
  for (const o of b.otters) if (o.carry) change(out.left, o.carry.item, o.carry.amount);
  for (const o of b.objects) {
    const def = objectDef(cfg, o);
    if (def.fuelStore) continue;
    const { device } = def;
    for (const item of Object.keys(o.holds)) {
      if (isBench(g, o) || trayRoom(device, item) === 0) change(out.left, item, amountOf(o.holds, item));
      else if (o.on && !device?.dishes) change(out.trays, item, amountOf(o.holds, item));
    }
    if (!device || !rooted(g, o)) continue;
    for (const input of inputsNow(g, o, o.makes)) change(out.left, input.item, -input.per);
    if (o.on && !objectBusy(g, o)) change(out.soon, o.makes, batchOf(cfg, o.makes));
  }
  return out;
}

/**
 * Can nobody work on it because of where the machine is, however many goods there are: while it drives, or with a rock
 * where a module is to be? That may last a whole dark era, so meanwhile the plan keeps only what lies at its place, and
 * has its old turn again afterwards [ops 2026-12-25, for testing].
 */
function outOfReach(g: Board, j: Job): boolean {
  const shut = jobShut(g, j);
  return shut === 'notAnchored' || shut === 'rock' || shut === 'bunker' || shut === 'guards';
}

/** What turrets lack that have little or nothing left (`AmmoConfig.firstBelow`), as far as it is ordered. */
function silentNeeds(g: Board): Goods {
  const out: Goods = {};
  for (const key of Object.keys(g.b.magazines)) {
    const x = readAmmo(g, Number(key) as TileIndex);
    if (x && x.shots <= x.most * g.cfg.ammo.firstBelow) change(out, x.item, x.holds - x.pieces);
  }
  for (const item of Object.keys(out)) {
    const target = g.b.targets[item];
    const most = !target || target.paused || (target.way === 'stock' && target.resting) || !isOpen(g, item) ? 0 : target.way === 'stock' ? target.amount : target.way === 'count' ? target.count : Infinity;
    out[item] = Math.min(amountOf(out, item), most);
  }
  return out;
}

/** The line as it is, or as it would be with this plan at its head. */
export function turnsOf(g: Board, ahead = -1): Turns {
  return counted(g, `turns ${ahead}`, () => lineUp(g, ahead));
}

function lineUp(g: Board, ahead: number): Turns {
  const { b, cfg } = g;
  const place = new Map<number, number>();
  const gets = new Map<number, Goods>();
  const lacks = new Map<number, Goods>();
  const behind = new Map<number, Record<string, number>>();
  const products: string[] = [];
  const toMake: Goods = {};
  const begun: Goods = {};
  const urgent: Goods = {};
  const parts: Record<string, Goods> = {};
  const waits = (j: Job): boolean => Object.keys(j.cost).some((item) => missing(j, item) > 0);
  const { left, soon, trays } = pool(g, b.jobs.filter(waits));

  const makes = new Map<string, Make>();
  const make = (item: string): Make => {
    let known = makes.get(item);
    if (!known) makes.set(item, (known = makeOf(cfg, item)));
    return known;
  };

  const told = new Set(b.otters.flatMap((o) => (o.errand?.at === 'job' ? [o.errand.id] : [])));
  const turn = (j: Job): [number, number, number] => {
    const rank = rankOfJob(g, j);
    return [j.id === ahead ? 0 : told.has(j.id) ? 1 : 2, rank, j.kind === 'repair' ? 0 : (j.stroke ?? j.id)];
  };
  const line = b.jobs.map((j) => ({ j, turn: turn(j) })).sort((p, q) => p.turn[0] - q.turn[0] || p.turn[1] - q.turn[1] || p.turn[2] - q.turn[2] || p.j.id - q.j.id);

  /** What nothing makes yet, but for a machine that is planned. */
  const standing = new Set(b.objects.flatMap((o) => objectDef(cfg, o).device?.makes ?? []));
  const planned = new Map<string, number[]>();
  line.forEach(({ j }, i) => {
    if (j.kind !== 'build' || j.layer !== 'object') return;
    for (const item of cfg.objects[j.def]?.device?.makes ?? []) if (!standing.has(item)) planned.set(item, [...(planned.get(item) ?? []), i]);
  });
  /** The machine that has to stand first, or -1. */
  const machineFor = (j: Job): number => {
    const [have, near] = [{ ...left }, { ...soon }];
    const find = (item: string, amount: number): number => {
      const open = amount - take(have, item, amount);
      const more = open - take(near, item, open);
      if (more === 0) return -1;
      const machine = planned.get(item)?.find((i) => !seen.has(i));
      if (machine !== undefined) return machine;
      const { recipe, takes } = make(item);
      if (recipe) {
        for (const [x, per] of takes) {
          const i = find(x, more * per);
          if (i >= 0) return i;
        }
      }
      return -1;
    };
    const own = jobTakes(g, j);
    for (const item of kindsIn(cfg, j.cost)) {
      const i = find(item, own ? amountOf(j.cost, item) : missing(j, item));
      if (i >= 0) return i;
    }
    return -1;
  };

  /** Who takes each kind of goods first, and has not got all of it yet. */
  const first = new Map<string, { id: number; stroke: string }>();
  const seen = new Set<number>();
  /** Plans that keep nothing now. */
  const out = new Set<Job>();
  let spot = 0;
  let last = '';
  const visit = (i: number): void => {
    const { j, turn: mine } = line[i] as (typeof line)[number];
    seen.add(i);
    const open = waits(j);
    const before = open ? waitsFor(g, j) : [];
    for (const x of before) {
      const k = line.findIndex((y) => y.j === x);
      if (k >= 0 && !seen.has(k)) visit(k);
    }
    const sitsOut = open && (outOfReach(g, j) || before.some((x) => out.has(x)));
    if (sitsOut) out.add(j);
    if (open && !sitsOut && planned.size > 0) for (let k = machineFor(j); k >= 0; k = machineFor(j)) visit(k);
    const stroke = mine.join(' ');
    if (stroke !== last) spot++;
    last = stroke;
    place.set(j.id, spot);
    if (!open) return;
    if (sitsOut) {
      gets.set(j.id, { ...j.got });
      return;
    }

    const lack: Goods = {};
    const wants = new Set<string>();
    /** Takes finished pieces, and what the others are to be made of. How many finished ones there are. `tell` = what is not there is told. */
    const draw = (item: string, amount: number, tell: boolean): number => {
      const have = take(left, item, amount);
      const near = take(soon, item, amount - have);
      change(begun, item, near);
      const more = amount - have - near;
      if (more === 0) return have;
      change(toMake, item, more);
      // A part is told by what it is made of, unless nothing here makes it.
      const { recipe, takes } = make(item);
      const raw = !recipe || !(standing.has(item) || cfg.items[item]?.piece);
      if (tell && raw) change(lack, item, more);
      for (const [x, per] of takes) {
        const need = more * per - (recipe ? 0 : take(trays, x, more * per));
        if (need === 0) continue;
        wants.add(x);
        change((parts[item] ??= {}), x, draw(x, need, tell && !raw));
      }
      if (takes.length > 0 && !products.includes(item)) products.push(item);
      return have;
    };
    const got: Goods = {};
    const own = jobTakes(g, j);
    for (const item of kindsIn(cfg, j.cost)) {
      // What lies at a place where nobody can get at it now stays there.
      const there = own ? 0 : amountOf(j.got, item);
      if (missing(j, item) > 0) wants.add(item);
      change(got, item, there + draw(item, amountOf(j.cost, item) - there, true));
    }
    gets.set(j.id, got);
    lacks.set(j.id, lack);
    const firsts: Record<string, number> = {};
    for (const item of Object.keys(lack)) {
      const other = first.get(item);
      if (other && other.stroke !== stroke) firsts[item] = other.id;
    }
    behind.set(j.id, firsts);
    for (const item of wants) if (!first.has(item)) first.set(item, { id: j.id, stroke });
  };
  const needs = silentNeeds(g);
  /** What is being mended keeps its goods all the same. */
  const mends = (item: string): number => b.jobs.reduce((sum, j) => sum + (j.kind === 'repair' ? missing(j, item) : 0), 0);
  for (const item of Object.keys(needs).sort()) {
    const recipe = b.objects.map((o) => objectDef(cfg, o).device?.recipes?.[item]).find((x) => x);
    const more = amountOf(needs, item) - amountOf(left, item) - amountOf(soon, item);
    if (!recipe || more <= 0) continue;
    const pays = (way: Goods): boolean => Object.keys(way).every((x) => amountOf(left, x) >= amountOf(way, x));
    const way = recipe.or && !pays(recipe.takes) && pays(recipe.or) ? recipe.or : recipe.takes;
    for (const x of Object.keys(way)) change((parts[item] ??= {}), x, take(left, x, Math.min(batchesFor(cfg, item, more) * amountOf(way, x), Math.max(0, amountOf(left, x) - mends(x)))));
    urgent[item] = more;
    products.push(item);
  }
  line.forEach((_, i) => {
    if (!seen.has(i)) visit(i);
  });
  return { place, gets, lacks, behind, products, toMake, begun, urgent, parts, left };
}

/** Takes up to so many out of a pile. How many it were. */
function take(goods: Goods, item: string, amount: number): number {
  const have = Math.min(amount, Math.max(0, amountOf(goods, item)));
  change(goods, item, -have);
  return have;
}

/** Pieces that may still be brought to a plan: its share, less what it has got and what is on the way. */
export function dueOf(g: Board, j: Job, item: string, turns = turnsOf(g)): number {
  const gets = turns.gets.get(j.id);
  return gets ? Math.max(0, amountOf(gets, item) - amountOf(j.got, item) - promised(g, { at: 'job', id: j.id }, item, 'in')) : 0;
}

/** Is everything that a plan takes finished, aboard and not kept for a plan further ahead? */
export function hasAll(g: Board, j: Job): boolean {
  // The line is the dear question, and most plans that wait lack more than there is in any case.
  if (Object.keys(j.cost).some((item) => total(g.b, item) < amountOf(j.cost, item))) return false;
  const gets = turnsOf(g).gets.get(j.id);
  return !gets || Object.keys(j.cost).every((item) => amountOf(gets, item) >= amountOf(j.cost, item));
}

/** Pieces that a plan has got but has to hand on, because one further ahead lacks them and there are no others. */
export function lent(g: Board, j: Job, item: string): number {
  if (amountOf(j.got, item) === 0) return 0;
  const gets = turnsOf(g).gets.get(j.id);
  return gets ? Math.max(0, amountOf(j.got, item) - amountOf(gets, item) - promised(g, { at: 'job', id: j.id }, item, 'out')) : 0;
}

/** All of an item that plans have to hand on. */
export function lentAll(g: Board, item: string): number {
  return g.b.jobs.reduce((sum, j) => sum + lent(g, j, item), 0);
}

/** What is in the piece that a machine has begun: that is nobody's any more. */
const inPiece = (g: Board, o: DeckObject, item: string): number => (rooted(g, o) ? amountOf(recipeOf(g.cfg, o.makes), item) : 0);

/** What another machine holds back of its share, or is being brought. */
function heldBy(g: Board, o: DeckObject, item: string): number {
  const place = { at: 'object', id: o.id } as const;
  return (isBench(g, o) ? Math.max(0, inside(g, o, item) - Math.max(0, available(g, place, item)) - inPiece(g, o, item)) : 0) + promised(g, place, item, 'in');
}

/**
 * How much of an item a machine may use for this product: what is kept for making it for the plans, and what no plan
 * needs. `all` = what it could get at, with what it holds. What the other machines have of their share is off already.
 */
export function shareFor(g: Board, o: DeckObject, item: string, makes: string, all: number): number {
  const { parts } = turnsOf(g);
  const bound = makes === o.makes ? inPiece(g, o, item) : 0;
  let free = all - bound;
  for (const j of g.b.jobs) free -= dueOf(g, j, item);
  let mine = amountOf(parts[makes], item);
  for (const product of Object.keys(parts)) free -= amountOf(parts[product], item);
  for (const x of g.b.objects) {
    const share = x === o ? 0 : amountOf(parts[x.makes], item);
    if (share === 0) continue;
    const held = Math.min(share, heldBy(g, x, item));
    free += held;
    if (x.makes === makes) mine -= held;
  }
  return Math.max(0, Math.min(all, bound + Math.max(0, mine) + Math.max(0, free)));
}

/**
 * Less than its share (`shareFor`) can never be, told without the line: all but what the plans still lack, when no other
 * product takes the item. The line only settles how much of it is for the plans and how much for this product.
 */
export function leastShare(g: Board, item: string, makes: string, all: number): number {
  const others = Object.values(g.cfg.objects).some(({ device }) =>
    device?.recipes ? Object.keys(device.recipes).some((x) => x !== makes && (device.recipes?.[x]?.takes[item] || device.recipes?.[x]?.or?.[item])) : device?.takes?.item === item && device.makes.some((x) => x !== makes),
  );
  return others ? 0 : g.b.jobs.reduce((left, j) => left - Math.max(0, missing(j, item)), all);
}

/** Pieces of an item that a bench keeps in its tray to make what plans wait for. A bench that was there before it has its share first. */
export function trayShare(g: Board, o: DeckObject, item: string): number {
  const share = amountOf(turnsOf(g).parts[o.makes], item);
  if (share === 0) return 0;
  return g.b.objects.reduce((left, x) => (x.id < o.id && x.makes === o.makes && isBench(g, x) ? left - amountOf(x.holds, item) + inPiece(g, x, item) : left), share);
}

/** Pieces of an item that plans wait for, by themselves or for something that is made for them, and that have to be made or found first. */
export function awaited(g: Board, item: string): number {
  const { toMake, begun } = turnsOf(g);
  return amountOf(toMake, item) + amountOf(begun, item);
}

/** Pieces of an item that go into what is made for the plans. */
export function plansTake(g: Board, item: string): number {
  if (g.b.jobs.length === 0) return 0;
  const products = Object.values(g.cfg.objects).flatMap((def) => Object.keys(def.device?.recipes ?? {}));
  return [...new Set(products)].reduce((sum, product) => sum + (recipeOf(g.cfg, product)[item] ?? 0) * awaited(g, product), 0);
}
