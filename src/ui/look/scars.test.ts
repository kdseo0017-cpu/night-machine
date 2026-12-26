import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DONE, ROOM, Scars } from './fx/scars';
import type { Blow, Soil } from './fx/soil';

describe('the pool of fresh craters', () => {
  /** Seeds in the order in which they were printed into the land. */
  const start = (): { scars: Scars; printed: number[]; fell: Blow[]; show: (marks: readonly { age: number; hot?: number }[]) => void } => {
    const printed: number[] = [];
    const fell: Blow[] = [];
    const land = {
      material: () => new THREE.ShaderMaterial(),
      warm: () => {}, print: ({ geometry }: Scars['mesh']) => {
        for (let i = 0; i < geometry.instanceCount; i++) printed.push(geometry.getAttribute('iHow').getZ(i));
      },
    };
    const scars = new Scars(new THREE.Scene(), { uniforms: {}, land, fell, era: 0 } as unknown as Soil);
    return {
      scars, printed, fell,
      show: (marks) => {
        scars.begin();
        marks.forEach((m, i) => scars.put(m, m.age, i, 0, 2, 2, 0, 1, m.hot ?? -1, i));
        scars.end();
      },
    };
  };

  it('prints each mark once, the oldest first, and none over one that still changes', () => {
    const { scars, printed, show } = start();
    const marks = [{ age: DONE + 1 }, { age: DONE + 2 }, { age: DONE - 1 }];
    show(marks);
    expect([printed, scars.count]).toEqual([[1, 0], 1]);
    show(marks);
    expect(printed).toEqual([1, 0]);
    (marks[2] as { age: number }).age = DONE;
    show(marks);
    expect([printed, scars.count]).toEqual([[1, 0, 2], 0]);
  });

  it('lets what glows go on glowing here', () => {
    const { scars, printed, show } = start();
    show([{ age: DONE + 1, hot: 0.5 }]);
    expect([printed, scars.count]).toEqual([[0], 1]);
    expect(scars.mesh.geometry.getAttribute('iHow').getX(0)).toBe(-1);
  });

  it('prints sooner when it runs full, or when a great heat strikes', () => {
    const { scars, printed, fell, show } = start();
    const marks = Array.from({ length: ROOM + 5 }, () => ({ age: 0 }));
    show(marks);
    expect([printed.length, scars.count]).toEqual([5, ROOM]);
    fell.push({ x: 0, y: 0, wide: 4, deep: 1, core: 0.4, seed: 1 });
    show(marks);
    expect([printed.length, scars.count]).toEqual([ROOM + 5, 0]);
  });

  it('keeps what its maker forgets too early', () => {
    const { scars, printed, show } = start();
    show([{ age: 0 }]);
    show([]);
    expect([printed, scars.count]).toEqual([[0], 0]);
  });
});
