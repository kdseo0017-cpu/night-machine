import { describe, expect, it } from 'vitest';
import { makeMonster } from '../../sim/battle/monsters';
import type { Cues } from '../painter';
import { Session } from '../session';
import type { GameEvent } from '../../sim/types';
import { FLAME, Show } from '../show';
import type { SoundName } from '../sound';
import { looped } from './gl/fire';

describe('the fire of a projector', () => {
  const open = (): { session: Session; show: Show; heard: SoundName[]; angles: number[]; event: Extract<GameEvent, { type: 'flame' }> } => {
    const session = new Session({ seed: 8, start: 'lastDay' });
    const heard: SoundName[] = [];
    const angles: number[] = [];
    const show = new Show((name) => heard.push(name), () => {});
    show.cues = { clear: () => {}, flamed: (_tile: number, _from: unknown, angle: number) => angles.push(angle) } as unknown as Cues;
    const { map, d } = session.board();
    const tile = Number(Object.keys(map.mount)[0]);
    const [x, y] = [tile % d.width, Math.floor(tile / d.width)];
    show.settle(session);
    return { session, show, heard, angles, event: { tick: 0, type: 'flame', weapon: 'flame', shooter: tile, fromX: x, fromY: y, x: x + 3, y, last: false } };
  };

  it('burns for as long as it is told of, and a little longer', () => {
    const { session, show, heard, event } = open();
    for (let i = 0; i < 6; i++) {
      show.handle([event], session);
      for (let k = 0; k < 15; k++) {
        show.update(session, 1 / 60);
        expect(show.jets.length).toBe(1);
      }
    }
    expect(heard.filter((n) => n === 'ignite').length).toBe(1);
    expect(heard).not.toContain('dies');
    for (let k = 0; k < FLAME.holds * 60; k++) show.update(session, 1 / 60);
    expect(show.jets.length).toBe(0);
    expect(heard.filter((n) => n === 'dies').length).toBe(1);
  });

  it('goes out with its last burst when it rests, and lights anew after that', () => {
    const { session, show, heard, event } = open();
    const { shotSeconds } = session.sim.config.battle.weapons.flame!;
    show.handle([event], session);
    show.handle([{ ...event, last: true }], session);
    for (let k = 0; k <= Math.ceil(shotSeconds * 60); k++) show.update(session, 1 / 60);
    expect(show.jets).toEqual([]);
    expect(heard).toEqual(['ignite', 'dies']);
    show.handle([event], session);
    expect(show.jets.length).toBe(1);
    expect(heard).toEqual(['ignite', 'dies', 'ignite']);
  });

  it('follows whom it is meant for without a jump', () => {
    const { session, show, event } = open();
    show.handle([event], session);
    let last = show.mountView(event.shooter).angle;
    expect(last).toBeCloseTo(0);
    show.handle([{ ...event, x: event.fromX, y: event.fromY + 3 }], session);
    let most = 0;
    for (let k = 0; k < 100 && last < 1.4; k++) {
      if (k % 15 === 0) show.handle([{ ...event, x: event.fromX, y: event.fromY + 3 }], session);
      show.update(session, 1 / 60);
      const { angle } = show.mountView(event.shooter);
      most = Math.max(most, Math.abs(angle - last));
      last = angle;
    }
    expect(last).toBeGreaterThanOrEqual(1.4);
    expect(most).toBeLessThanOrEqual(FLAME.turns / 60 + 1e-9);
  });

  it('a monster without a heat is cold, and one that has it warms up in the picture', () => {
    const { session, show } = open();
    const { b, cfg } = session.board();
    const m = makeMonster(session.sim.config, 999_999, cfg.raids.monster, b.deck.x - 3, b.deck.y);
    b.monsters.push(m);
    session.frame(0.05);
    show.update(session, 1 / 60);
    expect(show.monsters.get(m.id)?.heat).toBe(0);
    Object.assign(m, { heat: 600 });
    for (let k = 0; k < 90; k++) show.update(session, 1 / 60);
    expect(show.monsters.get(m.id)?.heat).toBeCloseTo(0.6, 2);
  });

  it('a loop of moments goes round without leaving it', () => {
    const loop = [10, 14] as const;
    for (const at of [0, 0.5, 3.25, 3.9, 4, 41.5]) {
      const [a, b, k] = looped(loop, at);
      expect([a, b].every((i) => i >= loop[0] && i < loop[1])).toBe(true);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThan(1);
    }
    expect(looped(loop, 3.5)).toEqual([13, 10, 0.5]);
  });
});
