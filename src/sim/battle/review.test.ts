/** Mistakes found by the review of build 2, each with the way that led to it. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { COLUMNS, type Column, type Mark } from '../../config';
import type { Otter } from './types';
import { readBattle } from './battle';
import { landAt } from './derive';
import { cropGoal } from './crops';
import { room } from './goods';
import { moduleTiles } from './placement';
import { CORNERS, HOUSE, bench, disarm, eventsOf, give, have, objectOf, putBuilding, putObject, setCrop, stageRaid, type Bench, BARE } from './testHelpers';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;

const start = (over: Partial<StartDef>, more: Partial<BattleConfig> = {}): Partial<BattleConfig> => ({ era: { ...B.era, on: false }, start: { ...CORNERS, hour: 7, ...over }, ...more });

function only(t: Bench, marks: Partial<Record<Column, Mark>>, crew: readonly Otter[] = t.b.otters): void {
  for (const o of crew) for (const c of COLUMNS) o.marks[c] = marks[c] ?? 'never';
}

const kitchen = (goods: StartDef['goods'], over: Partial<StartDef> = {}): Bench =>
  bench(1, start({ goods, objects: [...CORNERS.objects.filter((o) => o.def !== 'mill'), { def: 'stove', x: 6, y: 5, turned: false }, { def: 'freezerRack', x: 6, y: 2, turned: false }], ...over }));

/** A base with a second module above it that is still open, and a door between the two. */
function joined(objects = CORNERS.objects): Bench {
  const t = bench(1, start({ goods: { steel: 75, stone: 75, preservedMeal: 6 }, fuel: 200, objects }, { ...BARE, day: { ...D, module: { ...D.module, wall: '', buildSeconds: 2 } } }));
  t.step({ type: 'module.place', tile: t.at(0, -9) });
  t.until(() => t.b.joined.length === 1, HOUR);
  t.step({ type: 'build.place', def: 'door', tile: t.at(4, 0), turned: false });
  t.until(() => t.b.jobs.length === 0, 2 * HOUR);
  return t;
}

describe('the stove', () => {
  const FINE = 6;
  const nearly = { mushroom: 16, preservedMeal: 15, fineMeal: FINE - 1, simpleMeal: HOUSE.targets.simpleMeal! };
  const fine = (): Bench => {
    const t = kitchen(nearly);
    t.b.targets.fineMeal = { way: 'stock', amount: FINE, count: 0, turn: 0, resting: false };
    return t;
  };

  it('goes on with its dish when another otter takes it over', () => {
    const t = fine();
    const stove = objectOf(t, 'stove');
    const [a, b] = t.b.otters as [Otter, Otter];
    only(t, {});
    only(t, { cooking: 'helping' }, [a]);
    t.until(() => a.device === stove.id, 300);
    t.run(2);
    t.step({ type: 'otter.mark', otter: b.id, column: 'cooking', mark: 'first' });
    t.until(() => b.device === stove.id, 300);
    expect([a.device, stove.makes]).toEqual([-1, 'fineMeal']);
    t.until(() => have(t, 'fineMeal') === FINE, HOUR);
  });

  it('does not count a dish that was given up before it was begun', () => {
    const t = fine();
    const [a] = t.b.otters as [Otter];
    only(t, {});
    only(t, { cooking: 'normal' }, [a]);
    t.until(() => a.device >= 0, 300);
    t.run(3);
    t.step({ type: 'otter.arm', otter: a.id, on: true });
    expect(t.b.targets.fineMeal!.resting).toBe(false);
    t.step({ type: 'otter.arm', otter: a.id, on: false });
    t.until(() => have(t, 'fineMeal') === FINE, HOUR);
  });

  it('keeps nobody from other work while its mushrooms are out of reach', () => {
    const t = joined();
    t.until(() => t.b.otters.every((o) => o.y > t.b.deck.y), HOUR);
    putObject(t, 'stove', 1, 5);
    t.step({ type: 'door.lock', tile: t.at(4, 0), locked: true });
    give(t, { tile: t.at(4, -5) }, 'mushroom', 10);
    only(t, { cooking: 'normal', research: 'normal' });
    const mill = objectOf(t, 'mill');
    t.until(() => t.b.otters.some((o) => o.device === mill.id), HOUR);
    for (let i = 0; i < HOUR; i++) {
      t.step();
      expect(t.b.otters.some((o) => o.device === mill.id)).toBe(true);
    }
  });
});

describe('a raid with the lever up', () => {
  it('brings everybody in from the part that is still open: from work, and out of bed', () => {
    const t = joined(CORNERS.objects.filter((o) => o.def !== 'mill'));
    const mill = putObject(t, 'mill', 3, -5);
    const bed = putObject(t, 'bed', 6, -5);
    const [a, b] = t.b.otters as [Otter, Otter];
    only(t, {});
    only(t, { research: 'first' }, [a]);
    b.activity = 'cure';
    b.rest = 50;
    b.exhaustion = 0.5;
    b.x = t.b.deck.x + 6;
    b.y = t.b.deck.y - 5;
    b.asleep = true;
    b.bed = bed;
    t.until(() => a.device === mill && a.cost === 0 && a.since >= 0, HOUR);
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.run(t.seconds(20));
    for (const o of [a, b]) expect(o.y).toBeGreaterThanOrEqual(t.b.deck.y);
    expect(a.device).toBe(-1);
  });
});

describe('walls and doors', () => {
  it('nobody takes goods through them', () => {
    const t = kitchen({ preservedMeal: 15 });
    t.b.objects = t.b.objects.filter((o) => o.def !== 'gearRack');
    // The walls part the deck: the stove is worked from the side on which the mushrooms are.
    objectOf(t, 'stove').flipped = true;
    t.b.objectsRev++;
    putBuilding(t, 'wall', 1, 6);
    putBuilding(t, 'wall', 2, 6);
    putBuilding(t, 'door', 2, 7);
    give(t, { tile: t.at(1, 7) }, 'mushroom', 6);
    t.step({ type: 'door.lock', tile: t.at(2, 7), locked: true });
    const moved = (n: number): boolean => eventsOf(t.run(n), 'goods.moved').some((e) => e.item === 'mushroom' && !e.put);
    expect(moved(3 * HOUR)).toBe(false);
    t.step({ type: 'door.lock', tile: t.at(2, 7), locked: false });
    expect(moved(HOUR)).toBe(true);
  });
});

describe('the limit for raw mushrooms', () => {
  it('counts what others are about to harvest', () => {
    const goal = D.crops.mushroom!.perOtter * CORNERS.otters.length;
    const t = kitchen({ mushroom: goal - 1 }, { crops: [3, 4, 5].map((y) => ({ def: 'mushroom', x: 2, y })) });
    for (const crop of Object.values(t.b.crops)) Object.assign(crop, { sown: true, grown: D.crops.mushroom!.hours });
    only(t, { growing: 'first' });
    t.run(t.seconds(20));
    expect(cropGoal(readBattle(t.sim, t.world)!, 'mushroom')).toBe(goal);
    expect(have(t, 'mushroom')).toBe(goal - 1 + D.crops.mushroom!.yield);
  });
});

describe('a plan for a second module', () => {
  it('waits while rocks lie under it', () => {
    const over = start({ goods: { stone: 20 }, fuel: 200 }, { day: { ...D, module: { ...D.module, wall: '', buildSeconds: 2 } } });
    for (let seed = 1; ; seed++) {
      const t = bench(seed, over);
      if (t.reason({ type: 'module.place', tile: t.at(0, -9) }) !== null) continue;
      t.step({ type: 'travel.set', moving: true });
      const rocks = (): number => {
        const g = readBattle(t.sim, t.world)!;
        return moduleTiles(g, t.at(0, -9)).filter((x) => landAt(g.d, g.cfg, x)?.blocksMove).length;
      };
      t.until(() => t.b.travel.phase === 'moving' && rocks() > 0, 20 * HOUR);
      t.step({ type: 'travel.set', moving: false });
      t.until(() => t.b.travel.phase === 'anchored', HOUR);
      if (rocks() === 0) continue;
      t.step({ type: 'debug.goods', item: 'steel', amount: 75 });
      t.run(HOUR);
      expect(t.b.joined.length).toBe(0);
      return;
    }
  });
});

describe('a plan on rubble [8.7]', () => {
  const ruin = (): Bench => {
    const t = bench(1, start({ goods: { stone: 60, steel: 60 } }));
    putBuilding(t, 'wall', 5, 6);
    t.step({ type: 'debug.wreck', tile: t.at(5, 6) });
    only(t, { construction: 'first' });
    return t;
  };

  it.each(['door', 'materialRack'])('%s: the rubble is cleared as a part of the work and gives its share back', (def) => {
    const t = ruin();
    const key = String(t.at(5, 6));
    t.step({ type: 'build.place', def, tile: t.at(5, 6), turned: false });
    const [job] = t.b.jobs;
    const seconds = B.structures[def]?.buildSeconds ?? B.objects[def]!.buildSeconds;
    expect(job!.needed).toBeGreaterThan(seconds * battleConfig.tickRate);
    const stone = have(t, 'stone');
    t.until(() => t.b.jobs.length === 0, 2 * HOUR);
    if (def === 'door') expect(t.world.state.map.base[key]).toMatchObject({ def: 'door', wrecked: false });
    else expect([t.world.state.map.base[key], t.b.objects.some((o) => o.tile === t.at(5, 6))]).toEqual([undefined, true]);
    const wall = B.structures.wall!;
    const back = Math.floor((wall.cost.stone ?? 0) * Math.min(B.work.rubbleRefund, wall.back?.stone ?? 1) + 1e-9);
    expect(have(t, 'stone')).toBe(stone + back - (job!.cost.stone ?? (B.structures[def] ?? B.objects[def]!).cost.stone ?? 0));
  });

  it('taking the rubble away comes before raising it again', () => {
    const t = ruin();
    t.step({ type: 'demolish.order', tile: t.at(5, 6) });
    expect(t.b.jobs).toMatchObject([{ kind: 'demolish', layer: 'base' }]);
    t.until(() => t.b.jobs.length === 0, 2 * HOUR);
    expect(t.world.state.map.base[String(t.at(5, 6))]).toBeUndefined();
  });

  it('calling it off leaves the rubble where it was; nothing else can be ordered there meanwhile', () => {
    const t = ruin();
    t.step({ type: 'rebuild.set', on: false });
    t.step({ type: 'build.place', def: 'materialRack', tile: t.at(5, 6), turned: false });
    expect(t.reason({ type: 'repair.order', tile: t.at(5, 6) })).toBe('jobHere');
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    expect(t.b.jobs).toEqual([]);
    expect(t.world.state.map.base[String(t.at(5, 6))]).toMatchObject({ def: 'wall', wrecked: true });
  });

  it('the same building on its own wreck is an order to repair it', () => {
    const t = ruin();
    expect(t.reason({ type: 'build.place', def: 'wall', tile: t.at(5, 6), turned: false })).toBe('repairOrdered');
    t.step({ type: 'rebuild.set', on: false });
    t.step({ type: 'build.place', def: 'wall', tile: t.at(5, 6), turned: false });
    expect(t.b.jobs).toMatchObject([{ kind: 'repair', layer: 'base' }]);
  });
});

describe('the switches', () => {
  it('never on construction stops a haul to a building site at once, also while fuel is urgent', () => {
    const t = bench(1, start({ goods: { stone: 60, steel: 60, shale: 100 }, fuel: 20 }));
    const [a] = t.b.otters as [Otter];
    only(t, {});
    only(t, { construction: 'normal' }, [a]);
    t.step({ type: 'build.place', def: 'wall', tile: t.at(1, 5), turned: false });
    t.until(() => a.haul?.to.at === 'job', HOUR);
    t.step({ type: 'fuel.fill', on: true }, { type: 'otter.mark', otter: a.id, column: 'construction', mark: 'never' });
    expect(a.haul?.to.at).not.toBe('job');
  });

  it('getting up from rest cure by hand leaves no memory of a good sleep', () => {
    const t = bench(1, start({ hour: 22 }));
    const [o] = t.b.otters as [Otter];
    Object.assign(o, { activity: 'cure', exhaustion: 0.05, rest: 90 });
    t.until(() => o.asleep && o.bed >= 0, HOUR);
    o.rest = 100;
    t.step({ type: 'otter.activity', otter: o.id, activity: 'normal' });
    expect(o.memories.map((m) => m.id)).not.toContain(D.sleep.good);
  });
});

describe('a full machine', () => {
  it('a harvest that finds the first module full goes to the second one, over no tile', () => {
    const t = joined([...CORNERS.objects.filter((o) => o.def !== 'mill')]);
    const [a] = t.b.otters as [Otter];
    only(t, {});
    // The door between the modules goes again, so the open module cannot be walked to.
    t.world.state.map.base[String(t.at(4, 0))] = { ...t.world.state.map.base[String(t.at(3, 0))]! };
    t.world.state.map.rev++;
    const plot = t.at(6, 3);
    setCrop(t, plot, 'mushroom');
    t.step();
    const crop = t.b.crops[String(plot)]!;
    Object.assign(crop, { sown: true, grown: D.crops.mushroom!.hours });
    only(t, { growing: 'normal' }, [a]);
    t.until(() => crop.work > 0, HOUR);
    // While the otter reaps, everything else fills up: one mushroom's room is left on the tile.
    for (let y = 1; y < 8; y++) {
      for (let x = 1; x < 8; x++) {
        const tile = t.at(x, y);
        const free = room(readBattle(t.sim, t.world)!, { at: 'tile', id: tile }, 'stone');
        if (free > 0) give(t, { tile }, 'stone', free);
      }
    }
    t.until(() => !crop.sown, HOUR);
    expect(t.b.stock[String(plot)]?.mushroom ?? 0).toBe(0);
    expect(have(t, 'mushroom')).toBe(D.crops.mushroom!.yield);
  });
});
