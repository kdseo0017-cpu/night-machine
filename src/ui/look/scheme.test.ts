import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

const load = async (hash: string): Promise<typeof import('./scheme')> => {
  vi.resetModules();
  vi.stubGlobal('location', { hash });
  return import('./scheme');
};
const PAINTS = ['#3f76bd', '#e8ad20', '#4f8a3c', '#2f8fa0', '#8c5a3c'].map((hex) => new THREE.Color(hex).toArray() as [number, number, number]);

afterEach(() => vi.unstubAllGlobals());

describe('the colour schemes', () => {
  it('leave today\'s look as it is unless the address asks for another', async () => {
    for (const hash of ['', '#seed=1&dev', '#look=other', '#overlook=tones']) {
      const { dyed, heartShare } = await load(hash);
      for (const p of PAINTS) expect(dyed('bed', ...p)).toEqual(p);
      expect(heartShare(9)).toEqual({ light: 1, glow: 1 });
    }
  });

  it.each(['tones', 'areas', 'pale'])('%s: things lose colour, not their lightness; what lives keeps all of it', async (look) => {
    const { dyed, toLab } = await load(`#seed=1&look=${look}`);
    for (const p of PAINTS) {
      const [l0, a0, b0] = toLab(...p);
      const [l1, a1, b1] = toLab(...dyed('bed', ...p));
      expect(Math.hypot(a1, b1)).toBeLessThan(Math.hypot(a0, b0) * 0.75);
      expect(Math.abs(l1 / l0 - 1)).toBeLessThan(0.06);
      for (const alive of ['otter', 'monster2', 'mushroom', 'potato', 'fiberwood']) expect(dyed(alive, ...p)).toEqual(p);
    }
  });

  it('turn the heart down on a small base only', async () => {
    const { heartShare } = await load('#look=tones');
    expect(heartShare(9).light).toBeLessThan(1);
    expect(heartShare(12).light).toBeGreaterThan(heartShare(9).light);
    expect(heartShare(30)).toEqual({ light: 1, glow: 1 });
  });
});
