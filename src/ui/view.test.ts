/** Where the view stays while the machine drives. */
import { describe, expect, it } from 'vitest';
import { Camera, outOfSight } from './camera';
import { START_CONFIGS } from '../config';
import { createGameSim } from '../sim';
import { Controls } from './controls';
import { onScreen } from './fieldSign';
import { Flow } from './look/flow';
import { Session, SIMS } from './session';
import { Show } from './show';
import { ViewMotion } from './viewMotion';

const TICK = 1.0001 / 30;

/** A run with this many modules, three in a row, around the first one. */
const withModules = (count: number): Session => {
  const was = SIMS.beginning;
  const base = START_CONFIGS.beginning;
  const { size } = new Session({ seed: 8, start: 'beginning' }).board().b.deck;
  const around = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => ({ x: x! * size, y: y! * size, closed: false }));
  SIMS.beginning = createGameSim({ ...base, battle: { ...base.battle, start: { ...base.battle.start, modules: around.slice(0, count - 1) } } });
  try {
    return new Session({ seed: 8, start: 'beginning' });
  } finally {
    SIMS.beginning = was;
  }
};

const setup = (dx: number, dy: number, s = new Session({ seed: 8, start: 'beginning' })) => {
  s.paused = false;
  const show = new Show(() => {}, () => {});
  Object.assign(show.camera, { width: 1280, height: 720 });
  show.settle(s);
  show.centre(s);
  const { travel } = s.world.state.battle!;
  if (dx !== 0 || dy !== 0) s.send({ type: 'travel.go', x: travel.x + dx, y: travel.y + dy });
  const { camera } = show;
  /** Where a piece of ground that began at this tile is seen, and the corner of the machine. */
  const seen = () => ({
    ground: [camera.screenX(100 - s.ground.x), camera.screenY(100 - s.ground.y)] as const,
    machine: [camera.screenX(s.board().d.box.x), camera.screenY(s.board().d.box.y)] as const,
  });
  const frame = (real = TICK): void => {
    s.frame(real);
    show.update(s, real);
  };
  const until = (is: () => boolean, each: () => void = () => {}): void => {
    for (let i = 0; i < 9000 && !is(); i++) {
      frame();
      each();
    }
    expect(is()).toBe(true);
  };
  return { s, show, camera, seen, frame, until, travel: () => s.world.state.battle!.travel };
};

describe('the view while the machine drives', () => {
  it('rests on the ground in the light, and the machine rolls across the screen without a jump', () => {
    const { seen, frame, until, travel, camera } = setup(9, 4);
    frame();
    const from = seen();
    let last = from;
    until(() => travel().phase === 'moving');
    until(() => travel().phase === 'anchored', () => {
      const now = seen();
      for (const i of [0, 1] as const) {
        expect(now.ground[i]).toBeCloseTo(from.ground[i], 4);
        expect(Math.abs(now.machine[i] - last.machine[i])).toBeLessThan(0.25 * camera.scale);
      }
      last = now;
    });
    expect(last.machine[0] - from.machine[0]).toBeCloseTo(9 * camera.scale, 0);
    expect(last.machine[1] - from.machine[1]).toBeCloseTo(4 * camera.scale, 0);
  });

  it('goes along once C was pressed on the way, and rests again on the next one', () => {
    const { s, show, seen, frame, until, travel } = setup(9, 4);
    until(() => travel().phase === 'moving' && s.ground.gone > 2);
    show.back(s);
    for (let i = 0; i < 40; i++) frame();
    expect(show.motion.gliding).toBe(false);
    const held = seen().machine;
    until(() => travel().step.done === 0 && travel().phase === 'lowering', () => expect(Math.hypot(seen().machine[0] - held[0], seen().machine[1] - held[1])).toBeLessThan(0.5 * show.camera.scale));
    until(() => travel().phase === 'anchored');
    frame();
    // What the view was behind on the way it makes good at the stop: the machine ends where C puts it.
    const home = seen().machine;
    const at = { ...show.camera };
    show.centre(s);
    expect([at.x, at.y]).toEqual([expect.closeTo(show.camera.x, 1), expect.closeTo(show.camera.y, 1)]);
    expect(show.along).toBe(false);
    s.send({ type: 'travel.go', x: travel().x - 3, y: travel().y });
    until(() => travel().phase === 'moving' && travel().step.done > 0);
    until(() => travel().phase === 'anchored');
    expect(seen().machine[0]).toBeLessThan(home[0] - 2 * show.camera.scale);
  });

  it('C on a machine that stands does not make the next way one to go along with', () => {
    const { s, show } = setup(0, 0);
    s.frame(TICK);
    show.back(s);
    expect(show.along).toBe(false);
  });

  it('stays with the machine in the dark', () => {
    const { s, seen, frame, until, travel } = setup(40, 4);
    until(() => travel().phase === 'moving');
    // The calendar jumps into the dark.
    s.world.state.battle!.startTick += s.sky.toDark;
    frame();
    frame();
    expect([s.world.state.battle!.era.dark, travel().phase]).toEqual([true, 'moving']);
    // It eases in, and then it holds.
    for (let i = 0; i < 40; i++) frame();
    const home = seen().machine;
    for (let i = 0; i < 60; i++) frame();
    for (const i of [0, 1] as const) expect(seen().machine[i]).toBeCloseTo(home[i], 1);
  });

  it('goes back to the machine when the dark begins and it is off the screen, and only then', () => {
    for (const away of [40, 3]) {
      const { s, show, camera, frame, until, travel } = setup(40, 4);
      until(() => travel().phase === 'moving');
      camera.x += away;
      expect(outOfSight(camera, s.board().d)).toBe(away === 40);
      const { x, y, view } = camera;
      s.world.state.battle!.startTick += s.sky.toDark;
      const events = s.frame(TICK);
      expect(events.some((e) => e.type === 'era.dark')).toBe(true);
      show.handle(events, s);
      show.update(s, TICK);
      expect(show.motion.gliding).toBe(away === 40);
      for (let i = 0; i < 40; i++) frame();
      expect(outOfSight(camera, s.board().d)).toBe(false);
      // A view that has the machine in it is the player's own, and stays, but for the little it is behind while it takes up speed.
      if (away === 3) expect([Math.hypot(camera.x - x, camera.y - y) < 0.3, camera.view]).toEqual([true, view]);
    }
  });

  it('stops at the edge of the map; what the view really moved is what a stroke under way is told', () => {
    const { s, show, camera, frame, until, travel } = setup(60, 0);
    const { map } = s.world.state;
    until(() => travel().phase === 'moving');
    camera.x = 0;
    camera.keepOn(map.width, map.height);
    const edge = camera.x;
    for (let i = 0; i < 90; i++) {
      frame();
      expect([camera.x, show.slid.x]).toEqual([edge, 0]);
    }
    expect(outOfSight(camera, s.board().d)).toBe(true);
    show.back(s);
    for (let i = 0; i < 40; i++) frame();
    expect(outOfSight(camera, s.board().d)).toBe(false);
  });

  it('a tool held still over the passing machine draws nothing on the tiles that went by', () => {
    const { s } = setup(0, 0);
    s.frame(TICK);
    const sent: unknown[] = [];
    const send = s.send.bind(s);
    s.send = (c) => (sent.push(c), send(c));
    const c = new Controls(() => {}, () => {});
    c.take({ kind: 'crop', def: 'mushroom' });
    const { deck } = s.world.state.battle!;
    c.startStroke(deck.x + 7.5, deck.y + 6.5);
    c.slide(-5, 0);
    c.paint(s, deck.x + 2.5, deck.y + 6.5);
    expect(sent).toEqual([]);
  });

  it('a sign on the ground rests with it, and does not jump from tile to tile', () => {
    const { s, show, frame, until, travel } = setup(9, 4);
    until(() => travel().phase === 'moving');
    const from = onScreen(show.camera, show.ground)(140, 60);
    until(() => travel().phase === 'anchored', () => {
      const now = onScreen(show.camera, show.ground)(140, 60);
      expect(now.x).toBeCloseTo(from.x, 4);
      expect(now.y).toBeCloseTo(from.y, 4);
    });
    frame();
    expect(s.ground.gone).toBeGreaterThan(9);
  });
});

describe('what the last pictures of a fast game are laid by', () => {
  /** Drives at 12 times the speed, in uneven pictures. `each` is told how far the ground went, and what the blend says. */
  const drive = (setUp: ReturnType<typeof setup>, flow: Flow, pictures: number, each: (went: { x: number; y: number }, rests: { x: number; y: number }) => void, before = () => {}): void => {
    const { s, show, frame } = setUp;
    for (let i = 0; i < pictures; i++) {
      s.speed = 12;
      before();
      const was = show.ground;
      frame([0.033, 0.05, 0.04, 0.067][i % 4]);
      const rests = flow.rests(show);
      each({ x: was.x - show.ground.x, y: was.y - show.ground.y }, rests);
    }
  };
  const begin = () => {
    const it = setup(300, 40);
    it.until(() => it.travel().phase === 'moving');
    const flow = new Flow();
    flow.rests(it.show);
    return { it, flow };
  };

  it('is the ground by day, by all that it went; the player who drags the view changes nothing', () => {
    const { it, flow } = begin();
    let far = 0;
    drive(it, flow, 40, (went, rests) => {
      far += Math.hypot(went.x, went.y);
      expect(rests.x).toBeCloseTo(went.x, 9);
      expect(rests.y).toBeCloseTo(went.y, 9);
    }, () => it.camera.pan(-30, 10));
    expect(far).toBeGreaterThan(20);
  });

  it('is the machine once the view goes along with it, in the dark, and at the edge of the map', () => {
    const still = (_: unknown, rests: { x: number; y: number }): void => expect(rests).toEqual({ x: 0, y: 0 });
    const along = begin();
    along.it.show.back(along.it.s);
    // Once it has come there and taken up the speed.
    drive(along.it, along.flow, 20, () => {});
    drive(along.it, along.flow, 20, still);
    const edge = begin();
    edge.it.camera.x = 0;
    edge.it.camera.keepOn(edge.it.s.world.state.map.width, edge.it.s.world.state.map.height);
    // Only across is the view held there; the little that it still goes down with the ground is not what counts.
    drive(edge.it, edge.flow, 20, still);
    const dark = begin();
    dark.it.s.world.state.battle!.startTick += dark.it.s.sky.toDark;
    dark.it.frame();
    dark.flow.rests(dark.it.show);
    drive(dark.it, dark.flow, 20, () => {});
    expect(dark.it.s.world.state.battle!.era.dark).toBe(true);
    drive(dark.it, dark.flow, 20, still);
  });

  it('is the one that moves less while the view goes over from the ground to the machine, and it changes once', () => {
    const flow = new Flow();
    let x = 0;
    flow.rests({ ground: { x, y: 0, gone: 0 }, passed: { x: 0, y: 0, gone: 0 }, slid: { x: 0, y: 0 } });
    const of = Array.from({ length: 21 }, (_, i) => {
      const went = 0.3 + 0.2 * (i % 3);
      x += went;
      // `share` of the ground's way is still carried on.
      const share = 1 - i / 20;
      const rests = flow.rests({ ground: { x, y: 0, gone: x }, passed: { x: went, y: 0, gone: went }, slid: { x: -went * share, y: 0 } });
      if (rests.x !== 0) expect(rests.x).toBeCloseTo(-went, 9);
      return rests.x !== 0;
    });
    expect(of).toEqual(of.map((_, i) => i < 10));
  });

  it('is nothing that lies before a loaded game', () => {
    const { it, flow } = begin();
    drive(it, flow, 5, () => {});
    flow.forget();
    expect(flow.rests({ ...it.show, ground: { x: 500, y: 500, gone: 900 } })).toEqual({ x: 0, y: 0 });
  });
});

/** Pictures of uneven length, 17 to 67 ms, the same every time. */
const uneven = (i: number): number => [17, 50, 33, 67, 17, 17, 61, 25, 67, 42][i % 10]! / 1000;

describe('the view in a fight on the road', () => {
  /** A raid before a machine that drives far; the lever is up, so nothing else is in the way of the clock. */
  const fight = (speed: number, s?: Session) => {
    const t = setup(80, 30, s);
    t.until(() => t.travel().phase === 'moving' && t.s.ground.gone > 1);
    t.s.send({ type: 'debug.raid', count: 1 });
    t.until(() => t.s.board().b.raid !== null);
    // Only the view is looked at: it knows of a raid what the state says.
    const { raid } = t.s.board().b;
    t.s.speed = speed as typeof t.s.speed;
    t.s.paused = false;
    return { ...t, raid };
  };

  it('goes along, and rests again when the raid is over', () => {
    const { s, show, seen, frame } = fight(1);
    for (let i = 0; i < 40; i++) frame();
    const held = seen().machine;
    for (let i = 0; i < 60; i++) frame();
    for (const i of [0, 1] as const) expect(seen().machine[i]).toBeCloseTo(held[i], 1);
    s.world.state.battle!.raid = null;
    for (let i = 0; i < 40; i++) frame();
    const ground = seen().ground;
    for (let i = 0; i < 30; i++) frame();
    for (const i of [0, 1] as const) expect(seen().ground[i]).toBeCloseTo(ground[i], 1);
    expect(show.along).toBe(false);
  });

  it('keeps what the player drags it aside by, and lets go of a machine that is dragged out of the picture until it is back in it', () => {
    const { s, show, camera, seen, frame } = fight(1);
    for (let i = 0; i < 40; i++) frame();
    show.pan(150, 40);
    const aside = seen().machine;
    for (let i = 0; i < 60; i++) frame();
    for (const i of [0, 1] as const) expect(seen().machine[i]).toBeCloseTo(aside[i], 1);
    show.pan(-3000, 0);
    for (let i = 0; i < 40; i++) frame();
    const { ground } = seen();
    for (let i = 0; i < 30; i++) frame();
    expect(seen().ground[0]).toBeCloseTo(ground[0], 1);
    // Back in the picture.
    const back = camera.screenX(s.board().d.box.x) - 600;
    show.pan(-back, 0);
    for (let i = 0; i < 40; i++) frame();
    const held = seen().machine;
    for (let i = 0; i < 60; i++) frame();
    expect(seen().machine[0]).toBeCloseTo(held[0], 1);
  });

  it('tells the blend of the picture all that carries the view: the way with the machine, the ground and the glide', () => {
    const { s, show, camera, frame } = fight(12);
    show.pan(-300, 60);
    for (let i = 0; i < 40; i++) {
      if (i === 10) show.back(s);
      const { x, y } = camera;
      s.speed = 12;
      frame(uneven(i));
      expect(show.slid).toEqual({ x: camera.x - x, y: camera.y - y });
      if (i === 12) expect([show.motion.gliding, show.slid.x !== 0]).toEqual([true, true]);
    }
  });

  /** The machine stays where it is in the picture, once the view has taken up its speed. */
  const holds = ({ seen, frame }: Pick<ReturnType<typeof setup>, 'seen' | 'frame'>): boolean => {
    for (let i = 0; i < 40; i++) frame();
    const [x, y] = seen().machine;
    for (let i = 0; i < 90; i++) frame();
    const now = seen().machine;
    return Math.hypot(now[0] - x, now[1] - y) < 1;
  };

  for (const modules of [1, 9])
    for (const zoom of [11, 12, 20, 46])
      it(`goes along after a click on the alarm that brings a lost one back: ${modules} module(s), zoom ${zoom}`, () => {
        const t = fight(1, modules === 1 ? undefined : withModules(modules));
        const { s, show, camera, frame } = t;
        const { box } = s.board().d;
        expect(s.board().b.joined.length).toBeGreaterThanOrEqual(modules - 1);
        camera.view = zoom;
        camera.x = box.x + box.w + camera.width / camera.scale / 2 + 3;
        camera.y = box.y + box.h / 2;
        for (let i = 0; i < 3; i++) frame();
        expect(outOfSight(camera, s.board().d)).toBe(true);
        const { deck } = s.board().b;
        show.goTo(deck.x + deck.size / 2, deck.y + deck.size / 2, s);
        expect(show.motion.gliding).toBe(true);
        expect(holds(t)).toBe(true);
        expect(outOfSight(camera, s.board().d)).toBe(false);
        // Until the player looks elsewhere.
        show.goTo(box.x + box.w + camera.width / camera.scale, camera.y, s);
        expect(holds(t)).toBe(false);
      });

  it('goes along with one too large for the window that rolls into the picture by itself, once its middle is there', () => {
    const t = fight(1, withModules(9));
    const { s, camera, frame } = t;
    const { box } = s.board().d;
    camera.view = 11;
    expect(camera.fits(box)).toBe(false);
    camera.x = box.x + box.w + camera.width / camera.scale / 2 + 1;
    camera.y = box.y + box.h / 2;
    const middle = (): boolean => camera.sees({ x: box.x + box.w / 2, y: box.y + box.h / 2, w: 0, h: 0 }, true);
    let into = 0;
    for (let i = 0; i < 30 * 40 && !middle(); i++) {
      frame();
      if (!outOfSight(camera, s.board().d)) into++;
    }
    expect([middle(), into > 30]).toEqual([true, true]);
    expect(holds(t)).toBe(true);
  });

  it('C brings a lost one back, and the view goes along again', () => {
    const { s, show, camera, seen, frame } = fight(1);
    show.pan(-1500, 0);
    for (let i = 0; i < 40; i++) frame();
    expect(outOfSight(camera, s.board().d)).toBe(true);
    show.back(s);
    for (let i = 0; i < 40; i++) frame();
    expect(outOfSight(camera, s.board().d)).toBe(false);
    const held = seen().machine;
    for (let i = 0; i < 60; i++) frame();
    expect(seen().machine[0]).toBeCloseTo(held[0], 1);
  });

  // The speed of the ground over the screen, in tiles a second, from picture to picture.
  for (const speed of [1, 12] as const)
    it(`has no steps in its speed at ${speed}x with uneven pictures, into the raid, out of it and at the edge of the map`, () => {
      const { s, camera, raid, frame } = fight(speed);
      const { battle: b } = s.world.state;
      b!.raid = null;
      let was = { ...camera, g: s.ground };
      let v: { x: number; y: number } | null = null;
      let most = 0;
      let fastest = 0;
      let swing = 0;
      let top = 0;
      let least = Infinity;
      for (let i = 0; i < 160 && b!.travel.phase === 'moving'; i++) {
        // Into the raid after a second and a half, and out of it as long after.
        if (i === 40) b!.raid = raid;
        if (i === 80) b!.raid = null;
        const real = uneven(i);
        s.speed = speed as typeof s.speed;
        frame(real);
        const now = { ...camera, g: s.ground };
        const u = { x: (now.x + now.g.x - was.x - was.g.x) / real, y: (now.y + now.g.y - was.y - was.g.y) / real };
        const drives = Math.hypot(now.g.x - was.g.x, now.g.y - was.g.y) / real;
        top = Math.max(top, drives);
        // Unless the game slows down in this picture, or the machine arrives: then the view makes good what the machine does at once.
        if (s.speed === speed && b!.travel.phase === 'moving') least = Math.min(least, drives);
        // A picture of this length may change the speed by so much at most: the steepest part of the easing.
        if (v) most = Math.max(most, Math.hypot(u.x - v.x, u.y - v.y) / (uneven(i - 1) + real) / 0.5);
        fastest = Math.max(fastest, Math.hypot(u.x, u.y));
        swing = Math.min(swing, u.x);
        v = u;
        was = now;
      }
      // A slanting way counts a little longer than it is, so the machine's own speed is measured. It is the same in every picture.
      expect(least).toBeGreaterThan(0.99 * top);
      expect(fastest).toBeGreaterThan(0.98 * top);
      expect(fastest).toBeLessThan(1.001 * top);
      expect(swing).toBeGreaterThan(-0.01 * top);
      // The easing changes the speed by 12 / e of it a second at its steepest.
      expect(most).toBeLessThan((12 / Math.E) * 1.05 * top);
    });
});

describe('how the view moves', () => {
  const map = { width: 200, height: 200 };
  const camera = (): Camera => Object.assign(new Camera(), { width: 1280, height: 720, x: 100, y: 100 });

  it('comes to the same place however long the pictures are', () => {
    const ends = [[0.6], Array<number>(36).fill(1 / 60), [0.017, 0.067, 0.05, 0.033, 0.067, 0.066, 0.017, 0.083, 0.1, 0.1]].map((pictures) => {
      const c = camera();
      const m = new ViewMotion();
      m.send(c, { x: 108, y: 97, view: 25 });
      for (const real of pictures) m.move(c, map, { x: 1.5 * real, y: 0 }, true, real, false);
      return [c.x, c.y, c.view];
    });
    for (const end of ends.slice(1)) for (const i of [0, 1, 2]) expect(end[i]).toBeCloseTo(ends[0]![i]!, 6);
  });

  it('glides over a short way without swinging past, and cuts a long one', () => {
    const c = camera();
    const m = new ViewMotion();
    m.send(c, { x: 110, y: 100, view: 20 });
    expect(c.x).toBe(100);
    let last = 100;
    for (let i = 0; i < 40; i++) {
      m.move(c, map, { x: 0, y: 0 }, false, 1 / 60, i % 2 === 0);
      expect(c.x).toBeGreaterThanOrEqual(last);
      last = c.x;
    }
    expect(c.x).toBeCloseTo(110, 9);
    m.send(c, { x: 30, y: 100, view: 20 });
    expect([c.x, m.gliding]).toEqual([30, false]);
  });

  it('stands still while the game is paused, and goes on at the same speed', () => {
    const c = camera();
    const m = new ViewMotion();
    const step = (x: number, paused: boolean): number => {
      const was = c.x;
      m.move(c, map, { x, y: 0 }, true, 0.02, paused);
      return c.x - was + x;
    };
    for (let i = 0; i < 60; i++) step(0.03, false);
    expect(step(0.03, false)).toBeCloseTo(0.03, 5);
    for (let i = 0; i < 20; i++) expect(step(0, true)).toBe(0);
    expect(step(0.03, false)).toBeCloseTo(0.03, 5);
  });

  it('brakes before the edge of the map, and stays there', () => {
    for (const v of [1.5, 18]) {
      const c = camera();
      c.x = 45;
      const m = new ViewMotion();
      const { before } = c.room(map.width, map.height).x;
      let went = -v;
      for (let i = 0; i < 1200; i++) {
        const real = uneven(i);
        const was = c.x;
        m.move(c, map, { x: v * real, y: 0 }, false, real, false);
        const now = (c.x - was) / real;
        expect(Math.abs(now - went)).toBeLessThan(0.3 * v);
        went = now;
      }
      expect(went).toBeCloseTo(0, 6);
      expect(45 - c.x).toBeGreaterThan(before - 0.35 * v);
    }
  });
});
