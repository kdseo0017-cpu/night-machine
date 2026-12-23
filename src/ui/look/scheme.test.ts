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
  it('the pale one is the game\'s look unless the address asks for another', async () => {
    const pale = await load('#look=pale');
    for (const hash of ['', '#seed=1&dev', '#look=other', '#overlook=tones']) {
      const { dyed, heartShare } = await load(hash);
      for (const p of PAINTS) expect(dyed('bed', ...p)).toEqual(pale.dyed('bed', ...p));
      expect(heartShare(9)).toEqual(pale.heartShare(9));
    }
  });

  it('now: every paint as the models were built, and all of the heart\'s light', async () => {
    const { dyed, heartShare } = await load('#look=now');
    for (const p of PAINTS) expect(dyed('bed', ...p)).toEqual(p);
    expect(heartShare(9)).toEqual({ light: 1, glow: 1 });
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

  it('give a room one floor: that of the area its things stand for, or the hall\'s if they stand for several', async () => {
    const { areasOf } = await load('#look=areas');
    const rows = ['#######', '#..#..#', '#..#..#', '#######', '#.....#', '#.....#', '#######'];
    const open = (x: number, y: number): boolean => rows[y - 20]?.[x - 10] === '.';
    const at = (def: string, x: number, y: number) => ({ def, x: 10 + x, y: 20 + y, w: 1, h: 1 });
    const areas = areasOf({ x: 10, y: 20, w: 7, h: 7 }, open, [at('bed', 1, 1), at('firingStep', 2, 2), at('bed', 1, 4), at('drill', 5, 5)]);
    expect([areas[1 + 7], areas[2 + 14], areas[4 + 7], areas[1 + 28], areas[5 + 35]]).toEqual(['sleep', 'sleep', 'hall', 'hall', 'hall']);
  });
});
