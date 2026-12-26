/** The fuel tank (docs/DECISIONS.md, addendum 19): only fuel, filled by the rig itself, no fuel in racks. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS } from '../../config';
import { readBattle, type Board } from './battle';
import { deviceStatus, tankLevel, tanksOf } from './devices';
import { BARE, bench, eventsOf, give, have, HOUSE, objectOf, putObject, setAll, store, type Bench } from './testHelpers';
import type { DeckObject } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const FUEL = B.fuel.item;
const def = B.objects.fuelTank!;
const pump = B.objects.rig!.device!;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const inside = (o: DeckObject): number => o.holds[FUEL] ?? 0;
const racks = (t: Bench): DeckObject[] => t.b.objects.filter((o) => B.objects[o.def]!.rackVolume > 0);
/** The house without a tank, its generator full, no monsters and no dark. */
const house = (fuel = B.fuel.capacity): Bench => {
  const objects = HOUSE.objects.filter((o) => B.objects[o.def]!.tankVolume === 0);
  const t = bench(1, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], objects, fuel } });
  setAll(t, { hunger: 100, rest: 100 });
  return t;
};
const nobody = (t: Bench): void => t.b.otters.forEach((o) => COLUMNS.forEach((c) => (o.marks[c] = 'never')));

describe('the fuel tank', () => {
  it('is what was decided, pinned here and nowhere else', () => {
    expect([def.w, def.h, def.cost, def.tankVolume, pump.outVolume]).toEqual([2, 1, { steel: 20 }, 240, 75]);
    expect(Object.keys(B.items).filter((item) => B.items[item]!.fuel)).toEqual(['shale', 'chemfuel']);
    expect(B.start.objects.some((o) => B.objects[o.def]!.tankVolume > 0)).toBe(false);
  });

  it('is filled by the rig alone, one after the other, wherever it stands; then the rig fills its own store and stops', () => {
    const t = house();
    nobody(t);
    const ids = [putObject(t, 'fuelTank', 1, 5), putObject(t, 'fuelTank', 6, 7)];
    const [first, second] = ids.map((id) => t.b.objects.find((o) => o.id === id)!) as [DeckObject, DeckObject];
    const rig = objectOf(t, 'rig');
    give(t, { object: first.id }, FUEL, def.tankVolume - pump.perHour);
    give(t, { object: second.id }, FUEL, def.tankVolume - pump.perHour);
    t.run(Math.round(HOUR / 2) + 2);
    expect([inside(second), inside(rig)]).toEqual([def.tankVolume - pump.perHour, 0]);
    t.until(() => inside(first) === def.tankVolume, 2 * HOUR);
    expect(tankLevel(board(t), first)).toBe(1);
    t.until(() => inside(second) === def.tankVolume, 2 * HOUR);
    give(t, { object: rig.id }, FUEL, pump.outVolume - 1);
    t.until(() => deviceStatus(board(t), rig) === 'noRoom', 2 * HOUR);
    const { made } = t.b;
    const pumped = made[FUEL];
    t.run(2 * HOUR);
    expect([inside(rig), made[FUEL]]).toEqual([pump.outVolume, pumped]);
  });

  it('is the only place for fuel: racks take none and nobody carries any there', () => {
    const t = house();
    for (const o of racks(t)) expect(o.accepts).not.toContain(FUEL);
    expect(t.reason({ type: 'rack.accept', tile: racks(t)[0]!.tile, item: FUEL, on: true })).toBe('unknownItem');
    give(t, { tile: t.at(3, 6) }, FUEL, 20);
    const events = t.run(4 * HOUR);
    expect(eventsOf(events, 'goods.moved').filter((e) => e.item === FUEL)).toEqual([]);
    // With a tank the stack on the floor goes into it.
    const id = putObject(t, 'fuelTank', 1, 5);
    const tank = t.b.objects.find((o) => o.id === id)!;
    t.until(() => t.b.stock[String(t.at(3, 6))] === undefined && t.b.otters.every((o) => !o.carry), HOUR);
    expect(inside(tank)).toBeGreaterThanOrEqual(20);
  });

  it('feeds the generator before the store of the rig does, and that does without a tank', () => {
    const t = house(0);
    const rig = objectOf(t, 'rig');
    give(t, { object: rig.id }, FUEL, pump.outVolume);
    rig.on = false;
    const id = putObject(t, 'fuelTank', 1, 5);
    const tank = t.b.objects.find((o) => o.id === id)!;
    give(t, { object: id }, FUEL, 100);
    // The rig passes on what it has, even while it is off: it all lies in the tank.
    t.until(() => store(t) === pump.outVolume + 100, 2 * HOUR);
    expect([inside(rig), inside(tank)]).toEqual([0, 0]);

    const bare = house(0);
    const own = objectOf(bare, 'rig');
    give(bare, { object: own.id }, FUEL, pump.outVolume);
    bare.until(() => store(bare) >= pump.outVolume, 2 * HOUR);
  });

  it('counts for the gauge from all its contents', () => {
    const t = house();
    nobody(t);
    objectOf(t, 'rig').on = false;
    const id = putObject(t, 'fuelTank', 1, 5);
    give(t, { object: id }, FUEL, def.tankVolume / 4);
    t.step();
    expect(tanksOf(board(t)).map((o) => tankLevel(board(t), o))).toEqual([0.25]);
  });

  it('that is taken down is emptied like a rack: nothing is lost', () => {
    const t = house();
    const id = putObject(t, 'fuelTank', 1, 5);
    give(t, { object: id }, FUEL, 60);
    objectOf(t, 'rig').on = false;
    const whole = (): number => have(t, FUEL) + (t.b.used[FUEL] ?? 0);
    const all = whole();
    t.step({ type: 'demolish.order', tile: t.at(1, 5) });
    t.until(() => t.b.jobs.length === 0, 6 * HOUR);
    expect([t.b.objects.some((o) => o.id === id), whole()]).toEqual([false, all]);
  });
});
