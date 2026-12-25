import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { Session } from '../session';
import { setConcrete } from './concrete';
import { concrete, strongDoor, wall, type Shape } from './models';
import { POUR, POURS } from './pour';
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

afterEach(() => setConcrete([]));

describe('reinforced concrete', () => {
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
    const rigs = Object.keys((strongDoor.build() as unknown as { rigs: object }).rigs);
    expect(rigs).toEqual(['whole', 'wreck']);
  });
});

describe('the moment in which granite becomes concrete', () => {
  const start = (): { walls: Walls; tick: (seconds: number) => number; tiles: [number, number][] } => {
    const board = new Session({ seed: 8, start: 'beginning' }).board();
    const walls = new Walls(new THREE.Scene());
    let dust = 0;
    const tick = (seconds: number): number => {
      dust = 0;
      for (let t = 0; t < seconds; t += 0.05) {
        walls.update(board, new Map(), 0.05);
        dust += walls.settled.length;
      }
      return dust;
    };
    tick(1);
    const { width } = board.d;
    const tiles = Object.keys(board.map.base).filter((k) => !board.map.base[k]?.wrecked && board.config.buildings[board.map.base[k]?.def ?? '']?.door !== true).map((k): [number, number] => [Number(k) % width, Math.floor(Number(k) / width)]);
    return { walls, tick, tiles };
  };

  it('comes down once, at its blow', () => {
    const { tick, tiles } = start();
    setConcrete(tiles.slice(0, 1));
    expect(tick(POUR.blow - 0.1)).toBe(0);
    expect(tick(1)).toBe(1);
    expect(tick(3)).toBe(0);
  });

  it('is not shown for more than a few at once, nor when the game is loaded', () => {
    const { tick, tiles } = start();
    setConcrete(tiles.slice(0, POURS + 3));
    expect(tick(3)).toBe(POURS);
    expect(start().tick(3)).toBe(0);
  });
});
