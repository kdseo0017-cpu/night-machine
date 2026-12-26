import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { Session } from '../session';
import type { Raised } from '../show';
import { SETS } from '../show';
import { body, concrete, ladder, stepDoors, wall, type Shape } from './models';
import { BIND, POUR, POURS } from './pour';
import { Walls } from './walls';

type Is = 'wall' | 'wreck' | 'door' | null;
/** A wall that runs along x at y = 5, tiles 4 to 11, of concrete where `strong` says so. */
const look = ({ hurt = 0, strong = () => true, at = () => 'wall' }: { hurt?: number; strong?: (x: number) => boolean; at?: (x: number) => Is } = {}) => ({
  at: (x: number, y: number): Is => (y === 5 && x >= 4 && x <= 11 ? at(x) : null),
  hurt: (x: number) => (x === 7 ? hurt : 0),
  seat: (x: number) => x === 9,
  strong,
});
const sound = (s: Shape): void => {
  expect(s.idx.length).toBeGreaterThan(20);
  expect([...s.p, ...s.n, ...s.c].every(Number.isFinite)).toBe(true);
  expect(Math.max(...s.idx)).toBeLessThan(s.p.length / 3);
};

describe('reinforced concrete', () => {
  it('finds out only once for each of its places how much is broken away there', () => {
    const [corners, asked] = [new Set<string>(), { times: 0 }];
    const grey = { c: [1, 1, 1] };
    const to = { v: (x: number, _y: number, z: number) => corners.add(`${x},${z}`).size, t: () => undefined };
    const lost = (): number => (asked.times++, 0);
    body.lay(to, body.around(7, 5, look(), () => true), { out: [[0, 0.9, grey], [0.5, 0.9, null]] }, { lost, fine: 10, sides: false });
    expect(corners.size).toBeGreaterThan(100);
    // There and on its four sides for the slope, and at a few places under the front that are not laid. Asked for each triangle it is 30 times.
    expect(asked.times).toBeLessThan(7 * corners.size);
  });

  it('can be laid in every state', () => {
    for (const x of [4, 7, 9]) sound(concrete.layTile(x, 5, look()));
    sound(concrete.layTile(7, 5, look({ strong: (x) => x === 7 })));
    for (const hurt of [1, 2, 3]) for (const x of [6, 7, 8]) sound(concrete.layTile(x, 5, look({ hurt })));
    sound(concrete.layTile(7, 5, look({ at: (x) => (x === 7 ? 'wreck' : 'wall') })));
    const { bars, wet, late, from } = concrete.pour(7, 5, look());
    for (const s of [bars, wet]) sound(s);
    expect(from.length).toBe(late.length);
    expect(late.length * 3).toBe(wet.p.length);
    expect(late.every((t) => t >= 0 && t <= 1)).toBe(true);
  });

  it('draws no more than granite; battered, with its bars bare, not much more', () => {
    const size = (s: Shape): number => s.idx.length / 3;
    for (const x of [4, 6, 9]) expect(size(concrete.layTile(x, 5, look()))).toBeLessThanOrEqual(size(wall.layTile(x, 5, look())));
    expect(size(concrete.layTile(7, 5, look({ hurt: 3 })))).toBeLessThanOrEqual(size(wall.layTile(7, 5, look({ hurt: 3 }))) * 1.7);
  });

  it('ends dead straight at its own border, whatever follows', () => {
    for (const strong of [() => true, (x: number) => x === 7]) for (const [axis, from, to] of [[0, 7, 8], [2, 5, 6]] as const) {
      const at = concrete.layTile(7, 5, look({ strong })).p.filter((_, i) => i % 3 === axis);
      // The form lines of its front stand out by less than half a hundredth.
      expect(Math.min(...at)).toBeCloseTo(from, 6);
      expect(Math.max(...at)).toBeCloseTo(to, 2);
    }
  });

  it('has a door with the same states', () => {
    expect(stepDoors).toHaveLength(battleConfig.battle.walls.steps.length);
    for (const door of stepDoors) expect(Object.keys((door.build() as unknown as { rigs: object }).rigs)).toEqual(['whole', 'wreck']);
  });
});

describe('squared stone', () => {
  it('can be laid in every state, beside every other step', () => {
    for (const step of [() => 1, (x: number) => x % 3]) for (const hurt of [0, 1, 2, 3]) for (const at of [() => 'wall' as const, (x: number): Is => (x === 7 ? 'wreck' : 'wall')]) {
      for (const x of [4, 6, 7, 8, 11]) sound(ladder.layStep(x, 5, { ...look({ hurt, at }), step, out: () => true }));
    }
  });
});

describe('the moment in which a wall becomes a better one', () => {
  const { steps } = battleConfig.battle.walls;
  const start = () => {
    const board = new Session({ seed: 8, start: 'beginning' }).board();
    const walls = new Walls(new THREE.Scene());
    const raised = new Map<number, Raised>();
    /** How often something came down with dust, and the blows that were felt. */
    const tick = (seconds: number): number => {
      let dust = 0;
      for (let t = 0; t < seconds; t += 0.05) {
        walls.update(board, new Map(), 0.05, raised);
        for (const r of raised.values()) r.age += 0.05;
        dust += walls.settled.length;
      }
      return dust;
    };
    const tiles = Object.keys(board.map.base).filter((k) => !board.map.base[k]!.wrecked && board.config.buildings[board.map.base[k]!.def]?.door !== true).map(Number);
    const raise = (n: number, step: number, told = true): void => {
      for (const tile of tiles.slice(0, n)) {
        board.map.base[String(tile)]!.def = steps[step]!.wall;
        if (told) raised.set(tile, { age: 0, blow: 0 });
      }
    };
    return { tick, raise };
  };

  it('is over for the ear when it is over for the eye', () => {
    expect([SETS.length, SETS[1], SETS[2]]).toEqual([steps.length, BIND.blow, POUR.blow]);
  });

  it('concrete comes down once, at its blow; iron closes without dust', () => {
    const { tick, raise } = start();
    tick(1);
    raise(1, 2);
    expect(tick(POUR.blow - 0.1)).toBe(0);
    expect(tick(1)).toBe(1);
    expect(tick(3)).toBe(0);
    const other = start();
    other.tick(1);
    other.raise(1, 1);
    expect(other.tick(3)).toBe(0);
  });

  it('is not shown for more than a few at once, nor when a game with such walls is loaded', () => {
    const { tick, raise } = start();
    tick(1);
    raise(POURS + 3, 2);
    expect(tick(3)).toBe(POURS);
    const loaded = start();
    loaded.raise(3, 2, false);
    expect(loaded.tick(3)).toBe(0);
  });
});
