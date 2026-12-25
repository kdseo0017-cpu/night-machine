/** Plans that want the same goods (docs/DECISIONS.md, 2026-12-25): one after the other is finished, and none keeps another waiting for a last piece. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type Column } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import { readBattle, type Board } from './battle';
import { lacking } from './goods';
import { jobWaits } from './jobs';
import { buildProblem } from './placement';
import { BARE, bench, eventsOf, give, have, HOUSE, putObject, setAll, type Bench } from './testHelpers';
import { turnsOf } from './turns';
import type { GameEvent } from '../types';
import type { DeckObject, Job } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const PART = 'component';
const { recipes } = B.objects.workbench!.device!;
const TUBE = recipes!.mortar!.takes as { steel: number; component: number };
const REFINERY = B.objects.refinery!.cost as { steel: number; component: number };
const PER = recipes![PART]!.takes.steel!;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const shopOf = (t: Bench): DeckObject => t.b.objects.find((o) => o.def === 'workbench')!;
const job = (t: Bench, def: string): Job => t.b.jobs.find((j) => j.def === def)!;
const mortars = (t: Bench): number => Object.values(t.world.state.map.mount).filter((x) => x.def === 'mortar').length;
const refineries = (t: Bench): number => t.b.objects.filter((o) => o.def === 'refinery').length;
const PLACES: Record<string, [number, number]> = { mortar: [3, 0], refinery: [1, 5], smelter: [3, 6], researchBench: [5, 6], turret: [0, 3], freezerRack: [2, 1], stove: [4, 1], wall: [1, 3] };

/** A house in the morning with a workbench and these goods, where everybody does everything and nothing is made for stock. */
function house(goods: Record<string, number>, columns: readonly Column[] = COLUMNS, seed = 1): Bench {
  const t = bench(seed, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], goods: {}, turrets: [], objects: HOUSE.objects.filter((o) => !['freezerRack', 'materialRack', 'stove', 'rig'].includes(o.def)), research: ['mortar', 'refinery'] } });
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = columns.includes(c) ? 'normal' : 'never';
  for (const target of Object.values(t.b.targets)) Object.assign(target, { amount: 0, noLimit: false });
  putObject(t, 'workbench', 6, 1);
  lay(t, goods);
  return t;
}
/** Each kind on tiles of its own, no more on one than fits. */
function lay(t: Bench, goods: Record<string, number>): void {
  const free = [[6, 6], [6, 5], [6, 4], [6, 3], [5, 5], [2, 6], [1, 1], [2, 5]] as const;
  let i = 0;
  for (const item of Object.keys(goods)) {
    for (let left = goods[item]!; left > 0; i++) {
      const n = Math.min(left, Math.floor(B.goods.floorVolume / B.items[item]!.volume));
      const [x, y] = free[i % free.length]!;
      give(t, { tile: t.at(x, y) }, item, n);
      left -= n;
    }
  }
}
const place = (def: string): { type: 'build.place'; def: string; tile: number; turned: boolean } => ({ type: 'build.place', def, tile: 0, turned: false });
const plan = (t: Bench, ...defs: string[]): void => void t.step(...defs.map((def) => ({ ...place(def), tile: t.at(...PLACES[def]!) })));

describe('two plans, and goods for one of them', () => {
  // Enough for each alone, and too little for both.
  const steel = TUBE.steel + REFINERY.steel - 5;

  it('the one that was placed first is finished, whether a bench has to make it or not, and the other waits', () => {
    for (const [first, second] of [['mortar', 'refinery'], ['refinery', 'mortar']] as const) {
      const t = house({ steel, [PART]: TUBE.component });
      plan(t, first, second);
      t.until(() => job(t, first) === undefined, 8 * HOUR);
      expect(job(t, second), first).toBeDefined();
      expect([mortars(t), refineries(t)]).toEqual(first === 'mortar' ? [1, 0] : [0, 1]);
      t.run(HOUR);
      expect([jobWaits(board(t), job(t, second), t.world.clock), lacking(board(t), job(t, second)).length > 0]).toEqual(['noGoods', true]);
      // The rest comes, and it is finished as well.
      lay(t, { steel: 5 + REFINERY.component * PER + 30 });
      t.until(() => t.b.jobs.length === 0, 8 * HOUR);
    }
  });

  it('what an otter is told to do first comes first', () => {
    const t = house({ steel, [PART]: TUBE.component });
    plan(t, 'mortar', 'refinery');
    t.step({ type: 'otter.do', otter: t.b.otters[2]!.id, tile: job(t, 'refinery').tile });
    t.until(() => refineries(t) === 1, 3 * HOUR);
    expect(mortars(t)).toBe(0);
  });

  it('a piece that is begun keeps what it is made of while its otter is away, and is finished', () => {
    // The day of the record: the mortar was half made when the refinery was ordered, and the smith went to eat.
    const t = house({ steel: TUBE.steel, [PART]: TUBE.component });
    plan(t, 'mortar');
    const shop = shopOf(t);
    t.until(() => shop.progress > 0, 3 * HOUR);
    const smith = t.b.otters.find((o) => o.device === shop.id)!;
    plan(t, 'refinery');
    smith.marks.crafting = 'never';
    for (const o of t.b.otters) o.marks.crafting = 'never';
    lay(t, { steel: REFINERY.steel - 3 });
    for (let i = 0; i < HOUR; i++) {
      t.step();
      expect(shop.holds).toMatchObject(TUBE);
    }
    expect(refineries(t)).toBe(0);
    for (const o of t.b.otters) o.marks.crafting = 'normal';
    t.until(() => mortars(t) === 1, 4 * HOUR);
  });

  it('goods that were shared out between them before come together again', () => {
    const t = house({});
    plan(t, 'mortar', 'refinery');
    const shop = shopOf(t);
    const other = job(t, 'refinery');
    // As the save of that day had it: 40 of 80 steel in a half made mortar, 40 in the refinery, 37 in the rack.
    give(t, { object: shop.id }, 'steel', TUBE.steel / 2);
    give(t, { object: shop.id }, PART, TUBE.component);
    Object.assign(shop, { makes: 'mortar', progress: 1000 });
    other.got.steel = REFINERY.steel;
    t.b.made.steel = (t.b.made.steel ?? 0) + REFINERY.steel;
    lay(t, { steel: TUBE.steel / 2 - 3 });
    const again = loadWorld(saveWorld(t.world), t.config.version);
    expect(again.state.battle?.jobs).toHaveLength(2);
    t.until(() => mortars(t) === 1, 5 * HOUR);
    expect(t.b.jobs).toEqual([other]);
    expect(have(t, 'steel')).toBe(TUBE.steel + REFINERY.steel - 3 - TUBE.steel);
  });

  it('a half made piece out of which something was taken is given up for a plan that can be finished', () => {
    const t = house({});
    const shop = shopOf(t);
    give(t, { object: shop.id }, PART, TUBE.component);
    Object.assign(shop, { makes: 'mortar', progress: 1000 });
    lay(t, { steel: REFINERY.steel });
    plan(t, 'refinery');
    t.until(() => refineries(t) === 1, 4 * HOUR);
  });
});

describe('several plans at once', () => {
  it('as long as one of them can be finished one is, whatever goods there are (`IdleWatch` looks on)', () => {
    let finished = 0;
    for (let seed = 1; seed <= 10; seed++) {
      // A small fixed series of numbers for each round.
      let n = seed * 7919;
      const pick = (most: number): number => ((n = (n * 48271) % 2147483647), n % most);
      const t = house({ steel: 20 + pick(140), [PART]: pick(9), stone: pick(60), ore: pick(30) }, COLUMNS, seed);
      const all = Object.keys(PLACES);
      const defs = Array.from({ length: 3 + pick(2) }, () => all.splice(pick(all.length), 1)[0]!);
      const events: GameEvent[] = [];
      for (const def of defs) {
        // Some do not fit beside each other: then it is one plan less.
        if (buildProblem(board(t), def, t.at(...PLACES[def]!), false) === null) plan(t, def);
        events.push(...t.run(pick(600)));
      }
      for (let i = 0; i < 8 * HOUR && t.b.jobs.length > 0; i++) events.push(...t.step());
      expect(turnsOf(board(t)).sure.size, `${seed}: ${defs.join(', ')}`).toBe(0);
      finished += eventsOf(events, 'job.done').length;
    }
    expect(finished).toBeGreaterThan(10);
  }, 120_000);
});
