import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Board } from '../../sim/battle/battle';
import { Session } from '../session';
import { wall, type Shape } from './models';
import { jolt, Walls } from './walls';
import '../testHouse';

const start = (): Board => new Session({ seed: 8, start: 'beginning' }).board();
const wallsOf = ({ map, config }: Board): number[] => Object.keys(map.base).filter((k) => config.buildings[map.base[k]!.def]?.door !== true).map(Number);
const hits = new Map<number, { age: number; dx: number; dy: number; power: number }>();
/** Enough pictures for all that is due. */
const settle = (walls: Walls, board: Board): void => {
  for (let i = 0; i < 300; i++) walls.update(board, hits);
};
const meshOf = (scene: THREE.Scene, name: string): THREE.Mesh => scene.getObjectByName(name) as THREE.Mesh;
/** Every triangle that has a size, as text and in order, with the tile that its middle lies on. */
function stones(scene: THREE.Scene, width: number): { tile: number; text: string }[] {
  const { index, attributes } = meshOf(scene, 'wall').geometry;
  const at = attributes.position!;
  const out: { tile: number; text: string }[] = [];
  for (let i = 0; i < meshOf(scene, 'wall').geometry.drawRange.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => index!.getX(i + k)) as [number, number, number];
    if (a === b && b === c) continue;
    const corners = [a, b, c].map((v) => [at.getX(v), at.getY(v), at.getZ(v)]);
    const [x, z] = [0, 2].map((k) => Math.floor((corners[0]![k]! + corners[1]![k]! + corners[2]![k]!) / 3)) as [number, number];
    out.push({ tile: z * width + x, text: corners.flat().map((n) => n.toFixed(4)).join(' ') });
  }
  return out.sort((p, q) => (p.text < q.text ? -1 : 1));
}

describe('the wall', () => {
  it('is the same after many blows as when it is laid anew, pieces that broke, went and came included', () => {
    const board = start();
    const { b, map, cfg } = board;
    const scene = new THREE.Scene();
    const walls = new Walls(scene);
    settle(walls, board);
    const tiles = wallsOf(board);
    const hp = (k: number): number => cfg.structures[map.base[k]!.def]!.hp;
    const gone = map.base[tiles[5]!]!;
    for (const share of [0.3, 0.6, 0.9]) {
      tiles.forEach((k, i) => {
        if (i % 3 === 0) b.damage[k] = hp(k) * share;
      });
      walls.update(board, hits);
    }
    map.base[tiles[9]!]!.wrecked = true;
    delete map.base[tiles[5]!];
    settle(walls, board);
    map.base[tiles[5]!] = gone;
    delete b.damage[tiles[0]!];
    settle(walls, board);

    const fresh = new THREE.Scene();
    settle(new Walls(fresh), board);
    expect(stones(scene, board.d.width)).toEqual(stones(fresh, board.d.width));
  });

  it('is changed by a blow only around the struck piece', () => {
    const board = start();
    const { b, d, map, cfg } = board;
    const scene = new THREE.Scene();
    const walls = new Walls(scene);
    settle(walls, board);
    const before = new Set(stones(scene, d.width).map((s) => s.text));
    const struck = wallsOf(board)[4]!;
    b.damage[struck] = cfg.structures[map.base[struck]!.def]!.hp * 0.9;
    settle(walls, board);
    const changed = stones(scene, d.width).filter((s) => !before.has(s.text));
    expect(changed.length).toBeGreaterThan(0);
    const [x, y] = [struck % d.width, Math.floor(struck / d.width)];
    for (const { tile } of changed) {
      // A lump that broke off may lie one tile beside the pieces that are laid anew.
      expect(Math.max(Math.abs((tile % d.width) - x), Math.abs(Math.floor(tile / d.width) - y))).toBeLessThanOrEqual(wall.REACH + 1);
    }
  });

  it('shows no joint: two pieces side by side meet in the same corners, whole or struck', () => {
    for (const hurt of [0, 1, 2, 3]) {
      const look = { at: (_x: number, y: number) => (y === 5 ? ('wall' as const) : null), hurt: (x: number) => (x === 7 ? hurt : 0), seat: () => false };
      const seam = (s: Shape): string[] => {
        const out = new Set<string>();
        // The grid of the stone comes before what lies on it.
        for (let i = 0; i < s.p.length; i += 3) if (Math.abs(s.p[i]! - 8) < 1e-6 && s.p[i + 1]! > 0.2) out.add(`${s.p[i + 1]!.toFixed(4)} ${s.p[i + 2]!.toFixed(4)}`);
        return [...out].sort();
      };
      const [left, right] = [seam(wall.layTile(7, 5, look)), seam(wall.layTile(8, 5, look))];
      expect(left.length).toBeGreaterThan(5);
      expect(right).toEqual(left);
    }
  });

  it('a struck piece shakes, and comes to rest', () => {
    expect(Math.abs(jolt({ age: 0, power: 1 }))).toBeGreaterThan(0.02);
    expect(Math.abs(jolt({ age: 0.4, power: 1 }))).toBeLessThan(0.001);
  });

  it('only its plain body throws a shadow, and that is one draw', () => {
    const board = start();
    const scene = new THREE.Scene();
    settle(new Walls(scene), board);
    expect(meshOf(scene, 'wall').castShadow).toBe(false);
    expect(meshOf(scene, 'wallCore').castShadow).toBe(true);
    expect((meshOf(scene, 'wallCore') as THREE.InstancedMesh).count).toBe(wallsOf(board).length);
  });
});
