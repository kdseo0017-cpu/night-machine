import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MOST, Scars } from './fx/scars';
import type { Soil } from './fx/soil';

/** Every mark's share of its own darkness, by the seed it was put in with. */
const shown = (scars: Scars, marks: { age: number; size: number }[], dt: number): Map<number, number> => {
  scars.begin();
  marks.forEach((m, i) => scars.put(m, m.age, i, 0, m.size, m.size, 0, 1, -1, i));
  scars.end(dt);
  const { geometry } = scars.mesh;
  const how = geometry.getAttribute('iHow');
  return new Map(Array.from({ length: geometry.instanceCount }, (_, i) => [how.getY(i) < 0 ? how.getZ(i) : -1, how.getX(i)]));
};

describe('the common pool of craters', () => {
  const soil = { uniforms: {} } as unknown as Soil;

  it('lets the oldest and smallest fade first, and without a step', () => {
    const scars = new Scars(new THREE.Scene(), soil);
    const marks = Array.from({ length: MOST + 2 }, () => ({ age: 1, size: 2 }));
    marks[3] = { age: 50, size: 2 };
    marks[7] = { age: 50, size: 0.5 };
    marks[9] = { age: 50, size: 40 };
    const first = shown(scars, marks, 0.1);
    expect(first.size).toBe(MOST + 2);
    for (const [i, dark] of first) expect(dark < 1, String(i)).toBe(i === 3 || i === 7);
    expect(first.get(3)).toBeGreaterThan(0.9);
    const last = shown(scars, marks, 100);
    expect([last.has(3), last.has(7), last.has(9), last.size]).toEqual([false, false, true, MOST]);
  });
});
