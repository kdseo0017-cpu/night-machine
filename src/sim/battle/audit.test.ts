/** What the independent audit of build 2 against the documents found. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type BattleConfig, type Column, type Mark, type StartDef } from '../../config';
import { readBattle } from './battle';
import { openHoles } from './breach';
import { homeLine, deviceStatus, readFuel } from './devices';
import { skyAt } from './calendar';
import { fuelPlan } from './era';
import { bench, CORNERS, disarm, fell, free, give, objectOf, putBuilding, setAll, setHour, stageRaid, type Bench } from './testHelpers';
import type { Monster, Otter } from './types';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };
const withStart = (over: Partial<StartDef>): Partial<BattleConfig> => ({ ...LIGHT, start: { ...CORNERS, ...over } });
const board = (t: Bench) => readBattle(t.sim, t.world)!;
const bare = [...CORNERS.objects.filter((o) => ['heart', 'gearRack', 'bed'].includes(o.def)), { def: 'materialRack', x: 1, y: 1, turned: false }];
/** Everybody does only this, at this mark. */
const only = (t: Bench, marks: Partial<Record<Column, Mark>>, who: readonly Otter[] = t.b.otters): void => {
  for (const o of who) for (const c of COLUMNS) o.marks[c] = marks[c] ?? 'never';
};
const xy = (t: Bench, tile: number): [number, number] => [tile % t.world.state.map.width, Math.floor(tile / t.world.state.map.width)];
const put = (t: Bench, o: Otter, x: number, y: number): void => {
  free(t, o);
  const [ox, oy] = xy(t, t.at(x, y));
  Object.assign(o, { x: ox, y: oy, toX: ox, toY: oy });
};
const tileOf = (t: Bench, o: Otter): number => o.y * t.world.state.map.width + o.x;

describe('an outer door that stands open', () => {
  /** A door in the north wall that an otter in combat gear steps into, with one monster close before it. */
  const opened = (y: number): { t: Bench; door: number; m: Monster; o: Otter } => {
    const t = bench(1, withStart({ objects: bare, goods: {}, doors: [{ def: 'door', x: 4, y: 0 }] }));
    disarm(t);
    only(t, {});
    setAll(t, { hunger: 90, rest: 90 });
    t.b.otters.forEach((o, i) => put(t, o, 2 + i, 6));
    const [o] = t.b.otters as [Otter];
    t.step({ type: 'otter.arm', otter: o.id, on: true });
    t.until(() => o.outfit === 'gear', t.seconds(30));
    put(t, o, 4, 1);
    // It cannot shoot: this is about the way in.
    o.reload = 1e9;
    const [m] = stageRaid(t, [[4, y]], 1e6) as [Monster];
    m.wake = 1e9;
    const door = t.at(4, 0);
    expect(openHoles(board(t))).toEqual([]);
    t.step({ type: 'otter.move', otter: o.id, tile: door });
    t.until(() => isOpen(t, door), t.seconds(5));
    return { t, door, m, o };
  };
  const isOpen = (t: Bench, door: number): boolean => t.world.state.map.base[String(door)]!.door!.open;
  const aboard = (t: Bench, m: Monster): boolean => board(t).d.inside[m.y * t.world.state.map.width + m.x] === 1;

  it('is a way in, and a wall again once it is shut', () => {
    const { t, door, m, o } = opened(-2);
    expect(openHoles(board(t))).toEqual([door]);
    // So near the door it goes in for certain.
    expect(m.inside).toBe(true);
    m.wake = 0;
    t.step({ type: 'otter.move', otter: o.id, tile: t.at(1, 6) });
    t.until(() => aboard(t, m), t.seconds(10));
    t.until(() => !isOpen(t, door), t.seconds(20));
    expect([openHoles(board(t)), t.world.state.map.base[String(door)]!.wrecked, aboard(t, m)]).toEqual([[], false, true]);
  });

  it('that shuts before they are through leaves them at the walls', () => {
    const { t, door, m, o } = opened(-3);
    m.inside = true;
    t.step({ type: 'otter.move', otter: o.id, tile: t.at(1, 6) });
    t.until(() => !isOpen(t, door), t.seconds(20));
    m.wake = 0;
    t.until(() => !m.inside, t.seconds(2));
    expect(aboard(t, m)).toBe(false);
  });
});

describe('a sparing otter', () => {
  it('whose meal is cut has not eaten: its clock runs from the start of a finished one', () => {
    const t = bench(1, withStart({ objects: bare, goods: { preservedMeal: 15 } }));
    const [o] = t.b.otters as [Otter];
    only(t, {});
    setAll(t, { hunger: 90, rest: 90 });
    setHour(t, 60);
    Object.assign(o, { diet: 'sparing', hunger: D.diets.sparing.startAt - 5, lastMeal: -1 });
    t.until(() => (o.meal?.left ?? 0) > 0, 4 * HOUR);
    const began = t.world.clock.colonyTick + t.b.startTick;
    t.step({ type: 'otter.arm', otter: o.id, on: true });
    expect(o.meal).toBeNull();
    // It may begin again at once.
    expect(o.lastMeal).toBe(-1);
    t.step({ type: 'otter.arm', otter: o.id, on: false });
    t.until(() => o.hunger > 50, 4 * HOUR);
    const bite = t.seconds(D.hunger.biteSeconds);
    const now = t.world.clock.colonyTick + t.b.startTick;
    expect(o.lastMeal).toBeGreaterThan(began);
    expect(Math.abs(now - bite - o.lastMeal)).toBeLessThanOrEqual(2);
  });
});

describe('orders in combat gear', () => {
  const geared = (over: Partial<BattleConfig> = withStart({ objects: bare, goods: {} })): { t: Bench; o: Otter } => {
    const t = bench(1, over);
    setAll(t, { hunger: 90, rest: 90 });
    const [o] = t.b.otters as [Otter];
    t.step({ type: 'otter.arm', otter: o.id, on: true });
    return { t, o };
  };

  it('do not start a change of clothes anew', () => {
    const { t, o } = geared();
    t.until(() => o.swapping > 0, t.seconds(30));
    t.run(t.seconds(B.otter.swapSeconds / 2));
    const left = o.swapping;
    expect(left).toBeGreaterThan(0);
    t.step({ type: 'otter.move', otter: o.id, tile: t.at(6, 6) });
    expect(o.swapping).toBeLessThan(left);
    t.run(left);
    expect(o.outfit).toBe('gear');
    expect(o.order).toBe(t.at(6, 6));
    // Its own stance turns it round.
    t.step({ type: 'otter.arm', otter: o.id, on: false });
    expect([o.outfit, o.swapping]).toEqual(['gear', 0]);
  });

  it('hold outside a raid too, and through the alarm', () => {
    const { t, o } = geared();
    t.until(() => o.outfit === 'gear', t.seconds(30));
    const tile = t.at(6, 6);
    t.step({ type: 'otter.move', otter: o.id, tile });
    t.until(() => tileOf(t, o) === tile && o.cost === 0, t.seconds(20));
    t.run(t.seconds(5));
    expect([o.order, tileOf(t, o)]).toEqual([tile, tile]);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.run(t.seconds(5));
    expect([o.order, tileOf(t, o)]).toEqual([tile, tile]);
  });

  it('under way when the alarm sounds are finished; the walk of one in work clothes is not', () => {
    const { t, o } = geared();
    const other = t.b.otters[1]!;
    t.until(() => o.outfit === 'gear', t.seconds(30));
    put(t, o, 1, 6);
    put(t, other, 2, 6);
    t.step({ type: 'otter.move', otter: o.id, tile: t.at(6, 6) });
    other.order = t.at(6, 5);
    t.step({ type: 'debug.raid', count: 1 });
    expect([o.order, other.order]).toEqual([t.at(6, 6), -1]);
  });

  it('end with the raid', () => {
    const { t, o } = geared();
    t.until(() => o.outfit === 'gear', t.seconds(30));
    stageRaid(t, [[4, 40]])[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true }, { type: 'otter.move', otter: o.id, tile: t.at(6, 6) });
    t.until(() => tileOf(t, o) === t.at(6, 6) && o.cost === 0, t.seconds(20));
    for (const m of t.b.monsters) m.hp = 0;
    t.b.monsters.length = 0;
    t.sim.dropDerived(t.world);
    t.until(() => !t.b.raid, 5);
    expect(o.order).toBe(-1);
  });
});

describe('who helps', () => {
  it('leaves an otter on rest cure alone that never does care, awake too', () => {
    const t = bench(1, withStart({ objects: bare, goods: {} }));
    const [hurt, cured, ...rest] = t.b.otters as [Otter, Otter, ...Otter[]];
    for (const o of rest) fell(t, o);
    const beds = t.b.objects.filter((o) => o.def === 'bed');
    rest.forEach((o, i) => Object.assign(o, { bed: beds[i + 1]?.id ?? -1 }));
    fell(t, hurt);
    only(t, {});
    put(t, cured, 6, 6);
    Object.assign(cured, { activity: 'cure', exhaustion: 0.5, rest: 90, hunger: 90, asleep: false });
    t.step();
    expect(cured.care).toBeNull();
    // Off its rest cure it is the last one there is.
    put(t, cured, 6, 6);
    cured.activity = 'normal';
    t.step();
    expect(cured.care).toMatchObject({ kind: 'carry' });
  });
});

describe('what the machine says', () => {
  it('names the empty place before the missing power', () => {
    const t = bench(1, LIGHT);
    setAll(t, { hunger: 90, rest: 90 });
    only(t, {});
    only(t, { mining: 'normal' }, t.b.otters.slice(0, 1));
    const drill = objectOf(t, 'drill');
    put(t, t.b.otters[0]!, 1, 6);
    const dry = bench(1, { ...LIGHT, power: { ...B.power, output: 1 } });
    setAll(dry, { hunger: 90, rest: 90 });
    only(dry, { mining: 'normal' });
    for (const o of dry.b.otters) put(dry, o, 1, 6);
    expect(deviceStatus(board(dry), objectOf(dry, 'drill'))).toBe('noOtter');
    expect(deviceStatus(board(t), drill)).toBe('noOtter');
    // The home power line tells of the power that is missing, and only of that.
    const { draw } = B.objects.drill!.device!;
    expect(homeLine(board(dry))).toMatchObject({ draw, share: 1 / draw });
    expect(homeLine(board(t))).toMatchObject({ draw: 0, share: 1 });
    // One that has nothing to do, or that the player switched off, lacks no power.
    dry.step({ type: 'device.power', object: objectOf(dry, 'drill').id, on: false });
    expect(homeLine(board(dry)).share).toBe(1);
  });

  it('counts all fuel aboard, also what lies in the tray of a drill, and the plan for the dark with it', () => {
    const t = bench(1);
    const have = () => fuelPlan(board(t), skyAt(t.config, 0)).have;
    const [before, planned] = [readFuel(board(t)), have()];
    give(t, { object: objectOf(t, 'drill').id }, B.fuel.item, 20);
    give(t, { tile: t.at(6, 6) }, B.fuel.item, 20);
    expect(readFuel(board(t))).toEqual({ store: before.store, elsewhere: expect.closeTo(before.elsewhere + 40 / B.fuel.perHour) });
    expect(have()).toBeCloseTo(planned + 40 / B.fuel.perHour);
  });

  it('while driving, otters fill the generator from the tray of a drill, to the last piece', () => {
    const urgent = Math.ceil(B.fuel.urgentHours * B.fuel.perHour);
    const t = bench(1, withStart({ fuel: urgent, goods: {} }));
    setAll(t, { hunger: 90, rest: 90 });
    const drill = objectOf(t, 'drill');
    give(t, { object: drill.id }, B.fuel.item, 40);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(B.travel.foldSeconds + 1));
    t.until(() => !drill.holds[B.fuel.item], t.seconds(40));
    expect(readFuel(board(t)).store).toBeGreaterThan(urgent / B.fuel.perHour);
  });
});
