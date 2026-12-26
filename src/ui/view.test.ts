/** Where the view stays while the machine drives. */
import { describe, expect, it } from 'vitest';
import { outOfSight } from './camera';
import { Controls } from './controls';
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
});
