/** The generator burns fuel for its power, stops without it, and there is one clock (docs/DECISIONS.md, addendum 46). Expected values come from the config. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core';
import { readBattle, type Board } from './battle';
import { calendarTick, hourTicks, skyAt } from './calendar';
import { broughtFuels, burnOrder, deviceStatus, engineRate, heldFuel, homePower, readFuel, standingRate } from './devices';
import { fuelLow, readGenerator } from './generator';
import { powerUse, readPower } from './power';
import { BARE, bench, disarm, eventsOf, give, giving, HOUSE, objectOf, putBuilding, putObject, raised, rolling, setHour, stageRaid, type Bench } from './testHelpers';

const B = battleConfig.battle;
const HOUR = hourTicks(battleConfig);
const [FIRST, SECOND] = B.growth.tiers;
const RAW = B.fuel.item;
const REFINED = SECOND!.fuels.find((x) => x !== RAW)!;
/** No dark era in the way, nothing on the ground, and so much raw fuel in the generator. */
const with_ = (fuel: number, over: Partial<BattleConfig> = {}): Partial<BattleConfig> => ({ ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, fuel }, ...over });
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const holds = (t: Bench): Record<string, number> => objectOf(t, 'heart').holds;
/** Nobody brings anything: every otter is out of it. */
const alone = (t: Bench): Bench => (disarm(t), t);
/** A monster before the north wall that neither moves nor dies. */
const target = (t: Bench): void => {
  stageRaid(t, [[4, -3]], 1e9)[0]!.wake = 1e9;
};

describe('decided numbers of the generator (docs/DECISIONS.md, addendum 46)', () => {
  it('are pinned here and nowhere else', () => {
    expect([FIRST!.burns, SECOND!.burns]).toEqual([2, 3]);
    expect([FIRST!.fuels, SECOND!.fuels]).toEqual([['shale'], ['shale', 'chemfuel']]);
    expect([B.fuel.noticeHours, B.raids.quietBeforeHours, B.era.warningHours]).toEqual([24, 6, 2]);
  });

  it('every draw and every output is a whole number of kW', () => {
    const draws = [...Object.values(B.weapons).map((x) => x.draw), ...Object.values(B.objects).flatMap((x) => [x.coolDraw, x.device?.draw ?? 0]), ...Object.values(B.day.crops).map((x) => x.draw), ...B.growth.tiers.map((x) => x.output)];
    expect(draws.filter((x) => !Number.isInteger(x))).toEqual([]);
  });
});

describe('what the generator burns', () => {
  it('a fixed amount at the anchor, whatever is used, and the engine burns its own on top', () => {
    for (const tier of [1, 2]) {
      const t = alone(raised(bench(1, with_(200)), tier));
      const { burns } = B.growth.tiers[tier - 1]!;
      const from = heldFuel(board(t));
      t.run(HOUR);
      expect(from - heldFuel(board(t))).toBeCloseTo(burns, 6);
      rolling(t);
      const then = heldFuel(board(t));
      t.run(HOUR);
      expect(then - heldFuel(board(t))).toBeCloseTo(burns + engineRate(board(t)), 6);
    }
  });

  it('driving takes no power', () => {
    const t = alone(bench(1, with_(200)));
    const standing = readPower(board(t));
    rolling(t);
    expect(readPower(board(t)).output).toBe(standing.output);
    expect(homePower(board(t))).not.toHaveProperty('engine');
  });

  it('with the lever down and in a raid as at any other time', () => {
    const t = alone(bench(1, with_(200)));
    target(t);
    t.step({ type: 'lever.set', down: true });
    const from = heldFuel(board(t));
    t.run(HOUR);
    expect(t.b.raid).not.toBeNull();
    expect(from - heldFuel(board(t))).toBeCloseTo(FIRST!.burns, 6);
  });
});

describe('a generator without fuel', () => {
  /** Runs dry within a few minutes. */
  const dry = (over: Partial<BattleConfig> = {}): Bench => {
    const t = alone(bench(1, with_(1, over)));
    t.until(() => !t.b.fuel.running, HOUR);
    return t;
  };

  it('stops, says so once, and gives nobody power: neither the home nor the turrets', () => {
    const t = alone(bench(1, with_(1)));
    putObject(t, 'freezerRack', 5, 6);
    putBuilding(t, 'turret', 4, 0);
    const events = t.until(() => !t.b.fuel.running, HOUR);
    expect(eventsOf(events, 'generator.stopped')).toHaveLength(1);
    expect(readPower(board(t)).output).toBe(0);
    expect(homePower(board(t)).cooled.size).toBe(0);
    target(t);
    for (const down of [false, true]) {
      if (down) t.step({ type: 'lever.set', down });
      expect(eventsOf(t.run(t.seconds(6)), 'shot').filter((e) => e.weapon === 'turret')).toEqual([]);
      expect(powerUse(board(t))).toMatchObject({ output: 0, home: 0, on: [], left: 0 });
    }
  });

  it('does not start by itself when fuel comes; the player starts it, as soon as there is any', () => {
    const t = dry();
    expect(t.reason({ type: 'generator.start' })).toBe('noFuel');
    give(t, { object: objectOf(t, 'heart').id }, RAW, 1);
    t.run(HOUR);
    expect([t.b.fuel.running, readFuel(board(t)).store > 0]).toEqual([false, true]);
    expect(readGenerator(board(t))).toMatchObject({ running: false, startable: true, output: 0, burns: 0, full: FIRST!.output });
    expect(eventsOf(t.step({ type: 'generator.start' }), 'generator.started')).toHaveLength(1);
    expect(readGenerator(board(t))).toMatchObject({ running: true, startable: false, output: FIRST!.output, burns: FIRST!.burns });
    expect(t.reason({ type: 'generator.start' })).toBe('unchanged');
  });

  it('otters bring fuel to it all the same', () => {
    const t = bench(1, with_(0));
    give(t, { tile: t.at(3, 6) }, RAW, 40);
    t.step({ type: 'fuel.fill', on: true });
    t.until(() => (holds(t)[RAW] ?? 0) > 0, HOUR);
    expect(t.b.fuel.running).toBe(false);
  });

  it('the machine can drive on what fuel there is, and then only the engine burns', () => {
    const t = dry();
    give(t, { object: objectOf(t, 'heart').id }, RAW, 100);
    rolling(t);
    const from = heldFuel(board(t));
    t.run(HOUR);
    expect(t.b.fuel.running).toBe(false);
    expect(from - heldFuel(board(t))).toBeCloseTo(engineRate(board(t)), 6);
  });

  it('every machine that needs power says so beside it, with or without an otter at it', () => {
    const t = dry();
    const working = t.b.objects.filter((o) => (t.config.battle.objects[o.def]?.device?.draw ?? 0) > 0 && o.on);
    expect(working.length).toBeGreaterThan(0);
    for (const o of working) expect(deviceStatus(board(t), o)).toBe('noPower');
  });

  it('is saved stopped, and goes on the same way', () => {
    const t = dry();
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    expect(copy.state.battle!.fuel).toEqual(t.b.fuel);
    for (const world of [t.world, copy]) {
      const b = world.state.battle!;
      b.objects.find((o) => o.def === 'heart')!.holds = { [RAW]: 5 };
      expect(t.sim.step(world, [{ type: 'generator.start' }]).rejected).toEqual([]);
      for (let i = 0; i < HOUR; i++) t.sim.step(world, []);
      expect(b.fuel.running).toBe(true);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});

describe('two fuels', () => {
  const two = (): Bench => raised(bench(1, with_(0)), 2);

  it('the first tier takes raw fuel only, and there is nothing to choose', () => {
    const t = bench(1, with_(0));
    expect(broughtFuels(board(t))).toEqual([RAW]);
    expect(t.reason({ type: 'fuel.choose', choice: 'refinedFirst' })).toBe('oneFuel');
    expect(readGenerator(board(t)).choice).toBeNull();
    give(t, { tile: t.at(3, 6) }, REFINED, 40);
    expect(t.reason({ type: 'fuel.fill', on: true })).toBe('noFuelToFetch');
    t.run(HOUR);
    expect(holds(t)[REFINED] ?? 0).toBe(0);
  });

  it('the choice rules what is brought and what is burnt first', () => {
    const t = two();
    expect(t.b.fuel.choice).toBe('refinedFirst');
    expect([broughtFuels(board(t)), burnOrder(board(t))]).toEqual([[REFINED, RAW], [REFINED, RAW]]);
    t.step({ type: 'fuel.choose', choice: 'rawOnly' });
    expect([broughtFuels(board(t)), burnOrder(board(t))]).toEqual([[RAW], [RAW, REFINED]]);
    expect(t.reason({ type: 'fuel.choose', choice: 'rawOnly' })).toBe('unchanged');
    expect(t.reason({ type: 'fuel.choose', choice: 'other' as never })).toBe('badPayload');
  });

  it('all fuel aboard keeps a generator of the second tier going without a word from the player [ops, for testing]', () => {
    const t = two();
    give(t, { tile: t.at(3, 6) }, REFINED, 5);
    give(t, { object: objectOf(t, 'heart').id }, RAW, 1);
    t.step({ type: 'generator.start' });
    t.run(HOUR);
    expect(t.b.fuel.running).toBe(true);
    expect(holds(t)[REFINED] ?? 0).toBeGreaterThan(0);
  });

  it('with raw fuel only, refined fuel that is in there is burnt last, and the generator never stops while there is any', () => {
    const t = alone(two());
    t.step({ type: 'fuel.choose', choice: 'rawOnly' });
    give(t, { object: objectOf(t, 'heart').id }, RAW, 2);
    give(t, { object: objectOf(t, 'heart').id }, REFINED, 1);
    t.step({ type: 'generator.start' });
    t.until(() => (holds(t)[RAW] ?? 0) === 0, 2 * HOUR);
    expect(holds(t)[REFINED]).toBe(1);
    t.until(() => (holds(t)[REFINED] ?? 0) === 0, 2 * HOUR);
    expect(t.b.fuel.running).toBe(true);
    t.until(() => !t.b.fuel.running, 2 * HOUR);
    expect(readFuel(board(t)).store).toBeCloseTo(0, 6);
  });

  it('the card tells what there is of each', () => {
    const t = two();
    t.step({ type: 'fuel.choose', choice: 'rawOnly' });
    give(t, { object: objectOf(t, 'heart').id }, RAW, 7);
    give(t, { tile: t.at(3, 6) }, REFINED, 5);
    const { fuels, choice } = readGenerator(board(t));
    expect(choice).toBe('rawOnly');
    expect(fuels.map(({ item, inside, brought }) => [item, inside, brought])).toEqual([[RAW, 7, true], [REFINED, 0, false]]);
    expect(fuels[1]!.elsewhere).toBeGreaterThanOrEqual(5);
    expect(fuels[1]!.worth).toBe(B.items[REFINED]!.fuel);
  });
});

describe('who gets the power', () => {
  /** One turret with a target, and of all that draws at home only the cold rack. */
  const armed = (output: number): Bench => {
    const t = alone(bench(1, with_(200, { growth: giving(output) })));
    const rack = objectOf(t, 'freezerRack').id;
    for (const o of t.b.objects) if (o.id !== rack) o.on = false;
    putBuilding(t, 'turret', 4, 0);
    target(t);
    return t;
  };
  const DRAW = B.weapons.turret!.draw;
  const RACK = B.objects.freezerRack!.coolDraw;
  const shots = (t: Bench): number => eventsOf(t.run(t.seconds(6)), 'shot').filter((e) => e.weapon === 'turret').length;

  it('with the lever up the home goes first and the turrets fire with what it leaves', () => {
    const enough = armed(RACK + DRAW);
    expect(shots(enough)).toBeGreaterThan(0);
    expect(homePower(board(enough)).cooled.size).toBe(1);
    const short = armed(RACK + DRAW - 1);
    expect(shots(short)).toBe(0);
    expect(homePower(board(short)).cooled.size).toBe(1);
  });

  it('the lever takes the power of the home away and gives all of it to the turrets', () => {
    const t = armed(RACK + DRAW - 1);
    t.step({ type: 'lever.set', down: true });
    expect(shots(t)).toBeGreaterThan(0);
    expect(homePower(board(t)).cooled.size).toBe(0);
  });

  it('departing in a pause leaves the turrets as they are; a tick later none aims, and all go on reloading', () => {
    const t = armed(RACK + DRAW);
    t.run(3);
    const before = JSON.stringify(t.b.aiming);
    expect(before).not.toBe('{}');
    t.sim.order(t.world, [{ type: 'travel.set', moving: true }]);
    expect([t.b.travel.phase, JSON.stringify(t.b.aiming)]).toEqual(['folding', before]);
    t.run(1);
    expect([t.b.aiming, Object.keys(t.b.loading ?? {}).length > 0]).toEqual([{}, true]);
  });

  it('what the home and the turrets use and what is lost are together what it gives', () => {
    for (const down of [false, true]) {
      const t = armed(RACK + DRAW + 7);
      if (down) t.step({ type: 'lever.set', down });
      t.run(t.seconds(3));
      const r = readGenerator(board(t));
      expect(r.home + r.turrets + r.wasted).toBeCloseTo(r.output, 6);
      expect([r.home, r.turrets]).toEqual([down ? 0 : RACK, DRAW]);
    }
  });
});

describe('one clock', () => {
  it('home goes on in a fight: the calendar, hunger and the cold rack without power', () => {
    const t = bench(1, with_(200));
    const id = putObject(t, 'freezerRack', 5, 6);
    target(t);
    t.step({ type: 'lever.set', down: true });
    const [otter, from] = [t.b.otters[0]!, calendarTick(t.b, t.world.clock)];
    const { hunger, rest } = otter;
    t.run(HOUR);
    expect(calendarTick(t.b, t.world.clock) - from).toBe(HOUR);
    expect([otter.hunger < hunger, otter.rest < rest]).toEqual([true, true]);
    t.run(Math.ceil(B.day.freezer.warmHours * HOUR));
    expect(t.b.objects.find((o) => o.id === id)!.cold).toBe(0);
  });

  it('no raid begins in the last hours before the dark, and the warning keeps its own number', () => {
    const dark = B.era.lightDays * B.time.hoursPerDay;
    const at = (before: number) => skyAt(battleConfig, (dark - before) * HOUR);
    expect([at(B.raids.quietBeforeHours + 0.1).quiet, at(B.raids.quietBeforeHours).quiet]).toEqual([false, true]);
    const t = bench(1, BARE);
    setHour(t, dark - B.raids.quietBeforeHours + 0.1);
    expect(t.reason({ type: 'debug.raid', count: 0 })).toBe('quietTime');
  });
});

describe('the notice about the fuel', () => {
  it('comes when generator and tanks hold less than a day of running, and goes only with clearly more', () => {
    const t = alone(bench(1, with_(0)));
    const g = (): Board => board(t);
    const need = B.fuel.noticeHours * standingRate(g());
    const heart = objectOf(t, 'heart');
    const missing = need - heldFuel(g());
    give(t, { object: heart.id }, RAW, Math.ceil(missing));
    const { aboard } = readGenerator(g()).hours;
    expect(aboard).toBeGreaterThanOrEqual(B.fuel.noticeHours);
    expect([fuelLow(g(), false), fuelLow(g(), true)]).toEqual([false, aboard < B.fuel.noticeHours + B.era.shortAgainHours]);
    heart.holds = {};
    expect(fuelLow(g(), false)).toBe(readGenerator(g()).hours.aboard < B.fuel.noticeHours);
  });
});
