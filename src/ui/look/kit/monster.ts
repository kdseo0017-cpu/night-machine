/**
 * The basic monster: a solid, lopsided lump of broken slate with a few bent claws and thorns of different lengths. It
 * acts like a swarm of insects but must not look like one: no head and body, no tidy row of legs. Fully matte charcoal
 * and dark brown; a few narrow ridges are a little glassy, so that a searchlight or a blast makes the whole crowd flash.
 * It moves in stop-motion: a pose holds, then jumps.
 */
import * as THREE from 'three';
import { Mesher, paint, shadeFaces, tone, type Face, type Paint, type Vec3 } from '../gl/geo';
import { hash2, rng, type Rng } from '../noise';
import { glowing, group, part, shine, solid } from './parts';
import type { KitModule } from './types';

const M_TOP = paint('#5d5953', 1), M_MID = paint('#46423c', 1), M_SIDE = paint('#2a2725', 1), M_UNDER = paint('#0f0e0d', 1), M_BROWN = paint('#57463a', 1);
// the glassy ridges: dark like the rest until a light hits them at the right angle, then a broad dull flash
const M_GLINT = paint('#8a8782', 0.5, 1);
const TAU = Math.PI * 2;

type Slab = readonly [x: number, z: number, turn: number, rx: number, rz: number, corners: number, rim: number, peak: number];
type Horn = readonly [x: number, y: number, z: number, thick: number, mx: number, my: number, mz: number, tx: number, ty: number, tz: number];
interface Shape {
  seed: number;
  /** The broken pieces that fuse into the body. */
  slabs: readonly Slab[];
  /** Bent thorns on the back: base, thickness, bend, tip. */
  horns: readonly Horn[];
  /** Where the claws sit: yaw 0 = straight out to one side, pi / 2 = forward, pi = the other side; s = length. */
  claws: readonly { x: number; z: number; yaw: number; s: number }[];
  /** x, z, size: they sit on the surface. */
  eyes: readonly (readonly [number, number, number])[];
}
interface Facet {
  points: Vec3[];
  roof?: boolean;
  glint?: boolean;
}

/** Everything of a monster stays inside one tile: slabs within 0.32 of the middle, tips within 0.5. */
const SHAPES: readonly Shape[] = [
  { // a wide slab with a block riding one shoulder; two long claws on one side, a stub on the other, one dragging behind
    seed: 11,
    slabs: [[-0.03, 0.02, 0.3, 0.31, 0.24, 6, 0.15, 0.3], [0.13, -0.12, -0.5, 0.17, 0.15, 4, 0.24, 0.36]],
    horns: [[-0.2, 0.26, 0.12, 0.09, -0.32, 0.4, 0.22, -0.44, 0.3, 0.3]],
    claws: [{ x: 0.12, z: 0.12, yaw: 1.0, s: 1.0 }, { x: -0.04, z: 0.15, yaw: 0.1, s: 0.8 }, { x: 0.08, z: -0.16, yaw: 2.5, s: 0.6 }, { x: -0.16, z: -0.08, yaw: 3.9, s: 0.9 }],
    eyes: [[0.21, -0.06, 1], [0.18, 0.08, 0.7]],
  },
  { // a tall broken wedge leaning on a low block; five claws: three crowded on one flank, two wide apart on the other
    seed: 24,
    slabs: [[0.02, -0.04, -0.2, 0.25, 0.22, 5, 0.2, 0.46], [-0.15, 0.1, 0.8, 0.18, 0.16, 5, 0.13, 0.22]],
    horns: [[-0.08, 0.34, -0.14, 0.075, -0.18, 0.42, -0.28, -0.26, 0.3, -0.42]],
    claws: [{ x: 0.13, z: 0.1, yaw: 1.2, s: 0.7 }, { x: 0.0, z: 0.14, yaw: 0.5, s: 1.0 }, { x: -0.12, z: 0.14, yaw: -0.3, s: 0.6 }, { x: 0.1, z: -0.13, yaw: 1.9, s: 1.0 }, { x: -0.1, z: -0.13, yaw: 3.6, s: 0.75 }],
    eyes: [[0.2, -0.1, 0.9], [0.22, 0.03, 0.8]],
  },
  { // a long low shard on three claws: one huge in front, two short behind; a thorn sweeping back off the tail
    seed: 37,
    slabs: [[0.03, 0.0, 0.15, 0.33, 0.21, 6, 0.13, 0.24], [-0.14, -0.1, -0.9, 0.17, 0.15, 5, 0.17, 0.34]],
    horns: [[-0.2, 0.26, -0.06, 0.085, -0.34, 0.38, -0.02, -0.46, 0.26, 0.12]],
    claws: [{ x: 0.16, z: 0.05, yaw: 1.45, s: 1.0 }, { x: -0.1, z: 0.14, yaw: -0.5, s: 0.7 }, { x: -0.06, z: -0.15, yaw: 3.7, s: 0.8 }],
    eyes: [[0.25, -0.07, 1.1], [0.22, 0.08, 0.6]],
  },
  { // two fused blocks, the tall one in front; four claws, the long pair on the same side
    seed: 52,
    slabs: [[-0.08, -0.03, 0.7, 0.25, 0.24, 5, 0.14, 0.26], [0.12, 0.08, -0.3, 0.19, 0.17, 5, 0.22, 0.44]],
    horns: [[-0.14, 0.24, -0.14, 0.08, -0.24, 0.38, -0.26, -0.22, 0.28, -0.42]],
    claws: [{ x: 0.11, z: -0.12, yaw: 2.2, s: 1.0 }, { x: -0.07, z: -0.15, yaw: 3.3, s: 0.95 }, { x: 0.16, z: 0.12, yaw: 0.9, s: 0.6 }, { x: -0.14, z: 0.12, yaw: -0.7, s: 0.8 }],
    eyes: [[0.24, 0.12, 0.9], [0.26, -0.02, 0.75]],
  },
];

/**
 * One broken piece of slate: a jagged rim, a ridge above it, slanted fracture planes between the two (so the top is
 * never one flat face), a narrow chamfer under the rim (some of these are the glassy ridges) and a skirt to the ground.
 * Returns its faces in model space; roof faces carry .roof, the glassy ones .glint.
 */
function slabFaces(r: Rng, [x, z, turn, rx, rz, n, edge, top]: Slab): Facet[] {
  const ct = Math.cos(turn), st = Math.sin(turn);
  const P = (lx: number, y: number, lz: number): Vec3 => [x + lx * ct - lz * st, y, z + lx * st + lz * ct];
  const rim: Vec3[] = [], sh: Vec3[] = [], base: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + (r() - 0.5) * 0.55) / n) * TAU, k = 0.82 + r() * 0.28, e = edge * (0.75 + r() * 0.5);
    const lx = Math.cos(a) * rx * k, lz = Math.sin(a) * rz * k, l = Math.hypot(lx, lz), ox = (lx / l) * 0.055, oz = (lz / l) * 0.055;
    rim.push(P(lx, e, lz));
    sh.push(P(lx + ox, Math.max(0.035, e - 0.055), lz + oz));
    base.push(P(lx * 0.84, 0, lz * 0.84));
  }
  // the ridge: two high points off the middle, one clearly higher than the other
  const ra = r() * Math.PI, rl = Math.min(rx, rz) * (0.3 + r() * 0.3), ox = (r() - 0.5) * rx * 0.5, oz = (r() - 0.5) * rz * 0.5;
  const A = P(ox - Math.cos(ra) * rl, top, oz - Math.sin(ra) * rl), B = P(ox + Math.cos(ra) * rl, top * (0.6 + r() * 0.25), oz + Math.sin(ra) * rl);
  const near = rim.map((p) => (Math.hypot(p[0] - A[0], p[2] - A[2]) <= Math.hypot(p[0] - B[0], p[2] - B[2]) ? A : B));
  const faces: Facet[] = [], roof = (points: Vec3[]): void => { faces.push({ points, roof: true }); };
  const at = (list: readonly Vec3[], i: number): Vec3 => list[i] as Vec3;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (near[i] === near[j]) roof([at(rim, i), at(rim, j), at(near, i)]);
    else { roof([at(rim, i), at(rim, j), at(near, j)]); roof([at(rim, i), at(near, j), at(near, i)]); }
    faces.push({ points: [at(rim, i), at(rim, j), at(sh, j), at(sh, i)], glint: r() < 0.5 }, { points: [at(sh, i), at(sh, j), at(base, j), at(base, i)] });
  }
  faces.push({ points: base.slice() });
  return faces;
}

/** A bent thorn: a three-sided root, a thinner bend, a point. One flank is glassy. */
function hornFaces(r: Rng, [x, y, z, rad, mx, my, mz, tx, ty, tz]: Horn): Facet[] {
  const t0 = r() * TAU;
  const ring = (cx: number, cy: number, cz: number, rr: number, turn: number): Vec3[] => [0, 1, 2].map((i): Vec3 => [cx + Math.cos(turn + (i * TAU) / 3) * rr, cy, cz + Math.sin(turn + (i * TAU) / 3) * rr]);
  const a = ring(x, y - 0.08, z, rad * 1.15, t0), m = ring(mx, my, mz, rad * 0.55, t0 + 0.3), tip: Vec3 = [tx, ty, tz], faces: Facet[] = [];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, ai = a[i] as Vec3, aj = a[j] as Vec3, mi = m[i] as Vec3, mj = m[j] as Vec3, glint = i === 0;
    faces.push({ points: [ai, aj, mj, mi], glint }, { points: [mi, mj, tip], glint });
  }
  return faces;
}

/** The body, and its roof faces. */
function body(m: Mesher, V: Shape): Facet[] {
  const r = rng(V.seed), roofs: Facet[] = [];
  // Fracture faces: slanted tops in a few stone tones (some brown), darker flanks, near-black undersides.
  for (const S of V.slabs) {
    const faces = slabFaces(r, S);
    roofs.push(...faces.filter((f) => f.roof));
    const of = new Map(faces.map((f) => [f.points, f]));
    shadeFlat(m, faces.map((f) => f.points), (n, points) => {
      const f = of.get(points);
      if (f?.glint) return M_GLINT;
      if (n[1] < -0.15) return M_UNDER;
      if (!f?.roof) return n[1] > 0.45 ? M_MID : M_SIDE;
      const u = r();
      return tone(u < 0.28 ? M_BROWN : u < 0.6 ? M_MID : M_TOP, 0.85 + r() * 0.4);
    });
  }
  for (const H of V.horns) {
    const faces = hornFaces(r, H), of = new Map(faces.map((f) => [f.points, f]));
    shadeFlat(m, faces.map((f) => f.points), (n, points) => (of.get(points)?.glint ? M_GLINT : n[1] < -0.2 ? M_UNDER : n[1] > 0.4 ? M_TOP : M_SIDE));
  }
  return roofs;
}

/** One paint per face. */
function shadeFlat(m: Mesher, faces: Face[], paintOf: (n: Vec3, face: Face) => Paint): void {
  let last: Face | null = null, p: Paint = M_MID;
  shadeFaces(m, faces, (_p, n, f) => {
    if (f !== last) { last = f; p = paintOf(n, f); }
    return p;
  });
}

/** Height of the body's top surface at (x, z): where an eye sits. */
function roofHeight(roofs: readonly Facet[], x: number, z: number): number {
  let best = 0.1;
  for (const { points } of roofs) {
    const [a, b, c] = points as [Vec3, Vec3, Vec3];
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v;
    if (u < 0 || v < 0 || w < 0) continue;
    best = Math.max(best, u * a[1] + v * b[1] + w * c[1]);
  }
  return best;
}

/** One claw reaching out to +z from its root: a thick upper piece up to a knee, then a blade hooked down to a point on the ground. */
function claw(m: Mesher): void {
  const root: Vec3[] = [[-0.11, -0.08, 0], [0.11, -0.08, 0], [0, 0.09, 0]], knee: Vec3[] = [[-0.02, 0.05, 0.19], [0.12, 0.05, 0.18], [0.05, 0.16, 0.16]], tip: Vec3 = [-0.03, -0.17, 0.36];
  const faces: Face[] = [root.slice().reverse()];
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; faces.push([root[i] as Vec3, root[j] as Vec3, knee[j] as Vec3, knee[i] as Vec3]); }
  shadeFlat(m, faces, (n) => (n[1] > 0.3 ? M_TOP : n[1] > -0.3 ? M_SIDE : M_UNDER));
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; m.tri(knee[i] as Vec3, knee[j] as Vec3, tip, i === 2 ? M_GLINT : i === 0 ? M_UNDER : M_MID); }
}

/** Red points (docs/DECISIONS.md), so that a crowd at night is never taken for sparks. */
const EYE = new THREE.Color().setRGB(1, 0.2, 0.05);
/** One geometry for the claws of all shapes: they are drawn in one go. */
let claws: THREE.Mesh | null = null;

export const shard: KitModule = {
  height: 0.5,
  variants: SHAPES.length,
  build({ variant }) {
    const V = SHAPES[variant] as Shape;
    let roofs: Facet[] = [];
    const lump = group(solid('lump', (m) => (roofs = body(m, V))));
    lump.name = 'body';
    claws ??= solid('claw', claw, false);
    V.claws.forEach((c, i) => {
      const one = (claws as THREE.Mesh).clone();
      one.name = `claw${i}`;
      one.position.set(c.x, 0.17 * c.s, c.z);
      one.scale.setScalar(c.s);
      lump.add(one);
    });
    lump.add(
      glowing('eyes', (m) => {
        for (const [x, z, s] of V.eyes) m.ball(x, roofHeight(roofs, x, z) + 0.014, z, 0.066 * s, 0.036 * s, 0.05 * s, paint('#ffffff', 1), { seg: 5, rings: 3 });
      }),
    );
    const object = group(lump);
    object.userData.shape = V;
    return object;
  },
  pose(object, s, time) {
    const V = object.userData.shape as Shape;
    const id = Math.floor(s.seed);
    // `turn` counts the freeze-and-dart cycles of the walk, `tic` is a faster step for twitches.
    const turn = Math.floor(s.walked * 4.2 + hash2(id, 1, 40));
    const tic = Math.floor(time * 9 + hash2(id, 2, 40));
    let pitch = 0;
    let roll = 0;
    let rise = 0;
    let gait = 0;
    let rear = 0;
    let yaw = 0;
    if (s.act === 'walk') {
      gait = 1;
      roll = (hash2(id, turn, 7) - 0.5) * 0.26;
      pitch = hash2(id, turn, 8) < 0.4 ? -0.07 : 0.09;
      rise = pitch > 0 ? 0.025 : 0;
    } else if (s.act === 'push') {
      gait = 0.6;
      yaw = (hash2(id + 1, tic, 5) - 0.5) * 0.4;
      roll = (hash2(id + 2, tic, 5) - 0.5) * 0.2;
    } else if (s.act === 'strike') {
      // It rears back, slams forward and shakes against the wall.
      rear = s.beat < 0 ? Math.min(1, -s.beat * 2.4) : -0.5 * s.beat;
      pitch = s.beat < 0 ? -s.beat * 0.4 : -0.12 * s.beat;
      roll = s.beat > 0.15 ? (hash2(id, tic * 3, 10) - 0.5) * 0.24 : 0;
    } else if (hash2(id + 4, tic, 5) < 0.2) {
      // Stock-still, then a sudden twitch.
      yaw = (hash2(id + 1, tic, 5) - 0.5) * 0.6;
      roll = (hash2(id + 2, tic, 5) - 0.5) * 0.22;
      gait = 0.5;
    }
    const lump = part(object, 'body');
    lump.position.y = rise;
    lump.rotation.set(roll, yaw, pitch, 'YXZ');
    for (let i = 0; i < V.claws.length; i++) {
      const c = V.claws[i] as Shape['claws'][number];
      const ahead = Math.sin(c.yaw) > 0.5;
      let swing = 0;
      let lift = 0;
      if (s.act === 'walk') {
        // Two sets take turns: one reaches while the other shoves.
        const reach = ((i + turn) & 1) === 0;
        swing = reach ? 0.42 : -0.3;
        lift = reach && pitch > 0 ? 0.4 : 0;
      } else if (gait > 0) {
        const up = hash2(id * 5 + i, tic, 12) < 0.4;
        swing = (up ? 0.35 : -0.2) * gait;
        lift = up ? 0.3 * gait : 0;
      }
      if (ahead) {
        lift += rear * 0.9;
        swing += rear * 0.2;
      }
      const one = part(object, `claw${i}`);
      one.rotation.set(-lift, c.yaw + swing * (Math.cos(c.yaw) >= 0 ? 1 : -1), 0, 'YXZ');
    }
    shine(object, 'eyes', EYE, s.eyes);
  },
};
