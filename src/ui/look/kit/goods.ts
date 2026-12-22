/** Goods: one piece of each kind, as it lies on a shelf, on the floor or in an otter's arms. */
import { addFaces, paint, shardFaces, tone, type Mesher, type Vec3 } from '../gl/geo';
import { rng } from '../noise';
import { group, nothing, solid } from './parts';
import type { KitModule } from './types';

const piece = (fill: (m: Mesher, variant: number) => void): KitModule => ({
  height: 0.2,
  variants: 3,
  build: ({ variant }) => group(solid('piece', (m) => fill(m, variant))),
  pose: nothing,
});

const SHALE = paint('#4a4f6b', 0.55, 0.05);
const ORE = paint('#c2662f', 0.8);
const VEIN = paint('#ffc27a', 0.3, 0.8);
const STONE = paint('#c4bfb0', 0.85);
const STEEL = paint('#a9d3e6', 0.28, 0.6);

/** Fuel: a few flat dark plates. */
const shale = piece((m, v) => {
  const r = rng(301 + v);
  for (let i = 0; i < 3; i++) {
    const faces = shardFaces(r, 0.125 - i * 0.012, 0.03, 0.11 - i * 0.01, 5, { depth: [0.6, 0.95] });
    m.at((r() - 0.5) * 0.05, 0.03 + i * 0.05, (r() - 0.5) * 0.05, r() * 6, () => addFaces(m, faces, SHALE, { paintFn: (_x, ny) => tone(SHALE, ny > 0.6 ? 1.35 - i * 0.05 : 0.7) }), (r() - 0.5) * 0.16, (r() - 0.5) * 0.16);
  }
});

/** A rough red lump with bright specks. */
const ore = piece((m, v) => {
  const r = rng(331 + v);
  const faces = shardFaces(r, 0.13, 0.1, 0.12, 8, { depth: [0.55, 0.92] });
  m.at(0, 0.085, 0, r() * 6, () => addFaces(m, faces, ORE, { paintFn: (_x, ny) => tone(ORE, ny > 0.6 ? 1.2 : ny > 0 ? 0.85 : 0.5) }));
  for (let i = 0; i < 3; i++) m.at((r() - 0.5) * 0.13, 0.155 + r() * 0.012, (r() - 0.5) * 0.12, r() * 3, () => m.box(0, 0, 0, 0.05, 0.035, 0.03, VEIN, { bevel: 0.008 }), 0.2, 0.2);
});

/** A pale cut block. */
const stone = piece((m, v) => m.at(0, 0, 0, (v - 1) * 0.16, () => m.box(0, 0.085, 0, 0.23, 0.17, 0.19, tone(STONE, 0.94 + v * 0.05), { top: tone(STONE, 1.05 + v * 0.03), bevel: 0.022 })));

/** Two shining bars across one. */
const steel = piece((m, v) => {
  const bar = (x: number, y: number, z: number, turn: number): void => {
    m.at(x, y, z, turn, () => m.box(0, 0, 0, 0.25, 0.062, 0.085, STEEL, { bevel: 0.016, top: tone(STEEL, 1.12) }));
  };
  const a = (v - 1) * 0.12;
  bar(0, 0.032, -0.055, a);
  bar(0, 0.032, 0.055, a);
  bar(0, 0.1, 0, a + Math.PI / 2);
});

export const GOODS: Record<string, KitModule> = { shale, ore, stone, steel };
export const PLAIN_GOODS: KitModule = stone;

/** Where the pieces of a heap lie, from its middle: the first ones for a small heap. */
export const HEAP: readonly Vec3[] = [
  [-0.14, 0, 0.1], [0.14, 0, 0.12], [0.01, 0, -0.14], [-0.24, 0, -0.14], [0.26, 0, -0.1], [-0.05, 0.13, 0.02], [0.11, 0.13, -0.02], [0.02, 0, 0.29], [0.01, 0.25, 0.02],
];
