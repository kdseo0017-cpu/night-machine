// Everything that moves on its own: otters, monsters, turrets, the mortar, the lever arm, gear in the rack,
// track treads. Each PART of a model (monster body, monster leg, otter head ...) is one instanced batch:
// 200 monsters are 3 draw calls (bodies, legs, eyes), not 200. Every frame the batches are refilled from
// the draw list; poses are plain functions of the numbers in the list (act, phase, time since a shot).
import * as THREE from 'three';
import { Mesher, lin, mul, mixc } from './geo.js';
import { WALL_H, TRACK_TOP } from './dims.js';
import { hash2 } from '../core/rng.js';

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _col = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);

class Batch {
  constructor(scene, name, geometry, material, cap, { cast = false, receive = true } = {}) {
    this.mesh = new THREE.InstancedMesh(geometry, material, cap);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = cast;
    this.mesh.receiveShadow = receive;
    this.mesh.setColorAt(0, WHITE); // allocate per-instance colours up front (the shader never changes later)
    this.mesh.count = 0;
    this.cap = cap;
    this.n = 0;
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(matrix, color = WHITE) {
    if (this.n >= this.cap) return;
    this.mesh.setMatrixAt(this.n, matrix);
    this.mesh.setColorAt(this.n, color);
    this.n++;
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

/** World matrix from position, yaw (about y), pitch (about x), roll (about z) and scale. */
function mat(out, x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(pitch, yaw, roll, 'YXZ');
  _q.setFromEuler(_e);
  return out.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
/** parent * local */
function child(parent, x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1) {
  mat(_l, x, y, z, yaw, pitch, roll, s);
  return _l.premultiply(parent);
}

// ---------------------------------------------------------------------------------------------------- models
// All models face +x and stand on y = 0. Sizes are in tiles.

const FUR = lin('#6f4b30'), FUR_D = lin('#4a3020'), CREAM = lin('#c2a47c'), NOSE = lin('#1c1512');
const DENIM = lin('#4a6a8a'), DENIM_D = lin('#35506c');
const ARMOR = lin('#667050'), ARMOR_D = lin('#414a36'), HELMET = lin('#8b9470'), STRIPE = lin('#e2d49a');
const GUN = lin('#1d1f22'), GUN_L = lin('#4b4f55');

function otterBody(combat) {
  const b = new Mesher(1.2);
  // hunched torso: the back shows behind the head when seen from above
  b.ball(-0.06, 0.3, 0, 0.2, 0.25, 0.175, FUR, {
    seg: 10, rings: 6,
    colFn: (nx, ny, nz) => {
      if (combat) return Math.abs(nz) > 0.8 ? ARMOR_D : ny > 0.55 ? ARMOR : ARMOR_D;
      if (nx > 0.55 && ny < 0.6) return CREAM; // chest
      if (Math.abs(nz) > 0.72) return FUR; // bare shoulders
      return ny > 0.2 ? DENIM : DENIM_D; // overalls: bib and back
    },
  });
  if (combat) {
    // shoulder plates and a pack with a pale stripe
    b.box(-0.02, 0.5, 0.15, 0.17, 0.06, 0.1, ARMOR, { bevel: 0.025 });
    b.box(-0.02, 0.5, -0.15, 0.17, 0.06, 0.1, ARMOR, { bevel: 0.025 });
    b.box(-0.2, 0.4, 0, 0.12, 0.2, 0.22, ARMOR_D, { bevel: 0.03 });
    b.box(-0.2, 0.505, 0, 0.06, 0.01, 0.18, STRIPE);
  } else {
    // crossed straps and a back pocket
    b.box(-0.08, 0.545, 0.07, 0.22, 0.02, 0.05, DENIM_D);
    b.box(-0.08, 0.545, -0.07, 0.22, 0.02, 0.05, DENIM_D);
    b.box(-0.2, 0.4, 0, 0.06, 0.1, 0.14, DENIM_D, { bevel: 0.02 });
  }
  // feet poke out in front
  b.ball(0.1, 0.03, 0.09, 0.08, 0.03, 0.05, FUR_D, { seg: 6, rings: 3 });
  b.ball(0.1, 0.03, -0.09, 0.08, 0.03, 0.05, FUR_D, { seg: 6, rings: 3 });
  return b.geometry();
}

function otterHead(helmet) {
  const b = new Mesher(1.2);
  b.ball(0, 0, 0, 0.155, 0.13, 0.145, FUR, { seg: 12, rings: 7, colFn: (nx, ny) => (nx > 0.5 && ny < 0.5 ? CREAM : ny > 0.6 ? mul(FUR, 1.12) : FUR) });
  b.ball(0.125, -0.005, 0, 0.085, 0.07, 0.085, CREAM, { seg: 8, rings: 5 }); // muzzle
  b.ball(0.2, 0.015, 0, 0.03, 0.026, 0.035, NOSE, { seg: 6, rings: 4 });
  b.ball(0.085, 0.085, 0.075, 0.022, 0.02, 0.022, NOSE, { seg: 5, rings: 3 });
  b.ball(0.085, 0.085, -0.075, 0.022, 0.02, 0.022, NOSE, { seg: 5, rings: 3 });
  if (helmet) {
    b.ball(-0.03, 0.035, 0, 0.18, 0.125, 0.17, HELMET, { seg: 12, rings: 5, half: true, colFn: (nx, ny, nz) => (Math.abs(nz) < 0.16 && nx < 0.75 ? STRIPE : ny > 0.5 ? HELMET : mul(HELMET, 0.75)) });
    b.cyl(-0.03, 0.035, 0, 0.19, 0.03, 12, mul(HELMET, 0.6), { cap: false });
    b.box(0.13, 0.1, 0, 0.05, 0.035, 0.12, ARMOR_D, { bevel: 0.01 }); // lamp bracket
  } else {
    b.ball(-0.05, 0.1, 0.115, 0.045, 0.04, 0.035, FUR_D, { seg: 6, rings: 4 });
    b.ball(-0.05, 0.1, -0.115, 0.045, 0.04, 0.035, FUR_D, { seg: 6, rings: 4 });
  }
  return b.geometry();
}

function otterArm() {
  const b = new Mesher(1.2), w = [1, 1, 1];
  b.cyl(0.1, 0, 0, 0.05, 0.2, 7, w, { axis: 'x', r2: 0.042 });
  b.ball(0.21, 0, 0, 0.05, 0.045, 0.05, [0.5, 0.5, 0.5], { seg: 6, rings: 4 });
  return b.geometry();
}

function otterTail() {
  const b = new Mesher(1.2);
  b.cyl(-0.2, 0, 0, 0.022, 0.4, 8, FUR, { axis: 'x', r2: 0.085 });
  b.ball(-0.4, 0, 0, 0.03, 0.022, 0.022, FUR_D, { seg: 5, rings: 3 });
  return b.geometry();
}

function rifleGeo() {
  const b = new Mesher(1.5);
  b.box(0.06, 0, 0, 0.36, 0.055, 0.05, GUN, { bevel: 0.01, bottom: true });
  b.cyl(0.34, 0.005, 0, 0.016, 0.24, 6, GUN_L, { axis: 'x' });
  b.box(-0.17, -0.012, 0, 0.14, 0.07, 0.045, lin('#5a3d28'), { bevel: 0.012, bottom: true }); // wooden stock
  b.box(0.1, 0.04, 0, 0.1, 0.03, 0.03, GUN_L);
  return b.geometry();
}

function toolGeo() {
  // watering can: body, spout, handle
  const b = new Mesher(1.5), c = lin('#6f8f7a');
  b.cyl(0, 0, 0, 0.07, 0.12, 8, c, { colTop: mul(c, 0.5) });
  b.at(0.1, 0.02, 0, 0, () => b.cyl(0, 0, 0, 0.018, 0.16, 5, c, { axis: 'x' }), 0, 0.5);
  b.box(-0.07, 0.03, 0, 0.05, 0.1, 0.02, mul(c, 0.7));
  return b.geometry();
}

const SHELL = lin('#2b2d33'), SHELL_L = lin('#4d525c'), SHELL_R = lin('#3c3136'), LEG = lin('#202227');

function monsterBody() {
  // A hunched, heavy beetle-hound: one big armoured back, a low wide head, short mandibles, a ridge of
  // pale plates down the spine. Fits a tile: 0.83 long, 0.5 wide without the legs.
  const b = new Mesher();
  b.ball(-0.07, 0.2, 0, 0.31, 0.2, 0.22, SHELL, {
    seg: 12, rings: 7,
    colFn: (nx, ny, nz) => {
      if (ny < 0.05) return mul(SHELL, 0.55);
      const band = Math.sin(nx * 7.5 + 0.6) > 0.35;
      if (ny > 0.45 && band) return SHELL_L;
      return Math.abs(nz) > 0.7 ? SHELL_R : SHELL;
    },
  });
  b.ball(0.26, 0.15, 0, 0.16, 0.115, 0.165, SHELL, { seg: 10, rings: 6, colFn: (nx, ny) => (ny > 0.6 ? SHELL_L : mul(SHELL, 0.85)) });
  for (const s of [-1, 1]) b.at(0.37, 0.1, s * 0.08, s * -0.4, () => b.cyl(0.05, 0, 0, 0.04, 0.13, 5, lin('#8d8478'), { axis: 'x', r2: 0.006 }));
  for (let i = 0; i < 4; i++) b.cyl(-0.27 + i * 0.13, 0.4 - Math.abs(i - 1.3) * 0.025, 0, 0.05, 0.11, 5, mul(SHELL_L, 1.25), { r2: 0.004 });
  return b.geometry();
}

function monsterLeg() {
  // one leg reaching out to +z from its hip at the origin: a thick thigh up and out, a shin down to the ground
  const b = new Mesher();
  b.at(0, 0, 0, 0, () => b.box(0, 0, 0.09, 0.11, 0.08, 0.2, LEG, { bottom: true }), -0.45);
  b.at(0, 0.085, 0.165, 0, () => b.box(0, 0, 0.085, 0.08, 0.06, 0.2, mul(LEG, 1.35), { bottom: true }), 1.0);
  return b.geometry();
}

function monsterEyes() {
  const b = new Mesher(), w = [1, 1, 1];
  for (const s of [-1, 1]) {
    b.ball(0.33, 0.235, s * 0.075, 0.042, 0.03, 0.04, w, { seg: 6, rings: 4 });
    b.ball(0.27, 0.25, s * 0.125, 0.022, 0.018, 0.022, w, { seg: 5, rings: 3 });
  }
  return b.geometry({ colors: false });
}

const T_STEEL = lin('#7d848b'), T_DARK = lin('#3a3f45'), T_LIGHT = lin('#aab0b5'), T_PAINT = lin('#a5852e');

function turretBase() {
  const b = new Mesher(1.2);
  b.cyl(0, 0.045, 0, 0.4, 0.09, 8, T_STEEL, { turn: Math.PI / 8, colTop: T_STEEL, smooth: false });
  b.cyl(0, 0.115, 0, 0.31, 0.05, 12, T_DARK, { colTop: T_DARK });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    b.cyl(Math.cos(a) * 0.345, 0.1, Math.sin(a) * 0.345, 0.03, 0.03, 6, T_LIGHT);
  }
  return b.geometry();
}

function turretHead() {
  const b = new Mesher(1.2);
  b.box(-0.04, 0.26, 0, 0.42, 0.24, 0.4, T_STEEL, { bevel: 0.07 });
  b.box(0.17, 0.25, 0, 0.12, 0.2, 0.44, T_DARK, { bevel: 0.04 });
  b.cyl(-0.08, 0.395, 0, 0.11, 0.03, 10, T_LIGHT, { colTop: T_LIGHT });
  b.box(-0.215, 0.33, 0, 0.09, 0.115, 0.36, T_PAINT, { bevel: 0.02 });
  for (const s of [-1, 1]) {
    b.cyl(0.34, 0.25, s * 0.085, 0.04, 0.3, 8, T_DARK, { axis: 'x' });
    b.cyl(0.47, 0.25, s * 0.085, 0.05, 0.05, 8, mul(T_DARK, 0.7), { axis: 'x' });
  }
  // searchlight pod on the left shoulder
  b.box(0.04, 0.33, -0.27, 0.2, 0.16, 0.14, T_DARK, { bevel: 0.03 });
  return b.geometry();
}

function turretLens() {
  const b = new Mesher(), w = [1, 1, 1];
  b.box(0.145, 0.33, -0.27, 0.02, 0.11, 0.1, w, { bottom: true });
  b.box(0.1, 0.413, -0.27, 0.07, 0.01, 0.08, w);
  return b.geometry({ colors: false });
}

const M_GREEN = lin('#58664f'), M_DARK = lin('#30353a');

function mortarBase() {
  const b = new Mesher(1.2);
  b.cyl(0, 0.04, 0, 0.44, 0.08, 16, M_DARK, { colTop: mul(M_DARK, 1.35) });
  b.cyl(0, 0.1, 0, 0.3, 0.05, 16, M_GREEN, { colTop: mul(M_GREEN, 0.8) });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    b.box(Math.cos(a) * 0.36, 0.1, Math.sin(a) * 0.36, 0.1, 0.05, 0.1, lin('#b98d25'), { bevel: 0.01 });
  }
  return b.geometry();
}

function mortarTube() {
  // wide stub of a tube, tilted up; its black bore is what you see from above
  const b = new Mesher(1.2);
  b.at(0, 0.22, 0, 0, () => {
    b.cyl(0.12, 0, 0, 0.2, 0.5, 14, M_GREEN, { axis: 'x', colTop: [0.01, 0.01, 0.01] });
    b.cyl(0.365, 0, 0, 0.225, 0.04, 14, M_DARK, { axis: 'x', cap: false });
    b.cyl(0.371, 0, 0, 0.14, 0.002, 12, [0.004, 0.004, 0.004], { axis: 'x' });
    b.cyl(-0.05, 0, 0, 0.225, 0.08, 14, M_DARK, { axis: 'x', cap: false });
  }, 0, 1.0);
  b.box(-0.12, 0.2, 0, 0.16, 0.2, 0.5, M_DARK, { bevel: 0.03 });
  return b.geometry();
}

function leverArm() {
  const b = new Mesher(1.5);
  b.cyl(0, 0.16, 0, 0.03, 0.32, 6, T_LIGHT);
  b.ball(0, 0.34, 0, 0.08, 0.07, 0.08, lin('#c23a22'), { seg: 8, rings: 5 });
  return b.geometry();
}

function treadPlate() {
  // one link of the track: a worn steel shoe with two grouser bars and bolt heads
  const b = new Mesher(), c = lin('#565a5f');
  b.box(0, 0.025, 0, 1, 0.05, 0.4, c, { bevel: 0.02 });
  b.box(0, 0.07, -0.1, 0.96, 0.04, 0.07, mul(c, 1.45), { bevel: 0.012 });
  b.box(0, 0.07, 0.1, 0.96, 0.04, 0.07, mul(c, 1.3), { bevel: 0.012 });
  for (const s of [-0.36, 0, 0.36]) b.box(s, 0.058, 0, 0.07, 0.02, 0.1, mul(c, 0.55));
  return b.geometry();
}

function helmetOnly() {
  const b = new Mesher(1.2);
  b.ball(0, 0, 0, 0.18, 0.125, 0.17, HELMET, { seg: 10, rings: 4, half: true, colFn: (nx, ny, nz) => (Math.abs(nz) < 0.16 ? STRIPE : ny > 0.5 ? HELMET : mul(HELMET, 0.75)) });
  return b.geometry();
}

// ---------------------------------------------------------------------------------------------------- the actors

const FUR_TINTS = [new THREE.Color(1, 1, 1), new THREE.Color(0.86, 0.8, 0.74), new THREE.Color(1.12, 1.0, 0.86), new THREE.Color(0.95, 0.88, 0.95)];
const ARM_FUR = new THREE.Color().setRGB(FUR[0], FUR[1], FUR[2]);
const ARM_ARMOR = new THREE.Color().setRGB(ARMOR_D[0] * 1.3, ARMOR_D[1] * 1.3, ARMOR_D[2] * 1.3);
const GHOST = new THREE.Color(0.75, 0.95, 1.25);

export class Actors {
  constructor(scene, mats) {
    const m = mats.m;
    const B = (name, geo, mat, cap, o) => new Batch(scene, name, geo, mat, cap, o);
    this.b = {
      otterWork: B('otterWork', otterBody(false), m.fur, 8, { cast: true }),
      otterCombat: B('otterCombat', otterBody(true), m.gear, 8, { cast: true }),
      headBare: B('headBare', otterHead(false), m.fur, 8, { cast: true }),
      headHelmet: B('headHelmet', otterHead(true), m.gear, 8, { cast: true }),
      arm: B('otterArm', otterArm(), m.fur, 16),
      tail: B('otterTail', otterTail(), m.fur, 8),
      rifle: B('rifle', rifleGeo(), m.metalIn, 16),
      helmet: B('rackHelmet', helmetOnly(), m.gear, 8),
      tool: B('tool', toolGeo(), m.metalIn, 4),
      monster: B('monsterBody', monsterBody(), m.chitin, 260, { cast: true }),
      leg: B('monsterLeg', monsterLeg(), m.chitin, 260 * 6),
      eyes: B('monsterEyes', monsterEyes(), m.eyes, 260, { receive: false }),
      tBase: B('turretBase', turretBase(), m.metalOut, 12),
      tHead: B('turretHead', turretHead(), m.metalOut, 12, { cast: true }),
      tLens: B('turretLens', turretLens(), m.lens, 12, { receive: false }),
      moBase: B('mortarBase', mortarBase(), m.metalOut, 4),
      moTube: B('mortarTube', mortarTube(), m.metalOut, 4, { cast: true }),
      lever: B('leverArm', leverArm(), m.metalIn, 2),
      tread: B('tread', treadPlate(), m.metalOut, 140),
    };
    this.eyeColor = new THREE.Color();
    this.eyeGain = 2;
  }

  setLook(look) { this.eyeGain = look.eyes; }

  sync(list, info) {
    const b = this.b;
    for (const k in b) b[k].begin();
    for (const o of list.otters) this.otter(o);
    for (const mo of list.monsters) this.monster(mo, list.time);
    for (const t of list.turrets) this.turret(t, list.time);
    // lever arm: toward the front of the machine when up, toward the rear when down
    if (info.lever) {
      const down = list.light.lever === 'down';
      b.lever.put(mat(_m, info.lever.x, 0.46, info.lever.z, 0, down ? 0.7 : -0.7));
    }
    // gear waiting in the rack (taken out when the crew is armed)
    for (const r of list.racks) for (let i = 0; i < r.kits; i++) {
      b.rifle.put(mat(_m, r.x + 0.5 + i + 0.12, 0.2, r.y + 0.52, -Math.PI / 2, 0, 0.12));
      b.helmet.put(mat(_m, r.x + 0.5 + i - 0.14, 0.15, r.y + 0.3, 0.4));
    }
    // track treads: plates that slide along the track as the machine travels
    const pitch = 0.5;
    for (const tr of info.treads) {
      const len = tr.z1 - tr.z0, n = Math.floor(len / pitch), step = len / n;
      for (let k = 0; k < n; k++) {
        const z = tr.z1 - ((((k * step + list.machine.travel) % len) + len) % len);
        b.tread.put(mat(_m, tr.cx, TRACK_TOP - 0.075, z, 0, 0, 0, tr.w, 1, 1));
      }
    }
    for (const k in b) b[k].end();
  }

  otter(o) {
    const b = this.b, combat = o.outfit === 'combat', yaw = -o.facing, t = o.phase || 0;
    const S = 1.2, y0 = o.h || 0;
    const tint = FUR_TINTS[(o.id || 0) % FUR_TINTS.length];
    let bob = Math.sin(t * 2.2) * 0.006, lean = 0, kick = 0, headPitch = 0, headYaw = 0;
    let armL = { yaw: 0.5, pitch: 0.9 }, armR = { yaw: -0.5, pitch: 0.9 }; // hanging down at the sides
    let tailYaw = Math.sin(t * 1.7) * 0.25;
    if (o.act === 'walk') {
      const w = Math.sin(t * 9);
      bob = Math.abs(w) * 0.02;
      armL = { yaw: 0.35, pitch: 0.9 - w * 0.6 };
      armR = { yaw: -0.35, pitch: 0.9 + w * 0.6 };
      tailYaw = w * 0.4;
    } else if (o.act === 'aim') {
      const s = o.sinceShot ?? -1;
      kick = s >= 0 && s < 0.12 ? (1 - s / 0.12) * 0.035 : 0;
      armL = { yaw: 0.42, pitch: 0.12 };
      armR = { yaw: -0.2, pitch: 0.2 };
      lean = 0.08;
    } else if (o.act === 'eat') {
      const w = Math.max(0, Math.sin(t * 2.6));
      armL = { yaw: 0.25, pitch: 0.5 - w * 0.5 };
      armR = { yaw: -0.3, pitch: 0.55 };
      headPitch = w * 0.25;
    } else if (o.act === 'water') {
      const w = Math.sin(t * 1.3);
      armL = { yaw: 0.1 + w * 0.25, pitch: 0.1 };
      armR = { yaw: -0.5, pitch: 0.9 };
      headYaw = w * 0.2;
    } else if (o.act === 'desk') {
      const w = Math.sin(t * 7);
      armL = { yaw: 0.3, pitch: 0.3 + Math.max(0, w) * 0.15 };
      armR = { yaw: -0.3, pitch: 0.3 + Math.max(0, -w) * 0.15 };
      headPitch = 0.1;
    } else if (o.act === 'cook') {
      const w = t * 3.2;
      armL = { yaw: 0.25 + Math.cos(w) * 0.18, pitch: 0.25 + Math.sin(w) * 0.1 };
      armR = { yaw: -0.45, pitch: 0.8 };
    }
    const base = mat(_m, o.x - Math.cos(o.facing) * kick, y0 + bob, o.y - Math.sin(o.facing) * kick, yaw, 0, lean, S).clone();
    (combat ? b.otterCombat : b.otterWork).put(base, tint);
    (combat ? b.headHelmet : b.headBare).put(child(base, 0.1, 0.57, 0, headYaw, 0, -headPitch, 1.14), tint);
    const armCol = combat ? ARM_ARMOR : _col.copy(ARM_FUR).multiply(tint);
    b.arm.put(child(base, 0.02, 0.44, 0.16, -armL.yaw, 0, -armL.pitch), armCol);
    b.arm.put(child(base, 0.02, 0.44, -0.16, -armR.yaw, 0, -armR.pitch), armCol);
    b.tail.put(child(base, -0.16, 0.07, 0, tailYaw), tint);
    if (combat) b.rifle.put(child(base, 0.24, 0.44, 0.07, 0, 0, 0));
    if (o.act === 'water') b.tool.put(child(base, 0.3, 0.4, 0.14 + Math.sin(t * 1.3) * 0.06, 0, 0, -0.5));
  }

  monster(mo, time) {
    const b = this.b, t = mo.phase || 0, yaw = -mo.facing;
    const S = (mo.size || 1) * 1.0;
    let lunge = 0, rise = 0, flat = 1, gait = 0, speed = 0, rearUp = 0, sway = 0;
    if (mo.act === 'walk') { gait = 1; speed = 11; }
    else if (mo.act === 'strike') {
      // wind up, slam into the wall, recover (mo.since = seconds since this strike began)
      const s = mo.since ?? 1;
      if (s < 0.14) { lunge = -0.05 * (s / 0.14); rearUp = s / 0.14; }
      else if (s < 0.22) { lunge = 0.13 * ((s - 0.14) / 0.08); rearUp = 1 - (s - 0.14) / 0.08; }
      else if (s < 0.45) lunge = 0.13 * (1 - (s - 0.22) / 0.23);
    } else if (mo.act === 'push') {
      // shoving the one in front: short quick scrabbles
      gait = 0.5; speed = 16;
      lunge = 0.03 + 0.03 * Math.sin(t * 7.3);
      sway = Math.sin(t * 5.1) * 0.08;
    } else if (mo.act === 'wait') { gait = 0.15; speed = 5; sway = Math.sin(t * 2.3) * 0.06; }
    else if (mo.act === 'dying') {
      const s = Math.min(1, (mo.since ?? 0) / 0.45);
      flat = 1 - s * 0.72;
      rise = -0.02 * s;
    }
    const k = hash2(mo.id, 7, 3);
    _col.setRGB(0.8 + k * 0.5, 0.8 + k * 0.45 + hash2(mo.id, 8, 3) * 0.08, 0.8 + k * 0.45 + hash2(mo.id, 9, 3) * 0.14);
    if (mo.hit > 0) _col.multiplyScalar(1 + mo.hit * 2.5);
    const fx = Math.cos(mo.facing), fz = Math.sin(mo.facing);
    const base = mat(_m, mo.x + fx * lunge, (mo.h || 0) + rise + Math.abs(Math.sin(t * speed)) * 0.012 * gait, mo.y + fz * lunge, yaw + sway, 0, rearUp * 0.22, S, S * flat, S).clone();
    b.monster.put(base, _col);
    // six legs in two tripods
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? 1 : -1, j = i % 3;
      const hipX = 0.16 - j * 0.17, spread = (1 - j) * 0.5;
      const ph = t * speed + ((i + (i < 3 ? 0 : 1)) % 2) * Math.PI;
      let swing = Math.sin(ph) * 0.38 * gait;
      let lift = Math.max(0, Math.cos(ph)) * 0.25 * gait;
      if (j === 0 && rearUp > 0) { lift += rearUp * 0.9; swing += rearUp * 0.3 * side; }
      if (mo.act === 'dying') lift = -0.5 * (1 - flat);
      const legYaw = side > 0 ? spread + swing : Math.PI - spread - swing;
      b.leg.put(child(base, hipX, 0.15, side * 0.19, legYaw, -lift), _col);
    }
    if (mo.act !== 'dying' || (mo.since ?? 0) < 0.2) {
      // eyes flicker a little; they stay visible in the dark
      const g = this.eyeGain * (0.85 + 0.15 * Math.sin(time * 6 + mo.id * 1.7));
      this.eyeColor.setRGB(1.0 * g, 0.62 * g, 0.2 * g);
      b.eyes.put(base, this.eyeColor);
    }
  }

  turret(tu, time) {
    const b = this.b, x = tu.x + 0.5, z = tu.y + 0.5, y = tu.h ?? WALL_H + 0.02;
    const tint = tu.ghost ? GHOST : WHITE;
    if (tu.kind === 'mortar') {
      b.moBase.put(mat(_m, x, y, z), tint);
      const s = tu.sinceShot ?? -1;
      const kick = s >= 0 && s < 0.3 ? (1 - s / 0.3) * 0.07 : 0;
      b.moTube.put(mat(_m, x - Math.cos(tu.aim) * kick, y + 0.06 - kick * 0.8, z - Math.sin(tu.aim) * kick, -tu.aim), tint);
      return;
    }
    b.tBase.put(mat(_m, x, y, z), tint);
    const s = tu.sinceShot ?? -1;
    const kick = s >= 0 && s < 0.09 ? (1 - s / 0.09) * 0.03 : 0;
    const head = mat(_m, x - Math.cos(tu.aim) * kick, y + 0.04, z - Math.sin(tu.aim) * kick, -tu.aim);
    b.tHead.put(head, tint);
    const on = tu.on ? 3.2 : 0.03;
    this.eyeColor.setRGB(1.0 * on, 0.86 * on, 0.62 * on);
    b.tLens.put(head, this.eyeColor);
  }
}
