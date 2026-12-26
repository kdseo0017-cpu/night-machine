import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../../config';
import type { Board } from '../../../sim/battle/battle';
import type { Show } from '../../show';
import { kitOf } from '../kit';
import { Streams } from './stream';

const DEF = 'autocannon';
type Fired = Parameters<Streams['fired']>[0];
interface Seen { x1: number; y1: number; target: number; hit: boolean; part: number; there: boolean; outside: boolean }

/** A gun in the middle of a base of 4 x 4 tiles that fires toward +x, and those who stand there. */
const field = (at: readonly { id: number; x: number; y: number }[]) => {
  const monsters = new Map(at.map((m) => [m.id, { ...m, def: 'shard', kx: 0, ky: 0 }]));
  const show = { monsters, mounts: new Map() } as unknown as Show;
  const board = { map: { mount: {} } } as unknown as Board;
  const streams = new Streams(kitOf, (x, y) => Math.abs(x) < 2 && Math.abs(y) < 2);
  const step = (dt: number, rush = 1): void => streams.update(board, show, dt, rush, []);
  step(0);
  const fire = (id: number, hit = true, rush = 1, near = 0): void => {
    const m = monsters.get(id)!;
    streams.fired({ gun: 5, weapon: DEF, from: { x: 0, y: 0 }, to: { x: m.x, y: m.y }, angle: Math.atan2(m.y, m.x), target: hit ? id : -1, hit, glances: 0, flight: 0.2, near } satisfies Fired, rush);
  };
  return { monsters, step, fire, seen: () => (streams as unknown as { rounds: Seen[] }).rounds };
};

describe('a stream of rounds', () => {
  it('the shot that counts ends on the near side of whom the simulation says, the others in a body or in the ground', () => {
    const { monsters, fire, seen } = field([{ id: 1, x: 8, y: 0 }, { id: 2, x: 9.5, y: 0.4 }, { id: 3, x: 7.4, y: 1 }]);
    for (let i = 0; i < 40; i++) fire(1);
    expect(seen().length).toBeGreaterThan(100);
    for (const r of seen()) {
      if (r.part === 0) expect(r).toMatchObject({ target: 1, hit: true });
      if (!r.hit) continue;
      const m = monsters.get(r.target)!;
      expect(Math.hypot(r.x1 - m.x, r.y1 - m.y)).toBeLessThan(0.4);
      expect(r.x1).toBeLessThan(m.x);
    }
    // Whoever stands behind the first one is not struck through it.
    for (const r of seen()) if (r.target === 2) expect(Math.abs(r.y1)).toBeGreaterThan(0.05);
  });

  it('a miss goes into the ground close to its target and strikes nobody', () => {
    const { fire, seen } = field([{ id: 1, x: 8, y: 0 }]);
    for (let i = 0; i < 40; i++) fire(1, false);
    const main = seen().filter((r) => r.part === 0);
    expect(main).toHaveLength(40);
    for (const r of main) {
      expect(r.hit).toBe(false);
      expect(Math.hypot(r.x1 - 8, r.y1)).toBeGreaterThan(0.4);
      expect(Math.hypot(r.x1 - 8, r.y1)).toBeLessThan(1.6);
    }
  });

  it('with the crowd at the wall nothing flies past it: every round ends in a body or beside it, and none in the base', () => {
    for (const x of [2.4, 3, 4]) {
      const { fire, seen } = field([{ id: 1, x, y: 0 }]);
      for (let i = 0; i < 40; i++) fire(1, true, 1, 1);
      for (const r of seen()) {
        expect(r.outside).toBe(true);
        expect(Math.hypot(r.x1 - x, r.y1)).toBeLessThan(1);
      }
    }
  });

  it('follows whom it is meant for, and takes the ground when that one is gone', () => {
    const { monsters, step, fire, seen } = field([{ id: 1, x: 8, y: 0 }]);
    fire(1);
    monsters.get(1)!.y = 0.5;
    step(0.1);
    expect(seen()[0]!.y1).toBeGreaterThan(0.2);
    monsters.delete(1);
    step(0.2);
    expect(seen()[0]).toMatchObject({ there: true, hit: false });
  });

  it('draws less in a fast game', () => {
    const count = (rush: number): number => {
      const { fire, seen } = field([{ id: 1, x: 8, y: 0 }]);
      fire(1, true, rush);
      return seen().length;
    };
    expect(count(1)).toBeGreaterThan(count(3));
    expect(count(3)).toBeGreaterThan(count(12));
    expect(count(12)).toBe(1);
  });

  it('its body stands as long as the gun fires and does not blink with the rounds', () => {
    // More than three large flashes a second are not allowed, and it fires twelve rounds in one.
    const mount = { at: { x: 1, y: 1 }, angle: 0, fired: 0, rise: 0, heat: 0 };
    const show = { monsters: new Map([[1, { id: 1, x: 8, y: 1, def: 'shard', kx: 0, ky: 0 }]]), mounts: new Map([[0, mount]]) } as unknown as Show;
    const board = { map: { mount: { 0: { def: DEF, wrecked: false } }, base: { 0: { wrecked: false } }, width: 9 }, d: { width: 9 }, config: battleConfig } as unknown as Board;
    const streams = new Streams(kitOf, () => false);
    const jets: number[] = [];
    for (let i = 0; i < 240; i++) {
      if (i % 5 === 0) {
        mount.fired = 0;
        streams.fired({ gun: 0, weapon: DEF, from: { x: 1, y: 1 }, to: { x: 8, y: 1 }, angle: 0, target: 1, hit: true, glances: 0, flight: 0.2, near: 0 }, 1);
      }
      streams.update(board, show, 1 / 60, 1, []);
      mount.fired += 1 / 60;
      const [g] = (streams as unknown as { guns: Map<number, { jet: number; holds: number }> }).guns.values();
      jets.push(g!.jet * g!.holds);
    }
    for (let i = 1; i < jets.length; i++) expect(jets[i]!).toBeGreaterThanOrEqual(jets[i - 1]!);
    expect(jets.at(-1)!).toBeGreaterThan(0.95);
  });
});
