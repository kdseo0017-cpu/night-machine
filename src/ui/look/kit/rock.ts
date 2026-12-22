/** A tall rock: a cut block of the ground's own stone, as high as a wall. It stops shots and feet. */
import * as THREE from 'three';
import { addFaces, lin, Mesher, paint, shardFaces, type Vec3 } from '../gl/geo';
import { materials } from '../gl/materials';
import { rng, type Rng } from '../noise';
import { group, nothing } from './parts';
import type { KitModule } from './types';

const ROCK = lin('#9a8064');
const matte = (k: number, warm = 0): ReturnType<typeof paint> => paint([ROCK[0] * k * (1 + warm), ROCK[1] * k, ROCK[2] * k * (1 - warm)] as Vec3, 1, 0);

function block(m: Mesher, r: Rng, x: number, z: number, hx: number, hy: number, hz: number, turn: number): void {
  const faces = shardFaces(r, hx, hy, hz, 9, { depth: [0.55, 0.95] });
  const warm = (r() - 0.5) * 0.1;
  m.at(x, hy * 0.86, z, turn, () => addFaces(m, faces, matte(1), { paintFn: (_x, ny) => matte((ny > 0.75 ? 1.18 : ny > 0.35 ? 0.98 : ny > -0.1 ? 0.66 : 0.4) * (0.94 + r() * 0.12), warm) }), (r() - 0.5) * 0.24, (r() - 0.5) * 0.24);
}

export const tallRock: KitModule = {
  height: 1.05,
  variants: 5,
  build({ variant }) {
    const r = rng(700 + variant * 31);
    const m = new Mesher();
    block(m, r, (r() - 0.5) * 0.12, (r() - 0.5) * 0.12, 0.44, 0.62, 0.4, r() * 6.28);
    block(m, r, 0.22 - variant * 0.1, 0.2, 0.27, 0.36, 0.25, r() * 6.28);
    if (variant % 2) block(m, r, -0.26, -0.16 + variant * 0.06, 0.2, 0.24, 0.2, r() * 6.28);
    const mesh = new THREE.Mesh(m.geometry(), materials().rock);
    mesh.name = 'rock';
    mesh.castShadow = mesh.receiveShadow = true;
    return group(mesh);
  },
  pose: nothing,
};
