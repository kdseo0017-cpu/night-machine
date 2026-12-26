/** What the independent audit of build 2 against the documents found on the screen. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS } from '../config';
import { atHand } from '../sim/battle/goods';
import { firingBefore, standing } from '../sim/battle/outlook';
import { turretDraw } from '../sim/battle/power';
import { atOnceHtml } from './heart';
import { together } from './together';
import { placeBuilding } from '../sim/map/edit';
import type { Otter } from '../sim/battle/types';
import { Controls } from './controls';
import { setLang, t } from './i18n';
import { DIMMEST } from './lamps';
import { Notes } from './notes';
import { aboard, faceOf } from './panels';
import { Session } from './session';
import { doing } from './otterCard';
import './testHouse';
import { DRIVING } from '../sim/battle/testHelpers';

const B = battleConfig.battle;

const game = (start: 'beginning' | 'lastDay' = 'beginning') => {
  setLang('en');
  const session = new Session({ seed: 8, start });
  const { b, d, map } = session.board();
  const at = (x: number, y: number): number => (b.deck.y + y) * d.width + b.deck.x + x;
  const send = (command: Parameters<Session['send']>[0]) => {
    session.send(command);
    return session.frame(1 / 30);
  };
  return { session, b, d, map, at, send };
};

describe('losing', () => {
  it('sets normal speed and pauses', () => {
    const { session, b } = game();
    session.speed = 12;
    session.send({ type: 'debug.raid', count: 1 });
    session.frame(1 / 30);
    session.speed = 12;
    // The dark finds the machine standing for longer than it may.
    b.era.dark = true;
    b.raid = null;
    b.monsters.length = 0;
    b.startTick = B.era.lightDays * 24 * session.hourTicks + 10 - session.world.clock.tick;
    b.era.grace = 2;
    b.era.credit = 2;
    for (let i = 0; i < 5 && !session.world.over; i++) session.frame(1 / 30);
    expect(session.world.over?.result).toBe('lose');
    expect([session.speed, session.paused]).toEqual([1, true]);
  });
});

describe('the fuel for the dark', () => {
  it('is red at the top within a day of the dark, anchored too, until there is clearly more, and no alarm repeats it', () => {
    const { b, session } = game();
    const notes = new Notes();
    const need = B.era.darkDays * 24;
    /** Is it short, with so many hours aboard and so many to go until the dark? */
    const short = (hours: number, left: number): boolean => {
      b.startTick = Math.round((B.era.lightDays * 24 - left) * session.hourTicks) - session.world.clock.tick;
      for (const goods of Object.values(b.stock)) delete goods[B.fuel.item];
      for (const o of b.objects) delete o.holds[B.fuel.item];
      b.objects.find((o) => B.objects[o.def]?.fuelStore)!.holds[B.fuel.item] = Math.round(hours * DRIVING);
      expect(notes.chips(session, session.board()).some((c) => c.id === 'fuel')).toBe(false);
      return notes.fuelShort(session, session.board());
    };
    // The generator burns until then too, in hours of driving.
    const until = (20 * (DRIVING - B.fuel.perHour)) / DRIVING;
    expect(short(need - 10, 30)).toBe(false);
    expect(short(need + until - 1, 20)).toBe(true);
    expect(short(need + until + B.era.shortAgainHours - 1, 20)).toBe(true);
    expect(short(need + until + B.era.shortAgainHours + 0.1, 20)).toBe(false);
    expect(short(need + until + 1, 20)).toBe(false);
    b.travel.phase = 'moving';
    expect(short(need - 1, 20)).toBe(true);
  });
});

describe('an otter behind locked doors', () => {
  /** The first otter alone in the lower right corner of the module, with one locked door out of it. */
  const corner = (inside: { def: string }[]): { chip: () => string | undefined; g: ReturnType<typeof game> } => {
    const g = game();
    const { b, d, map, session, at, send } = g;
    for (const o of b.objects.filter((x) => B.objects[x.def]?.bed || B.objects[x.def]?.rackVolume || B.objects[x.def]?.device)) {
      delete b.stock[String(o.tile)];
      delete b.fresh[String(o.tile)];
    }
    b.objects = b.objects.filter((x) => B.objects[x.def]?.fuelStore || B.objects[x.def]?.gearRack);
    b.jobs.length = 0;
    b.crops = {};
    const id = () => b.nextId++;
    const place = (def: string, x: number, y: number) => void b.objects.push({ id: id(), def, tile: at(x, y), turned: false, flipped: false, accepts: Object.keys(B.items), makes: B.objects[def]?.device?.makes[0] ?? '', progress: 0, holds: {}, fresh: {}, on: true, cold: 0 });
    // Outside the corner stands one of each.
    place('bed', 1, 1);
    place('materialRack', 3, 1);
    place('smelter', 1, 4);
    b.stock[String(at(3, 1))] = { preservedMeal: 5 };
    inside.forEach(({ def }, i) => {
      place(def, 7, 6 + i);
      if (def === 'materialRack') b.stock[String(at(7, 6 + i))] = { preservedMeal: 5 };
    });
    for (const tile of [at(5, 5), at(6, 5), at(7, 5), at(5, 6), at(5, 7)]) {
      expect(placeBuilding(map, session.sim.config, null, tile, tile === at(5, 6) ? 'door' : 'wall').ok).toBe(true);
    }
    session.sim.dropDerived(session.world);
    send({ type: 'door.lock', tile: at(5, 6), locked: true });
    const [o] = b.otters as [Otter];
    for (const c of COLUMNS) o.marks[c] = c === 'crafting' ? 'normal' : 'never';
    Object.assign(o, { x: at(6, 6) % d.width, y: Math.floor(at(6, 6) / d.width), toX: at(6, 6) % d.width, toY: Math.floor(at(6, 6) / d.width), asleep: false, bed: -1, order: -1, post: -1 });
    return { g, chip: () => new Notes().chips(session, session.board()).find((c) => c.id === `locked.${o.id}`)?.text };
  };

  it('is told of when they alone keep it from every bed, or all food, or all its work', () => {
    const bed = { def: 'bed' };
    const rack = { def: 'materialRack' };
    expect(corner([]).chip()).toBeDefined();
    expect(corner([bed]).chip()).toBeDefined();
    expect(corner([rack]).chip()).toBeDefined();
    expect(corner([bed, rack]).chip()).toBeDefined();
    const all = corner([bed, rack]);
    // Without any work it may do anywhere, nothing keeps it from its work.
    for (const c of COLUMNS) all.g.b.otters[0]!.marks[c] = 'never';
    expect(all.chip()).toBeUndefined();
    all.g.b.otters[0]!.marks.crafting = 'normal';
    expect(all.chip()).toBeDefined();
    all.g.map.base[String(all.g.at(5, 6))]!.door!.locked = false;
    expect(all.chip()).toBeUndefined();
  });

  it('is told of as well when it was sent there in combat gear, once it has arrived', () => {
    const { chip, g } = corner([]);
    const o = g.b.otters[0]!;
    o.order = g.at(6, 6);
    expect(chip()).toBeDefined();
    o.order = g.at(6, 3);
    expect(chip()).toBeUndefined();
  });
});

describe('words', () => {
  it('name the machine that is loaded', () => {
    const { session, b } = game();
    const o = b.otters[0]!;
    const stove = { ...b.objects.find((x) => B.objects[x.def]?.device)!, id: 9999, def: 'stove' };
    b.objects.push(stove);
    Object.assign(o, { asleep: false, meal: null, bed: -1, haul: { item: 'mushroom', amount: 1, picks: [], to: { at: 'object', id: stove.id } } });
    for (const lang of ['en', 'ko'] as const) {
      setLang(lang);
      expect(doing(session, session.board(), o)).toContain(t('thing.stove'));
    }
    setLang('en');
  });

  it('say at the cap of modules that the generator has to be raised', () => {
    setLang('en');
    expect(t('reason.tier')).toMatch(/raised/);
    setLang('ko');
    expect(t('reason.tier')).toContain('올려야');
    setLang('en');
  });
});

describe('filling the generator', () => {
  it('is refused with a word when there is nothing to fill it with', () => {
    const { session, b, send } = game();
    for (const goods of Object.values(b.stock)) delete goods[B.fuel.item];
    for (const o of b.objects) if (!B.objects[o.def]?.fuelStore) delete o.holds[B.fuel.item];
    expect(atHand(session.board(), B.fuel.item)).toBe(0);
    const events = send({ type: 'fuel.fill', on: true });
    expect(events.filter((e) => e.type === 'command.rejected').map((e) => (e as { reason: string }).reason)).toEqual(['noFuelToFetch']);
    expect(b.fuel.ordered).toBe(false);
  });
});

describe('how an otter looks', () => {
  it('is tired when it is sleepy or exhausted by the rules of its needs, not before', () => {
    const { session, b } = game();
    const o = b.otters[0]!;
    const { rest, exhaustion } = B.day;
    Object.assign(o, { mood: 50, hunger: 90, rest: rest.low, exhaustion: 0 });
    expect(faceOf(session.board(), o)).toBe('calm');
    o.rest = rest.low - 1;
    expect(faceOf(session.board(), o)).toBe('tired');
    Object.assign(o, { rest: 90, exhaustion: exhaustion.noticeFrom });
    expect(faceOf(session.board(), o)).toBe('tired');
    Object.assign(o, { exhaustion: 0, mood: 51 });
    expect(faceOf(session.board(), o)).toBe('happy');
    o.hunger = 0;
    expect(faceOf(session.board(), o)).toBe('warning');
  });

  it('room lights sink to the floor the director chose', () => {
    expect(DIMMEST).toBeGreaterThanOrEqual(0.35);
    expect(DIMMEST).toBeLessThanOrEqual(0.4);
  });
});

describe('the power bar while a turret is in hand', () => {
  const [wall, next] = [[2, 0], [3, 0]] as const;
  const holding = () => {
    const { b, session } = game();
    const controls = new Controls(() => undefined, () => undefined);
    controls.tool = { kind: 'build', def: B.power.block, turned: false };
    const over = ([x, y]: readonly [number, number]) => {
      controls.hover = (b.deck.y + y) * session.world.state.map.width + b.deck.x + x;
      return controls.gauge(session);
    };
    return { b, session, controls, over };
  };

  it('is gone on the place where a turret was just put, and back on the next place that can take one', () => {
    const { session, controls, over } = holding();
    const before = over(wall)!;
    expect(before).not.toBeNull();
    controls.startStroke(0, 0);
    controls.use(session, 0, 0);
    session.frame(1 / 30);
    // The button is still down: the same reading, now of the one just placed.
    expect(over(wall)).toEqual(before);
    controls.endStroke();
    expect(over(wall)).toBeNull();
    expect(Object.keys(over(next)!.mounts)).toHaveLength(Object.keys(before.mounts).length + 1);
  });

  it('tells how many can fire at once, without the one in hand and with it, planned ones counted', () => {
    const { b, session, over } = holding();
    const { config } = session.sim;
    const g = over(wall)!;
    const { [String(g.tile)]: _, ...others } = g.mounts;
    expect(g.atOnce).toEqual([together(config, g.spare, others), together(config, g.spare, g.mounts)]);
    expect(b.jobs).toEqual([]);
    const span = (least: number, most: number) => ({ least, most, all: 9 });
    const warns = ([p, q]: [number, number], [r, s]: [number, number]): boolean => atOnceHtml([span(p, q), span(r, s)]).includes('class="bad"');
    expect([warns([4, 5], [3, 5]), warns([4, 5], [4, 4]), warns([4, 5], [4, 5]), warns([4, 5], [4, 6])]).toEqual([true, true, false, false]);
  });

  it('is not shown where no turret can stand', () => {
    expect(holding().over([4, 4])).toBeNull();
  });

  it('names the one in hand among those with a target, and says when one is pushed out', () => {
    const { b, session, over } = holding();
    const first = over(wall)!;
    expect(first.claims.map((c) => c.tile)).toContain(first.tile);
    const fits = (g: typeof first): boolean => g.claims.every((c) => c.on);
    expect([fits(first), first.breaks]).toEqual([true, false]);
    // Plans along the same wall until the power is used up.
    let g = first;
    for (let x = 3; x < 8 && fits(g); x++) {
      b.jobs.push({ kind: 'build', layer: 'mount', def: B.power.block, tile: first.tile - 2 + x, from: -1, got: {} } as unknown as (typeof b.jobs)[number]);
      g = over(wall)!;
    }
    expect([fits(g), g.breaks]).toEqual([false, true]);
  });

  it('a turret that is carried counts at its new place only', () => {
    const { session, b, controls, over } = holding();
    const { mount } = session.world.state.map;
    const from = Number(Object.keys(mount).find((k) => !mount[k]!.wrecked));
    controls.tool = { kind: 'carry', what: 'mount', from, def: mount[String(from)]!.def, turned: false };
    const g = over(wall)!;
    const standing = Object.values(mount).filter((m) => !m.wrecked);
    expect(b.jobs.filter((j) => j.layer === 'mount')).toEqual([]);
    expect(Object.values(g.mounts).filter((m) => !m.wrecked)).toHaveLength(standing.length);
    expect(g.claims.map((c) => c.tile)).toContain(g.tile);
    expect(g.claims.map((c) => c.tile)).not.toContain(from);
  });
});

describe('the shale at the top', () => {
  it('counts what can still be put into the generator, not what is in it', () => {
    const { b, session } = game();
    for (const goods of Object.values(b.stock)) delete goods[B.fuel.item];
    const heart = b.objects.find((o) => B.objects[o.def]?.fuelStore)!;
    heart.holds[B.fuel.item] = 100;
    expect(aboard(session.board(), B.fuel.item)).toBe(0);
    b.stock[Object.keys(b.stock)[0]!]![B.fuel.item] = 4;
    b.objects.find((o) => B.objects[o.def]?.device)!.holds[B.fuel.item] = 3;
    expect(aboard(session.board(), B.fuel.item)).toBe(7);
  });
});

describe('who would fire before the wall under the mouse', () => {
  const pointing = () => {
    const { b, session } = game();
    const controls = new Controls(() => undefined, () => undefined);
    const { map, d } = session.board();
    const at = (x: number, y: number): number => (b.deck.y + y) * d.width + b.deck.x + x;
    // On all sides, so that no wall is out of reach of all.
    for (const key of Object.keys(map.mount)) delete map.mount[key];
    for (const [i, [x, y]] of ([[1, 0], [7, 0], [1, 8], [7, 8], [0, 2], [0, 6], [8, 2], [8, 6]] as const).entries()) map.mount[String(at(x, y))] = standing(i % 2 ? 'mortar' : B.power.block);
    session.sim.dropDerived(session.world);
    controls.inspected = b.objects.find((o) => B.objects[o.def]?.fuelStore)!.tile;
    return { session, controls, at };
  };

  it('is what the turrets themselves do with monsters there, and changes nothing', () => {
    const { session, controls, at } = pointing();
    const before = JSON.stringify(session.world);
    const over = (x: number, y: number) => {
      controls.hover = at(x, y);
      const seen = controls.facing(session, null)!;
      const board = session.board();
      expect(seen).toEqual(firingBefore(board, session.world.state, board.map.mount, controls.hover));
      // While neither the mouse nor the clock moves it is not worked out again.
      expect(controls.facing(session, null)).toBe(seen);
      return seen.claims;
    };
    const [north, south] = [over(4, 0), over(4, 8)];
    expect([north.some((c) => c.on), north.some((c) => !c.on)]).toEqual([true, true]);
    expect(north).not.toEqual(south);
    expect(JSON.stringify(session.world)).toBe(before);
  });

  it('only over an outer wall, with empty hands, and with the card of the generator or the power on the map open', () => {
    const { session, controls, at } = pointing();
    const seen = (tile: number, layer: 'power' | 'rooms' | null): boolean => {
      controls.hover = tile;
      return controls.facing(session, layer) !== null;
    };
    const wall = at(4, 0);
    expect([seen(wall, null), seen(at(4, 4), 'power'), seen(-1, 'power')]).toEqual([true, false, false]);
    controls.inspected = -1;
    expect([seen(wall, null), seen(wall, 'rooms'), seen(wall, 'power')]).toEqual([false, false, true]);
    controls.tool = { kind: 'build', def: B.power.block, turned: false };
    expect(seen(wall, 'power')).toBe(false);
  });
});
