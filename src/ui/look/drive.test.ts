import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../config';
import { Session } from '../session';
import { Deck, HEADLAMPS, leading } from './deck';
import { makeHull } from './hull';
import { digsFrom } from './outside';
import { Pods } from './pods';
import { rutsOf } from './ruts';

const EIGHT = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy }))).filter(({ dx, dy }) => dx !== 0 || dy !== 0);

describe('a slanting way', () => {
  /** The ground passed, picture by picture, from the first whole step to the last. */
  const drive = (dx: number, dy: number): { x: number; y: number }[] => {
    const s = new Session({ seed: 8, start: 'beginning' });
    s.paused = false;
    const from = { ...s.world.state.battle!.travel };
    s.send({ type: 'travel.go', x: from.x + dx, y: from.y + dy });
    const seen: { x: number; y: number }[] = [];
    for (let i = 0; i < 90 * defaultConfig.tickRate; i++) {
      s.frame(1.0001 / defaultConfig.tickRate);
      const { travel } = s.world.state.battle!;
      if (travel.phase === 'moving') seen.push({ x: s.ground.x - from.x, y: s.ground.y - from.y });
      else if (seen.length > 0) break;
    }
    return seen;
  };
  it('is shown as one straight line at one speed, though the rules take it in steps from tile to tile', () => {
    for (const [dx, dy] of [[17, 7], [-5, 19], [-12, -11]] as const) {
      const seen = drive(dx, dy);
      const long = Math.hypot(dx, dy);
      const steps = seen.slice(1).map((p, i) => Math.hypot(p.x - seen[i]!.x, p.y - seen[i]!.y));
      // It ends exactly where it was sent.
      expect(seen.at(-1)!.x).toBeCloseTo(dx, 1);
      expect(seen.at(-1)!.y).toBeCloseTo(dy, 1);
      const middle = seen.slice(60, -5);
      expect(middle.length).toBeGreaterThan(60);
      for (const p of middle) expect(Math.abs(p.x * dy - p.y * dx) / long).toBeLessThan(0.02);
      const pace = steps.slice(60, -5);
      expect(Math.max(...pace)).toBeLessThan(Math.min(...pace) * 1.05);
      // And no picture jumps, not even as it sets off.
      expect(Math.max(...steps)).toBeLessThan(0.2);
    }
  });
});

describe('the pods', () => {
  const pods = new Pods(new THREE.Scene());
  const hull = makeHull(9, [{ x: 10, y: 20, closed: true }]);
  pods.layout(hull);
  it('swivel to every way within the second, the short way round, and stay beside their corners', () => {
    for (const course of [...EIGHT, ...EIGHT].reverse()) {
      const before = pods.angle;
      for (let i = 0; i < 30; i++) pods.swivel(course, 1 / 30);
      // Half a turn is the same pod.
      const [x, z] = [Math.cos(pods.angle), Math.sin(pods.angle)];
      expect(Math.abs(x * course.dy - z * course.dx)).toBeLessThan(1e-6);
      expect(Math.abs(pods.angle - before)).toBeLessThan(Math.PI / 2 + 1e-6);
      for (const p of pods.pods) expect(Math.hypot(p.x - p.cx, p.z - p.cz)).toBeLessThan(2.5);
    }
  });
});

describe('the ruts', () => {
  const at = (gone: number, x: number, z: number): { gone: number; pods: { x: number; z: number }[] } => ({ gone, pods: [{ x, z }] });
  it('lie where the pods came along, round every bend, and end after their length', () => {
    const way = [at(0, 0, 0), at(20, 20, 0), at(26, 20, 6)];
    const all = rutsOf(way, 15);
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({ a: { x: 20, z: 0 }, b: { x: 20, z: 6 }, age: 0 });
    expect(all[1]).toMatchObject({ a: { x: 11, z: 0 }, b: { x: 20, z: 0 }, age: 6 });
  });
  it('are pressed once where one pod runs behind the other', () => {
    const two = (gone: number, x: number): { gone: number; pods: { x: number; z: number }[] } => ({ gone, pods: [{ x, z: 0 }, { x: x - 6, z: 0.1 }] });
    const all = rutsOf([two(0, 0), two(30, 30)], 15).sort((p, q) => q.b.x - p.b.x);
    expect([all[0]!.b.x, all[0]!.a.x]).toEqual([30, 24]);
    // All of it is fresh up to the last pod, and weathers from there.
    expect([all[1]!.b.x, all[1]!.a.x]).toEqual([24, 9]);
    expect(all[0]!.age).toBeLessThan(0);
    expect(all[1]!.age).toBe(0);
  });
});

describe('the headlights', () => {
  const row = [{ x: 10, y: 20, closed: true }, { x: 19, y: 20, closed: false }];
  it.each([['one module', row.slice(0, 1)], ['a row', row], ['a step', [row[0]!, { x: 19, y: 24, closed: false }]]] as const)('burn at the front of %s, whichever side that is, and always two of them', (_, parts) => {
    const hull = makeHull(9, [...parts]);
    const deck = new Deck(new THREE.Scene());
    const scene = { lamps: [], lines: [] } as unknown as Parameters<Deck['build']>[0]['scene'];
    deck.build({ hull, wall: () => null, scene, things: [], room: () => 0 });
    expect(deck.headlamps).toHaveLength(HEADLAMPS);
    for (const course of EIGHT) {
      const lit = leading(course, deck.headlamps);
      expect(lit).toHaveLength(2);
      const far = (l: { x: number; z: number }): number => l.x * course.dx + l.z * course.dy;
      expect(Math.max(...lit.map((l) => far(l.lamp)))).toBe(Math.max(...deck.headlamps.map(far)));
      for (const { lamp, x, z } of lit) {
        // Outside the hull, and shining away from it.
        expect(hull.has(Math.floor(lamp.x), Math.floor(lamp.z))).toBe(false);
        expect(lamp.out[0] * x + lamp.out[1] * z).toBeGreaterThan(0.5);
        expect(x * course.dx + z * course.dy).toBeCloseTo(Math.hypot(course.dx, course.dy));
      }
    }
    deck.dispose();
  });
});

describe('ore that lies flush in the ground', () => {
  it('is dug from its edge, also by one that stands on it', () => {
    const at = { x: 5.5, y: 7.5 };
    for (const [dx, dy] of [[1, 0], [0, -1], [-1, 1], [0, 0]] as const) {
      const { x, y } = digsFrom({ x: at.x - dx, y: at.y - dy }, at, true);
      expect(Math.hypot(at.x - x, at.y - y)).toBeGreaterThan(0.4);
      expect(Math.hypot(at.x - x, at.y - y)).toBeLessThan(1);
    }
  });
});
