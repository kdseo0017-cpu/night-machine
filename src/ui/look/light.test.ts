import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Cells } from './gl/cells';
import { shared } from './gl/lit';
import { Uploads } from './gl/uploads';
import { LightRig } from './lights';

describe('what the light picture leaves out', () => {
  /** A flat sheet of `n` x `n` tiles, two triangles each. */
  const sheet = (n: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(n, n, n, n).rotateX(-Math.PI / 2).translate(n / 2, 0, n / 2);
    return g;
  };
  /** The middles of all triangles that are drawn. */
  const drawn = (g: THREE.BufferGeometry): [number, number][] => {
    const [at, index] = [g.getAttribute('position'), g.getIndex() as THREE.BufferAttribute];
    return Array.from({ length: g.drawRange.count / 3 }, (_, i) => {
      const v = [0, 1, 2].map((k) => index.getX(i * 3 + k));
      const mean = (get: (p: number) => number): number => v.reduce((s, p) => s + get(p), 0) / 3;
      return [mean((p) => at.getX(p)), mean((p) => at.getZ(p))];
    });
  };
  const within = ([x, z]: [number, number], [x0, x1, z0, z1]: readonly number[]): boolean => x > (x0 as number) && x < (x1 as number) && z > (z0 as number) && z < (z1 as number);

  it('draws every triangle in view, over the edge of a copy too, and few others', () => {
    const n = 32;
    const all = sheet(n);
    const cells = new Cells(all, [{ x: 0, z: 0 }, { x: n, z: 0 }]);
    const view = [27, 38, 3, 12] as const;
    cells.view(...view);
    const seen = drawn(all);
    const [w, h] = [view[1] - view[0], view[3] - view[2]];
    expect(seen.filter((p) => within(p, view)).length).toBe(w * h * 2);
    expect(seen.length).toBeLessThan((w + 8) * (h + 8) * 2);
    cells.view(-1, 2 * n + 1, -1, n + 1);
    expect(drawn(all).length).toBe(n * n * 2 * 2);
  });

  it('has the shadow of the sun ready before the sun first shines: a picture that begins by night reads it too', () => {
    const ready: THREE.WebGLRenderTarget[] = [];
    const rig = new LightRig(new THREE.Scene(), 'light', { initRenderTarget: (target) => void ready.push(target as THREE.WebGLRenderTarget) });
    expect(ready.map((target) => target.depthTexture)).toEqual([shared.uSunMap.value]);
    expect(shared.uSunMap.value).toBeInstanceOf(THREE.DepthTexture);
    rig.dispose();
  });

  it('sends a list of numbers to a shader only when it is new to it', () => {
    const lamps = { value: [new THREE.Vector3(1, 2, 3), new THREE.Vector3()] };
    const count = { value: 1 };
    const uploads = new Uploads({ lamps, count });
    let sent = 0;
    const slot = { id: 'lamps', setValue: () => void sent++ };
    const other = { id: 'count', setValue: () => void sent++ };
    const program = { getUniforms: () => ({ seq: [slot, other] }) };
    const renderer = { info: { programs: [program] } } as unknown as THREE.WebGLRenderer;
    const draw = (): number => {
      sent = 0;
      uploads.look();
      for (let k = 0; k < 3; k++) (slot.setValue as (gl: unknown, v: unknown) => void)(null, lamps.value);
      uploads.teach(renderer);
      return sent;
    };
    expect(draw()).toBe(3); // three.js as it is
    expect(draw()).toBe(1);
    expect(draw()).toBe(0);
    (lamps.value[1] as THREE.Vector3).set(4, 5, 6);
    expect(draw()).toBe(1);
    // A list of its own under the same name is always sent.
    sent = 0;
    (slot.setValue as (gl: unknown, v: unknown) => void)(null, []);
    expect(sent).toBe(1);
  });
});
