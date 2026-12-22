import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { START_CONFIGS } from '../../config';
import { objectDef } from '../../sim/battle/derive';
import { Camera } from '../camera';
import { Session } from '../session';
import { GROUND_Y, TILT } from './dims';
import { goodsOf, KIT, CREW } from './kit';
import { boxesOn, pick, type OtterBox } from './pick';
import { restState, type KitModule, type KitState } from './kit/types';

const cfg = START_CONFIGS.lastDay.battle;

describe('the kit', () => {
  const sizes: Record<string, { w: number; h: number }> = Object.fromEntries(Object.entries(cfg.objects).map(([id, o]) => [id, { w: o.w, h: o.h }]));
  const all: [string, KitModule][] = [...Object.entries(KIT), ['crew', CREW], ...Object.keys(cfg.items).map((id): [string, KitModule] => [`item ${id}`, goodsOf(id)])];

  it('has a model for everything the game can put on the map', () => {
    const ids = [...Object.keys(cfg.structures), ...Object.keys(cfg.objects), ...Object.keys(cfg.monsters), ...Object.keys(cfg.terrain)];
    expect(ids.filter((id) => !(id in KIT))).toEqual([]);
  });

  it.each(all)('%s builds and poses in every shape', (id, kit) => {
    const complain = vi.spyOn(console, 'error');
    const { w, h } = sizes[id] ?? { w: 1, h: 1 };
    for (let variant = 0; variant < (kit.variants ?? 1); variant++) {
      for (const stage of kit.breaks ? [0, 1, 2, 3, 4, 5] : [0]) {
        const o = kit.build({ w, h, stage, variant });
        const states: Partial<KitState>[] = [{}, { works: 1, awake: 0, off: true, open: 1, loaded: true, geared: true }, ...(['walk', 'strike', 'push', 'work', 'swap', 'lie', 'down'] as const).map((act) => ({ act, asleep: act === 'lie', beat: 0.5, walked: 1.3 }))];
        for (const s of states) {
          kit.pose(o, { ...restState(), ...s }, 1.7);
          o.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(o);
          expect(box.isEmpty()).toBe(false);
          // A thing keeps to its own tiles (a little more for barrels and swinging arms) and to the height the mouse goes by.
          expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(w / 2 + 0.45);
          expect(Math.max(-box.min.z, box.max.z)).toBeLessThan(h / 2 + 0.45);
          for (const v of [box.min.x, box.max.y, box.max.z]) expect(Number.isFinite(v)).toBe(true);
        }
      }
    }
    expect(complain.mock.calls).toEqual([]);
    complain.mockRestore();
  });
});

describe('picking in the leaning picture', () => {
  const session = new Session({ seed: 8, start: 'lastDay' });
  const board = session.board();
  const { b, d, cfg: battle } = board;
  const camera = new Camera();
  camera.width = 1707;
  camera.height = 769;
  camera.x = b.deck.x + 4.5;
  camera.y = b.deck.y + 4.75;
  camera.lean(TILT);
  /** The tile that a point in space is seen as. */
  const hit = (x: number, y: number, up: number, otters: OtterBox[] = []): [number, number, number] => {
    const seen = pick(board, camera, camera.screenX(x), camera.screenY(y, up), otters);
    return [Math.floor(seen.x), Math.floor(seen.y), seen.otter];
  };
  const tiles = (keys: string[]): [number, number, string][] => keys.map((k) => [Number(k) % d.width, Math.floor(Number(k) / d.width), k]);

  it.each([11, 20, 46])('finds what stands on a tile by its top and by its front, zoomed to %i tiles', (view) => {
    camera.view = view;
    for (const [x, y] of tiles([...Object.keys(board.map.base), ...Object.keys(board.map.mount)])) {
      const boxes = boxesOn(board, x, y);
      const high = boxes.reduce((p, q) => (q.top > p.top ? q : p));
      for (const u of [0.15, 0.5, 0.85]) for (const v of [0.15, 0.5, 0.85]) {
        const at = [high.x0 + (high.x1 - high.x0) * u, high.z0 + (high.z1 - high.z0) * v] as const;
        expect(hit(at[0], at[1], high.top - 1e-6)).toEqual([x, y, -1]);
      }
      // The front of a wall, where nothing stands before it.
      if (boxes.length === 1 && boxesOn(board, x, y + 1).length === 0) expect(hit(x + 0.5, y + 0.9999, high.top * 0.6)).toEqual([x, y, -1]);
    }
    for (const o of b.objects) {
      const def = objectDef(battle, o);
      const [w, h] = o.turned ? [def.h, def.w] : [def.w, def.h];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const x = (o.tile % d.width) + i;
        const y = Math.floor(o.tile / d.width) + j;
        expect(hit(x + 0.5, y + 0.5, (boxesOn(board, x, y)[0]?.top ?? 0) - 1e-6)).toEqual([x, y, -1]);
      }
    }
  });

  it('finds the ground, and the rocks in front of it', () => {
    camera.view = 30;
    let rocks = 0;
    for (let y = b.deck.y - 9; y < b.deck.y + 18; y++) for (let x = b.deck.x - 14; x < b.deck.x + 22; x++) {
      const t = y * d.width + x;
      if (d.deck[t] === 1) continue;
      if (d.rock[t] === 1) {
        rocks++;
        expect(hit(x + 0.5, y + 0.5, (boxesOn(board, x, y)[0]?.top ?? 0) - 1e-6)).toEqual([x, y, -1]);
      } else if (boxesOn(board, x, y + 1).length === 0) expect(hit(x + 0.5, y + 0.5, GROUND_Y)).toEqual([x, y, -1]);
    }
    expect(rocks).toBeGreaterThan(0);
  });

  it('finds an otter by its head and its feet, and not behind a wall', () => {
    camera.view = 20;
    const at = { x: b.deck.x + 2.5, y: b.deck.y + 4.5 };
    const otters = [{ id: 7, at, floor: 0, lying: false }];
    expect(hit(at.x, at.y, 0.8, otters)[2]).toBe(7);
    expect(hit(at.x, at.y + 0.3, 0.05, otters)[2]).toBe(7);
    expect(hit(at.x + 0.6, at.y, 0, otters)[2]).toBe(-1);
    // Close behind the lower wall, its feet are hidden by the wall's top.
    const low = [{ id: 7, at: { x: b.deck.x + 3.5, y: b.deck.y + 7.9 }, floor: 0, lying: false }];
    expect(hit(b.deck.x + 3.5, b.deck.y + 8.05, 1, low)).toEqual([b.deck.x + 3, b.deck.y + 8, -1]);
  });
});
