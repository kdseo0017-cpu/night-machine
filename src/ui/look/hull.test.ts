import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Deck } from './deck';
import { bare, leaves, makeHull, rectsOf, SIDES, type Part } from './hull';
import { MAX_HULL, shared } from './gl/lit';
import { LightMaps, rooms, type LightPlan } from './lightmap';
import { Pods } from './pods';

const part = (x: number, y: number, closed = true): Part => ({ x, y, closed });
const one = makeHull(9, [part(10, 20)]);
const row = makeHull(9, [part(10, 20), part(19, 20, false)]);
const step = makeHull(9, [part(10, 20), part(19, 24, false)]);

describe('the shape of the deck', () => {
  it('knows its tiles and which of them were closed', () => {
    expect(row.box).toEqual({ x: 10, y: 20, w: 18, h: 9 });
    expect(step.box).toEqual({ x: 10, y: 20, w: 18, h: 13 });
    expect([row.has(18, 20), row.has(19, 28), row.has(28, 20), step.has(19, 20)]).toEqual([true, true, false, false]);
    expect([row.inside(18, 20), row.inside(19, 20)]).toEqual([true, false]);
  });

  it('finds where a side lies open', () => {
    const [front, back] = SIDES;
    expect(bare(one, one.parts[0]!, front)).toEqual([{ from: 0, to: 9 }]);
    expect(bare(row, row.parts[0]!, front)).toEqual([]);
    expect(bare(step, step.parts[0]!, front)).toEqual([{ from: 0, to: 4 }]);
    expect(bare(step, step.parts[1]!, back)).toEqual([{ from: 5, to: 9 }]);
  });

  it('is covered by few rectangles that leave no gap at a joint', () => {
    expect(rectsOf(one, 4)).toEqual([{ x: 10, y: 20, w: 9, h: 9 }]);
    // Two in a row are one.
    expect(rectsOf(row, 4)).toEqual([{ x: 10, y: 20, w: 18, h: 9 }]);
    const parts = rectsOf(step, 4);
    expect(parts).toHaveLength(3);
    const covers = (x: number, y: number): boolean => parts.some((r) => x > r.x && y > r.y && x < r.x + r.w && y < r.y + r.h);
    for (let y = 18; y < 36; y += 0.25) for (let x = 8; x < 30; x += 0.25) if (x % 1 !== 0 && y % 1 !== 0) expect(covers(x, y), `${x}, ${y}`).toBe(step.has(Math.floor(x), Math.floor(y)));
    expect(covers(19, 26)).toBe(true);
  });

  it('is covered whole by four rectangles wherever four parts lie, joined flush or shifted', () => {
    const near = [-8, -4, -1, 0, 1, 5, 8];
    let bases = 0;
    const grow = (parts: Part[]): void => {
      if (parts.length === 4) {
        const some = rectsOf(makeHull(9, parts), 4);
        expect(some.length).toBeLessThanOrEqual(4);
        if (!parts.every((p) => some.some((r) => r.x <= p.x && r.y <= p.y && r.x + r.w >= p.x + 9 && r.y + r.h >= p.y + 9))) throw new Error(`a part is missing: ${JSON.stringify(parts)}`);
        bases++;
        return;
      }
      const last = parts[parts.length - 1] as Part;
      for (const from of new Set([parts[0] as Part, last])) for (const o of near) {
        for (const [x, y] of [[from.x + 9, from.y + o], [from.x - 9, from.y + o], [from.x + o, from.y + 9], [from.x + o, from.y - 9]] as const) {
          if (!parts.some((p) => Math.abs(p.x - x) < 9 && Math.abs(p.y - y) < 9)) grow([...parts, part(x, y)]);
        }
      }
    };
    grow([part(40, 40)]);
    expect(bases).toBeGreaterThan(5000);
  });

  it('is known whole however large a base is, and a row that lies flush is one rectangle', () => {
    expect(rectsOf(makeHull(9, [part(10, 20), part(19, 20), part(28, 20), part(37, 20)]), MAX_HULL)).toEqual([{ x: 10, y: 20, w: 36, h: 9 }]);
    // The long base of claude/great-base, and as many modules as there is room for, each out of line with the last.
    const long = [[0, 0], [-9, 0], [9, -1], [0, -9], [9, -10], [18, -8], [18, 1], [27, -4], [36, -1]].map(([x, y]) => part(40 + (x as number), 40 + (y as number)));
    const stairs = Array.from({ length: MAX_HULL }, (_, i) => part(9 * i, 5 * i));
    for (const parts of [long, stairs]) {
      const some = rectsOf(makeHull(9, parts), MAX_HULL);
      expect(some.length).toBeLessThanOrEqual(MAX_HULL);
      for (const p of parts) expect(some.some((r) => r.x <= p.x && r.y <= p.y && r.x + r.w >= p.x + 9 && r.y + r.h >= p.y + 9)).toBe(true);
    }
  });

  it('is left at its edge, or where the parts that count end', () => {
    const all = (): boolean => true;
    expect(leaves(row, all, 12.5, 24.5, 1, 0)).toBeCloseTo(15.5);
    expect(leaves(row, (p) => p.closed, 12.5, 24.5, 1, 0)).toBeCloseTo(6.5);
    expect(leaves(step, all, 12.5, 21.5, 1, 0)).toBeCloseTo(6.5);
    expect(leaves(one, all, 5, 5, 1, 0)).toBe(0);
  });

  it('stands on four pods for each part, and on none under the next one', () => {
    const pods = new Pods(new THREE.Scene());
    pods.layout(one);
    expect(pods.pods).toHaveLength(4);
    pods.layout(row);
    expect(pods.pods).toHaveLength(8);
    // At the joint two pods stand end to end and leave each other room.
    const inner = pods.pods.filter((p) => p.side > 0).sort((p, q) => p.x - q.x);
    for (let i = 1; i < inner.length; i++) expect(inner[i]!.x - inner[i - 1]!.x).toBeGreaterThan(3.4);
    pods.layout(makeHull(9, [part(10, 20), part(10, 29)]));
    expect(pods.pods).toHaveLength(4);
    pods.dispose();
  });
});

describe('what counts as a room', () => {
  const at = (hull: typeof one, wall: (x: number, y: number) => boolean): ((x: number, y: number) => number) => {
    const grid = { width: 50, height: 50, blocks: new Uint8Array(2500) };
    for (let y = 0; y < 50; y++) for (let x = 0; x < 50; x++) if (hull.has(x, y) && wall(x, y)) grid.blocks[y * 50 + x] = 1;
    const share = rooms({ hull, grid, structure: (x, y) => (hull.has(x, y) && wall(x, y) ? 'stands' : null) });
    return (x, y) => share[(y - hull.box.y) * hull.box.w + x - hull.box.x]!;
  };
  const ring = (x: number, y: number): boolean => x >= 10 && x <= 18 && (x === 10 || x === 18 || y === 20 || y === 28);

  it('is a whole one inside a ring of walls, with its walls', () => {
    const share = at(one, ring);
    for (let y = 20; y < 29; y++) for (let x = 10; x < 19; x++) expect(share(x, y)).toBe(1);
  });

  it('is none on a bare deck beside it', () => {
    const share = at(row, ring);
    for (let y = 20; y < 29; y++) for (let x = 19; x < 28; x++) expect(share(x, y)).toBe(0);
    expect(share(14, 24)).toBe(1);
  });

  it('fades toward a side that was torn off', () => {
    const share = at(row, (x, y) => ring(x, y) && !(x === 18 && y > 20 && y < 28));
    expect(share(12, 24)).toBeGreaterThan(0.95);
    expect(share(17, 24)).toBeGreaterThan(share(18, 24));
    expect(share(18, 24)).toBeLessThan(0.6);
    expect(share(24, 24)).toBe(0);
  });
});

describe('the light at the walls and on a bare deck', () => {
  const lay = (hull: typeof one, wall: (x: number, y: number) => boolean): Deck => {
    const grid = { width: 50, height: 50, blocks: new Uint8Array(2500) };
    const stands = (x: number, y: number): boolean => hull.has(x, y) && wall(x, y);
    for (let i = 0; i < 2500; i++) if (stands(i % 50, Math.floor(i / 50))) grid.blocks[i] = 1;
    const share = rooms({ hull, grid, structure: (x, y) => (stands(x, y) ? 'stands' : null) });
    const deck = new Deck(new THREE.Scene());
    const scene = { lamps: [{ x: 14.5, y: 24.5 }], lines: [] } as unknown as Parameters<Deck['build']>[0]['scene'];
    deck.build({ hull, wall: (x, y) => (stands(x, y) ? 'wall' : null), scene, things: [], room: (x, y) => share[(y - hull.box.y) * hull.box.w + x - hull.box.x] ?? 0 });
    deck.dispose();
    return deck;
  };
  const ring = (x: number, y: number): boolean => x <= 18 && (x === 10 || x === 18 || y === 20 || y === 28);
  const both = (x: number, y: number): boolean => x === 10 || x === 18 || x === 27 || y === 20 || y === 28;

  it('the strips run round a room, never along its outside', () => {
    expect(lay(one, ring).strips).toHaveLength(28);
    expect(lay(row, ring).strips).toHaveLength(28);
    // The second room gets its own when its walls stand.
    expect(lay(row, both).strips.some((l) => l.x > 19)).toBe(true);
  });

  it('small lamps stand at the open sides of a bare deck, and go where a wall is built', () => {
    expect(lay(one, ring).edge).toEqual([]);
    expect(lay(row, ring).edge).toHaveLength(9);
    expect(lay(row, both).edge).toEqual([]);
  });

  it('the next deck is built over several pictures, and the old one stays until all of it is ready', () => {
    const group = new THREE.Scene();
    const deck = new Deck(group);
    const scene = { lamps: [{ x: 14.5, y: 24.5 }], lines: [] } as unknown as Parameters<Deck['build']>[0]['scene'];
    const plan = (wall: (x: number, y: number) => boolean): Parameters<Deck['build']>[0] => ({ hull: one, wall: (x, y) => (one.has(x, y) && wall(x, y) ? 'wall' : null), scene, things: [], room: () => 1 });
    const now = (): THREE.Object3D[] => [...(group.children[0] as THREE.Object3D).children];
    const numbers = (): number[][] => now().map((o) => [...((o as THREE.Mesh).geometry.getAttribute('position').array as Float32Array)]);
    deck.build(plan((x, y) => ring(x, y) && y !== 24));
    const broken = numbers();
    deck.build(plan(ring));
    const whole = now();
    deck.start(plan((x, y) => ring(x, y) && y !== 24));
    let pictures = 1;
    for (; !deck.go(); pictures++) expect(now()).toEqual(whole);
    expect(pictures).toBeGreaterThan(5);
    expect(numbers()).toEqual(broken);
    deck.dispose();
  });

  it('a place asks only the lamps that can reach it', () => {
    const grid = { width: 50, height: 50, blocks: new Uint8Array(2500) };
    const place = { hull: row, grid, structure: () => null };
    let asked = 0;
    const lamp = (x: number, z: number) => ({ zone: 0, x, get z() { asked++; return z; } });
    const far = Array.from({ length: 10 }, (_, i) => lamp(14.5, 400 + i));
    new LightMaps().bake({ ...place, rooms: rooms(place), strips: far, edge: [], heart: { x: 14.5, y: 24.5 }, pillars: [] });
    // Once for all, and once in every row, of which there are four to a tile.
    expect(asked).toBeLessThan(far.length * (4 * 60 + 2));
    expect(asked).toBeGreaterThan(0);
  });

  it('is worked out over several pictures, and the newest walls count in the end', () => {
    const plan = (wall: (x: number, y: number) => boolean): LightPlan => {
      const grid = { width: 50, height: 50, blocks: new Uint8Array(2500) };
      for (let i = 0; i < 2500; i++) if (row.has(i % 50, Math.floor(i / 50)) && wall(i % 50, Math.floor(i / 50))) grid.blocks[i] = 1;
      const structure: LightPlan['structure'] = (x, y) => (grid.blocks[y * 50 + x] ? 'stands' : null);
      const place = { hull: row, grid, structure };
      return { ...place, rooms: rooms(place), strips: lay(row, wall).strips, edge: [], heart: { x: 14.5, y: 24.5 }, pillars: [] };
    };
    const now = () => shared.uZoneA.value as THREE.DataTexture;
    const data = () => [...(now().image.data as Uint8Array)];
    const maps = new LightMaps();
    maps.bake(plan(both));
    const whole = data();
    maps.dispose();
    // The first light is there at once, the next one when it is ready.
    maps.bake(plan(ring));
    const first = now();
    const broken = plan((x, y) => ring(x, y) && y !== 24);
    maps.bake(broken);
    maps.go(0);
    expect(now()).toBe(first);
    maps.bake(plan(both));
    maps.go(Infinity);
    expect(now()).not.toBe(first);
    expect(data()).toEqual(whole);
    maps.dispose();
  });
});
