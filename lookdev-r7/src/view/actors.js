// Everything that moves on its own: otters, monsters, turrets, the mortar, the lever arm, gear in the rack
// (the track pods are in pods.js). Each PART of a model (monster body, monster claw, otter head ...) is one instanced batch:
// 200 monsters are 6 draw calls (four body shapes, claws, eyes), not 200. Poses are plain functions of the
// numbers in the draw list (act, phase, time since a shot); nothing is allocated per frame.
//
// Two grammars meet here (docs/ART_DIRECTION.md):
//   otters, turrets, tools  round and chunky, clean colours, a little shine
//   monsters                lopsided lumps of broken stone with bent claws, fully matte; only the eyes give light
import * as THREE from 'three';
import { Mesher, paint, tone, shardFaces, addFaces } from './geo.js';
import { Batch } from './batch.js';
import { WALL_H } from './dims.js';
import { hash2, rng } from '../core/rng.js';

const _m = new THREE.Matrix4(), _base = new THREE.Matrix4(), _head = new THREE.Matrix4(), _l = new THREE.Matrix4();
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _col = new THREE.Color(), _eye = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);

/** World matrix from position, yaw (about y), pitch (about x), roll (about z) and scale. */
function mat(out, x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(pitch, yaw, roll, 'YXZ');
  _q.setFromEuler(_e);
  return out.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
/** out = parent * local */
function child(out, parent, x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1) {
  mat(_l, x, y, z, yaw, pitch, roll, s);
  return out.multiplyMatrices(parent, _l);
}

// ---------------------------------------------------------------------------------------------------- models
// All models face +x and stand on y = 0. Sizes are in tiles.

const FUR = paint('#8c5c38', 0.85), FUR_D = paint('#5e3b24', 0.85), CREAM = paint('#e0c095', 0.85), NOSE = paint('#1c1512', 0.5);
const DENIM = paint('#3f80ca', 0.8), DENIM_D = paint('#2f62a0', 0.8), BRASS = paint('#e0b040', 0.4, 0.5);
const ARMOR = paint('#62803f', 0.55), ARMOR_D = paint('#45592f', 0.6), HELMET = paint('#7f9d50', 0.42), STRIPE = paint('#f4e6a4', 0.5);
const GUN = paint('#26282c', 0.4, 0.5), GUN_L = paint('#5a5f66', 0.35, 0.6), STOCK = paint('#8a5a34', 0.7);

function otterBody(combat) {
  const b = new Mesher();
  // hunched torso: the back shows behind the head when seen from above
  b.ball(-0.06, 0.3, 0, 0.2, 0.25, 0.175, FUR, {
    seg: 12, rings: 7,
    paintFn: (nx, ny, nz) => {
      if (combat) return Math.abs(nz) > 0.8 ? ARMOR_D : ny > 0.55 ? ARMOR : ARMOR_D;
      if (nx > 0.55 && ny < 0.6) return CREAM; // chest
      if (Math.abs(nz) > 0.72) return FUR; // bare shoulders
      return ny > 0.2 ? DENIM : DENIM_D; // overalls: bib and back
    },
  });
  if (combat) {
    // shoulder plates and a pack with a pale stripe
    b.box(-0.02, 0.5, 0.15, 0.18, 0.07, 0.11, ARMOR);
    b.box(-0.02, 0.5, -0.15, 0.18, 0.07, 0.11, ARMOR);
    b.box(-0.2, 0.4, 0, 0.13, 0.22, 0.24, ARMOR_D);
    b.box(-0.2, 0.516, 0, 0.07, 0.012, 0.19, STRIPE, { bevel: 0 });
  } else {
    // crossed straps with brass buckles and a back pocket
    b.box(-0.08, 0.548, 0.07, 0.22, 0.025, 0.055, DENIM_D);
    b.box(-0.08, 0.548, -0.07, 0.22, 0.025, 0.055, DENIM_D);
    b.box(0.03, 0.545, 0.07, 0.04, 0.03, 0.06, BRASS);
    b.box(0.03, 0.545, -0.07, 0.04, 0.03, 0.06, BRASS);
    b.box(-0.2, 0.4, 0, 0.07, 0.11, 0.15, DENIM_D);
  }
  // feet poke out in front
  b.ball(0.1, 0.03, 0.09, 0.08, 0.03, 0.05, FUR_D, { seg: 6, rings: 3 });
  b.ball(0.1, 0.03, -0.09, 0.08, 0.03, 0.05, FUR_D, { seg: 6, rings: 3 });
  return b.geometry();
}

function otterHead(helmet) {
  const b = new Mesher();
  const top = tone(FUR, 1.12);
  b.ball(0, 0, 0, 0.155, 0.13, 0.145, FUR, { seg: 12, rings: 7, paintFn: (nx, ny) => (nx > 0.5 && ny < 0.5 ? CREAM : ny > 0.6 ? top : FUR) });
  b.ball(0.125, -0.005, 0, 0.085, 0.07, 0.085, CREAM, { seg: 8, rings: 5 }); // muzzle
  b.ball(0.2, 0.015, 0, 0.03, 0.026, 0.035, NOSE, { seg: 6, rings: 4 });
  b.ball(0.085, 0.085, 0.075, 0.022, 0.02, 0.022, NOSE, { seg: 5, rings: 3 });
  b.ball(0.085, 0.085, -0.075, 0.022, 0.02, 0.022, NOSE, { seg: 5, rings: 3 });
  if (helmet) {
    const dark = tone(HELMET, 0.72);
    b.ball(-0.03, 0.035, 0, 0.18, 0.125, 0.17, HELMET, { seg: 12, rings: 5, half: true, paintFn: (nx, ny, nz) => (Math.abs(nz) < 0.16 && nx < 0.75 ? STRIPE : ny > 0.5 ? HELMET : dark) });
    b.cyl(-0.03, 0.035, 0, 0.19, 0.03, 12, tone(HELMET, 0.6), { cap: false });
    b.box(0.13, 0.1, 0, 0.05, 0.04, 0.12, ARMOR_D);
  } else {
    b.ball(-0.05, 0.1, 0.115, 0.045, 0.04, 0.035, FUR_D, { seg: 6, rings: 4 });
    b.ball(-0.05, 0.1, -0.115, 0.045, 0.04, 0.035, FUR_D, { seg: 6, rings: 4 });
  }
  return b.geometry();
}

function otterArm() {
  // white: the batch tints it (fur or sleeve)
  const b = new Mesher(), w = paint([1, 1, 1], 0.8), paw = paint([0.5, 0.5, 0.5], 0.8);
  b.cyl(0.1, 0, 0, 0.05, 0.2, 8, w, { axis: 'x', r2: 0.042, cap: false });
  b.ball(0.21, 0, 0, 0.05, 0.045, 0.05, paw, { seg: 6, rings: 4 });
  return b.geometry();
}

function otterTail() {
  const b = new Mesher();
  // thick at the root, short, with a round tip (an otter's rudder, not a rat's tail)
  b.cyl(-0.15, 0, 0, 0.05, 0.3, 8, FUR, { axis: 'x', r2: 0.1, cap: false });
  b.ball(-0.3, 0, 0, 0.058, 0.048, 0.05, FUR_D, { seg: 6, rings: 4 });
  return b.geometry();
}

function rifleGeo() {
  const b = new Mesher();
  b.box(0.06, 0, 0, 0.36, 0.06, 0.055, GUN, { bottom: true });
  b.cyl(0.34, 0.005, 0, 0.018, 0.24, 6, GUN_L, { axis: 'x' });
  b.box(-0.17, -0.012, 0, 0.14, 0.075, 0.05, STOCK, { bottom: true });
  b.box(0.1, 0.042, 0, 0.1, 0.03, 0.035, GUN_L);
  return b.geometry();
}

function toolGeo() {
  // watering can: body, spout, handle
  const b = new Mesher(), c = paint('#35b8a6', 0.4);
  b.cyl(0, 0, 0, 0.075, 0.13, 10, c, { top: tone(c, 0.45) });
  b.at(0.1, 0.02, 0, 0, () => b.cyl(0, 0, 0, 0.02, 0.16, 6, c, { axis: 'x' }), 0, 0.5);
  b.box(-0.075, 0.03, 0, 0.05, 0.1, 0.025, tone(c, 0.7));
  return b.geometry();
}

function helmetOnly() {
  const b = new Mesher(), dark = tone(HELMET, 0.72);
  b.ball(0, 0, 0, 0.18, 0.125, 0.17, HELMET, { seg: 10, rings: 4, half: true, paintFn: (nx, ny, nz) => (Math.abs(nz) < 0.16 ? STRIPE : ny > 0.5 ? HELMET : dark) });
  return b.geometry();
}

// ---- monsters (round 5): they act like a swarm of insects but must not look like one. A body is a solid,
// lopsided lump of broken slate and obsidian with three to five bent claws and thorns of different lengths; there
// is no head-thorax-abdomen and no tidy row of six legs. Fully matte charcoal and dark brown. A few narrow ridge
// facets are a little glassy (never wet), so a searchlight sweeping the crowd or a blast makes the whole crowd flash.
const M_TOP = paint('#5d5953', 1), M_MID = paint('#46423c', 1), M_SIDE = paint('#2a2725', 1), M_UNDER = paint('#0f0e0d', 1), M_BROWN = paint('#57463a', 1);
// the glassy ridges: dark like the rest until a light hits them at the right angle, then a broad dull flash
const M_GLINT = paint('#8a8782', 0.5, 1);
const TAU = Math.PI * 2;

/**
 * The shapes of the basic monster. To add one, add an entry:
 *   slabs   the broken pieces that fuse into the body: [x, z, turn, radius x, radius z, corners, rim height, peak height]
 *   horns   bent thorns on the back: [base x y z, thickness, bend x y z, tip x y z]
 *   claws   where the claws sit: yaw 0 = straight out to one side (+z), pi / 2 = forward, pi = the other side; s = length
 *   eyes    [x, z, size]: they sit on the surface, the height is found from the body
 * Everything must stay inside one tile: slabs within 0.32 of the middle, claw tips and horn tips within 0.5.
 */
const MONSTERS = [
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
function slabFaces(r, [x, z, turn, rx, rz, n, edge, top]) {
  const ct = Math.cos(turn), st = Math.sin(turn);
  const P = (lx, y, lz) => [x + lx * ct - lz * st, y, z + lx * st + lz * ct];
  const rim = [], sh = [], base = [];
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
  const faces = [], roof = (f) => { f.roof = true; faces.push(f); };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (near[i] === near[j]) roof([rim[i], rim[j], near[i]]);
    else { roof([rim[i], rim[j], near[j]]); roof([rim[i], near[j], near[i]]); }
    const chamfer = [rim[i], rim[j], sh[j], sh[i]];
    chamfer.glint = r() < 0.5;
    faces.push(chamfer, [sh[i], sh[j], base[j], base[i]]);
  }
  faces.push(base.slice());
  return faces;
}

/** A bent thorn: a three-sided root, a thinner bend, a point. One flank is glassy. */
function hornFaces(r, [x, y, z, rad, mx, my, mz, tx, ty, tz]) {
  const t0 = r() * TAU;
  const ring = (cx, cy, cz, rr, turn) => [0, 1, 2].map((i) => [cx + Math.cos(turn + (i * TAU) / 3) * rr, cy, cz + Math.sin(turn + (i * TAU) / 3) * rr]);
  const a = ring(x, y - 0.08, z, rad * 1.15, t0), m = ring(mx, my, mz, rad * 0.55, t0 + 0.3), tip = [tx, ty, tz], faces = [];
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, side = [a[i], a[j], m[j], m[i]], point = [m[i], m[j], tip];
    side.glint = point.glint = i === 0;
    faces.push(side, point);
  }
  return faces;
}

function monsterBody(V) {
  const r = rng(V.seed), b = new Mesher();
  // fracture faces: slanted tops in a few stone tones (some brown), darker flanks, near-black undersides
  const facePaint = (nx, ny, nz, f) => {
    if (f.glint) return M_GLINT;
    if (ny < -0.15) return M_UNDER;
    if (!f.roof) return ny > 0.45 ? M_MID : M_SIDE;
    const u = r();
    return tone(u < 0.28 ? M_BROWN : u < 0.6 ? M_MID : M_TOP, 0.85 + r() * 0.4);
  };
  V.roofs = [];
  for (const S of V.slabs) {
    const faces = slabFaces(r, S);
    for (const f of faces) if (f.roof) V.roofs.push(f);
    addFaces(b, faces, null, { paintFn: facePaint });
  }
  for (const H of V.horns) addFaces(b, hornFaces(r, H), null, { paintFn: (nx, ny, nz, f) => (f.glint ? M_GLINT : ny < -0.2 ? M_UNDER : ny > 0.4 ? M_TOP : M_SIDE) });
  return b.geometry();
}

/** Height of the body's top surface at (x, z): where an eye sits. */
function roofHeight(V, x, z) {
  let best = 0.1;
  for (const [a, b, c] of V.roofs) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v;
    if (u < 0 || v < 0 || w < 0) continue;
    best = Math.max(best, u * a[1] + v * b[1] + w * c[1]);
  }
  return best;
}

function monsterClaw() {
  // one claw reaching out to +z from its root at the origin: a thick upper piece up to a knee, then a blade hooked
  // down and sideways to a point on the ground. The body picks its place, direction and length.
  const b = new Mesher();
  const root = [[-0.11, -0.08, 0], [0.11, -0.08, 0], [0, 0.09, 0]], knee = [[-0.02, 0.05, 0.19], [0.12, 0.05, 0.18], [0.05, 0.16, 0.16]], tip = [-0.03, -0.17, 0.36];
  const faces = [root.slice().reverse()];
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; faces.push([root[i], root[j], knee[j], knee[i]]); }
  addFaces(b, faces, null, { paintFn: (nx, ny) => (ny > 0.3 ? M_TOP : ny > -0.3 ? M_SIDE : M_UNDER) });
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; b.tri(knee[i], knee[j], tip, i === 2 ? M_GLINT : i === 0 ? M_UNDER : M_MID); }
  return b.geometry();
}

function monsterEye() {
  // one faceted bead; unlit, so the eyes are the only thing of a monster that shows outside the light
  const b = new Mesher(), w = paint([1, 1, 1]);
  b.ball(0, 0, 0, 0.05, 0.03, 0.034, w, { seg: 4, rings: 2 });
  return b.geometry({ colors: false, mat: false, normals: false });
}

// ---- turrets
const T_BODY = paint('#e2a726', 0.45, 0.1), T_STEEL = paint('#7c848e', 0.4, 0.4), T_DARK = paint('#3b4047', 0.45, 0.4), T_LIGHT = paint('#b2b9c1', 0.32, 0.5);

function turretBase(b = new Mesher()) {
  b.cyl(0, 0.05, 0, 0.42, 0.1, 8, T_STEEL, { turn: Math.PI / 8, smooth: false });
  b.cyl(0, 0.13, 0, 0.31, 0.06, 14, T_DARK);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    b.cyl(Math.cos(a) * 0.35, 0.115, Math.sin(a) * 0.35, 0.035, 0.035, 6, T_LIGHT);
  }
  return b;
}

function turretHead(b = new Mesher()) {
  b.box(-0.04, 0.27, 0, 0.44, 0.26, 0.42, T_BODY);
  b.box(0.17, 0.26, 0, 0.14, 0.2, 0.46, T_DARK);
  b.cyl(-0.08, 0.415, 0, 0.11, 0.04, 10, T_LIGHT);
  b.box(-0.22, 0.34, 0, 0.1, 0.13, 0.38, T_DARK);
  for (const s of [-1, 1]) {
    b.cyl(0.36, 0.26, s * 0.09, 0.045, 0.32, 8, T_DARK, { axis: 'x' });
    b.cyl(0.5, 0.26, s * 0.09, 0.058, 0.06, 8, T_STEEL, { axis: 'x' });
  }
  // searchlight pod on the left shoulder
  b.box(0.04, 0.35, -0.27, 0.22, 0.18, 0.16, T_DARK);
  return b;
}
/** The whole basic turret as one shape: the hologram shown while a turret is being placed. */
export function ghostTurret() {
  const b = turretBase();
  b.at(0, 0.05, 0, 0, () => turretHead(b));
  return b.geometry({ colors: false, mat: false });
}

function turretLens() {
  const b = new Mesher(), w = paint([1, 1, 1]);
  b.box(0.155, 0.35, -0.27, 0.02, 0.13, 0.12, w, { bevel: 0, bottom: true });
  b.box(0.1, 0.443, -0.27, 0.1, 0.01, 0.1, w, { bevel: 0 });
  return b.geometry({ colors: false, mat: false, normals: false });
}

const M_GREEN = paint('#5d8a4f', 0.5, 0.1), M_DARK = paint('#31363c', 0.5, 0.4), M_BORE = paint([0.004, 0.004, 0.004], 1), M_RIM = paint('#c9cfc0', 0.5, 0.3);

function mortarBase() {
  // a round turntable that fills its wall tile: from above the mortar is "the round one"
  const b = new Mesher();
  b.cyl(0, 0.05, 0, 0.47, 0.1, 20, M_DARK, { top: tone(M_DARK, 1.35) });
  b.cyl(0, 0.125, 0, 0.35, 0.07, 20, M_GREEN, { top: tone(M_GREEN, 0.85) });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    b.cyl(Math.cos(a) * 0.41, 0.105, Math.sin(a) * 0.41, 0.035, 0.03, 6, T_LIGHT);
  }
  return b.geometry();
}

function mortarRing() {
  // the power ring on the turntable: dark copper when off, glowing like the power lines when the lever is down
  const b = new Mesher(), w = paint([1, 1, 1]), n = 24, r0 = 0.36, r1 = 0.425, y = 0.104;
  for (let i = 0; i < n; i++) {
    if (i % 6 === 5) continue; // four gaps: a dashed ring reads as "powered device", not as a lamp
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    b.quad([Math.cos(a1) * r0, y, Math.sin(a1) * r0], [Math.cos(a1) * r1, y, Math.sin(a1) * r1], [Math.cos(a0) * r1, y, Math.sin(a0) * r1], [Math.cos(a0) * r0, y, Math.sin(a0) * r0], [0, 1, 0], w);
  }
  return b.geometry({ colors: false, mat: false, normals: false });
}

function mortarTube() {
  // a short, very thick barrel tilted up: from above you look into its pale-rimmed black mouth
  const b = new Mesher();
  b.at(0, 0.27, 0, 0, () => {
    b.cyl(0.13, 0, 0, 0.25, 0.6, 18, M_GREEN, { axis: 'x', top: M_RIM, bevel: 0.06 });
    b.cyl(0.432, 0, 0, 0.16, 0.004, 16, M_BORE, { axis: 'x', bevel: 0 });
    b.cyl(-0.08, 0, 0, 0.28, 0.13, 18, M_DARK, { axis: 'x', cap: false });
    b.cyl(0.27, 0, 0, 0.265, 0.05, 18, M_DARK, { axis: 'x', cap: false });
  }, 0, 1.0);
  b.box(-0.15, 0.22, 0, 0.2, 0.26, 0.62, M_DARK);
  return b.geometry();
}

function leverArm() {
  const b = new Mesher();
  b.cyl(0, 0.17, 0, 0.035, 0.34, 8, T_LIGHT);
  b.ball(0, 0.37, 0, 0.09, 0.08, 0.09, paint('#e0412a', 0.35), { seg: 10, rings: 6 });
  return b.geometry();
}

// ---------------------------------------------------------------------------------------------------- the actors

const FUR_TINTS = [new THREE.Color(1, 1, 1), new THREE.Color(0.84, 0.78, 0.72), new THREE.Color(1.14, 1.0, 0.84), new THREE.Color(0.95, 0.86, 0.94)];
const ARM_FUR = new THREE.Color().setRGB(FUR.c[0], FUR.c[1], FUR.c[2]);
const ARM_ARMOR = new THREE.Color().setRGB(ARMOR.c[0], ARMOR.c[1], ARMOR.c[2]);
const EYE = new THREE.Color().setRGB(1.0, 0.42, 0.14);
const LENS = new THREE.Color().setRGB(1.0, 0.9, 0.7);
const POWER = new THREE.Color().setRGB(1.0, 0.42, 0.1); // the orange of the power lines

export class Actors {
  constructor(scene, mats) {
    const B = (name, geo, mat, cap, o) => new Batch(scene, name, geo, mat, cap, o);
    const S = mats.solid;
    this.b = {
      otterWork: B('otterWork', otterBody(false), S, 8, { cast: true }),
      otterCombat: B('otterCombat', otterBody(true), S, 8, { cast: true }),
      headBare: B('headBare', otterHead(false), S, 8, { cast: true }),
      headHelmet: B('headHelmet', otterHead(true), S, 8, { cast: true }),
      arm: B('otterArm', otterArm(), S, 16),
      tail: B('otterTail', otterTail(), S, 8),
      rifle: B('rifle', rifleGeo(), S, 16),
      tool: B('tool', toolGeo(), S, 4),
      claw: B('monsterClaw', monsterClaw(), S, 1024),
      eyes: B('monsterEyes', monsterEye(), mats.unlit, 640, { receive: false, order: 3 }),
      tHead: B('turretHead', turretHead().geometry(), S, 8, { cast: true }),
      tLens: B('turretLens', turretLens(), mats.unlit, 8, { receive: false }),
      moTube: B('mortarTube', mortarTube(), S, 4, { cast: true }),
      moRing: B('mortarRing', mortarRing(), mats.unlit, 4, { receive: false }),
      lever: B('leverArm', leverArm(), S, 2),
      // parts that almost never change: refilled only when their key changes
      tBase: B('turretBase', turretBase().geometry(), S, 8),
      moBase: B('mortarBase', mortarBase(), S, 4),
      rackRifle: B('rackRifle', rifleGeo(), S, 16),
      rackHelmet: B('rackHelmet', helmetOnly(), S, 16),
    };
    this.bodies = MONSTERS.map((V, i) => B(`monsterBody${i}`, monsterBody(V), S, 64, { cast: true }));
    for (const V of MONSTERS) for (const e of V.eyes) e[3] = roofHeight(V, e[0], e[1]) + 0.012;
    this.live = ['otterWork', 'otterCombat', 'headBare', 'headHelmet', 'arm', 'tail', 'rifle', 'tool', 'claw', 'eyes', 'tHead', 'tLens', 'moTube', 'moRing'].map((k) => this.b[k]).concat(this.bodies);
    this.eyeGain = 2;
    this.monsters = 0;
    this.mapRef = null;
  }

  sync(list, info, tier, shock) {
    this.shock = shock; // round 7: who the shock fronts are passing right now (looks only)
    const b = this.b;
    this.eyeGain = tier.eyes;
    for (const x of this.live) x.begin();
    for (const o of list.otters) this.otter(o);
    for (const mo of list.monsters) this.monster(mo, list.time);
    this.monsters = list.monsters.length;
    if (list.map !== this.mapRef) {
      // a new map: the parts that are filled only on change have to be filled again
      this.mapRef = list.map;
      b.tBase.key = b.lever.key = b.rackRifle.key = null;
    }
    let tk = 1;
    for (const t of list.turrets) if (!t.ghost) { this.turret(t); tk = (tk * 31 + t.x * 7 + t.y * 3 + (t.kind === 'mortar' ? 1 : 0)) % 1000003; }
    for (const x of this.live) x.end();

    if (!b.tBase.same(tk)) {
      b.tBase.begin(); b.moBase.begin();
      for (const t of list.turrets) if (!t.ghost) (t.kind === 'mortar' ? b.moBase : b.tBase).put(mat(_m, t.x + 0.5, WALL_H + 0.02, t.y + 0.5));
      b.tBase.end(); b.moBase.end();
    }
    // lever arm: toward the front of the machine when up, toward the rear when down
    if (info.lever && !b.lever.same(list.light.leverPos)) {
      b.lever.begin();
      b.lever.put(mat(_m, info.lever.x, 0.5, info.lever.z, 0, -0.7 + 1.4 * list.light.leverPos));
      b.lever.end();
    }
    // gear waiting in the rack (taken out when the crew is armed)
    let kits = 0;
    for (const r of list.racks) kits = kits * 8 + r.kits;
    if (!b.rackRifle.same(kits)) {
      b.rackRifle.begin(); b.rackHelmet.begin();
      for (const r of list.racks) for (let i = 0; i < r.kits; i++) {
        b.rackRifle.put(mat(_m, r.x + 0.5 + i + 0.13, 0.22, r.y + 0.54, -Math.PI / 2, 0, 0.12));
        b.rackHelmet.put(mat(_m, r.x + 0.5 + i - 0.14, 0.17, r.y + 0.32, 0.4));
      }
      b.rackRifle.end(); b.rackHelmet.end();
    }
  }

  otter(o) {
    const b = this.b, combat = o.outfit === 'combat', yaw = -o.facing, t = o.phase;
    const S = 1.2, tint = FUR_TINTS[o.id % FUR_TINTS.length];
    let bob = Math.sin(t * 2.2) * 0.006, lean = 0, kick = 0, headPitch = 0, headYaw = 0;
    let lYaw = 0.5, lPitch = 0.9, rYaw = -0.5, rPitch = 0.9; // arms hanging at the sides
    let tailYaw = Math.sin(t * 1.7) * 0.25;
    if (o.act === 'walk') {
      const w = Math.sin(t * 9);
      bob = Math.abs(w) * 0.02;
      lYaw = 0.35; lPitch = 0.9 - w * 0.6; rYaw = -0.35; rPitch = 0.9 + w * 0.6;
      tailYaw = w * 0.4;
    } else if (o.act === 'aim') {
      const s = o.sinceShot;
      kick = s >= 0 && s < 0.12 ? (1 - s / 0.12) * 0.035 : 0;
      lYaw = 0.42; lPitch = 0.12; rYaw = -0.2; rPitch = 0.2;
      lean = 0.08;
    } else if (o.act === 'eat') {
      const w = Math.max(0, Math.sin(t * 2.6));
      lYaw = 0.25; lPitch = 0.5 - w * 0.5; rYaw = -0.3; rPitch = 0.55;
      headPitch = w * 0.25;
    } else if (o.act === 'water') {
      const w = Math.sin(t * 1.3);
      lYaw = 0.1 + w * 0.25; lPitch = 0.1;
      headYaw = w * 0.2;
    } else if (o.act === 'desk') {
      const w = Math.sin(t * 7);
      lYaw = 0.3; lPitch = 0.3 + Math.max(0, w) * 0.15; rYaw = -0.3; rPitch = 0.3 + Math.max(0, -w) * 0.15;
      headPitch = 0.1;
    } else if (o.act === 'cook') {
      const w = t * 3.2;
      lYaw = 0.25 + Math.cos(w) * 0.18; lPitch = 0.25 + Math.sin(w) * 0.1; rYaw = -0.45; rPitch = 0.8;
    } else if (o.act === 'pull') {
      // both paws on the lever
      lYaw = 0.2; lPitch = 0.15; rYaw = -0.2; rPitch = 0.15;
      lean = 0.1;
    }
    const F = this.shock.flinch(o.x, o.y);
    if (F.k > 0) { bob -= 0.05 * F.k; lean += 0.22 * F.k; headPitch += 0.35 * F.k; tailYaw += 0.8 * F.k * Math.sin(t * 40); } // ducks
    mat(_base, o.x - Math.cos(o.facing) * kick + F.x * 0.1, o.h + bob, o.y - Math.sin(o.facing) * kick + F.z * 0.1, yaw, 0, lean, S);
    (combat ? b.otterCombat : b.otterWork).put(_base, tint);
    (combat ? b.headHelmet : b.headBare).put(child(_m, _base, 0.1, 0.57, 0, headYaw, 0, -headPitch, 1.14), tint);
    const armCol = combat ? ARM_ARMOR : _col.copy(ARM_FUR).multiply(tint);
    b.arm.put(child(_m, _base, 0.02, 0.44, 0.16, -lYaw, 0, -lPitch), armCol);
    b.arm.put(child(_m, _base, 0.02, 0.44, -0.16, -rYaw, 0, -rPitch), armCol);
    b.tail.put(child(_m, _base, -0.16, 0.07, 0, tailYaw), tint);
    if (combat) b.rifle.put(child(_m, _base, 0.24, 0.44, 0.07));
    if (o.act === 'water') b.tool.put(child(_m, _base, 0.3, 0.4, 0.14 + Math.sin(t * 1.3) * 0.06, 0, 0, -0.5));
  }

  monster(mo, time) {
    const b = this.b, t = mo.phase, S = mo.size, kind = mo.id % MONSTERS.length, V = MONSTERS[kind];
    // Stop-motion: the pose changes in steps and holds in between, never in a smooth swing. `cyc` counts the
    // freeze-and-dart cycles of the walk (the stage moves the body the same way), `q` is a faster step for twitches.
    const cyc = Math.floor(t * 3), q = Math.floor(t * 9), hb = mo.id * 7;
    let yaw = -mo.facing, pitch = 0, roll = 0, lunge = 0, rise = 0, gait = 0, rear = 0, jx = 0, jz = 0, squash = 1;
    if (mo.act === 'walk') {
      gait = 1;
      if (mo.pause) pitch = -0.07; // crouched, frozen
      else { yaw += (hash2(mo.id, cyc, 6) - 0.5) * 0.36; roll = (hash2(mo.id, cyc, 7) - 0.5) * 0.26; pitch = 0.09; rise = 0.025; } // thrown forward
    } else if (mo.act === 'push') {
      // shoving the one in front: quick scrabbling snaps
      gait = 0.6;
      yaw += (hash2(hb + 1, q, 5) - 0.5) * 0.4; roll = (hash2(hb + 2, q, 5) - 0.5) * 0.2; lunge = 0.02 + 0.05 * hash2(hb + 3, q, 5);
    } else if (mo.act === 'wait') {
      // stock-still, then a sudden twitch to a new angle
      if (hash2(hb + 4, q, 5) < 0.22) { yaw += (hash2(hb + 1, q, 5) - 0.5) * 0.6; roll = (hash2(hb + 2, q, 5) - 0.5) * 0.22; gait = 0.5; }
    } else if (mo.act === 'strike') {
      // rear back, slam into the wall, and shake against it (mo.since = seconds since this strike began)
      const s = mo.since;
      if (s < 0.14) { lunge = -0.06; rear = 1; pitch = 0.16; }
      else if (s < 0.2) { lunge = 0.14; rear = -0.4; pitch = -0.1; }
      else if (s < 0.42) {
        const f = Math.floor(time * 30), k = 1 - (s - 0.2) / 0.22;
        lunge = 0.13; rear = -0.4;
        jx = (hash2(mo.id, f, 8) - 0.5) * 0.05 * k; jz = (hash2(mo.id, f, 9) - 0.5) * 0.05 * k; roll = (hash2(mo.id, f, 10) - 0.5) * 0.24 * k;
      } else lunge = 0.04;
    } else if (mo.act === 'dying') {
      // one frame of recoil before it breaks apart (the fragments and the ash are drawn by the effects)
      roll = (hash2(mo.id, 1, 11) - 0.5) * 0.8; squash = 0.8; rise = 0.05;
    }
    // matte albedo only: a hit shows as a paler body, never as a glow; some are greyer, some browner
    const k = (0.84 + hash2(mo.id, 7, 3) * 0.4) * (1 + mo.hit * 1.4), warm = (hash2(mo.id, 9, 3) - 0.4) * 0.22;
    _col.setRGB(k * (1 + warm), k, k * (1 - warm));
    const fx = Math.cos(mo.facing), fz = Math.sin(mo.facing);
    const F = this.shock.flinch(mo.x, mo.y);
    if (F.k > 0) { jx += F.x * 0.3; jz += F.z * 0.3; squash *= 1 - 0.28 * F.k; roll += (hash2(mo.id, 3, 12) - 0.5) * 0.7 * F.k; pitch += 0.12 * F.k; } // pressed down and shoved
    mat(_base, mo.x + fx * lunge + jx, mo.h + rise, mo.y + fz * lunge + jz, yaw, roll, pitch, S, S * squash, S);
    this.bodies[kind].put(_base, _col);
    for (let i = 0; i < V.claws.length; i++) {
      const c = V.claws[i], fwd = Math.cos(c.yaw), ahead = Math.sin(c.yaw) > 0.5;
      let swing = 0, lift = 0;
      if (gait > 0) {
        // two sets take turns: one reaches while the other shoves; in the freeze every claw is planted
        const reach = ((i + cyc) & 1) === 0;
        if (mo.act === 'walk') { swing = (reach ? 0.42 : -0.3) * (mo.pause ? 0.6 : 1); lift = reach && !mo.pause ? 0.4 : 0; }
        else { const up = hash2(mo.id * 5 + i, q, 12) < 0.4; swing = (up ? 0.35 : -0.2) * gait; lift = up ? 0.3 * gait : 0; }
      }
      if (rear !== 0 && ahead) { lift += rear * 0.9; swing += rear * 0.2; }
      b.claw.put(child(_m, _base, c.x, 0.17 * c.s, c.z, c.yaw + swing * (fwd >= 0 ? 1 : -1), -lift, 0, c.s), _col);
    }
    if (this.eyeGain > 0) {
      const g = this.eyeGain * (0.85 + 0.15 * Math.sin(time * 6 + mo.id * 1.7));
      _eye.copy(EYE).multiplyScalar(g);
      for (const e of V.eyes) b.eyes.put(child(_m, _base, e[0], e[3], e[1], 0, 0, 0, e[2]), _eye);
    }
  }

  turret(tu) {
    const b = this.b, x = tu.x + 0.5, z = tu.y + 0.5, y = WALL_H + 0.02, s = tu.sinceShot;
    if (tu.kind === 'mortar') {
      // recoil: the barrel is slammed back and down, then creeps forward again
      const kick = s >= 0 && s < 0.55 ? (s < 0.05 ? s / 0.05 : (1 - (s - 0.05) / 0.5) ** 2) * 0.17 : 0;
      b.moTube.put(mat(_m, x - Math.cos(tu.aim) * kick, y + 0.07 - kick * 0.45, z - Math.sin(tu.aim) * kick, -tu.aim));
      b.moRing.put(mat(_m, x, y, z, 0), _eye.copy(POWER).multiplyScalar(tu.on ? 2.4 : 0.035));
      return;
    }
    const kick = s >= 0 && s < 0.09 ? (1 - s / 0.09) * 0.03 : 0;
    mat(_head, x - Math.cos(tu.aim) * kick, y + 0.05, z - Math.sin(tu.aim) * kick, -tu.aim);
    b.tHead.put(_head);
    const on = tu.on ? 4.5 : 0.02;
    b.tLens.put(_head, _eye.copy(LENS).multiplyScalar(on));
  }
}
