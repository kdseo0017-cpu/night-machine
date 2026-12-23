/** The base from day to day: goods, racks, devices, fuel, and the otters' hours. Expected values come from the config. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core';
import type { GameCommand } from '../types';
import { readBattle } from './battle';
import { deviceStatus, homePower, readFuel } from './devices';
import { lacking, rackGroup, volumeOf } from './goods';
import { jobWaits } from './jobs';
import { CORNERS, NO_RACKS, setAll, bench, disarm, eventsOf, give, have, putObject, stageRaid, store, supplies, type Bench } from './testHelpers';
import { placeTiles } from './ways';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const drillDef = B.objects.drill!.device!;
const smelterDef = B.objects.smelter!.device!;

const objectOf = (t: Bench, def: string) => t.b.objects.find((o) => o.def === def)!;
const board = (t: Bench) => readBattle(t.sim, t.world)!;
const statusOf = (t: Bench, id: number) => deviceStatus(board(t), t.b.objects.find((o) => o.id === id)!);
const racks = (t: Bench) => t.b.objects.filter((o) => B.objects[o.def]!.rackVolume > 0);
/** No dark era in the way. */
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };

describe('decided numbers (docs/DECISIONS.md)', () => {
  it('are pinned here and nowhere else', () => {
    expect([B.time.hourSeconds, B.time.wake, B.time.workFrom, B.time.workTo, B.time.bed]).toEqual([30, 6, 7, 19, 22]);
    expect(Object.fromEntries(Object.entries(B.items).map(([k, v]) => [k, v.volume]))).toEqual({ shale: 1, ore: 2, stone: 1, steel: 1, mushroom: 4, simpleMeal: 10, fineMeal: 10, preservedMeal: 5 });
    expect([B.objects.materialRack!.rackVolume, B.goods.floorVolume, B.goods.carryVolume]).toEqual([100, 25, 75]);
    expect([drillDef.perHour, smelterDef.perHour]).toEqual([15, 5]);
    expect([drillDef.draw, smelterDef.draw, B.travel.engineDraw, B.power.output]).toEqual([150, 100, 300, 500]);
    expect([B.fuel.capacity, B.fuel.perHour, B.fuel.refillBelow, B.fuel.urgentHours]).toEqual([300, 10, 0.5, 5]);
    expect([B.structures.wall!.cost, B.structures.turret!.cost, B.structures.mortar!.cost]).toEqual([{ stone: 10 }, { steel: 20 }, { steel: 58 }]);
    expect([B.objects.smelter!.cost, B.objects.materialRack!.cost, B.objects.drill!.cost]).toEqual([{ steel: 30 }, { steel: 5 }, { steel: 40 }]);
    expect([B.objects.drill!.w, B.objects.drill!.h]).toEqual([1, 1]);
  });
});

describe('devices', () => {
  it('an otter at the drill digs what the player chose, at the decided pace', () => {
    const t = bench(1, LIGHT);
    const drill = objectOf(t, 'drill');
    t.step({ type: 'device.make', object: drill.id, item: 'ore' });
    t.until(() => drill.progress > 0, t.seconds(20));
    const from = have(t, 'ore');
    t.run(HOUR);
    expect(have(t, 'ore') - from).toBeGreaterThanOrEqual(drillDef.perHour - 1);
    expect(have(t, 'ore') - from).toBeLessThanOrEqual(drillDef.perHour);
    expect(t.b.dug).toEqual({ ore: have(t, 'ore') });
    expect(statusOf(t, drill.id)).toBe('working');
  });

  it('says why it stands still', () => {
    const t = bench(1, LIGHT);
    const drill = objectOf(t, 'drill');
    const collector = objectOf(t, 'collector');
    const smelter = putObject(t, 'smelter', 6, 2);
    t.step();
    expect(statusOf(t, drill.id)).toBe('noOtter');
    expect(statusOf(t, collector.id)).toBe('notMoving');
    expect(statusOf(t, smelter)).toBe('noInput');
    for (const r of racks(t)) r.accepts = [];
    // The floor beside it is full as well.
    for (const x of [5, 6, 7]) for (const y of [3, 4, 5, 6]) if (t.b.objects.every((o) => o.tile !== t.at(x, y))) give(t, { tile: t.at(x, y) }, 'shale', B.goods.floorVolume);
    give(t, { object: drill.id }, 'shale', drillDef.outVolume);
    t.step();
    expect(statusOf(t, drill.id)).toBe('noRoom');
    t.step({ type: 'travel.set', moving: true });
    expect(statusOf(t, drill.id)).toBe('notAnchored');
    t.until(() => t.b.travel.phase === 'moving', t.seconds(6));
    expect(statusOf(t, collector.id)).toBe('working');
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    expect(statusOf(t, collector.id)).toBe('leverDown');
  });

  it('says one thing at a time, what is missing before the limit, the room, the crew and the power', () => {
    const t = bench(1, LIGHT);
    const smelter = putObject(t, 'smelter', 6, 2);
    const o = t.b.objects.find((x) => x.id === smelter)!;
    const no = (column: 'crafting' | 'hauling'): void => t.b.otters.forEach((x) => (x.marks[column] = 'never'));
    const steel = t.b.targets.steel!;
    // Everything is wrong at once; what is said first is put right first.
    o.on = false;
    Object.assign(steel, { amount: 0, noLimit: false });
    no('crafting');
    no('hauling');
    t.step();
    expect(statusOf(t, smelter)).toBe('off');
    o.on = true;
    expect(statusOf(t, smelter)).toBe('noInput');
    give(t, { object: smelter }, 'ore', smelterDef.takes!.per);
    t.step();
    expect(statusOf(t, smelter)).toBe('enough');
    Object.assign(steel, { amount: 500 });
    t.step();
    expect(statusOf(t, smelter)).toBe('nobody');
    t.b.otters[0]!.marks.crafting = 'normal';
    expect(['noOtter', 'working']).toContain(statusOf(t, smelter));
  });

  it('the smelter turns ore into steel by itself once an otter has loaded it', () => {
    const t = bench(1, LIGHT);
    putObject(t, 'smelter', 6, 2);
    t.step({ type: 'debug.goods', item: 'ore', amount: 40 });
    const steel = have(t, 'steel');
    const events = t.until(() => have(t, 'ore') === 0, 9 * HOUR);
    expect(have(t, 'steel') - steel).toBe(40 / smelterDef.takes!.per);
    const first = eventsOf(events, 'device.made').find((e) => e.item === 'steel')!;
    const last = eventsOf(events, 'device.made').filter((e) => e.item === 'steel').at(-1)!;
    // Never faster than its pace; its trips to be loaded again cost a little.
    expect(last.tick - first.tick).toBeGreaterThanOrEqual(Math.round((19 * HOUR) / smelterDef.perHour) - 1);
  });

  it('a running machine collects stone and burns fuel; a standing one does neither', () => {
    const t = bench(1, LIGHT);
    const stone = have(t, 'stone');
    t.run(HOUR);
    expect([have(t, 'stone'), store(t)]).toEqual([stone, B.start.fuel]);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(6));
    t.run(2 * HOUR);
    expect(have(t, 'stone') - stone).toBeGreaterThanOrEqual(2 * B.objects.collector!.device!.perHour - 1);
    expect(t.b.used.shale).toBeGreaterThanOrEqual(2 * B.fuel.perHour);
    expect(t.b.used.shale).toBeLessThanOrEqual(2 * B.fuel.perHour + 1);
  });

  it('share what the engine leaves: short power slows all of them alike', () => {
    const t = bench(1, { ...LIGHT, power: { ...B.power, output: drillDef.draw } });
    const drill = objectOf(t, 'drill');
    const second = putObject(t, 'drill', 1, 5);
    t.step();
    t.until(() => t.b.otters.filter((o) => o.device >= 0 && o.cost === 0).length === 2, t.seconds(30));
    t.run(3);
    expect(homePower(board(t))).toMatchObject({ engine: 0, demand: 2 * drillDef.draw, share: 0.5 });
    const from = have(t, 'shale');
    t.run(HOUR);
    expect(have(t, 'shale') - from).toBeGreaterThanOrEqual(drillDef.perHour - 2);
    expect(have(t, 'shale') - from).toBeLessThanOrEqual(drillDef.perHour);
    expect([statusOf(t, drill.id), statusOf(t, second)]).toEqual(['working', 'working']);
  });

  it('an otter leaves the drill after its stint, and what it dug is carried away', () => {
    const t = bench(1, { ...LIGHT, otter: { ...B.otter, stintHours: 0.5 } });
    const drill = objectOf(t, 'drill');
    t.until(() => t.b.otters.some((o) => o.device === drill.id && o.cost === 0), t.seconds(20));
    const events = t.until(() => !t.b.otters.some((o) => o.device === drill.id), HOUR);
    const made = eventsOf(events, 'device.made').length;
    expect(made).toBeGreaterThan(0);
    expect(made).toBeLessThan(B.goods.lotVolume);
    // It chooses again; the drill is still the best for it, so somebody sits there in a moment, and a lot is fetched.
    t.until(() => t.b.otters.some((o) => o.device === drill.id), t.seconds(1));
    const later = t.run(3 * HOUR);
    expect(eventsOf(later, 'goods.moved').find((e) => !e.put && e.item === 'shale')!.amount).toBeGreaterThanOrEqual(B.goods.lotVolume);
  });

  it('digs what the player chose and nothing else: ore, shale, or stone twice as fast', () => {
    const { makes } = drillDef;
    expect(makes).toEqual(['shale', 'ore', 'stone']);
    const dug = makes.map((item) => {
      const t = bench(1, LIGHT);
      setAll(t, { hunger: 90, rest: 90 });
      const drill = objectOf(t, 'drill');
      if (drill.makes !== item) t.step({ type: 'device.make', object: drill.id, item });
      t.until(() => t.b.otters.some((o) => o.device === drill.id && o.cost === 0), t.seconds(20));
      const before = { ...t.b.dug };
      const kinds = new Set(eventsOf(t.run(HOUR), 'device.made').filter((e) => e.object === drill.id).map((e) => e.item));
      expect([...kinds]).toEqual([item]);
      return (t.b.dug[item] ?? 0) - (before[item] ?? 0);
    });
    makes.forEach((item, i) => {
      const most = drillDef.perHour * (drillDef.pace[item] ?? 1);
      expect(dug[i]).toBeLessThanOrEqual(most + 1);
      expect(dug[i]).toBeGreaterThanOrEqual(most - 2);
    });
    expect(drillDef.pace).toEqual({ stone: 2 });
  });

  it('hands out what it makes in lots while it runs, never piece by piece', () => {
    const t = bench(1, LIGHT);
    const drill = objectOf(t, 'drill');
    const events = t.run(6 * HOUR);
    const from = eventsOf(events, 'goods.moved').filter((e) => !e.put && e.item === 'shale');
    expect(from.length).toBeGreaterThan(1);
    for (const e of from) expect(e.amount).toBeGreaterThanOrEqual(Math.min(B.goods.lotVolume, B.otter.stintHours * drillDef.perHour) - 1);
    expect(statusOf(t, drill.id)).not.toBe('noRoom');
  });

  it('the collector stops at the stock limit for stone, which the player can change', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, fuel: B.fuel.capacity } });
    const collector = objectOf(t, 'collector');
    expect(collector.limit).toBe(B.objects.collector!.device!.stockLimit);
    t.step({ type: 'device.limit', object: collector.id, amount: have(t, 'stone') + 5 });
    t.step({ type: 'travel.set', moving: true });
    t.until(() => statusOf(t, collector.id) === 'enough', HOUR);
    t.run(HOUR);
    expect(have(t, 'stone')).toBe(collector.limit);
    expect(t.reason({ type: 'device.limit', object: objectOf(t, 'drill').id, amount: 5 })).toBe('noObject');
  });

  it('the engine is served first', () => {
    const t = bench(1, { ...LIGHT, power: { ...B.power, output: B.travel.engineDraw + smelterDef.draw / 4 } });
    putObject(t, 'smelter', 6, 2);
    t.step({ type: 'debug.goods', item: 'ore', amount: 20 });
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(6));
    t.until(() => homePower(board(t)).demand > 0, t.seconds(20));
    expect(homePower(board(t))).toMatchObject({ engine: B.travel.engineDraw, demand: smelterDef.draw, share: 0.25 });
  });
});

describe('goods', () => {
  it('touching racks are set together, and what they no longer take is carried elsewhere', () => {
    const t = bench(1, LIGHT);
    const all = racks(t);
    const group = rackGroup(board(t), all[0]!.tile);
    expect(group).toHaveLength(3);
    const far = putObject(t, 'materialRack', 2, 6);
    t.step({ type: 'rack.accept', tile: all[0]!.tile, item: 'stone', on: false });
    for (const r of group) expect(r.accepts).not.toContain('stone');
    const other = t.b.objects.find((o) => o.id === far)!;
    expect(other.accepts).toContain('stone');
    t.until(() => t.b.stock[String(other.tile)]?.stone === B.start.goods.stone, t.seconds(40));
    expect(t.reason({ type: 'rack.accept', tile: t.at(3, 6), item: 'stone', on: true })).toBe('noRack');
    expect(t.reason({ type: 'rack.accept', tile: other.tile, item: 'gold', on: true })).toBe('unknownItem');
  });

  it('a new rack is set like the one it touches', () => {
    const t = bench(1, LIGHT);
    const [first] = racks(t);
    t.step({ type: 'rack.accept', tile: first!.tile, item: 'shale', on: false });
    t.step({ type: 'build.place', def: 'materialRack', tile: t.at(7, 3), turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(40));
    expect(racks(t).find((o) => o.tile === t.at(7, 3))!.accepts).toEqual(first!.accepts);
  });

  it('moving a rack takes along what is in it; taking one down puts it on the floor', () => {
    const t = bench(1, LIGHT);
    for (const r of racks(t).slice(1)) r.accepts = [];
    const rack = racks(t)[0]!;
    const before = { ...t.b.stock[String(rack.tile)] };
    expect(Object.keys(before)).not.toEqual([]);
    t.step({ type: 'object.move', object: rack.id, tile: t.at(5, 6), turned: false });
    // It is in use until it stands at its new place, so only what was in it before is asked for.
    t.until(() => t.b.jobs.length === 0, t.seconds(30));
    expect(t.b.stock[String(t.at(5, 6))]).toMatchObject(before);
    expect(t.b.stock[String(rack.tile)]).toBeDefined();
    const total = have(t, 'stone');
    t.step({ type: 'demolish.order', tile: t.at(5, 6) });
    t.until(() => t.b.jobs.length === 0, t.seconds(30));
    expect(have(t, 'stone')).toBe(total);
    expect(have(t, 'steel')).toBe(B.start.goods.steel! + Math.floor(B.objects.materialRack!.cost.steel! * B.work.demolishRefund));
  });

  it('goods in the way of a wall are put aside before it is finished', () => {
    const t = bench(1, NO_RACKS);
    t.step({ type: 'debug.goods', item: 'stone', amount: 100 });
    const tile = Number(Object.keys(t.b.stock)[0]);
    t.step({ type: 'build.place', def: 'wall', tile, turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(60));
    expect(t.world.state.map.base[String(tile)]?.def).toBe('wall');
    expect(have(t, 'stone')).toBe(100 - B.structures.wall!.cost.stone!);
  });

  it('a job waits for what is missing and goes on when it arrives', () => {
    const t = bench(1, NO_RACKS);
    t.step({ type: 'build.place', def: 'turret', tile: t.at(4, 0), turned: false });
    t.run(t.seconds(20));
    expect(t.b.jobs).toHaveLength(1);
    expect(t.b.otters.every((o) => o.job < 0 && !o.haul)).toBe(true);
    t.step({ type: 'debug.goods', item: 'steel', amount: B.structures.turret!.cost.steel! });
    t.until(() => t.b.jobs.length === 0, t.seconds(40));
  });

  it('what finds no room lies on the floor nearby, and only on a full deck higher than the limit', () => {
    const t = bench(1, LIGHT);
    const volume = (tile: string): number => Object.entries(t.b.stock[tile] ?? {}).reduce((n, [item, k]) => n + k * B.items[item]!.volume, 0);
    t.step({ type: 'debug.goods', item: 'stone', amount: 400 });
    const floor = Object.keys(t.b.stock).filter((k) => !racks(t).some((r) => r.tile === Number(k)));
    expect(floor.length).toBeGreaterThan(1);
    for (const k of floor) expect(volume(k)).toBeLessThanOrEqual(B.goods.floorVolume);
    // The bench checks that a tile goes over its limit only when all others are full.
    t.step({ type: 'debug.goods', item: 'stone', amount: 2000 });
    expect(have(t, 'stone')).toBe(B.start.goods.stone! + 2400);
    expect(Object.keys(t.b.stock).some((k) => !racks(t).some((r) => r.tile === Number(k)) && volume(k) > B.goods.floorVolume)).toBe(true);
    t.run(t.seconds(20));
  });

  it('racks never hold more than fits, however much there is; the pile lies on bare floor', () => {
    const t = bench(1, LIGHT);
    t.step({ type: 'debug.goods', item: 'ore', amount: 2000 });
    const heaps = Object.keys(t.b.stock).filter((k) => volumeOf(B, t.b.stock[k]) > B.goods.floorVolume && !racks(t).some((r) => r.tile === Number(k)));
    expect(heaps).toHaveLength(1);
    expect(t.b.objects.some((o) => placeTiles(board(t), { at: 'object', id: o.id }).includes(Number(heaps[0])))).toBe(false);
    for (const r of racks(t)) expect(volumeOf(B, t.b.stock[String(r.tile)])).toBeLessThanOrEqual(B.objects.materialRack!.rackVolume);
  });

  it('on a full machine, what was in a rack that is taken down lies where it stood', () => {
    const t = bench(1, LIGHT);
    const { tile } = racks(t)[2]!;
    t.step({ type: 'debug.goods', item: 'stone', amount: 2000 }, { type: 'demolish.order', tile });
    t.until(() => t.b.jobs.length === 0, t.seconds(40));
    expect(volumeOf(B, t.b.stock[String(tile)])).toBeGreaterThanOrEqual(B.goods.floorVolume);
  });

  it('what is about to be taken down cannot be moved, nor the other way round', () => {
    const t = bench(1, LIGHT);
    const [rack, other] = racks(t);
    t.step({ type: 'demolish.order', tile: rack!.tile });
    expect(t.reason({ type: 'object.move', object: rack!.id, tile: t.at(2, 6), turned: false })).toBe('jobHere');
    expect(t.reason({ type: 'demolish.order', tile: rack!.tile })).toBe('demolishOrdered');
    t.step({ type: 'object.move', object: other!.id, tile: t.at(2, 6), turned: false });
    expect(t.reason({ type: 'demolish.order', tile: other!.tile })).toBe('jobHere');
  });

  it('nothing is put down on the ruin of an inner wall', () => {
    const t = bench(1, NO_RACKS);
    supplies(t);
    const tile = t.at(6, 5);
    t.step({ type: 'build.place', def: 'wall', tile, turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(60));
    t.step({ type: 'debug.wreck', tile });
    t.step({ type: 'debug.goods', item: 'stone', amount: 3000 });
    expect(t.b.stock[String(tile)]).toBeUndefined();
  });

  it('are carried away in the same order after loading a save', () => {
    const t = bench(1, LIGHT);
    const [first] = racks(t);
    // Not in alphabetical order, as a save has them.
    t.b.stock[String(first!.tile)] = {};
    t.b.made = { [B.fuel.item]: B.start.fuel };
    for (const k of Object.keys(t.b.stock)) if (k !== String(first!.tile)) delete t.b.stock[k];
    for (const item of ['steel', 'stone', 'shale', 'ore']) give(t, { tile: first!.tile }, item, 10);
    putObject(t, 'materialRack', 2, 6);
    const twin = loadWorld(saveWorld(t.world), t.config.version);
    const off = Object.keys(B.items).map((item): GameCommand => ({ type: 'rack.accept', tile: first!.tile, item, on: false }));
    for (let i = 0; i < t.seconds(40); i++) {
      t.step(...(i === 0 ? off : []));
      t.sim.step(twin, i === 0 ? off : []);
      if (i % t.config.tickRate === 0) expect(hashWorld(twin)).toBe(hashWorld(t.world));
    }
    expect(t.b.stock[String(first!.tile)]).toBeUndefined();
  });

  it('go to a plan they are enough for, not to a big one that has to wait anyway', () => {
    const { steel = 0 } = B.start.goods;
    // A price that the start cannot pay.
    const drill = 2 * steel;
    const t = bench(1, { ...LIGHT, objects: { ...B.objects, drill: { ...B.objects.drill!, cost: { steel: drill } } } });
    // The drill stands nearer to the racks and is ordered first.
    t.step({ type: 'build.place', def: 'drill', tile: t.at(6, 2), turned: false }, { type: 'build.place', def: 'turret', tile: t.at(0, 4), turned: false });
    const plan = t.b.jobs[0]!;
    const events = t.until(() => t.world.state.map.mount[String(t.at(0, 4))] !== undefined, t.seconds(40));
    expect(eventsOf(events, 'job.done')).toHaveLength(1);
    // The rest goes to the big one, which says what it lacks.
    t.until(() => plan.got.steel === steel - B.structures.turret!.cost.steel!, t.seconds(40));
    expect([jobWaits(board(t), plan, t.world.clock), lacking(board(t), plan)]).toEqual(['noGoods', ['steel']]);
    // New steel that is enough for neither goes to a later, cheaper plan first.
    t.step({ type: 'build.place', def: 'turret', tile: t.at(0, 3), turned: false });
    const small = t.b.jobs.at(-1)!;
    for (let i = 0; i < 2; i++) {
      t.step({ type: 'debug.goods', item: 'steel', amount: B.structures.turret!.cost.steel! / 2 });
      t.run(t.seconds(20));
    }
    expect([t.b.jobs.includes(small), plan.got.steel]).toEqual([false, steel - B.structures.turret!.cost.steel!]);
    // A broken turret comes before it too, even while the wall under it is still being repaired.
    t.step({ type: 'debug.wreck', tile: t.at(8, 8) }, { type: 'repair.order', tile: t.at(8, 8) });
    const fix = t.b.jobs.find((j) => j.kind === 'repair' && j.layer === 'mount')!;
    t.step({ type: 'debug.goods', item: 'steel', amount: fix.cost.steel! });
    t.until(() => !t.b.jobs.includes(fix), t.seconds(40));
    expect(t.world.state.map.mount[String(t.at(8, 8))]!.wrecked).toBe(false);
  });

  it('one trip gathers from several nearby places', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, goods: {} } });
    for (const r of racks(t)) r.accepts = [];
    t.step({ type: 'debug.goods', item: 'steel', amount: 60 });
    expect(Object.keys(t.b.stock).length).toBeGreaterThan(2);
    for (const r of racks(t)) t.step({ type: 'rack.accept', tile: r.tile, item: 'steel', on: true });
    t.until(() => t.b.otters.some((o) => (o.haul?.picks.length ?? 0) > 1), t.seconds(2));
    t.until(() => t.b.otters.some((o) => o.carry?.amount === 60), t.seconds(10));
    t.until(() => Object.keys(t.b.stock).length === 1, t.seconds(10));
  });

  it('an alarm makes nobody lose what it carries', () => {
    const t = bench(1, LIGHT);
    t.step({ type: 'build.place', def: 'turret', tile: t.at(4, 0), turned: false });
    t.until(() => t.b.otters.some((o) => o.carry), t.seconds(20));
    const steel = have(t, 'steel');
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    expect(t.b.otters.every((o) => !o.carry && !o.haul)).toBe(true);
    expect(have(t, 'steel')).toBe(steel);
  });
});

describe('fuel', () => {
  it('is carried to the generator once the store is below half, until it is full', () => {
    const half = B.fuel.capacity * B.fuel.refillBelow;
    for (const [fuel, expected] of [[half - 1, B.fuel.capacity], [half, half]] as const) {
      const t = bench(1, { ...LIGHT, start: { ...CORNERS, fuel, goods: { shale: 200 } } });
      t.run(t.seconds(40));
      expect(store(t)).toBe(expected);
    }
  });

  it('a sleeper is left alone while the machine stands far from the dark', () => {
    const t = bench(1, { start: { ...CORNERS, hour: 23, fuel: 20, goods: { shale: 150 } } });
    setAll(t, { rest: 50 });
    // Whoever is still up on the way to bed may see to it; from then on nobody is woken.
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(60));
    objectOf(t, 'heart').holds.shale = 20;
    t.b.used.shale = (t.b.made.shale ?? 0) - have(t, 'shale');
    t.run(t.seconds(10));
    expect(t.b.otters.every((o) => o.asleep)).toBe(true);
  });

  it('is filled up on order, whatever the level, and also at night', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: 23, fuel: 200, goods: { shale: 150 } } });
    setAll(t, { rest: 50 });
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(20));
    t.step({ type: 'fuel.fill', on: true });
    t.until(() => t.b.otters.some((o) => !o.asleep), t.seconds(2));
    expect(t.b.otters.filter((o) => !o.asleep)).toHaveLength(1);
    t.until(() => !t.b.fuel.ordered, t.seconds(40));
    expect(store(t)).toBeGreaterThanOrEqual(B.fuel.capacity - 1);
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(20));
    expect(t.reason({ type: 'fuel.fill', on: true })).toBe('storeFull');
  });

  it('wakes one otter when the running machine is about to stand still', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: 23, fuel: B.fuel.urgentHours * B.fuel.perHour + 2, goods: { shale: 150 } } });
    setAll(t, { rest: 50 });
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(20));
    t.until(() => t.b.otters.some((o) => !o.asleep), t.seconds(20));
    expect(readFuel(board(t)).store).toBeLessThan(B.fuel.urgentHours);
    expect(t.b.otters.filter((o) => !o.asleep)).toHaveLength(1);
    t.until(() => readFuel(board(t)).store > B.fuel.urgentHours, t.seconds(20));
  });

  it('comes before handing back the gear, and so does a walk the player ordered', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, fuel: 20, goods: { shale: 150 } } });
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear'), t.seconds(30));
    t.b.monsters.length = 0;
    t.step();
    const walker = t.b.otters[0]!;
    t.step({ type: 'otter.move', otter: walker.id, tile: t.at(1, 2) }, { type: 'lever.set', down: false });
    t.until(() => t.b.otters.some((o) => o.outfit === 'gear' && o.haul?.item === 'shale'), t.seconds(2));
    t.until(() => walker.x === t.b.deck.x + 1 && walker.y === t.b.deck.y + 2, t.seconds(20));
    expect(walker.outfit).toBe('gear');
    t.until(() => t.b.otters.every((o) => o.outfit === 'work'), t.seconds(60));
    expect(store(t)).toBeGreaterThan(B.fuel.urgentHours * B.fuel.perHour);
  });

  it('burns only on the colony clock', () => {
    const t = bench(1, LIGHT);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(6));
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    const { shale } = t.b.used;
    t.run(HOUR);
    expect(t.b.used.shale).toBe(shale);
  });
});

describe('building and repair', () => {
  it('tearing a wall down and building it anew is never quicker than repairing it', () => {
    const shard = B.monsters.shard!;
    const perSecond = (shard.wallDamage / shard.strikeSeconds) * B.work.repairRatio * B.work.calmRepairFactor;
    for (const s of Object.values(B.structures)) expect(Math.max(B.work.demolishLeast, s.buildSeconds * B.work.demolishShare) + s.buildSeconds).toBeGreaterThanOrEqual(s.hp / perSecond);
  });

  it('dents are repaired without an order once the raid is over, corners from the diagonal; with the switch off wrecks wait for one', () => {
    const t = bench(1, LIGHT);
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.b.damage[String(t.at(0, 0))] = 20;
    t.b.damage[String(t.at(4, 0))] = 20;
    t.step({ type: 'debug.wreck', tile: t.at(8, 8) }, { type: 'rebuild.set', on: false });
    t.b.monsters.length = 0;
    t.until(() => t.b.jobs.length === 0 && Object.keys(t.b.damage).length === 0, t.seconds(30));
    expect(t.world.state.map.base[String(t.at(8, 8))]!.wrecked).toBe(true);
    t.step({ type: 'repair.order', tile: t.at(8, 8) });
    t.until(() => !t.world.state.map.base[String(t.at(8, 8))]!.wrecked, t.seconds(60));
  });

  it('damaged walls come first, then building, then filling up', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, fuel: 100, goods: { shale: 100, steel: 60, stone: 60 }, otters: CORNERS.otters.slice(0, 1) } });
    t.b.damage[String(t.at(4, 0))] = 20;
    const { id: otter } = t.b.otters[0]!;
    t.step({ type: 'otter.mark', otter, column: 'mining', mark: 'never' }, { type: 'build.place', def: 'turret', tile: t.at(0, 4), turned: false });
    const events = t.until(() => t.b.otters[0]!.haul?.item === 'shale', t.seconds(60));
    expect(eventsOf(events, 'job.done').map((e) => e.kind)).toEqual(['repair', 'build']);
  });

  it('a new machine pushes otters off its tiles', () => {
    const t = bench(1, NO_RACKS);
    supplies(t);
    t.step({ type: 'build.place', def: 'smelter', tile: t.at(1, 5), turned: false });
    const o = t.b.otters[0]!;
    t.until(() => {
      const j = t.b.jobs[0];
      if (j && j.otter >= 0 && j.otter !== o.id && j.done > 0) Object.assign(o, { job: -1, haul: null, device: -1, post: -1, x: t.b.deck.x + 1, y: t.b.deck.y + 5, toX: t.b.deck.x + 1, toY: t.b.deck.y + 5, cost: 0, progress: 0 });
      return !j;
    }, t.seconds(60));
    expect([o.x - t.b.deck.x, o.y - t.b.deck.y]).not.toEqual([1, 5]);
  });
});

describe("the otters' day", () => {
  it('up at dawn, at work from seven, nothing new from nineteen, in bed at twenty-two', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: B.time.wake } });
    t.run(HOUR - 2);
    expect(t.b.otters.every((o) => !o.asleep && o.device < 0 && o.job < 0 && !o.haul)).toBe(true);
    t.run(HOUR);
    expect(t.b.otters.some((o) => o.device >= 0)).toBe(true);
    t.run((B.time.workTo - B.time.workFrom - 1) * HOUR + 60);
    expect(t.b.otters.every((o) => o.device < 0 && !o.haul)).toBe(true);
    const dug = { ...t.b.dug };
    t.step({ type: 'build.place', def: 'turret', tile: t.at(4, 0), turned: false });
    t.run((B.time.bed - B.time.workTo) * HOUR + t.seconds(15));
    expect(t.b.jobs).toHaveLength(1);
    expect(t.b.otters.every((o) => o.asleep)).toBe(true);
    // Everybody in a bed of its own.
    const beds = t.b.otters.map((o) => board(t).d.objectOn[t.world.state.map.width * o.y + o.x]);
    expect(new Set(beds).size).toBe(t.b.otters.length);
    for (const id of beds) expect(B.objects[t.b.objects.find((o) => o.id === id)!.def]!.bed).toBe(true);
    t.run((24 - B.time.bed + B.time.wake) * HOUR);
    expect(t.b.otters.some((o) => o.asleep)).toBe(false);
    expect(t.b.dug).toEqual(dug);
  });

  it('the alarm wakes everyone, and afterwards they go back to bed', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: 23 } });
    setAll(t, { rest: 50 });
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(20));
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step();
    expect(t.b.otters.some((o) => o.asleep)).toBe(false);
    t.b.monsters.length = 0;
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(20));
  });

  it('one otter can be told to wear combat gear with the lever up; it then does no other work', () => {
    const t = bench(1, LIGHT);
    disarm(t);
    const o = t.b.otters[0]!;
    t.step({ type: 'otter.arm', otter: o.id, on: true });
    t.until(() => o.outfit === 'gear', t.seconds(15));
    const events = [...t.run(t.seconds(20))];
    expect(o.device < 0 && o.job < 0 && !o.haul).toBe(true);
    stageRaid(t, [[4, -4], [4, 12], [-4, 4], [12, 4]], 1e6);
    events.push(...t.run(t.seconds(20)));
    expect(new Set(eventsOf(events, 'shot').map((e) => e.shooter))).toEqual(new Set([o.id]));
    t.b.monsters.length = 0;
    t.until(() => o.outfit === 'work', t.seconds(20));
  });
});
