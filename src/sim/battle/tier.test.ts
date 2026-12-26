/** The generator's tiers (docs/DECISIONS.md, 2026-12-22; docs/design/power-research-craft-skills.md, 9). */
import { describe, expect, it } from 'vitest';
import { battleConfig, type StartDef } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import { readBattle, type Board } from './battle';
import { jobTiles } from './placement';
import { signalGain } from './raid';
import { capReason, moduleCap, outputOf, upgradeProblem } from './tier';
import { BARE, bench, eventsOf, free, give, HOUSE, objectOf, raised, setAll, setHour, stageRaid, store, supplies, type Bench } from './testHelpers';

const B = battleConfig.battle;
const { tiers } = B.growth;
const [LOW, HIGH] = tiers as [(typeof tiers)[number], (typeof tiers)[number]];
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const ORDER = { type: 'generator.upgrade' } as const;

/** The house in the morning, with what the upgrade takes. */
function house(start: Partial<StartDef> = {}, dark = false): Bench {
  const t = bench(1, { ...BARE, era: { ...B.era, on: dark }, start: { ...HOUSE, crops: [], hour: B.time.workFrom, goods: { ...HIGH.cost, preservedMeal: 15 }, ...start } });
  setAll(t, { hunger: 100, rest: 100 });
  return t;
}
const plan = (t: Bench) => t.b.jobs.find((j) => j.kind === 'upgrade');
const working = (t: Bench): number => {
  t.until(() => (plan(t)?.done ?? 0) > 0, 4 * HOUR);
  return plan(t)!.otter;
};

describe('the tiers', () => {
  it('are what was decided, pinned here and nowhere else', () => {
    expect(tiers.map((x) => [x.output, x.modules])).toEqual([[50, 2], [90, 4]]);
    expect([HIGH.cost, HIGH.seconds, HIGH.needs]).toEqual([{ steel: 60, component: 12 }, 180, 'generator2']);
    expect(B.research.generator2).toEqual({ hours: 48, after: [] });
  });

  it('the game begins at the first, and a new tier only ever gives more', () => {
    expect(house().b.tier).toBe(1);
    expect(HIGH.output).toBeGreaterThan(LOW.output);
    expect(HIGH.modules).toBeGreaterThan(LOW.modules);
  });

  it('refuses in this order: the highest, ordered already, not found out', () => {
    const t = house({ research: [] });
    expect(t.reason(ORDER)).toBe('needsResearch');
    t.b.research.done = [HIGH.needs];
    expect(t.reason(ORDER)).toBeNull();
    t.b.research.done = [];
    expect(t.reason(ORDER)).toBe('upgradeOrdered');
    t.step({ type: 'job.cancel', job: plan(t)!.id });
    raised(t);
    expect([t.reason(ORDER), upgradeProblem(board(t))]).toEqual(['topTier', 'topTier']);
  });

  it('can be ordered before its goods are there, and a bench makes the components without a target', () => {
    const t = house({ goods: { preservedMeal: 15 }, objects: [...HOUSE.objects, { def: 'workbench', x: 1, y: 3, turned: false }] });
    t.step({ type: 'target.set', item: 'component', way: 'stock', amount: 0 }, ORDER);
    supplies(t);
    give(t, { tile: t.at(2, 6) }, 'steel', 25);
    give(t, { tile: t.at(3, 6) }, 'steel', 25);
    // As many as it takes, and not one more. The hours of the bench are not what is tested.
    t.until(() => {
      setAll(t, { hunger: 100, rest: 100 });
      return plan(t)?.got.component === HIGH.cost.component;
    }, 72 * HOUR);
    t.run(HOUR);
    expect(t.b.made.component).toBe(HIGH.cost.component);
  });
});

describe('the work on it', () => {
  it('takes its seconds of one otter, and the new output and cap hold from the tick it is done', () => {
    const t = house();
    t.step(ORDER);
    expect(jobTiles(board(t), plan(t)!).length).toBe(9);
    working(t);
    const from = t.world.clock.tick;
    const events = t.until(() => {
      const g = board(t);
      const done = t.b.tier === 2;
      expect([outputOf(g), moduleCap(g)]).toEqual(done ? [HIGH.output, HIGH.modules] : [LOW.output, LOW.modules]);
      return done;
    }, 2 * t.seconds(HIGH.seconds));
    expect(eventsOf(events, 'generator.upgraded')).toMatchObject([{ tier: 2 }]);
    expect(t.world.clock.tick - from).toBeGreaterThanOrEqual(t.seconds(HIGH.seconds) - 2);
    expect(t.b.jobs).toEqual([]);
    for (const item of Object.keys(HIGH.cost)) expect(t.b.made[item] ?? 0).toBeGreaterThanOrEqual(0);
    expect(t.b.objects.filter((o) => o.def === 'heart').length).toBe(1);
  });

  it('may be done in several turns: what is done and what lies in it stays', () => {
    const t = house();
    t.step(ORDER);
    const who = working(t);
    t.run(t.seconds(20));
    const { done } = plan(t)!;
    free(t, t.b.otters.find((o) => o.id === who)!);
    setHour(t, 23);
    t.run(HOUR);
    expect([plan(t)!.done >= done, plan(t)!.got, t.b.tier]).toEqual([true, HIGH.cost, 1]);
    // Another one takes it up in the morning and finishes it.
    const half = plan(t)!.done;
    for (const o of t.b.otters) o.marks.construction = o.id === who ? 'never' : 'first';
    free(t, t.b.otters.find((o) => o.id === who)!);
    setHour(t, B.time.workFrom);
    setAll(t, { hunger: 100, rest: 100 });
    t.until(() => plan(t)!.done > half, 2 * HOUR);
    expect(plan(t)!.otter).not.toBe(who);
    t.until(() => t.b.tier === 2, 2 * t.seconds(HIGH.seconds));
  });

  it('goes on while the machine drives, whose fuel is brought all the same', () => {
    const t = house({ fuel: 300 });
    t.step(ORDER);
    working(t);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(20));
    const { done } = plan(t)!;
    const heart = objectOf(t, 'heart');
    t.b.made.shale = (t.b.made.shale ?? 0) - ((heart.holds.shale ?? 0) - 20);
    heart.holds = { shale: 20 };
    const tank = objectOf(t, 'fuelTank');
    give(t, { object: tank.id }, 'shale', 80);
    t.until(() => t.b.tier === 2, 8 * HOUR);
    expect(done).toBeGreaterThan(0);
    expect(store(t)).toBeGreaterThan(0);
    expect(t.b.travel.phase).toBe('moving');
  });

  it('is finished while the machine drives through the dark', () => {
    const t = house({ fuel: 300 }, true);
    t.step(ORDER);
    working(t);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(20));
    // The first morning of the dark, with nearly all of the work still to do.
    setHour(t, B.era.lightDays * B.time.hoursPerDay + B.time.workFrom);
    setAll(t, { hunger: 100, rest: 100 });
    plan(t)!.done = 1;
    expect(t.b.tier).toBe(1);
    t.until(() => t.b.tier === 2, 8 * HOUR);
    expect([t.b.era.dark, t.b.travel.phase]).toEqual([true, 'moving']);
  });

  it('rests while the lever is down and goes on afterwards', () => {
    const t = house();
    t.step(ORDER);
    working(t);
    stageRaid(t, [[4, 60]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    const { done } = plan(t)!;
    t.run(t.seconds(10));
    expect(plan(t)!.done).toBe(done);
    t.step({ type: 'lever.set', down: false });
    t.until(() => t.b.tier === 2, 4 * t.seconds(HIGH.seconds));
  });

  it('called off gives everything back beside the generator and loses the work', () => {
    const t = house();
    t.step(ORDER);
    working(t);
    t.step({ type: 'job.cancel', job: plan(t)!.id });
    for (const [item, n] of Object.entries(HIGH.cost)) expect(Object.values(t.b.stock).reduce((sum, g) => sum + (g[item] ?? 0), 0)).toBe(n);
    expect(t.reason(ORDER)).toBeNull();
    expect(plan(t)!.done).toBe(0);
  });

  it('is undone like any other order', () => {
    const t = house();
    t.step(ORDER);
    t.step({ type: 'order.undo' });
    expect(t.b.jobs).toEqual([]);
  });

  it('saved in the middle it goes on the same way', () => {
    const t = house();
    t.step(ORDER);
    working(t);
    const other = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < t.seconds(HIGH.seconds) + HOUR; i++) {
      t.sim.step(t.world, []);
      t.sim.step(other, []);
    }
    expect(t.b.tier).toBe(2);
    expect(saveWorld(other)).toBe(saveWorld(t.world));
  });
});

describe('what it changes', () => {
  it('at the cap a module is refused for the generator, at the last tier for good', () => {
    const t = house();
    const east = (): number => t.at(9 * (1 + t.b.joined.length), 0);
    const join = (): void => {
      const { size } = t.b.deck;
      t.b.joined.push({ x: t.b.deck.x + size * (1 + t.b.joined.length), y: t.b.deck.y, closed: false });
      t.sim.dropDerived(t.world);
    };
    expect(capReason(board(t))).toBe('tier');
    for (const x of t.b.objects) if (x.def === 'rig') x.tile = t.at(0, 6);
    for (let i = 1; i < LOW.modules; i++) join();
    expect(t.reason({ type: 'module.place', tile: east() })).toBe('tier');
    raised(t);
    expect(t.reason({ type: 'module.place', tile: east() })).toBeNull();
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    for (let i = LOW.modules; i < HIGH.modules; i++) join();
    expect(t.reason({ type: 'module.place', tile: east() })).toBe('mostModules');
  });

  it('raids follow the full output, not the power in use', () => {
    const t = house();
    const before = signalGain(t.config, t.b);
    raised(t);
    expect(signalGain(t.config, t.b) - before).toBeCloseTo((B.raids.signal.pace * (HIGH.output - LOW.output)) / B.raids.signal.outputPer);
  });
});
