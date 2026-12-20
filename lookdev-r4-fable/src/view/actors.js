// Everything that moves on its own: otters, monsters, turrets, the mortar, the lever arm, gear in the rack,
// track treads. Each PART of a model (monster body, monster leg, otter head ...) is one instanced batch:
// 200 monsters are 5 draw calls (three body shapes, legs, eyes), not 200. Poses are plain functions of the
// numbers in the draw list (act, phase, time since a shot); nothing is allocated per frame.
//
// Two grammars meet here (docs/ART_DIRECTION.md):
//   otters, turrets, tools  round and chunky, clean colours, a little shine
//   monsters                pointed broken shards, fully matte, near black; only the eyes give light
import * as THREE from 'three';
import { Mesher, paint, tone, shardFaces, addFaces } from './geo.js';
import { Batch } from './batch.js';
import { WALL_H, TRACK_TOP } from './dims.js';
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

// ---- monsters: shards. Three body shapes are cut at random from boxes, so a crowd is not a row of clones.
const M_TOP = paint('#30333a', 1), M_SIDE = paint('#1c1e23', 1), M_UNDER = paint('#0e0f12', 1), M_SPINE = paint('#3b3e46', 1);
const facePaint = (nx, ny) => (ny > 0.55 ? M_TOP : ny > -0.15 ? M_SIDE : M_UNDER);

/** A pointed spike: an n-sided base around (x, y, z) and one apex. */
function spike(b, x, y, z, radius, ax, ay, az, n, P, turn = 0) {
  const base = [];
  for (let i = 0; i < n; i++) { const a = turn + (i / n) * Math.PI * 2; base.push([x + Math.cos(a) * radius, y, z + Math.sin(a) * radius * 0.8]); }
  const faces = [base];
  for (let i = 0; i < n; i++) faces.push([base[i], base[(i + 1) % n], [ax, ay, az]]);
  addFaces(b, faces, P);
}

function monsterBody(seed) {
  const r = rng(seed), b = new Mesher();
  // trunk: a long shard, heavy at the shoulders
  b.at(-0.05, 0.2, 0, 0, () => addFaces(b, shardFaces(r, 0.29, 0.15, 0.2, 9, { depth: [0.5, 0.9] }), null, { paintFn: facePaint }));
  // head: a wedge thrust forward and down
  b.at(0.25, 0.16, 0, 0, () => addFaces(b, shardFaces(r, 0.18, 0.1, 0.15, 6, { depth: [0.45, 0.85] }), null, { paintFn: facePaint }), 0, -0.3);
  spike(b, 0.36, 0.13, 0.07, 0.035, 0.47, 0.07, 0.05, 3, M_SPINE);
  spike(b, 0.36, 0.13, -0.07, 0.035, 0.47, 0.07, -0.05, 3, M_SPINE);
  // spines raked back along the spine
  const n = 3 + (seed % 2);
  for (let i = 0; i < n; i++) {
    const x = 0.12 - i * 0.13 + (r() - 0.5) * 0.04, z = (r() - 0.5) * 0.16, h = 0.16 + r() * 0.14;
    spike(b, x, 0.28, z, 0.06 + r() * 0.03, x - 0.1 - r() * 0.1, 0.3 + h, z + (r() - 0.5) * 0.08, 3, M_SPINE, r() * 6);
  }
  return b.geometry();
}

function monsterLeg() {
  // one leg reaching out to +z from its hip at the origin: a thigh up and out, then a blade down to a point
  const b = new Mesher();
  addFaces(b, [
    [[-0.05, -0.03, 0], [0.05, -0.03, 0], [0.04, 0.04, 0], [-0.04, 0.04, 0]],
    [[-0.05, -0.03, 0], [0.05, -0.03, 0], [0, 0.07, 0.2]], [[0.05, -0.03, 0], [0.04, 0.04, 0], [0, 0.07, 0.2]],
    [[0.04, 0.04, 0], [-0.04, 0.04, 0], [0, 0.07, 0.2]], [[-0.04, 0.04, 0], [-0.05, -0.03, 0], [0, 0.07, 0.2]],
  ], M_SIDE);
  spike(b, 0, 0.08, 0.18, 0.045, 0, -0.15, 0.36, 3, M_TOP, 0.5);
  return b.geometry();
}

function monsterEyes() {
  // two faceted beads on the brow; unlit, so they are the only thing of a monster that shows outside the light
  const b = new Mesher(), w = paint([1, 1, 1]);
  for (const s of [-1, 1]) b.ball(0.31, 0.28, s * 0.078, 0.052, 0.03, 0.034, w, { seg: 4, rings: 2 });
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

const M_GREEN = paint('#5d8a4f', 0.5, 0.1), M_DARK = paint('#31363c', 0.5, 0.4), M_BORE = paint([0.004, 0.004, 0.004], 1);

function mortarBase() {
  const b = new Mesher();
  b.cyl(0, 0.045, 0, 0.45, 0.09, 18, M_DARK, { top: tone(M_DARK, 1.3) });
  b.cyl(0, 0.115, 0, 0.31, 0.06, 18, M_GREEN, { top: tone(M_GREEN, 0.85) });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    b.box(Math.cos(a) * 0.37, 0.115, Math.sin(a) * 0.37, 0.12, 0.06, 0.12, T_BODY);
  }
  return b.geometry();
}

function mortarTube() {
  // wide stub of a tube, tilted up; its black bore is what you see from above
  const b = new Mesher();
  b.at(0, 0.24, 0, 0, () => {
    b.cyl(0.12, 0, 0, 0.21, 0.52, 16, M_GREEN, { axis: 'x', top: tone(M_GREEN, 0.7), bevel: 0.05 });
    b.cyl(0.384, 0, 0, 0.14, 0.004, 14, M_BORE, { axis: 'x', bevel: 0 });
    b.cyl(-0.05, 0, 0, 0.235, 0.09, 16, M_DARK, { axis: 'x', cap: false });
  }, 0, 1.0);
  b.box(-0.12, 0.21, 0, 0.18, 0.22, 0.52, M_DARK);
  return b.geometry();
}

function leverArm() {
  const b = new Mesher();
  b.cyl(0, 0.17, 0, 0.035, 0.34, 8, T_LIGHT);
  b.ball(0, 0.37, 0, 0.09, 0.08, 0.09, paint('#e0412a', 0.35), { seg: 10, rings: 6 });
  return b.geometry();
}

function treadPlate() {
  // one link of the track: a steel shoe with two grouser bars
  const b = new Mesher(), c = paint('#5c6168', 0.5, 0.5);
  b.box(0, 0.03, 0, 1, 0.06, 0.42, c, { bevel: 0.02 });
  b.box(0, 0.085, -0.1, 0.96, 0.05, 0.08, tone(c, 1.5));
  b.box(0, 0.085, 0.1, 0.96, 0.05, 0.08, tone(c, 1.35));
  return b.geometry();
}

// ---------------------------------------------------------------------------------------------------- the actors

const FUR_TINTS = [new THREE.Color(1, 1, 1), new THREE.Color(0.84, 0.78, 0.72), new THREE.Color(1.14, 1.0, 0.84), new THREE.Color(0.95, 0.86, 0.94)];
const ARM_FUR = new THREE.Color().setRGB(FUR.c[0], FUR.c[1], FUR.c[2]);
const ARM_ARMOR = new THREE.Color().setRGB(ARMOR.c[0], ARMOR.c[1], ARMOR.c[2]);
const EYE = new THREE.Color().setRGB(1.0, 0.42, 0.14);
const LENS = new THREE.Color().setRGB(1.0, 0.9, 0.7);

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
      monster0: B('monsterBody0', monsterBody(11), S, 96, { cast: true }),
      monster1: B('monsterBody1', monsterBody(24), S, 96, { cast: true }),
      monster2: B('monsterBody2', monsterBody(37), S, 96, { cast: true }),
      leg: B('monsterLeg', monsterLeg(), S, 1280),
      eyes: B('monsterEyes', monsterEyes(), mats.unlit, 256, { receive: false, order: 3 }),
      tHead: B('turretHead', turretHead().geometry(), S, 8, { cast: true }),
      tLens: B('turretLens', turretLens(), mats.unlit, 8, { receive: false }),
      moTube: B('mortarTube', mortarTube(), S, 4, { cast: true }),
      lever: B('leverArm', leverArm(), S, 2),
      // parts that almost never change: refilled only when their key changes
      tBase: B('turretBase', turretBase().geometry(), S, 8),
      moBase: B('mortarBase', mortarBase(), S, 4),
      rackRifle: B('rackRifle', rifleGeo(), S, 16),
      rackHelmet: B('rackHelmet', helmetOnly(), S, 16),
      tread: B('tread', treadPlate(), S, 160),
    };
    this.live = ['otterWork', 'otterCombat', 'headBare', 'headHelmet', 'arm', 'tail', 'rifle', 'tool', 'monster0', 'monster1', 'monster2', 'leg', 'eyes', 'tHead', 'tLens', 'moTube'].map((k) => this.b[k]);
    this.eyeGain = 2;
    this.monsters = 0;
    this.mapRef = null;
  }

  sync(list, info, tier) {
    const b = this.b;
    this.eyeGain = tier.eyes;
    for (const x of this.live) x.begin();
    for (const o of list.otters) this.otter(o);
    for (const mo of list.monsters) this.monster(mo, list.time);
    this.monsters = list.monsters.length;
    if (list.map !== this.mapRef) {
      // a new map: the parts that are filled only on change have to be filled again
      this.mapRef = list.map;
      b.tBase.key = b.lever.key = b.rackRifle.key = b.tread.key = null;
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
    // track treads: plates that slide along the track as the machine travels
    if (!b.tread.same(list.machine.travel)) {
      b.tread.begin();
      const pitch = 0.5;
      for (const tr of info.treads) {
        const len = tr.z1 - tr.z0, n = Math.floor(len / pitch), step = len / n;
        for (let k = 0; k < n; k++) {
          const z = tr.z0 + ((((k * step + list.machine.travel) % len) + len) % len);
          b.tread.put(mat(_m, tr.cx, TRACK_TOP - 0.1, z, 0, 0, 0, tr.w, 1, 1));
        }
      }
      b.tread.end();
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
    mat(_base, o.x - Math.cos(o.facing) * kick, o.h + bob, o.y - Math.sin(o.facing) * kick, yaw, 0, lean, S);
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
    const b = this.b, t = mo.phase, yaw = -mo.facing, S = mo.size;
    let lunge = 0, rise = 0, flat = 1, gait = 0, speed = 0, rearUp = 0, sway = 0;
    if (mo.act === 'walk') { gait = 1; speed = 11; }
    else if (mo.act === 'strike') {
      // wind up, slam into the wall, recover (mo.since = seconds since this strike began)
      const s = mo.since;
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
      const s = Math.min(1, mo.since / 0.45);
      flat = 1 - s * 0.7;
      rise = -0.02 * s;
    }
    // matte albedo only: a hit shows as a paler body, never as a glow
    const k = (0.82 + hash2(mo.id, 7, 3) * 0.4) * (1 + mo.hit * 1.4);
    _col.setRGB(k, k, k * (1 + hash2(mo.id, 9, 3) * 0.12));
    const fx = Math.cos(mo.facing), fz = Math.sin(mo.facing);
    mat(_base, mo.x + fx * lunge, mo.h + rise + Math.abs(Math.sin(t * speed)) * 0.012 * gait, mo.y + fz * lunge, yaw + sway, 0, rearUp * 0.22, S, S * flat, S);
    (mo.id % 3 === 0 ? b.monster0 : mo.id % 3 === 1 ? b.monster1 : b.monster2).put(_base, _col);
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
      b.leg.put(child(_m, _base, hipX, 0.15, side * 0.17, legYaw, -lift), _col);
    }
    if (this.eyeGain > 0 && (mo.act !== 'dying' || mo.since < 0.2)) {
      const g = this.eyeGain * (0.85 + 0.15 * Math.sin(time * 6 + mo.id * 1.7));
      b.eyes.put(_base, _eye.copy(EYE).multiplyScalar(g));
    }
  }

  turret(tu) {
    const b = this.b, x = tu.x + 0.5, z = tu.y + 0.5, y = WALL_H + 0.02, s = tu.sinceShot;
    if (tu.kind === 'mortar') {
      const kick = s >= 0 && s < 0.3 ? (1 - s / 0.3) * 0.07 : 0;
      b.moTube.put(mat(_m, x - Math.cos(tu.aim) * kick, y + 0.07 - kick * 0.8, z - Math.sin(tu.aim) * kick, -tu.aim));
      return;
    }
    const kick = s >= 0 && s < 0.09 ? (1 - s / 0.09) * 0.03 : 0;
    mat(_head, x - Math.cos(tu.aim) * kick, y + 0.05, z - Math.sin(tu.aim) * kick, -tu.aim);
    b.tHead.put(_head);
    const on = tu.on ? 4.5 : 0.02;
    b.tLens.put(_head, _eye.copy(LENS).multiplyScalar(on));
  }
}
