/** Where the view stays while the machine drives. */
import { describe, expect, it } from 'vitest';
import { outOfSight } from './camera';
import { Controls } from './controls';
import { onScreen } from './fieldSign';
import { Flow } from './look/flow';
import { Session } from './session';
import { Show } from './show';

const TICK = 1.0001 / 30;

const setup = (dx: number, dy: number) => {
  const s = new Session({ seed: 8, start: 'beginning' });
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
    const home = seen().machine;
    until(() => travel().phase === 'anchored', () => expect(seen().machine).toEqual(home));
    frame();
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
    const home = seen().machine;
    for (let i = 0; i < 60; i++) frame();
    expect(seen().machine).toEqual(home);
  });

  it('goes back to the machine when the dark begins and it is off the screen, and only then', () => {
    for (const away of [40, 3]) {
      const { s, show, camera, until, travel } = setup(40, 4);
      until(() => travel().phase === 'moving');
      camera.x += away;
      expect(outOfSight(camera, s.board().d)).toBe(away === 40);
      const { x, y, view } = camera;
      s.world.state.battle!.startTick += s.sky.toDark;
      const events = s.frame(TICK);
      expect(events.some((e) => e.type === 'era.dark')).toBe(true);
      show.handle(events, s);
      show.update(s, TICK);
      expect(outOfSight(camera, s.board().d)).toBe(false);
      // A view that has the machine in it is the player's own, and stays.
      if (away === 3) expect([camera.x, camera.y, camera.view]).toEqual([x, y, view]);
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
