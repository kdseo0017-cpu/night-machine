/** The screen in a raid and around it: alarms, the log, planning, and what panels say before a click (docs/design/raids-screen.md, section 1). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { fuelRate, standingRate } from '../sim/battle/devices';
import { objectAt, room, total } from '../sim/battle/goods';
import { inDigReach } from '../sim/battle/outside';
import { hungBefore } from '../sim/battle/rig';
import type { GameEvent } from '../sim/types';
import { Camera } from './camera';
import { Controls } from './controls';
import { diaryHtml, readDiary } from './diary';
import { setLang, t } from './i18n';
import { healthColor } from './looks';
import { heartTile, Notes } from './notes';
import { roomHtml } from './panels';
import { parseSlot, Session } from './session';
import { raidHtml, raidResultHtml } from './raidNotes';
import { givesText, panelHtml } from './thingCard';
import './testHouse';
import { DRIVING } from '../sim/battle/testHelpers';

const B = battleConfig.battle;

const game = (start: 'beginning' | 'lastDay' = 'beginning') => {
  setLang('en');
  const session = new Session({ seed: 8, start });
  const board = session.board();
  const at = (x: number, y: number): number => (board.b.deck.y + y) * board.d.width + board.b.deck.x + x;
  /** Plays on until something is so. */
  const until = (test: () => boolean, ticks = 60_000): void => {
    for (let i = 0; i < ticks && !test(); i++) session.frame(1 / 30);
    expect(test()).toBe(true);
  };
  const send = (command: Parameters<Session['send']>[0]): void => {
    session.send(command);
    session.frame(1 / 30);
  };
  return { session, board, at, until, send };
};

describe('alarms of a raid', () => {
  it('tells no number before the first strike, then how many are left; the panel says since when', () => {
    const { session, until, send } = game();
    const notes = new Notes();
    const chip = () => notes.chips(session, session.board()).find((c) => c.id === 'raid');
    expect(chip()).toBeUndefined();
    send({ type: 'debug.raid', count: 12 });
    expect(chip()!.text).not.toMatch(/\d/);
    expect(raidHtml(session, session.board())).not.toMatch(/\d/);
    until(() => session.board().b.records[0]!.contactTick >= 0);
    const { b } = session.board();
    expect(chip()!.text).toContain(`${b.monsters.length} of 12`);
    expect(raidHtml(session, session.board())).toContain('0:00');
  });

  it('with the lever down only words about the fight stand; the others come back afterwards', () => {
    const { session, board, at } = game();
    const notes = new Notes();
    const ids = () => notes.chips(session, session.board()).map((c) => c.id);
    const hear = (e: Record<string, unknown>): void => notes.hear({ tick: 0, ...e } as unknown as GameEvent, board);
    session.send({ type: 'debug.raid', count: 5 });
    session.send({ type: 'debug.wreck', tile: at(4, 0) });
    for (const e of session.frame(1 / 30)) hear(e);
    const [o, p] = board.b.otters;
    o!.down = true;
    p!.hunger = 0;
    hear({ type: 'food.spoiled', item: 'mushroom', amount: 2 });
    const calm = ids();
    for (const id of ['raid', `down.${o!.id}`, `starving.${p!.id}`, 'wall', 'spoiled']) expect(calm).toContain(id);
    board.b.leverDown = true;
    expect(ids()).toEqual(['raid', `down.${o!.id}`, 'wall']);
    // Without the generator no turret fires.
    board.b.fuel.running = false;
    expect(ids()).toEqual(['raid', `down.${o!.id}`, 'stopped', 'wall']);
    board.b.fuel.running = true;
    board.b.leverDown = false;
    expect(ids()).toEqual(calm);
  });

  it('says once when the fuel lasts for less than a day, and only that it has stopped once it has', () => {
    const { session, board } = game();
    const notes = new Notes();
    const fuel = () => notes.chips(session, session.board()).map((c) => c.id).filter((id) => ['fuelLow', 'low', 'stopped'].includes(id));
    const heart = board.b.objects.find((o) => o.def === 'heart')!;
    const less = B.fuel.noticeHours * B.growth.tiers[0]!.burns - 1 - total(board.b, B.fuel.item) + (heart.holds[B.fuel.item] ?? 0);
    expect(fuel()).toEqual([]);
    heart.holds[B.fuel.item] = less;
    board.b.fuel.fire = 0;
    expect(fuel()).toEqual(['fuelLow']);
    heart.holds[B.fuel.item] = less + 2;
    expect(fuel()).toEqual(['fuelLow']);
    heart.holds[B.fuel.item] = less + 60;
    expect(fuel()).toEqual([]);
    board.b.fuel.running = false;
    expect(fuel()).toEqual(['stopped']);
  });

  it('a generator that waits for raw fuel by choice says that refined fuel is aboard', () => {
    const { session, board } = game();
    const notes = new Notes();
    const { b } = board;
    const told = () => notes.chips(session, session.board()).find((c) => c.id === 'stopped')?.text;
    for (const o of b.objects) if ((o.holds[B.fuel.item] ?? 0) > 0) o.holds[B.fuel.item] = 0;
    for (const x of Object.values(b.stock)) delete x[B.fuel.item];
    b.fuel.fire = 0;
    b.fuel.running = false;
    const pile = Object.values(b.stock)[0]!;
    pile.chemfuel = 7;
    // A first generator takes no refined fuel: there is nothing to choose.
    expect(told()).toBe(t('chip.stopped'));
    b.tier = 2;
    expect(told()).toBe(t('chip.stopped'));
    b.fuel.choice = 'rawOnly';
    expect(told()).toBe(t('chip.stoppedRaw', { n: 7 }));
    pile[B.fuel.item] = 1;
    expect(told()).toBe(t('chip.stopped'));
  });

  it('counts the engine too while the machine drives, and the generator alone once it stands', () => {
    const { session, board } = game();
    const notes = new Notes();
    const { b, cfg } = board;
    const told = () => notes.chips(session, session.board()).filter((c) => c.id === 'fuelLow').map((c) => c.text);
    const heart = b.objects.find((o) => o.def === 'heart')!;
    for (const x of [...Object.values(b.stock), ...b.objects.map((o) => o.holds)]) delete (x as Record<string, number>)[cfg.fuel.item];
    b.fuel.fire = 0;
    /** So many hours of driving aboard. */
    const fill = (hours: number): void => void (heart.holds[cfg.fuel.item] = Math.ceil(hours * fuelRate(session.board())));
    const { noticeHours } = cfg.fuel;
    const again = cfg.era.shortAgainHours;
    fill(noticeHours - 1);
    expect(told()).toEqual([]);
    // Enough aboard: departing says nothing.
    fill(noticeHours + 1);
    b.travel.phase = 'moving';
    expect(told()).toEqual([]);
    fill(noticeHours - 1);
    const words = [t('chip.fuelLowDriving')];
    expect(told()).toEqual(words);
    fill(noticeHours + again - 0.5);
    expect(told()).toEqual(words);
    fill(noticeHours + again + 0.5);
    expect(told()).toEqual([]);
    // It goes at a stop, and is there again when the machine drives on with as little.
    fill(noticeHours - 1);
    expect(told()).toEqual(words);
    b.travel.phase = 'anchored';
    expect(told()).toEqual([]);
    b.travel.phase = 'moving';
    expect(told()).toEqual(words);
    // Too little for a day at anchor as well.
    b.travel.phase = 'anchored';
    heart.holds[cfg.fuel.item] = noticeHours * standingRate(session.board()) - 2;
    expect(told()).toEqual([t('chip.fuelLow')]);
    // In the dark the hours to the light count instead.
    fill(noticeHours - 1);
    b.travel.phase = 'moving';
    expect(told()).toEqual(words);
    b.startTick = Math.round((cfg.era.lightDays * cfg.time.hoursPerDay + 1) * session.hourTicks) - session.world.clock.tick;
    expect(session.sky.dark).toBe(true);
    expect(told()).toEqual([]);
  });

  it('stands in the fixed order, whatever came first', () => {
    const { session, board, at, send } = game();
    const notes = new Notes();
    send({ type: 'debug.wreck', tile: at(4, 0) });
    board.b.leverDown = true;
    board.b.otters[0]!.down = true;
    board.b.otters[1]!.hunger = 0;
    board.b.foodTold.crisis = true;
    const ids = notes.chips(session, session.board()).map((c) => c.id.split('.')[0]);
    const order = ['light', 'raid', 'down', 'lever', 'low', 'crisis', 'short', 'warm', 'power', 'starving', 'locked', 'rack', 'holes', 'stuck'];
    expect(ids).toEqual(order.filter((id) => ids.includes(id)));
    for (const id of ['down', 'lever', 'crisis', 'starving', 'holes']) expect(ids).toContain(id);
  });

  it('says why nothing that is marked gets dug, after an hour of the working day: no room, or no way there', () => {
    for (const why of ['chip.stuck', 'chip.noWay'] as const) {
      const { session, board, send } = game();
      const notes = new Notes();
      const { b } = board;
      const chip = (): string | undefined => notes.chips(session, session.board()).find((c) => c.id === 'stuck.dig')?.text;
      const mark = [...board.d.land.keys()].find((tile) => board.d.land[tile] !== 0 && inDigReach(board, tile))!;
      send({ type: 'dig.mark', tiles: [mark], on: true });
      const wait = (hours: number): void => void (session.world.clock.tick += hours * session.hourTicks);
      wait((board.cfg.time.workFrom + 1 - session.sky.hour + 24) % 24);
      expect(chip()).toBeUndefined();
      for (const o of b.otters) o.dig = null;
      if (why === 'chip.stuck') {
        // Nothing takes any more: the racks refuse it, and the floor is full.
        for (const o of b.objects) o.accepts = [];
        for (let tile = 0; tile < board.d.deck.length; tile++) {
          const free = objectAt(board, tile) ? 0 : Math.floor(room(board, { at: 'tile', id: tile }, 'stone'));
          if (free > 0) b.stock[String(tile)] = { stone: free };
        }
      } else for (const o of b.otters) Object.assign(o, { x: b.deck.x + 1, y: b.deck.y + 1 });
      if (why === 'chip.noWay') for (const [x, y] of [[2, 1], [1, 2], [2, 2]] as const) session.world.state.map.base[String((b.deck.y + y) * board.d.width + b.deck.x + x)] = { ...Object.values(session.world.state.map.base).find((x) => x.def === 'wall')! };
      session.sim.dropDerived(session.world);
      wait(0.5);
      expect(chip()).toBeUndefined();
      wait(1.1);
      expect(chip()).toBe(t(why, { name: t('column.mining') }));
      b.land.marked = {};
      wait(0.2);
      expect(chip()).toBeUndefined();
    }
  });

  it('says that the rig stands still for lack of room, after an hour of the working day', () => {
    const { session, board } = game();
    const notes = new Notes();
    const rig = board.b.objects.find((o) => board.cfg.objects[o.def]!.onHull)!;
    const stuck = (): boolean => notes.chips(session, session.board()).some((c) => c.id === `stuck.${rig.id}`);
    session.world.clock.tick += (board.cfg.time.workFrom + 1 - session.sky.hour + 24) % 24 * session.hourTicks;
    rig.holds = { shale: board.cfg.objects[rig.def]!.device!.outVolume };
    expect(stuck()).toBe(false);
    session.world.clock.tick += session.hourTicks;
    expect(stuck()).toBe(true);
    // A click on it leads to the rig, not to the wall it hangs on.
    const { tile } = notes.chips(session, session.board()).find((c) => c.id === `stuck.${rig.id}`)!;
    expect(hungBefore(session.board(), tile!)?.id).toBe(rig.id);
    rig.holds = {};
    session.sim.dropDerived(session.world);
    expect(stuck()).toBe(false);
  });

  it('the word about the lever leads to the generator, where the lever is', () => {
    const { session, board } = game();
    board.b.leverDown = true;
    expect(new Notes().chips(session, board).find((c) => c.id === 'lever')!.tile).toBe(heartTile(board));
  });

  it('counts the walls that fell since the letter was closed', () => {
    const { session, board, at } = game();
    const notes = new Notes();
    const wreck = (tile: number): void => {
      session.send({ type: 'debug.wreck', tile });
      for (const e of session.frame(1 / 30)) notes.hear(e, session.board());
    };
    const chip = () => notes.chips(session, session.board()).find((c) => c.id === 'wall');
    session.send({ type: 'debug.raid', count: 1 });
    session.frame(1 / 30);
    wreck(at(3, 0));
    expect(chip()!.text).toBe(t('note.wall'));
    wreck(at(5, 0));
    expect([chip()!.text, chip()!.tile]).toEqual([t('note.walls', { n: 2 }), at(5, 0)]);
    // Closed, only what happens afterwards counts.
    notes.close('wall');
    expect(chip()).toBeUndefined();
    wreck(at(2, 0));
    expect(chip()!.text).toBe(t('note.wall'));
    session.board().map.base[String(at(2, 0))]!.wrecked = false;
    // It has happened all the same; only what fell and stands again is no longer counted.
    expect(chip()).toBeDefined();
    wreck(at(7, 0));
    expect(chip()!.text).toBe(t('note.wall'));
    expect(board.b.raid).not.toBeNull();
  });

  it('the generator is nearly empty until there is clearly more', () => {
    const { session, board } = game();
    const notes = new Notes();
    const low = (): boolean => notes.chips(session, board).some((c) => c.id === 'low');
    const heart = board.b.objects.find((o) => o.def === 'heart')!;
    const hours = (n: number): void => void (heart.holds.shale = n * DRIVING);
    board.b.travel.phase = 'moving';
    hours(5);
    expect(low()).toBe(false);
    hours(4);
    expect(low()).toBe(true);
    hours(5);
    expect(low()).toBe(true);
    hours(6);
    expect(low()).toBe(false);
    hours(4);
    board.b.travel.phase = 'anchored';
    expect(low()).toBe(false);
  });

  it('says which otter cannot reach a gear rack', () => {
    const { session, board } = game();
    const notes = new Notes();
    const rack = () => notes.chips(session, session.board()).filter((c) => c.id.startsWith('rack.'));
    expect(rack()).toEqual([]);
    const rackObject = board.b.objects.find((o) => o.def === 'gearRack')!;
    const { tile } = rackObject;
    // Out of everybody's reach.
    rackObject.tile = 0;
    expect(rack().map((c) => c.otter)).toEqual(board.b.otters.map((o) => o.id));
    // Where there is none yet, the first steps ask for one.
    rackObject.tile = tile;
    board.b.objects = board.b.objects.filter((o) => o !== rackObject);
    expect(rack()).toEqual([]);
  });
});

describe('after a raid', () => {
  it('a note says what it cost, until the next alarm; the log has one line for all of it', () => {
    const { session, until, send } = game('lastDay');
    const notes = new Notes();
    const step = (): void => {
      for (const e of session.frame(1 / 30)) notes.hear(e, session.board());
    };
    session.send({ type: 'debug.raid', count: 6 });
    step();
    send({ type: 'lever.set', down: true });
    for (let i = 0; i < 20_000 && session.board().b.raid; i++) step();
    const board = session.board();
    const [r] = board.b.records;
    expect([board.b.raid, notes.result]).toEqual([null, 0]);
    const kills = Object.values(r!.kills).reduce((x, y) => x + y, 0);
    expect(raidResultHtml(board, 0)).toContain(`<td class="">${kills}</td>`);
    const raids = session.diary.filter((e) => e.raid >= 0);
    expect(raids.length).toBe(1);
    const now = session.world.clock.tick;
    expect(diaryHtml(board, session.diary, now, String)).toContain(`Raid of 6: ${kills} killed`);
    // It comes back with the save, and an older save has none.
    const slot = session.slot(1);
    expect(new Session(parseSlot(JSON.stringify(slot))!).diary).toEqual(session.diary);
    const { diary: _, ...old } = slot;
    expect(new Session(parseSlot(JSON.stringify(old))!).diary).toEqual([]);
    expect(readDiary([{ key: 'nonsense' }, 3, null])).toEqual([]);
    // A day later the page is empty.
    expect(diaryHtml(board, session.diary, now + 25 * session.hourTicks, String)).toContain(t('log.empty'));
    send({ type: 'lever.set', down: false });
    session.send({ type: 'debug.raid', count: 1 });
    until(() => {
      step();
      return session.board().b.raid !== null;
    });
    expect(notes.result).toBe(-1);
  });
});

describe('planning in a raid', () => {
  it('the tool stays in hand, plans are taken with the lever up and down, and undone', () => {
    const { session, at, send } = game();
    const refused: string[] = [];
    const controls = new Controls((reason) => refused.push(reason), () => {});
    controls.take({ kind: 'build', def: 'wall', turned: false });
    send({ type: 'debug.raid', count: 1 });
    const floor = (): number => [...Array(81).keys()].map((i) => at(i % 9, Math.floor(i / 9))).find((tile) => ((controls.hover = tile), controls.preview(session.board())!.problem === null && !session.board().b.jobs.some((j) => j.tile === tile)))!;
    for (const [i, down] of [false, true].entries()) {
      if (down) send({ type: 'lever.set', down });
      controls.follow(session.board());
      expect(controls.tool.kind).toBe('build');
      controls.hover = floor();
      controls.use(session, 0, 0);
      session.frame(1 / 30);
      expect([session.board().b.jobs.filter((j) => j.kind === 'build').length, refused]).toEqual([i + 1, []]);
    }
    send({ type: 'order.undo' });
    expect(session.board().b.jobs.filter((j) => j.kind === 'build').length).toBe(1);
  });
});

describe('what a panel says before the click', () => {
  it('names the goods that taking down gives back, and they are the ones that come', () => {
    const { session, board, until, send } = game();
    const rack = board.b.objects.find((o) => o.def === 'materialRack')!;
    const words = givesText(board, rack.tile);
    const before = Object.fromEntries(Object.keys(B.items).map((item) => [item, board.b.made[item] ?? 0]));
    send({ type: 'demolish.order', tile: rack.tile });
    until(() => !session.board().b.objects.some((o) => o.id === rack.id));
    const { b } = session.board();
    const price = B.objects.materialRack!.cost;
    for (const [item, n] of Object.entries(price)) {
      const back = Math.floor(n * B.work.demolishRefund);
      if (back > 0) expect(words).toContain(`${t(`item.${item}`)} ${back}`);
      expect((b.made[item] ?? 0) - (before[item] ?? 0)).toBeGreaterThanOrEqual(back);
      expect(total(b, item)).toBeGreaterThanOrEqual(back);
    }
  });

  it('says why the generator and an outer wall stay', () => {
    const { session, board, at } = game();
    const heart = board.b.objects.find((o) => o.def === 'heart')!;
    // The generator has its own card, which leaves that out.
    expect(panelHtml(session, board, heart.tile, true)).not.toContain(t('reason.notBuildable'));
    expect(panelHtml(session, board, at(3, 0), false)).toContain(t('reason.outerWall'));
  });

  it('a stove without mushrooms also says that nobody may cook', () => {
    const { session, board } = game();
    const stove = board.b.objects.find((o) => o.def === 'stove')!;
    board.b.stock = {};
    stove.holds = {};
    const html = (): string => panelHtml(session, board, stove.tile, true);
    // One that is to cook nothing rests, whatever lies aboard.
    board.b.targets.simpleMeal!.amount = 0;
    expect(html()).toContain(t('device.nothing'));
    board.b.targets.simpleMeal!.amount = 1;
    expect(html()).toContain('Stopped: no');
    expect(html()).not.toContain(t('device.nobodyAlso'));
    for (const o of board.b.otters) o.marks.cooking = 'never';
    expect(html()).toContain('Stopped: no');
    expect(html()).toContain(t('device.nobodyAlso'));
    expect(html()).toContain('data-table');
  });

  it('names a wrecked wall by its side of the room, wherever in the room the click was', () => {
    const { session, at, send } = game();
    // The upper wall of the machine: above the room, also for a click far to its side.
    send({ type: 'debug.wreck', tile: at(4, 0) });
    const board = session.board();
    const inside = [...Array(81).keys()].map((i) => at(i % 9, Math.floor(i / 9))).filter((tile) => roomHtml(board, tile).includes(t('room.open')));
    expect(inside.length).toBeGreaterThan(5);
    for (const tile of inside) expect(roomHtml(board, tile)).toContain(t('room.wreckWall', { side: t('side.above') }));
  });

  it('the health bar is yellow below 60% and red below 30%', () => {
    expect([healthColor(0.6) === healthColor(1), healthColor(0.59) === healthColor(0.3), healthColor(0.29) === healthColor(0)]).toEqual([true, true, true]);
    expect(new Set([1, 0.5, 0.1].map(healthColor)).size).toBe(3);
  });
});

describe('the view', () => {
  const camera = (): Camera => Object.assign(new Camera(), { width: 1280, height: 720, x: 50, y: 50 });

  it('zooms around the point under the mouse', () => {
    const c = camera();
    const [x, y] = [c.tileX(300), c.tileY(200)];
    c.zoom(1.2, 300, 200);
    expect([c.view, c.tileX(300), c.tileY(200)]).toEqual([expect.closeTo(24), expect.closeTo(x), expect.closeTo(y)]);
  });

  it('stops two tiles beyond the edge of the map, and shows a small map in the middle', () => {
    const c = camera();
    [c.x, c.y] = [-500, 500];
    c.keepOn(100, 90);
    expect([c.tileX(0), c.tileY(720)]).toEqual([expect.closeTo(-2), expect.closeTo(92)]);
    c.keepOn(20, 10);
    expect([c.x, c.y]).toEqual([10, 5]);
  });
});
