/**
 * A wall block. Walls read as thick blocks even from above: wide dark joints, and around the top a broad flat chamfer
 * whose four facets face four ways, so that the light picks out one side of the rim. Damage breaks corners off and
 * opens cracks; a wreck is a heap of sharp pieces, low enough to climb.
 */
import { WALL_H } from '../dims';
import { addFaces, boxFaces, cutFaces, Mesher, paint, shadeFaces, shardFaces, tone, type Paint, type Vec3 } from '../gl/geo';
import { rng, type Rng } from '../noise';
import { group, nothing, P, solid } from './parts';
import type { KitModule, KitOptions } from './types';

const HALF = 0.465;
const CHAMFER = 0.11;
const CRACK = paint('#15161a', 0.95);

const unit = (x: number, y: number, z: number): Vec3 => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

/** A crack over the top: a dark, bent wedge from the rim inward, with a fork. */
function crack(m: Mesher, r: Rng, angle: number, long: number, y: number): void {
  let x = Math.cos(angle) * 0.42;
  let z = Math.sin(angle) * 0.42;
  let a = angle + Math.PI + (r() - 0.5) * 0.7;
  let wide = 0.05;
  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const l = long / steps;
    const nx = x + Math.cos(a) * l;
    const nz = z + Math.sin(a) * l;
    const w2 = wide * 0.66;
    const px = -Math.sin(a);
    const pz = Math.cos(a);
    const pts: Vec3[] = [[x + px * wide, y, z + pz * wide], [nx + px * w2, y, nz + pz * w2], [nx - px * w2, y, nz - pz * w2], [x - px * wide, y, z - pz * wide]];
    m.fan(pts, CRACK);
    x = nx;
    z = nz;
    wide = w2;
    a += (r() - 0.5) * 1.5;
  }
}

export function rubble(m: Mesher, r: Rng, count: number, spread: number, big: number, body: Paint, fresh: Paint): void {
  for (let i = 0; i < count; i++) {
    const near = i < count * 0.6;
    const far = near ? spread * 0.8 : spread * 1.25;
    const x = (r() - 0.5) * 2 * far;
    const z = (r() - 0.5) * 2 * far;
    const s = near ? big * (0.6 + r() * 0.6) : big * (0.22 + r() * 0.3);
    const faces = shardFaces(r, s, s * (0.45 + r() * 0.4), s * (0.7 + r() * 0.5), 6, { depth: [0.45, 0.9] });
    const u = r();
    const p = tone(u < 0.2 ? P.wallCore : u < 0.6 ? fresh : body, 0.8 + r() * 0.4);
    m.at(x, s * 0.35, z, r() * 6.28, () => addFaces(m, faces, p), (r() - 0.5) * 0.7, (r() - 0.5) * 0.7);
  }
}

function block(m: Mesher, o: KitOptions): void {
  const r = rng(77 + o.variant * 131 + o.stage * 17);
  const top = WALL_H + (o.variant - 1) * 0.02;
  let faces = boxFaces(HALF, top / 2, HALF).map((f) => f.map((p): Vec3 => [p[0], p[1] + top / 2, p[2]]));
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    // The rim's lower edge runs along the side at 0.085 under the top.
    const n = unit(x * 0.085, CHAMFER, z * 0.085);
    faces = cutFaces(faces, n, (Math.abs(x) * n[0] * x + Math.abs(z) * n[2] * z) * HALF + n[1] * (top - 0.085));
  }
  // Broken corners and edges: each stage keeps those of the one before and adds its own.
  const planes: { n: Vec3; d: number }[] = [];
  const turn = r() * 4;
  const q = rng(911 + o.variant * 57);
  const cuts = [0, 1, 2, 4, 6][o.stage] ?? 0;
  for (let i = 0; i < cuts; i++) {
    const a = Math.PI / 4 + ((Math.floor(turn) + i * 1.5) * Math.PI) / 2 + (q() - 0.5) * 0.9;
    const deep = 0.42 + q() * 0.1 - o.stage * 0.035;
    const n = unit(Math.cos(a), 0.55 + q() * 0.7, Math.sin(a));
    const d = n[0] * Math.cos(a) * deep + n[2] * Math.sin(a) * deep + n[1] * (top - 0.06);
    planes.push({ n, d });
    faces = cutFaces(faces, n, d);
  }
  const k = 0.95 + r() * 0.1;
  shadeFaces(m, faces, (p, n, f) => {
    if (planes.some((c) => f.every((v) => Math.abs(v[0] * c.n[0] + v[1] * c.n[1] + v[2] * c.n[2] - c.d) < 1e-4))) return tone(P.wallFresh, n[1] > 0.6 ? 0.92 : 0.7);
    if (n[1] > 0.95) return tone(P.wall, k);
    if (n[1] > 0.3) return tone(P.wall, k * 1.1);
    return tone(P.wallSide, p[1] < 0.1 ? 0.5 : 1);
  });
  // The dark core shows in the joints between the blocks.
  m.box(0, (WALL_H - 0.22) / 2, 0, 1, WALL_H - 0.22, 1, P.wallCore, { bevel: 0 });
  const y = top + 0.003;
  const c = rng(313 + o.variant * 29);
  const lines = [0, 1, 3, 4, 5][o.stage] ?? 0;
  for (let i = 0; i < lines; i++) crack(m, c, (i * 2.4 + o.variant) % 6.28, 0.36 + o.stage * 0.08, y);
  if (o.stage >= 3) m.at(0, top, 0, 0, () => rubble(m, r, o.stage * 2, 0.34, 0.09, P.wallSide, P.wallFresh));
}

export const wall: KitModule = {
  height: WALL_H,
  variants: 3,
  breaks: true,
  build(o) {
    if (o.stage < 5) return group(solid('block', (m) => block(m, o)));
    return group(
      solid('wreck', (m) => {
        const r = rng(41 + o.variant * 13);
        rubble(m, r, 20, 0.42, 0.24, P.wallSide, P.wallFresh);
        for (let i = 0; i < 3; i++) m.at((r() - 0.5) * 0.7, 0.14, (r() - 0.5) * 0.7, r() * 3, () => m.box(0, 0, 0, 0.44, 0.035, 0.035, P.orange, { bevel: 0.01, bottom: true }), 0, 0.5);
      }),
    );
  },
  pose: nothing,
};
