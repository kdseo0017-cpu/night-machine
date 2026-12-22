// The test weapons of the firing range (round 6): their models, their effects and their light.
//
//   Weapons        the models on the wall tops (instanced batches, like the actors)
//   weaponFx()     smoke, fire, glowing lines and debris: sprites put into the effect pools of fx.js
//   weaponLights() what each weapon throws into the shared light array, and who gets the burst lamp
//
// Like every effect here, all of it is a function of the ages in the draw list: nothing keeps state between
// frames and nothing is created per frame. The colours follow the colour order proposed in look.js (ARMS).
import * as THREE from 'three';
import { Batch } from './batch.js';
import { Mesher, paint, tone } from './geo.js';
import { WALL_H, GROUND_Y } from './dims.js';
import { ARMS } from './look.js';
import { MLRS, THERMO, RAIL, BEAM, ROTARY, rocketPos, lobPos, ringRadius } from '../core/range.js';
import { sharedUniforms } from './lit.js';
import { hash2 } from '../core/rng.js';

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _base = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _X = new THREE.Vector3(1, 0, 0);
const _v = [0, 0, 0], _w = [0, 0, 0];
const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

function mat(out, x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(pitch, yaw, roll, 'YXZ');
  _q.setFromEuler(_e);
  return out.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
/** out = parent * local */
function child(out, parent, x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
  mat(_l, x, y, z, yaw, pitch, roll, sx, sy, sz);
  return out.multiplyMatrices(parent, _l);
}

// ---------------------------------------------------------------------------------------------------- models
// All models face +x. A weapon stands on a wall top: its origin is the middle of its tile at MOUNT_Y.

const MOUNT_Y = WALL_H + 0.02;
const W_DARK = paint('#33383f', 0.5, 0.45), W_STEEL = paint('#7c848e', 0.4, 0.4), W_BORE = paint([0.004, 0.004, 0.004], 1);
const R_OLIVE = paint('#5d6a47', 0.55, 0.15), R_OLIVE_D = paint('#3e4932', 0.55, 0.2), R_MOUTH = paint('#c9cfc0', 0.5, 0.3);
const WHITE = paint([1, 1, 1], 0.4, 0.45);

/** The socket every test weapon stands on: an eight-sided turntable with a short column. */
function mountGeo() {
  const b = new Mesher();
  b.cyl(0, 0.05, 0, 0.47, 0.1, 8, W_DARK, { turn: Math.PI / 8, smooth: false, top: tone(W_DARK, 1.3) });
  b.cyl(0, 0.125, 0, 0.36, 0.05, 16, W_STEEL);
  b.cyl(0, 0.27, 0, 0.17, 0.3, 10, W_DARK);
  return b.geometry();
}

/** Where the rocket pod turns up and down, and where its twelve mouths are (pod coordinates). */
const POD_PIVOT = 0.5, POD_FRONT = 0.42, POD_REAR = -0.5, POD_ROOF = 0.21;
const tubeLat = (k) => ((k % 4) - 1.5) * 0.17, tubeUp = (k) => (1 - Math.floor(k / 4)) * 0.12;

function mlrsPodGeo() {
  // a box of twelve tubes, four wide and three high; its origin is the pivot
  const b = new Mesher();
  b.box(-0.04, 0, 0, 0.92, 0.42, 0.74, R_OLIVE, { top: tone(R_OLIVE, 1.15), bottom: true });
  for (let k = 0; k < 12; k++) b.cyl(POD_FRONT, tubeUp(k), tubeLat(k), 0.062, 0.014, 8, R_MOUTH, { axis: 'x', top: W_BORE, bevel: 0 });
  b.box(POD_REAR - 0.01, 0, 0, 0.05, 0.36, 0.66, W_DARK, { bottom: true });
  for (const s of [-1, 1]) b.cyl(-0.05, -0.03, s * 0.385, 0.1, 0.05, 10, W_STEEL, { axis: 'z' });
  return b.geometry();
}

const TH_BODY = paint('#a9895a', 0.6, 0.1), TH_BAND = paint('#b5311f', 0.5, 0.1);
function thermoTubeGeo() {
  // one long fat tube tipped up, with a red band: from above a pale-rimmed black mouth twice the mortar's size
  const b = new Mesher();
  b.at(0, 0.3, 0, 0, () => {
    b.cyl(0.12, 0, 0, 0.21, 0.92, 16, TH_BODY, { axis: 'x', top: R_MOUTH, bevel: 0.05 });
    b.cyl(0.582, 0, 0, 0.145, 0.004, 14, W_BORE, { axis: 'x', bevel: 0 });
    b.cyl(0.3, 0, 0, 0.225, 0.1, 16, TH_BAND, { axis: 'x', cap: false });
    b.cyl(-0.3, 0, 0, 0.25, 0.16, 16, W_DARK, { axis: 'x', cap: false });
  }, 0, 0.95);
  b.box(-0.2, 0.2, 0, 0.26, 0.3, 0.5, W_DARK);
  return b.geometry();
}

const RG_BODY = paint('#2a2f38', 0.45, 0.55), RG_RAIL = paint('#8f98a6', 0.3, 0.7), RG_COIL = paint('#b0703a', 0.4, 0.6);
function railGunGeo() {
  // two long bare rails on a dark breech block, capacitor drums on both flanks: the long thin one
  const b = new Mesher();
  b.box(-0.12, 0.34, 0, 0.5, 0.3, 0.46, RG_BODY, { top: tone(RG_BODY, 1.4) });
  for (const s of [-1, 1]) {
    b.box(0.36, 0.42, s * 0.085, 1.0, 0.07, 0.06, RG_RAIL, { bottom: true });
    b.cyl(-0.14, 0.33, s * 0.3, 0.11, 0.34, 10, RG_COIL, { axis: 'x', capStart: true });
  }
  for (let i = 0; i < 3; i++) b.box(0.2 + i * 0.26, 0.41, 0, 0.05, 0.12, 0.26, RG_BODY, { bottom: true });
  return b.geometry();
}

const BM_WHITE = paint('#d9dde2', 0.35, 0.2), BM_DARK = paint('#454b55', 0.45, 0.45);
function beamHeadGeo() {
  // a white housing with one big lens: the pale one
  const b = new Mesher();
  b.box(-0.06, 0.36, 0, 0.62, 0.34, 0.5, BM_WHITE, { top: tone(BM_WHITE, 1.1) });
  b.cyl(0.3, 0.36, 0, 0.2, 0.14, 16, BM_DARK, { axis: 'x' });
  b.box(-0.4, 0.34, 0, 0.12, 0.26, 0.6, BM_DARK);
  for (const s of [-1, 1]) b.box(-0.06, 0.36, s * 0.28, 0.5, 0.2, 0.07, BM_DARK);
  return b.geometry();
}

const RO_BODY = paint('#4a4f47', 0.5, 0.4), RO_BARREL = paint('#3a3d42', 0.4, 0.6), RO_BRASS = paint('#b8923f', 0.35, 0.7);
function rotaryBodyGeo() {
  const b = new Mesher();
  b.box(-0.14, 0.34, 0, 0.44, 0.28, 0.36, RO_BODY, { top: tone(RO_BODY, 1.3) });
  b.cyl(-0.16, 0.36, 0.3, 0.17, 0.2, 14, RO_BRASS, { axis: 'z' }); // the drum
  b.box(0.1, 0.36, 0, 0.1, 0.24, 0.3, RO_BARREL);
  return b.geometry();
}
function rotaryBarrelsGeo() {
  // six barrels round one axis (x); the batch turns them
  const b = new Mesher();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.cyl(0.42, Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0.026, 0.56, 6, RO_BARREL, { axis: 'x' }); }
  b.cyl(0.3, 0, 0, 0.1, 0.03, 12, RO_BODY, { axis: 'x', capStart: true });
  b.cyl(0.62, 0, 0, 0.1, 0.03, 12, RO_BODY, { axis: 'x', capStart: true });
  return b.geometry();
}

/** A unit rod along x (length 1, diameter 1), white: rockets and spent casings are scaled and tinted copies. */
function rodGeo() {
  const b = new Mesher();
  b.cyl(0, 0, 0, 0.5, 1, 8, WHITE, { axis: 'x', capStart: true, bevel: 0.12 });
  return b.geometry();
}
/** A unit box, unlit: indicator lamps and glowing parts. */
function lampGeo() {
  const b = new Mesher();
  b.box(0, 0, 0, 1, 1, 1, paint([1, 1, 1]), { bevel: 0, bottom: true });
  return b.geometry({ colors: false, mat: false, normals: false });
}

const CASING = new THREE.Color().setRGB(0.85, 0.62, 0.22);
const SHELL_BODY = new THREE.Color().setRGB(0.5, 0.36, 0.2);
const ROCKET_BODY = new THREE.Color().setRGB(0.62, 0.6, 0.52), ROCKET_NOSE = new THREE.Color().setRGB(0.75, 0.22, 0.1);

export class Weapons {
  constructor(scene, mats) {
    const B = (name, geo, mat, cap, o) => new Batch(scene, name, geo, mat, cap, o);
    const S = mats.solid;
    this.b = {
      mount: B('weaponMount', mountGeo(), S, 8),
      pod: B('rocketPod', mlrsPodGeo(), S, 2, { cast: true }),
      tube: B('thermoTube', thermoTubeGeo(), S, 2, { cast: true }),
      rail: B('railGun', railGunGeo(), S, 2, { cast: true }),
      beam: B('beamHead', beamHeadGeo(), S, 2, { cast: true }),
      rotary: B('rotaryBody', rotaryBodyGeo(), S, 2, { cast: true }),
      barrels: B('rotaryBarrels', rotaryBarrelsGeo(), S, 2),
      rod: B('rods', rodGeo(), S, 96),
      lamp: B('weaponLamps', lampGeo(), mats.unlit, 96, { receive: false, order: 3 }),
    };
    this.live = [this.b.pod, this.b.tube, this.b.rail, this.b.beam, this.b.rotary, this.b.barrels, this.b.rod, this.b.lamp];
    this.melts = [0, 1, 2].map((i) => meltMesh(scene, i));
    this.domes = [0, 1].map((i) => domeMesh(scene, i));
    this.skirts = [0, 1].map((i) => skirtMesh(scene, i));
  }

  sync(list) {
    const b = this.b, W = list.weapons;
    // (five instances at most: refilled every frame, so nothing of an earlier weapon choice can stay behind)
    b.mount.begin();
    for (const w of W) b.mount.put(mat(_m, w.x + 0.5, MOUNT_Y, w.y + 0.5));
    b.mount.end();
    for (const x of this.live) x.begin();
    for (const w of W) {
      if (w.kind === 'mlrs') this.mlrs(w, list.time);
      else if (w.kind === 'thermo') this.thermo(w, list.time);
      else if (w.kind === 'rail') this.rail(w);
      else if (w.kind === 'beam') this.beam(w);
      else if (w.kind === 'rotary') this.rotary(w);
    }
    this.casings(list);
    this.burns(list);
    this.rockets(list);
    this.thermoBlasts(list);
    for (const x of this.live) x.end();
  }

  lamp(parent, x, y, z, sx, sy, sz, color, k) {
    this.b.lamp.put(child(_m, parent, x, y, z, 0, 0, 0, sx, sy, sz), _c.copy(color).multiplyScalar(k));
  }

  mlrs(w, time) {
    const b = this.b, x = w.x + 0.5, z = w.y + 0.5;
    // each rocket leaving shoves the pod back a little
    const s = w.sinceShot, kick = w.firing && s >= 0 && s < 0.12 ? (1 - s / 0.12) * 0.035 : 0;
    mat(_base, x - Math.cos(w.aim) * kick, MOUNT_Y + POD_PIVOT, z - Math.sin(w.aim) * kick, -w.aim, 0, w.elev);
    b.pod.put(_base);
    const loading = !w.firing && w.loaded < MLRS.tubes && w.elev < 0.01;
    for (let k = 0; k < MLRS.tubes; k++) {
      const full = k >= w.fired && k < w.fired + w.loaded;
      // a rocket's nose shows in every loaded mouth
      if (full) b.rod.put(child(_m, _base, POD_FRONT - 0.03, tubeUp(k), tubeLat(k), 0, 0, 0, 0.14, 0.085, 0.085), ROCKET_NOSE);
      // and one lamp per tube on the roof: lit when its tube is loaded, breathing while its rocket is on the way in
      const now = loading && k === w.loaded;
      const level = full ? 2.4 : now ? 0.25 + 1.2 * w.feed : 0.035;
      this.lamp(_base, 0.25 - Math.floor(k / 4) * 0.2, POD_ROOF + 0.012, tubeLat(k), 0.14, 0.02, 0.12, ARMS.rocket, level);
    }
    if (loading && w.feed > 0) {
      // the next rocket rides forward along the roof and drops into its tube
      const u = smooth(w.feed / 0.8), drop = smooth((w.feed - 0.8) / 0.2);
      b.rod.put(child(_m, _base, -0.78 + 0.62 * u, POD_ROOF + 0.1 - drop * 0.1, tubeLat(w.loaded), 0, 0, 0, 0.46, 0.1 * (1 - drop), 0.1), ROCKET_BODY);
    }
  }

  thermo(w, time) {
    const b = this.b, x = w.x + 0.5, z = w.y + 0.5, s = w.sinceShot;
    const kick = s >= 0 && s < 0.7 ? (s < 0.05 ? s / 0.05 : (1 - (s - 0.05) / 0.65) ** 2) * 0.2 : 0;
    b.tube.put(mat(_m, x - Math.cos(w.aim) * kick, MOUNT_Y + 0.07 - kick * 0.4, z - Math.sin(w.aim) * kick, -w.aim));
    // ten lamps round the turntable count the ten seconds of loading
    mat(_base, x, MOUNT_Y, z, -w.aim);
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * 0.6 + (i / 10) * Math.PI * 1.6 - Math.PI * 0.4, lit = w.load * 10 - i;
      const level = lit >= 1 ? 2.2 : lit > 0 ? 0.3 + 1.2 * lit : 0.035;
      this.b.lamp.put(child(_m, _base, Math.cos(a) * 0.405, 0.108, Math.sin(a) * 0.405, -a, 0, 0, 0.06, 0.02, 0.1), _c.copy(ARMS.thermo).multiplyScalar(level));
    }
  }

  rail(w) {
    const x = w.x + 0.5, z = w.y + 0.5, s = w.sinceShot, kick = s >= 0 && s < 0.3 ? (s < 0.03 ? s / 0.03 : (1 - (s - 0.03) / 0.27) ** 2) * 0.12 : 0;
    mat(_base, x - Math.cos(w.aim) * kick, MOUNT_Y, z - Math.sin(w.aim) * kick, -w.aim);
    this.b.rail.put(_base);
    // the charge runs up the gap between the rails; right after a shot the rails themselves glow and cool
    const hot = s >= 0 && s < 0.5 ? (1 - s / 0.5) ** 2 : 0;
    for (let i = 0; i < 6; i++) {
      const lit = w.charge * 6 - i, level = (lit >= 1 ? 1.6 : lit > 0 ? 0.2 + 1.4 * lit : 0.04) + hot * 5;
      this.lamp(_base, -0.06 + i * 0.16, 0.425, 0, 0.11, 0.03, 0.07, ARMS.rail, level);
    }
  }

  beam(w) {
    const x = w.x + 0.5, z = w.y + 0.5;
    mat(_base, x, MOUNT_Y, z, -w.aim);
    this.b.beam.put(_base);
    // eight lamps on the roof fill while it charges; the lens brightens with them and burns white while it fires
    for (let i = 0; i < 8; i++) {
      const lit = w.charge * 8 - i, level = lit >= 1 ? 1.8 : lit > 0 ? 0.2 + 1.4 * lit : 0.04;
      this.lamp(_base, -0.28 + (i % 4) * 0.13, 0.535, (i < 4 ? -1 : 1) * 0.09, 0.09, 0.02, 0.12, ARMS.beam, level);
    }
    this.lamp(_base, 0.375, 0.36, 0, 0.02, 0.3, 0.3, ARMS.beam, w.firing ? 2 + 10 * w.level : 0.05 + 1.6 * w.charge * w.charge);
  }

  rotary(w) {
    const x = w.x + 0.5, z = w.y + 0.5, s = w.sinceShot, kick = w.firing && s >= 0 && s < 0.05 ? 0.012 : 0;
    mat(_base, x - Math.cos(w.aim) * kick, MOUNT_Y, z - Math.sin(w.aim) * kick, -w.aim);
    this.b.rotary.put(_base);
    this.b.barrels.put(child(_m, _base, 0, 0.36, 0, 0, w.spin, 0));
    // the barrels heat up: a sleeve round their front end glows from dull red to yellow
    if (w.heat > 0.02) {
      const h = w.heat;
      _c.setRGB(1, 0.1 + 0.6 * h * h, 0.02 + 0.3 * h * h * h).multiplyScalar(0.3 + 5 * h * h);
      this.b.lamp.put(child(_m, _base, 0.56, 0.36, 0, 0, 0, 0, 0.3, 0.19, 0.19), _c);
    }
  }

  casings(list) {
    for (const c of list.casings) {
      // thrown out to the right of the gun, tumbling, onto the wall top
      const a = c.age, sx = Math.sin(c.aim), sz = -Math.cos(c.aim), v = 1.1 + hash2(c.id, 1, 401) * 0.9, up = 2.0 + hash2(c.id, 2, 401) * 1.2, side = hash2(c.id, 4, 401) - 0.5;
      const fall = MOUNT_Y + 0.4 + up * a - 6.5 * a * a, y = Math.max(MOUNT_Y + 0.03, fall), d = fall > MOUNT_Y + 0.03 ? v * a : v * ((up + Math.sqrt(up * up + 4 * 6.5 * 0.37)) / 13);
      _e.set(a * 17 * (fall > MOUNT_Y + 0.03 ? 1 : 0), c.aim + hash2(c.id, 3, 401) * 3, a * 9 * (fall > MOUNT_Y + 0.03 ? 1 : 0));
      const fade = Math.min(1, (ROTARY.casing - a) / 0.25);
      this.b.rod.put(_m.compose(_p.set(c.x + sx * (0.2 + d) + Math.cos(c.aim) * side * 0.3, y, c.y + sz * (0.2 + d) + Math.sin(c.aim) * side * 0.3), _q.setFromEuler(_e), _s.set(0.1 * fade, 0.035 * fade, 0.035 * fade)), CASING);
    }
  }

  /** The molten line a beam leaves: one ribbon per sweep; when there are more lines than ribbons, the newest are kept. */
  burns(list) {
    let n = 0;
    for (let i = list.burns.length - 1; i >= 0 && n < this.melts.length; i--) {
      const b = list.burns[i], M = this.melts[n++], U = M.material.uniforms;
      M.visible = true;
      M.position.set(b.cx, GROUND_Y + 0.16, b.cy);
      U.uArc.value.set(b.a0, b.a1, b.r, b.dur);
      U.uAge.value = b.age;
      U.uSeed.value = b.id * 0.173;
    }
    for (; n < this.melts.length; n++) this.melts[n].visible = false;
  }

  /** The dome of fire and the dust skirt of each thermobaric blast: one mesh each, at most two blasts at a time. */
  thermoBlasts(list) {
    if (list.stages && list.stages.fire) { for (let i = 0; i < 2; i++) this.domes[i].visible = this.skirts[i].visible = false; return; } // round 7: baked (blast.js)
    // the list is oldest first and a blast stays in it long after its dome is gone (its soot and scorch mark are
    // still drawn): walk it from the newest, so the two meshes always go to the blasts that are burning now
    let n = 0;
    for (let i = list.blasts.length - 1; i >= 0 && n < 2; i--) {
      const bl = list.blasts[i];
      if (bl.kind !== 'thermo') continue;
      const s = bl.age - THERMO.ignite, D = this.domes[n], K = this.skirts[n];
      n++;
      const shape = domeShape(s, !!list.safe);
      D.visible = shape.fade > 0.003;
      if (D.visible) {
        D.position.set(bl.x, GROUND_Y + 0.05, bl.y);
        D.scale.set(shape.r, shape.h, shape.r);
        const U = D.material.uniforms;
        U.uK.value.set(shape.level, bl.core === 'white' ? 1 : 0, bl.id * 0.37, shape.fade);
        U.uSize.value.set(shape.r, shape.h);
        U.uT.value = s;
      }
      const R = ringRadius(s), out = (R - THERMO.domeR) / (THERMO.ringTo - THERMO.domeR);
      K.visible = s > 0 && out < 0.995;
      if (K.visible) {
        K.position.set(bl.x, GROUND_Y + 0.3, bl.y);
        K.scale.setScalar(THERMO.ringTo + 1);
        const U = K.material.uniforms, lv = Math.max(shape.level, 0.12), c = bl.core === 'white' ? ARMS.thermoCore : ARMS.thermo, k = lv * 2.6 / (1 + (R / 9) ** 2);
        U.uRing.value.set(R, 1.6 + out * 3.4, (1 - out) ** 1.1, bl.id * 0.61);
        U.uCol.value.set(0.4 * (0.55 * c.r + 0.3) * k + 0.012, 0.36 * (0.55 * c.g + 0.3) * k + 0.012, 0.3 * (0.55 * c.b + 0.3) * k + 0.012);
      }
    }
    for (; n < 2; n++) { this.domes[n].visible = false; this.skirts[n].visible = false; }
  }

  rockets(list) {
    const b = this.b;
    for (const r of list.rockets) {
      if (r.age >= r.flight) continue;
      const u = r.age / r.flight;
      rocketPos(_v, r, u);
      rocketPos(_w, r, Math.min(1, u + 0.02));
      _a.set(_w[0] - _v[0], _w[1] - _v[1], _w[2] - _v[2]).normalize();
      _q.setFromUnitVectors(_X, _a);
      b.rod.put(_m.compose(_p.set(_v[0], _v[1], _v[2]), _q, _s.set(0.5, 0.1, 0.1)), ROCKET_BODY);
    }
    // the thermobaric round: a fat slow canister, lobbed high
    for (const sh of list.shells) {
      if (sh.kind !== 'thermo' || sh.age >= sh.flight) continue;
      const u = sh.age / sh.flight;
      lobPos(_v, sh, u, THERMO.muzzleH, THERMO.peak);
      lobPos(_w, sh, Math.min(1, u + 0.02), THERMO.muzzleH, THERMO.peak);
      _a.set(_w[0] - _v[0], _w[1] - _v[1], _w[2] - _v[2]).normalize();
      _q.setFromUnitVectors(_X, _a);
      b.rod.put(_m.compose(_p.set(_v[0], _v[1], _v[2]), _q, _s.set(0.62, 0.3, 0.3)), SHELL_BODY);
    }
  }
}

// ---------------------------------------------------------------------------------------------------- shared shapes

/** How hard the rocket pod's backblast burns, 0..1: ONE continuous column for the whole salvo, not a flash per rocket. */
export function backblast(salvo, len, safe) {
  if (salvo < 0 || salvo > len + 0.7) return 0;
  const rise = safe ? 0.5 : 0.16, fall = safe ? 0.65 : 0.5;
  return smooth(salvo / rise) * (1 - smooth((salvo - len - 0.05) / fall));
}
/**
 * The backblast's path: out of the pod's rear, down to just above the wall tops, straight back over the deck for
 * JET tiles, and there it billows out to the sides. [mock-up cheat] With the pod tipped up the jet would really
 * dig into the deck right behind the wall and be hidden by the walls; here it washes over the wall tops, so the
 * whole column can be seen and what it hides (rooms, crew) can be judged.
 * Fills `out` with [rear x, y, z, back x, back z (unit, level), splash x, splash z].
 */
const WASH_Y = WALL_H + 0.15, JET = 3.3;
function blastPath(out, w) {
  const ca = Math.cos(w.aim), sa = Math.sin(w.aim), ce = Math.cos(w.elev), se = Math.sin(w.elev);
  out[0] = w.x + 0.5 - ca * ce * 0.5; out[1] = MOUNT_Y + POD_PIVOT - se * 0.5; out[2] = w.y + 0.5 - sa * ce * 0.5;
  out[3] = -ca; out[4] = -sa;
  out[5] = out[0] - ca * JET; out[6] = out[2] - sa * JET;
  return out;
}
const jetY = (P, d) => P[1] + (WASH_Y - P[1]) * smooth(d / 0.9);
const _path = [0, 0, 0, 0, 0, 0, 0];

/**
 * The dome of fire `s` seconds after the cloud catches: radius, height, how bright it burns (0..1) and how much of
 * it is still there (0..1). With flashes reduced it comes up over a third of a second instead of a tenth and peaks lower.
 */
const _dome = { r: 0, h: 0, level: 0, fade: 0 };
export function domeShape(s, safe) {
  const D = _dome;
  if (s < 0) { D.r = 0; D.h = 0; D.level = 0; D.fade = 0; return D; }
  const late = s - THERMO.burn;
  D.r = THERMO.domeR * (0.3 + 0.7 * smooth(s / 0.16)) * (1 + 0.05 * smooth(late / 1.2));
  D.h = THERMO.domeH * smooth(s / 0.22) * (1 + 0.45 * smooth(late / 1.4));
  D.level = (safe ? 0.55 * smooth(s / 0.4) : smooth(s / 0.1)) * (1 - 0.3 * clamp01(s / THERMO.burn)) * (1 - smooth(late / 1.0));
  D.fade = 1 - smooth(late / 1.3);
  return D;
}

const NOISE = /* glsl */ `
float nmHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float nmNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(nmHash(i), nmHash(i + vec2(1.0, 0.0)), f.x), mix(nmHash(i + vec2(0.0, 1.0)), nmHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

/** The dome of fire: half an ellipsoid with a sharp bright shell at its outline and a murky, churning inside. */
function domeMesh(scene, i) {
  const g = new THREE.SphereGeometry(1, 56, 14, 0, TAU, 0, Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    name: 'fireDome',
    uniforms: { ...sharedUniforms('uCamFwd'), uK: { value: new THREE.Vector4() }, uSize: { value: new THREE.Vector2(1, 1) }, uT: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform vec2 uSize; uniform vec4 uK; uniform float uT;
      varying vec3 vL; varying vec3 vN;
      void main() {
        vL = position;
        vN = normalize(vec3(position.x / uSize.x, position.y / uSize.y, position.z / uSize.x));
        // a fireball is not a clean bowl: its outline bulges and rolls
        float ang = atan(position.z, position.x);
        float bulge = 1.0 + 0.05 * sin(ang * 5.0 + uK.z * 9.0 + uT * 0.7) + 0.035 * sin(ang * 11.0 - uT * 1.3 + uK.z * 4.0) + 0.02 * sin(ang * 23.0 + uT * 2.1);
        vec3 p = vec3(position.x * bulge, position.y * (1.0 + 0.08 * sin(ang * 3.0 + uT)), position.z * bulge);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCamFwd; uniform vec4 uK; uniform float uT; // uK: level, white core, seed, how much is left
      varying vec3 vL; varying vec3 vN;
      ${NOISE}
      void main() {
        float rim = 1.0 - abs(dot(normalize(vN), -uCamFwd));
        float rad = length(vL.xz);
        vec2 q = vL.xz * 2.6 + uK.z * 7.0;
        float n = nmNoise(q + vec2(uT * 0.55, -uT * 0.4)) * 0.55 + nmNoise(q * 2.7 - vec2(uT * 0.9, uT * 0.5)) * 0.3 + nmNoise(q * 6.1 + uT) * 0.15;
        // the shell: where the dome meets the ground you look through the most fire. A bright band with a hard outer line.
        float band = smoothstep(0.62, 0.97, rad + (n - 0.5) * 0.3);
        float line = smoothstep(0.55, 0.92, rim + (n - 0.5) * 0.2);
        // the inside: dull, rolling, darker where the soot gathers at the top
        vec3 murk = mix(vec3(0.2, 0.07, 0.022), vec3(1.15, 0.4, 0.07), smoothstep(0.3, 0.75, n));
        vec3 col = mix(murk, vec3(2.6, 0.95, 0.14), band);
        col = mix(col, vec3(4.6, 3.0, 1.2), line);
        // the white core option: the heart of the dome is white-hot and shows through
        float heart = smoothstep(0.9, 0.15, rad + (n - 0.5) * 0.4);
        col = mix(col, vec3(5.2, 4.9, 4.4), heart * uK.y * 0.9);
        col += vec3(1.0, 0.75, 0.5) * line * uK.y;
        // as it burns out it goes to dull orange-brown and breaks up in patches; the soot that climbs out of it takes over.
        // (Not to pure red: a large patch flickering in saturated red is what WCAG counts as a red flash.)
        float left = smoothstep(1.0 - uK.w - 0.02, 1.0 - uK.w + 0.3, n * 0.8 + 0.25 * (1.0 - rad) + 0.1);
        float a = mix(0.86, 1.0, line) * left * smoothstep(0.0, 0.06, vL.y + 0.02);
        col = mix(col * vec3(0.5, 0.25, 0.12), col, uK.x);
        gl_FragColor = vec4(col * (0.2 + 0.8 * uK.x) * a, a * 0.9);
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const o = new THREE.Mesh(g, m);
  o.name = `fireDome${i}`; o.frustumCulled = false; o.renderOrder = 7; o.visible = false;
  scene.add(o);
  return o;
}

/** The dust skirt: dust on the ground pushed out in a ring by the pressure wave. Sharp outside, soft inside. */
function skirtMesh(scene, i) {
  const g = new THREE.RingGeometry(0.2, 1, 96, 1).rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    name: 'dustSkirt',
    uniforms: { uRing: { value: new THREE.Vector4() }, uCol: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz - modelMatrix[3].xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec4 uRing; uniform vec3 uCol; // uRing: radius, width, strength, seed
      varying vec2 vP;
      ${NOISE}
      void main() {
        float d = length(vP), ang = atan(vP.y, vP.x);
        float n = nmNoise(vec2(ang * 7.0 + uRing.w, d * 0.5)) * 0.6 + nmNoise(vec2(ang * 19.0, d * 1.3 + uRing.w)) * 0.4;
        float front = 1.0 - smoothstep(uRing.x - 0.16, uRing.x + 0.04, d + (n - 0.5) * 0.55);
        float tail = smoothstep(uRing.x - uRing.y, uRing.x - 0.15, d);
        float lip = smoothstep(uRing.x - 0.7, uRing.x - 0.1, d);
        float streak = 0.35 + 0.65 * nmNoise(vec2(ang * 41.0 + uRing.w * 3.0, d * 0.25));
        float a = front * tail * tail * (0.4 + 0.6 * n) * streak * uRing.z;
        gl_FragColor = vec4(uCol * (0.6 + 1.7 * lip) * a, a * 0.62);
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const o = new THREE.Mesh(g, m);
  o.name = `dustSkirt${i}`; o.frustumCulled = false; o.renderOrder = 6; o.visible = false;
  scene.add(o);
  return o;
}

/**
 * The molten line: a ribbon along the arc the hot spot swept. Every point knows when the spot passed it and cools
 * from white-yellow through orange and dark red to ash; the ash stays as a dark scar for a while.
 */
function meltMesh(scene, i) {
  const N = 96, pos = new Float32Array((N + 1) * 2 * 3), idx = [];
  for (let k = 0; k <= N; k++) for (let s = 0; s < 2; s++) { const o = (k * 2 + s) * 3; pos[o] = k / N; pos[o + 1] = s * 2 - 1; pos[o + 2] = 0; }
  for (let k = 0; k < N; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    name: 'moltenLine',
    uniforms: { uArc: { value: new THREE.Vector4() }, uAge: { value: 0 }, uSeed: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform vec4 uArc; // from angle, to angle, radius, seconds the sweep took
      varying vec2 vQ;
      void main() {
        float a = mix(uArc.x, uArc.y, position.x), r = uArc.z + position.y * ${(BEAM.spot * 1.25).toFixed(3)};
        vQ = position.xy;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(cos(a) * r, 0.0, sin(a) * r, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec4 uArc; uniform float uAge; uniform float uSeed;
      varying vec2 vQ;
      ${NOISE}
      void main() {
        float c = uAge - vQ.x * uArc.w; // seconds since the spot passed here
        if (c < 0.0) discard;
        float along = vQ.x * abs(uArc.y - uArc.x) * uArc.z;
        float n = nmNoise(vec2(along * 1.7 + uSeed, vQ.y * 2.0)) * 0.6 + nmNoise(vec2(along * 5.3, vQ.y * 5.0 + uSeed)) * 0.4;
        float w = abs(vQ.y) + (n - 0.5) * 0.35;
        // the melt: a core that narrows as it cools
        float heat = exp(-c / 2.6);
        float core = smoothstep(0.62 * (0.35 + 0.65 * heat), 0.0, w);
        vec3 bb = mix(vec3(1.0, 0.05, 0.0), vec3(1.0, 0.33, 0.04), smoothstep(0.08, 0.45, heat));
        bb = mix(bb, vec3(1.0, 0.8, 0.5), smoothstep(0.5, 0.95, heat));
        vec3 glow = bb * core * (9.0 * heat * heat + 0.5 * exp(-c / 6.0)) * (0.6 + 0.8 * n);
        // the scar: scorched ground, widest right after, fading late
        float scar = smoothstep(0.95, 0.25, w) * (1.0 - smoothstep(${(BEAM.cool - 3).toFixed(1)}, ${BEAM.cool.toFixed(1)}, c)) * 0.85;
        gl_FragColor = vec4(glow + vec3(0.004) * scar, scar);
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
  });
  const o = new THREE.Mesh(g, m);
  o.name = `moltenLine${i}`; o.frustumCulled = false; o.renderOrder = 2; o.visible = false;
  scene.add(o);
  return o;
}

const SMOKE = [0.3, 0.29, 0.28], SOOT = [0.13, 0.125, 0.12], PALE = [0.46, 0.44, 0.42];
const ROCKET_DEBRIS = { v0: 1.0, v1: 4.2, u0: 1.8, u1: 4.2, s0: 0.05, s1: 0.16, life: 7, hot: 0.5, col: [0.2, 0.19, 0.185], k0: 0.5, k1: 0.9 };

// ---------------------------------------------------------------------------------------------------- effects

/** Everything the weapons put into the air this frame. `fx` is the effect pool (see fx.js). */
export function weaponFx(fx, list) {
  const t = list.time, safe = !!list.safe;
  for (const w of list.weapons) {
    if (w.kind === 'mlrs') mlrsFx(fx, w, t, safe);
    else if (w.kind === 'thermo') thermoGunFx(fx, w);
    else if (w.kind === 'rail') railGunFx(fx, w, safe);
    else if (w.kind === 'beam') beamGunFx(fx, w, t);
    else if (w.kind === 'rotary') rotaryFx(fx, w, t, safe);
  }
  for (const r of list.rails) railFx(fx, r, safe);
  for (const r of list.rays) rayFx(fx, r, t);
  for (const b of list.burns) burnFx(fx, b, t);
  for (const s of list.shots) if (s.kind === 'rotary') roundFx(fx, s);
  for (const sh of list.shells) {
    if (sh.kind !== 'thermo' || sh.age >= sh.flight) continue;
    lobPos(_v, sh, sh.age / sh.flight, THERMO.muzzleH, THERMO.peak);
    fx.disc(_v[0], _v[1], _v[2], 0.7, 2.6, 1.3, 0.4);
  }
  for (const r of list.rockets) rocketFx(fx, r);
  for (const b of list.blasts) {
    if (b.kind === 'rocket') rocketBlastFx(fx, b, safe);
    else if (b.kind === 'thermo') { if (list.stages && list.stages.fire) fx.blast.trail(fx, b, safe); else thermoBlastFx(fx, b, safe); }
  }
  // guided rockets: a thin ring on the ground marks who they are after
  for (const m of list.monsters) if (m.mark) fx.ring(m.x, m.h + 0.06, m.y, 1.5 + 0.08 * Math.sin(t * 5 + m.id), 1.5, 0.7, 0.2);
}

function mlrsFx(fx, w, t, safe) {
  const env = backblast(w.salvo, w.salvoLen, safe), ca = Math.cos(w.aim), sa = Math.sin(w.aim);
  if (w.salvo >= 0 && w.salvo < w.salvoLen + 4.2) {
    const P = blastPath(_path, w), bx = P[3], bz = P[4], px = -bz, pz = bx, sx = P[5], sz = P[6];
    if (env > 0) {
      // the hot core of the jet: one hard bright tongue out of the pod's rear, inside a wider orange one
      fx.streak(P[0] - bx * 0.15, P[1], P[2] - bz * 0.15, P[0] + bx * 2.0, jetY(P, 2.0), P[2] + bz * 2.0, 0.36, 4.6 * env, 3.4 * env, 1.7 * env);
      fx.streak(P[0], P[1], P[2], P[0] + bx * (JET + 0.9), WASH_Y, P[2] + bz * (JET + 0.9), 1.7, 1.4 * env, 0.7 * env, 0.2 * env);
      fx.disc(P[0], P[1], P[2], 0.9, 5 * env, 3.8 * env, 2.0 * env);
      fx.disc(sx, WASH_Y + 0.3, sz, 5.4, 0.95 * env, 0.46 * env, 0.14 * env);
      // the column: burning gas streaming straight back over the deck, widening as it goes
      const N1 = 22;
      for (let i = 0; i < N1; i++) {
        const c = t * 3.1 + i / N1, u = c - Math.floor(c), seed = Math.floor(c) * N1 + i, d = u * JET;
        const j = (hash2(seed, 1, 301) - 0.5) * 0.9 * u;
        fx.fire(P[0] + bx * d + px * j, jetY(P, d) + 0.05 + u * 0.2, P[2] + bz * d + pz * j, 0.5 + u * 1.5, (3.4 - 0.6 * u) * env, (1.9 - 0.75 * u) * env, (0.6 - 0.35 * u) * env, 0.75 * env * Math.min(1, u * 9), seed, seed);
      }
      // at its end it has lost its speed and billows out: forward a little, and far out to both sides
      const N2 = 44, run = MLRS.back - JET;
      for (let i = 0; i < N2; i++) {
        const c = t * 1.5 + i / N2 + hash2(i, 2, 302), u = c - Math.floor(c), seed = Math.floor(c) * N2 + i;
        // a third rolls on straight back, the rest is thrown out to the two sides
        const h = hash2(seed, 3, 303), a = h < 0.34 ? (h / 0.34 - 0.5) * 0.9 : (h < 0.67 ? 1 : -1) * (0.75 + hash2(seed, 9, 303) * 0.95), d = 0.2 + u * run * (0.75 + 0.5 * hash2(seed, 4, 304));
        const dx = bx * Math.cos(a) - bz * Math.sin(a), dz = bz * Math.cos(a) + bx * Math.sin(a), k = (1 - u) ** 0.9 * env;
        fx.fire(sx + dx * d, WASH_Y + 0.1 + u * 0.9, sz + dz * d, 1.0 + u * 2.0, 3.6 * k, (1.85 - 0.45 * u) * k, (0.5 - 0.2 * u) * k, 0.85 * k * Math.min(1, u * 12), seed * 1.7, seed);
      }
    }
    // smoke: every part of the salvo leaves smoke that rolls out over the deck, rises and thins
    const N3 = 44, life = 4.0;
    for (let i = 0; i < N3; i++) {
      const born = ((i + hash2(i, 5, 305)) / N3) * (w.salvoLen + 0.3), age = w.salvo - born;
      if (age < 0 || age > life) continue;
      const a = (hash2(i, 6, 306) - 0.5) * 3.4, d = 0.5 + (2.0 + 2.2 * hash2(i, 7, 307)) * (1 - Math.exp(-age * 1.25)), k = age / life;
      const dx = bx * Math.cos(a) - bz * Math.sin(a), dz = bz * Math.cos(a) + bx * Math.sin(a);
      fx.smoke(sx + dx * d, WASH_Y + 0.3 + age * 0.42, sz + dz * d, 1.1 + age * 0.8, SMOKE, 0.8 + hash2(i, 8, 308) * 0.6, 0.5 * Math.min(1, age / 0.25) * (1 - k) ** 1.3, i * 2.1 + k, i + 0.5, 1);
    }
  }
  // each rocket leaving: a small spit of flame at its mouth (small on purpose: the salvo's light is the backblast)
  const s = w.sinceShot;
  if (w.firing && s >= 0 && s < 0.09) {
    const k = 1 - s / 0.09, mx = w.x + 0.5 + ca * 0.42, mz = w.y + 0.5 + sa * 0.42;
    fx.disc(mx, MLRS.muzzleH, mz, 0.8, 4.2 * k, 2.8 * k, 1.2 * k);
  }
}

function rocketFx(fx, r) {
  const u = Math.min(1, r.age / r.flight), flying = r.age < r.flight;
  if (flying) {
    // the motor: a short hard flame and its glow
    rocketPos(_v, r, u);
    rocketPos(_w, r, Math.max(0, u - 0.035));
    const dx = _v[0] - _w[0], dy = _v[1] - _w[1], dz = _v[2] - _w[2], dl = Math.hypot(dx, dy, dz) || 1, nx = dx / dl, ny = dy / dl, nz = dz / dl;
    const tx = _v[0] - nx * 0.25, ty = _v[1] - ny * 0.25, tz = _v[2] - nz * 0.25; // the tail of the rocket
    fx.streak(tx - nx * 1.15, ty - ny * 1.15, tz - nz * 1.15, tx + nx * 0.1, ty + ny * 0.1, tz + nz * 0.1, 0.26, 6.5, 3.6, 1.2);
    fx.disc(tx - nx * 0.12, ty - ny * 0.12, tz - nz * 0.12, 0.42, 5.0, 3.6, 1.8);
  }
  // the smoke trail stays where the rocket left it: puffs at fixed points of the path, each as old as the time since it passed
  const N = 11;
  for (let i = 0; i < N; i++) {
    const ui = (i + 0.35) / N;
    if (ui > u) break;
    const age = r.age - ui * r.flight;
    if (age > MLRS.smoke) continue;
    rocketPos(_w, r, ui);
    const k = age / MLRS.smoke;
    fx.smoke(_w[0] + (hash2(i, r.id, 311) - 0.5) * 0.3 * k, _w[1] + age * 0.22, _w[2] + (hash2(i, r.id, 312) - 0.5) * 0.3 * k, 0.34 + k * 1.05, PALE, 1, 0.52 * Math.min(1, age / 0.05) * (1 - k) ** 1.5, i + r.id, i * 3 + r.id, 1);
    // fresh exhaust still glows for a moment: that is what draws the trail in the dark
    if (age < 0.4) { const g = (1 - age / 0.4) ** 2; fx.fire(_w[0], _w[1], _w[2], 0.3 + age * 0.8, 2.4 * g, 1.0 * g, 0.25 * g, 0.7 * g, i + r.id, i); }
  }
}

function rocketBlastFx(fx, b, safe) {
  const a = b.age, id = b.id, gy = b.h;
  fx.mark(_m.compose(_p.set(b.x, gy + 0.07, b.y), _q.identity(), _s.set(2.5, 1, 2.3)), _c.setRGB(0.72 * Math.min(1, a / 0.08) * Math.max(0, 1 - a / 16), hash2(id, 3, 9), 0));
  // a rocket's own flash is small and short; with flashes reduced it is softer still
  const fk = safe ? 0.45 : 1;
  if (a < 0.12) { const k = (1 - a / 0.12) * fk; fx.disc(b.x, gy + 0.5, b.y, 1.5 + a * 9, 7 * k, 5 * k, 2.6 * k); }
  if (a < 0.3) { const k = (1 - a / 0.3) ** 2 * fk; fx.ring(b.x, gy + 0.25, b.y, 0.9 + a * 8.5, 1.3 * k, 0.6 * k, 0.2 * k); }
  if (a < 0.55) for (let i = 0; i < 7; i++) {
    const r = hash2(i, id, 21) * TAU, d = (0.15 + hash2(i, id, 22) * 0.6) * Math.min(1, a / 0.14), k = (1 - a / 0.55) ** 1.5, s = 0.4 + hash2(i, id, 23) * 0.45 + a * 1.2;
    fx.fire(b.x + Math.cos(r) * d, gy + 0.35 + a * 1.3, b.y + Math.sin(r) * d, s, 3.5 * k, (1.3 + hash2(i, id, 24) * 0.6) * k, 0.4 * k, 0.9 * k, r + a * 2, i);
  }
  if (a < 0.7) for (let i = 0; i < 12; i++) {
    const r = hash2(i, id, 31) * TAU, v = 2.5 + hash2(i, id, 32) * 5.5, up = 1.6 + hash2(i, id, 33) * 3.6, life = 0.25 + hash2(i, id, 34) * 0.45;
    if (a > life) continue;
    const a0 = Math.max(0, a - 0.04), k = 1 - a / life, f1 = v * a * (1 - a * 0.5), f0 = v * a0 * (1 - a0 * 0.5);
    fx.streak(b.x + Math.cos(r) * f0, Math.max(gy, gy + 0.2 + up * a0 - 9 * a0 * a0), b.y + Math.sin(r) * f0, b.x + Math.cos(r) * f1, Math.max(gy, gy + 0.2 + up * a - 9 * a * a), b.y + Math.sin(r) * f1, 0.07, 4 * k, 1.8 * k, 0.4 * k);
  }
  if (a < 3.0) for (let i = 0; i < 7; i++) {
    const r = hash2(i, id, 41) * TAU, d = hash2(i, id, 42) * 0.9, k = a / 3.0;
    fx.smoke(b.x + Math.cos(r) * d * (0.5 + k), gy + 0.5 + k * 2.1, b.y + Math.sin(r) * d * (0.5 + k), 0.75 + k * 1.8, SOOT, 0.8 + hash2(i, id, 43) * 0.8, 0.58 * Math.min(1, a / 0.1) * (1 - k) ** 1.3, r + k, i + id, 1);
  }
  if (a < ROCKET_DEBRIS.life) for (let i = 0; i < 12; i++) fx.chunk(b.x, gy + 0.22, b.y, gy, id, i, a, ROCKET_DEBRIS);
}

function thermoGunFx(fx, w) {
  // one heavy thump: a short flame out of the tube and a ring of smoke rolling off the wall top
  const s = w.sinceShot;
  if (s < 0) return;
  const ca = Math.cos(w.aim), sa = Math.sin(w.aim), mx = w.x + 0.5 + ca * 0.45, mz = w.y + 0.5 + sa * 0.45, my = THERMO.muzzleH;
  if (s < 0.16) { const k = 1 - s / 0.16; fx.disc(mx, my + 0.2, mz, 2.0, 5 * k, 3.0 * k, 1.2 * k); fx.fire(mx + ca * 0.25, my + 0.35, mz + sa * 0.25, 0.8 + s * 3.5, 4 * k, 1.9 * k, 0.5 * k, 0.9 * k, s * 9, 3); }
  if (s < 2.8) for (let i = 0; i < 9; i++) {
    const a = s / 2.8, r = hash2(i, 11, 325) * TAU, d = 0.3 + a * (0.6 + hash2(i, 12, 325) * 0.8);
    fx.smoke(mx + Math.cos(r) * d, my + 0.1 + a * 1.0, mz + Math.sin(r) * d, 0.6 + a * 1.5, SMOKE, 1, 0.5 * Math.min(1, s / 0.05) * (1 - a) ** 1.5, r + a, i + 0.5, 1);
  }
}

const MIST = [0.66, 0.66, 0.63], DUSTC = [0.37, 0.33, 0.28];
const THERMO_DEBRIS = { v0: 2.0, v1: 7.5, u0: 2.5, u1: 6.0, s0: 0.05, s1: 0.2, life: 9, hot: 0.75, col: [0.16, 0.15, 0.145], k0: 0.5, k1: 0.9 };

/** The thermobaric round's four beats: impact, cloud, dome of fire, pressure ring (the dome and the skirt are meshes). */
function thermoBlastFx(fx, b, safe) {
  const a = b.age, id = b.id, gy = b.h, s = a - THERMO.ignite;
  // what stays: a wide scorch
  if (s > 0) fx.mark(_m.compose(_p.set(b.x, gy + 0.08, b.y), _q.identity(), _s.set(THERMO.domeR * 2.3, 1, THERMO.domeR * 2.2)), _c.setRGB(0.82 * Math.min(1, s / 0.5) * Math.max(0, 1 - a / 50), hash2(id, 3, 9), 0));
  // 1. impact: a dull thud, the canister bursts
  if (a < 0.12) { const k = 1 - a / 0.12; fx.disc(b.x, gy + 0.4, b.y, 1.3 + a * 6, 3.2 * k, 2.4 * k, 1.5 * k); }
  if (a < 0.6) for (let i = 0; i < 8; i++) {
    const r = hash2(i, id, 331) * TAU, k = a / 0.6, d = 0.3 + k * 1.2;
    fx.smoke(b.x + Math.cos(r) * d, gy + 0.3 + k * 0.5, b.y + Math.sin(r) * d, 0.5 + k * 1.0, DUSTC, 1, 0.5 * (1 - k), r, i + id, 0.6);
  }
  // 2. the cloud: a pale mist of fuel rolls out low over the ground and thickens until it catches
  if (a < THERMO.ignite + 0.14) {
    const grow = 1 - (1 - clamp01(a / THERMO.ignite)) ** 2.2, gone = s > 0 ? 1 - s / 0.14 : 1;
    for (let i = 0; i < 64; i++) {
      const r = hash2(i, id, 341) * TAU + a * 0.25, d = Math.sqrt(hash2(i, id, 342)) * THERMO.cloudR * grow, h = hash2(i, id, 343);
      fx.smoke(b.x + Math.cos(r) * d, gy + 0.45 + h * 1.5 * grow, b.y + Math.sin(r) * d, (1.2 + h * 1.4) * (0.4 + 0.6 * grow), MIST, 1, 0.26 * Math.min(1, a / 0.12) * gone, r, i + id, 1);
    }
  }
  if (s < 0) return;
  const shape = domeShape(s, safe), lv = shape.level, white = b.core === 'white' ? 1 : 0;
  // 3. the dome of fire: the mesh gives the outline, these give it a boiling surface and a column that climbs out of it
  if (shape.fade > 0.01) {
    for (let i = 0; i < 26; i++) {
      const c = s * 0.8 + hash2(i, id, 351), u = c - Math.floor(c), seed = Math.floor(c) * 26 + i;
      const r = hash2(seed, id, 352) * TAU, d = Math.sqrt(hash2(seed, id, 353)) * shape.r * 0.86, top = shape.h * Math.sqrt(Math.max(0, 1 - (d / shape.r) ** 2));
      const k = Math.sin(u * Math.PI) * shape.fade * (0.35 + 0.65 * lv), w = white * Math.max(0, 1 - d / (shape.r * 0.6));
      fx.fire(b.x + Math.cos(r) * d, gy + top * (0.55 + 0.4 * u), b.y + Math.sin(r) * d, 1.5 + u * 1.6, (1.5 + 3.2 * w) * k, (0.42 + 3.6 * w) * k, (0.04 + 3.0 * w) * k, 0.6 * k, seed, seed);
    }
    if (s < 0.2) { const k = (1 - s / 0.2) * (safe ? 0.35 : 1); fx.disc(b.x, gy + 1.5, b.y, shape.r * 2.6, 3.4 * k, (1.8 + white) * k, (0.6 + 1.6 * white) * k); }
  }
  // sparks and hot fragments thrown out of the dome as it catches
  if (s < 1.1) for (let i = 0; i < 30; i++) {
    const r = hash2(i, id, 361) * TAU, v = 5 + hash2(i, id, 362) * 9, up = 3 + hash2(i, id, 363) * 6, life = 0.4 + hash2(i, id, 364) * 0.7;
    if (s > life) continue;
    const s0 = Math.max(0, s - 0.05), k = 1 - s / life, r0 = THERMO.domeR * 0.7;
    fx.streak(b.x + Math.cos(r) * (r0 + v * s0), Math.max(gy, gy + 1 + up * s0 - 9 * s0 * s0), b.y + Math.sin(r) * (r0 + v * s0), b.x + Math.cos(r) * (r0 + v * s), Math.max(gy, gy + 1 + up * s - 9 * s * s), b.y + Math.sin(r) * (r0 + v * s), 0.09, 4 * k, 2 * k, 0.5 * k);
  }
  if (s < THERMO_DEBRIS.life) for (let i = 0; i < 36; i++) fx.chunk(b.x + Math.cos(i * 2.4) * THERMO.domeR * 0.6, gy + 0.5, b.y + Math.sin(i * 2.4) * THERMO.domeR * 0.6, gy, id, i, s, THERMO_DEBRIS);
  // 4. the pressure ring: dust torn off the ground rides out on it (the flat skirt under it is a mesh)
  const R = ringRadius(s), out = (R - THERMO.domeR) / (THERMO.ringTo - THERMO.domeR);
  if (out < 0.99) for (let i = 0; i < 56; i++) {
    const r = (i / 56) * TAU + hash2(i, id, 371) * 0.1, back = hash2(i, id, 372) * (0.3 + out * 2.2), d = R - back, k = (1 - out) ** 1.2;
    fx.smoke(b.x + Math.cos(r) * d, gy + 0.35 + hash2(i, id, 373) * (0.5 + out * 0.9), b.y + Math.sin(r) * d, 1.0 + out * 1.5 + back * 0.3, DUSTC, 1.1, 0.5 * k * Math.min(1, s / 0.08), r * 3 + s, i + id, 0.5);
  }
  // afterwards: the dome goes to soot, and the soot climbs away
  if (s > THERMO.burn * 0.6 && s < THERMO.burn + 5.5) for (let i = 0; i < 34; i++) {
    const born = THERMO.burn * 0.6 + hash2(i, id, 381) * 1.6, age = s - born, life = 3.6;
    if (age < 0 || age > life) continue;
    const r = hash2(i, id, 382) * TAU, d = Math.sqrt(hash2(i, id, 383)) * THERMO.domeR * 0.8 * (1 - 0.25 * age / life), k = age / life;
    fx.smoke(b.x + Math.cos(r) * d, gy + 1.2 + age * 1.1, b.y + Math.sin(r) * d, 1.8 + age * 0.9, SOOT, 0.8 + hash2(i, id, 384), 0.6 * Math.min(1, age / 0.4) * (1 - k) ** 1.3, r + k, i + id, 1);
  }
}

// ---- railgun
function railGunFx(fx, w, safe) {
  const ca = Math.cos(w.aim), sa = Math.sin(w.aim), mx = w.x + 0.5 + ca * RAIL.muzzleOut, mz = w.y + 0.5 + sa * RAIL.muzzleOut, s = w.sinceShot;
  // while it charges a small cold glow grows between the rails
  if (w.charge > 0.5) { const k = (w.charge - 0.5) * 2; fx.disc(w.x + 0.5 + ca * 0.3, RAIL.muzzleH, w.y + 0.5 + sa * 0.3, 0.5 + 0.3 * k, 0.5 * k, 0.8 * k, 1.6 * k); }
  if (s < 0) return;
  if (s < 0.1) { const k = (1 - s / 0.1) * (safe ? 0.5 : 1); fx.disc(mx, RAIL.muzzleH, mz, 1.6, 3.5 * k, 5 * k, 8 * k); fx.ring(mx + ca * 0.4, RAIL.muzzleH, mz + sa * 0.4, 0.8 + s * 14, 1.0 * k, 1.5 * k, 2.6 * k); }
  // a thin wisp off the hot rails
  if (s < 1.0) for (let i = 0; i < 4; i++) { const k = s / 1.0; fx.smoke(w.x + 0.5 + ca * (0.2 + i * 0.22), RAIL.muzzleH + 0.1 + k * 0.6, w.y + 0.5 + sa * (0.2 + i * 0.22), 0.3 + k * 0.6, PALE, 1, 0.3 * (1 - k), i + s, i + 7, 1); }
}

/** How bright a railgun line still is at `age`: a hard start, then an afterglow that is gone after RAIL.glow seconds. */
export function railGlow(age, safe) {
  if (age < 0 || age >= RAIL.glow) return 0;
  const left = 1 - age / RAIL.glow;
  const hit = safe ? 0.45 * Math.min(1, age / 0.08) * Math.exp(-age / 0.2) : Math.exp(-age / 0.06);
  return (hit + 0.3 * left ** 1.5 + 0.04) * Math.min(1, left * 6);
}
function railFx(fx, r, safe) {
  const g = railGlow(r.age, safe), dx = r.x1 - r.x0, dz = r.y1 - r.y0, len = Math.hypot(dx, dz) || 1, nx = dx / len, nz = dz / len, dh = (r.h1 - r.h0) / len;
  if (g > 0.003) {
    // the line itself: a white-hot thread inside a blue sheath
    const wide = 0.5 + 0.9 * Math.exp(-r.age / 0.05);
    fx.streak(r.x0, r.h0, r.y0, r.x1, r.h1, r.y1, 0.2 * wide, 7.5 * g, 8.5 * g, 10 * g, 4);
    fx.streak(r.x0, r.h0, r.y0, r.x1, r.h1, r.y1, 0.75 * wide, 0.7 * g, 1.2 * g, 2.6 * g, 4);
  }
  // the air it tore: short bright slivers that drift off the line and die, and dust shaken up under it
  if (r.age < 0.55) for (let i = 0; i < 26; i++) {
    const d = (i + hash2(i, r.id, 411)) * (30 / 26), life = 0.2 + hash2(i, r.id, 412) * 0.35;
    if (r.age > life) continue;
    const k = (1 - r.age / life) * (safe ? 0.6 : 1), off = (hash2(i, r.id, 413) - 0.5) * 1.2 * r.age * 4, x = r.x0 + nx * d - nz * off, z = r.y0 + nz * d + nx * off, y = r.h0 + dh * d + (hash2(i, r.id, 414) - 0.3) * r.age * 2;
    fx.streak(x, y, z, x + nx * 0.5, y, z + nz * 0.5, 0.06, 2.4 * k, 3.4 * k, 5.5 * k);
  }
  if (r.age < 1.5) for (let i = 0; i < 22; i++) {
    const d = 1.5 + (i + hash2(i, r.id, 421)) * (28 / 22), k = r.age / 1.5, side = (hash2(i, r.id, 422) - 0.5) * (0.4 + k * 1.4);
    fx.smoke(r.x0 + nx * d - nz * side, GROUND_Y + 0.25 + k * 0.6, r.y0 + nz * d + nx * side, 0.5 + k * 1.1, DUSTC, 1, 0.36 * Math.min(1, r.age / 0.06) * (1 - k) ** 1.3, i + r.id, i * 3 + r.id, 0.6);
  }
}

// ---- white beam
function beamGunFx(fx, w, t) {
  const ca = Math.cos(w.aim), sa = Math.sin(w.aim), lx = w.x + 0.5 + ca * BEAM.emitterOut, lz = w.y + 0.5 + sa * BEAM.emitterOut;
  // charging shows from far away: the lens gathers a glow that grows for the whole charge
  if (!w.firing && w.charge > 0.02) { const k = w.charge * w.charge; fx.disc(lx, BEAM.emitterH, lz, 0.5 + 1.3 * k, 2.2 * k, 2.1 * k, 1.9 * k); if (w.charge > 0.8) fx.ring(lx, BEAM.emitterH, lz, 1.5 - (w.charge - 0.8) * 4, 0.7, 0.66, 0.6); }
  if (w.firing) fx.disc(lx, BEAM.emitterH, lz, 1.6, 6 * w.level, 5.7 * w.level, 5.2 * w.level);
}
function rayFx(fx, r, t) {
  const L = r.level;
  // the beam: a white thread in a wide soft sheath
  fx.streak(r.x0, r.h0, r.y0, r.x1, r.h1, r.y1, 0.24 * (0.4 + 0.6 * L), 8 * L, 7.6 * L, 6.9 * L, 4);
  fx.streak(r.x0, r.h0, r.y0, r.x1, r.h1, r.y1, 0.95, 1.1 * L, 1.02 * L, 0.9 * L, 4);
  // the hot spot: ground boiling under it
  fx.disc(r.x1, r.h1 + 0.35, r.y1, 2.6, 7 * L, 6.6 * L, 5.8 * L);
  fx.disc(r.x1, r.h1 + 0.3, r.y1, 5.5, 1.1 * L, 0.95 * L, 0.7 * L);
  for (let i = 0; i < 14; i++) {
    const c = t * 2.6 + i / 14, u = c - Math.floor(c), seed = Math.floor(c) * 14 + i, a = hash2(seed, 1, 431) * TAU, v = 2 + hash2(seed, 2, 431) * 5, up = 2.5 + hash2(seed, 3, 431) * 4, age = u * 0.38, a0 = Math.max(0, age - 0.05);
    fx.streak(r.x1 + Math.cos(a) * v * a0, r.h1 + 0.15 + up * a0 - 9 * a0 * a0, r.y1 + Math.sin(a) * v * a0, r.x1 + Math.cos(a) * v * age, r.h1 + 0.15 + up * age - 9 * age * age, r.y1 + Math.sin(a) * v * age, 0.07, 5 * L * (1 - u), 3.6 * L * (1 - u), 1.6 * L * (1 - u));
  }
}
/** Smoke and steam off the molten line: it rises from where the spot has been, thickest where it is freshest. */
function burnFx(fx, b, t) {
  const N = 30;
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, c = b.age - u * b.dur; // seconds since the spot passed this point of the arc
    if (c < 0 || c > 7) continue;
    const a = b.a0 + (b.a1 - b.a0) * u, x = b.cx + Math.cos(a) * b.r, z = b.cy + Math.sin(a) * b.r;
    const cyc = t / 2.2 + hash2(i, b.id, 441), p = cyc - Math.floor(cyc), seed = Math.floor(cyc) * N + i, k = Math.exp(-c / 2.5);
    fx.smoke(x + (hash2(seed, 1, 442) - 0.5) * 0.5, GROUND_Y + 0.3 + p * 1.9, z + (hash2(seed, 2, 442) - 0.5) * 0.5, 0.45 + p * 1.2, PALE, 1, 0.42 * k * Math.sin(p * Math.PI), seed, seed, 0.8);
  }
}

// ---- rotary cannon
function rotaryFx(fx, w, t, safe) {
  const ca = Math.cos(w.aim), sa = Math.sin(w.aim), mx = w.x + 0.5 + ca * (ROTARY.muzzleOut + 0.06), mz = w.y + 0.5 + sa * (ROTARY.muzzleOut + 0.06), my = ROTARY.muzzleH, s = w.sinceShot;
  // twenty rounds a second would be a strobe if every shot flashed: the muzzle flame is ONE small flame that stays on
  // while the gun fires, wavering a little; it pales from amber to yellow-white as the barrels heat
  if (w.firing && s >= 0 && s < 0.12) {
    const on = 1 - smooth((s - 0.06) / 0.06), wob = safe ? 1 : 0.9 + 0.1 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 14.3 + 2), h = w.heat;
    fx.streak(mx - ca * 0.05, my, mz - sa * 0.05, mx + ca * 0.95 * wob, my, mz + sa * 0.95 * wob, 0.6, 4.6 * on, (2.9 + 1.2 * h) * on, (1.1 + 1.6 * h) * on, 2);
    fx.disc(mx + ca * 0.2, my, mz + sa * 0.2, 0.8, 2.6 * on, (1.8 + 0.6 * h) * on, (0.7 + 0.9 * h) * on);
  }
  // gun smoke streams off the muzzle while it fires and hangs a moment after
  for (let i = 0; i < 9; i++) {
    const life = 1.2, c = t / life + i / 9, u = c - Math.floor(c), age = u * life;
    const since = w.firing ? 0 : (s < 0 ? 9 : s);
    if (since + 0.0 > 1.2 - age && !w.firing) continue;
    if (!w.firing && s < 0) continue;
    const d = 0.5 + age * 1.3;
    fx.smoke(mx + ca * d + (hash2(i, 3, 451) - 0.5) * 0.3, my + 0.05 + u * 0.6, mz + sa * d + (hash2(i, 4, 451) - 0.5) * 0.3, 0.35 + u * 0.8, SMOKE, 1, 0.34 * (1 - u) * Math.min(1, w.rate * 2), i + Math.floor(c), i * 5, 1);
  }
}
/** One round of the rotary cannon: every other one is a tracer; all of them kick up a small spark where they land. */
function roundFx(fx, s) {
  const life = 0.09, dx = s.x1 - s.x0, dy = s.h1 - s.h0, dz = s.y1 - s.y0, len = Math.hypot(dx, dy, dz) || 1;
  if (s.age < life) {
    if (!s.tracer) return;
    const head = Math.min(1, s.age / life + 0.1), tail = Math.max(0, head - 2.4 / len);
    fx.streak(s.x0 + dx * tail, s.h0 + dy * tail, s.y0 + dz * tail, s.x0 + dx * head, s.h0 + dy * head, s.y0 + dz * head, 0.13, 4.4, 2.7, 0.9);
  } else if (s.age < life + 0.09) {
    const k = 1 - (s.age - life) / 0.09;
    fx.disc(s.x1, s.h1 + 0.08, s.y1, 0.4, 2.2 * k, 1.4 * k, 0.5 * k);
  }
}

// ---------------------------------------------------------------------------------------------------- light

/** What the weapons throw into the shared light array. `rig` is the light rig (see lights.js). */
export function weaponLights(rig, list) {
  const t = list.time, safe = rig.safe;
  for (const w of list.weapons) {
    // every test weapon stands in the small pale pool of its own work lamp, so it can be read in the dark
    rig.flash(w.x + 0.5, MOUNT_Y + 1.5, w.y + 0.5, 2.6, ARMS.rifle, 2.2);
    if (w.kind === 'rail') {
      const s = w.sinceShot, ca = Math.cos(w.aim), sa = Math.sin(w.aim);
      if (w.charge > 0.5) rig.flash(w.x + 0.5 + ca * 0.3, RAIL.muzzleH + 0.3, w.y + 0.5 + sa * 0.3, 3.5, ARMS.rail, 3 * (w.charge - 0.5) * 2);
      if (s >= 0 && s < 0.15) rig.flash(w.x + 0.5 + ca * 0.9, RAIL.muzzleH + 0.2, w.y + 0.5 + sa * 0.9, 8, ARMS.rail, rig.spike(46 * (1 - s / 0.15)));
    } else if (w.kind === 'beam') {
      const ca = Math.cos(w.aim), sa = Math.sin(w.aim);
      if (!w.firing && w.charge > 0.05) rig.flash(w.x + 0.5 + ca * 0.5, BEAM.emitterH + 0.3, w.y + 0.5 + sa * 0.5, 4.5, ARMS.beam, 5 * w.charge * w.charge);
    } else if (w.kind === 'rotary') {
      // the muzzle light stays on for the burst, like the flame (no flash per round)
      const s = w.sinceShot;
      if (w.firing && s >= 0 && s < 0.12) { const on = 1 - smooth((s - 0.06) / 0.06); rig.flash(w.x + 0.5 + Math.cos(w.aim) * 1.1, ROTARY.muzzleH + 0.25, w.y + 0.5 + Math.sin(w.aim) * 1.1, 6, w.heat > 0.6 ? ARMS.rotaryHot : ARMS.rotary, (safe ? 6 : 9) * on); }
    }
    if (w.kind === 'thermo' && w.sinceShot >= 0 && w.sinceShot < 0.18) rig.flash(w.x + 0.5 + Math.cos(w.aim) * 0.5, THERMO.muzzleH + 0.3, w.y + 0.5 + Math.sin(w.aim) * 0.5, 8, ARMS.thermo, rig.spike(34 * (1 - w.sinceShot / 0.18)));
    if (w.kind === 'mlrs') {
      const env = backblast(w.salvo, w.salvoLen, safe);
      if (env > 0) {
        // the backblast is one steady light for the whole salvo (a slow, shallow waver; none with flashes reduced)
        const P = blastPath(_path, w), waver = safe ? 1 : 1 + 0.05 * Math.sin(t * 7.3) + 0.03 * Math.sin(t * 11.9 + 1);
        rig.flash(P[5], WASH_Y + 1.0, P[6], 11, ARMS.rocketLight, (safe ? 26 : 40) * env * waver);
        rig.flash(P[0] + P[3] * 0.9, P[1] + 0.5, P[2] + P[4] * 0.9, 6, ARMS.rocketCore, (safe ? 8 : 12) * env);
      }
    }
  }
  for (const sh of list.shells) {
    if (sh.kind !== 'thermo' || sh.age >= sh.flight) continue;
    lobPos(_v, sh, sh.age / sh.flight, THERMO.muzzleH, THERMO.peak);
    rig.flash(_v[0], _v[1], _v[2], 4.5, ARMS.thermo, 4);
  }
  for (const b of list.blasts) {
    if (b.kind !== 'thermo') continue;
    if (list.stages && list.stages.fire) { rig.blast.lights(rig, b, safe); continue; }
    const a = b.age, s = a - THERMO.ignite;
    if (a < 0.2) rig.flash(b.x, b.h + 0.6, b.y, 6, ARMS.rifle, rig.spike(14 * (1 - a / 0.2)));
    // the burster keeps a faint pale light inside the fuel mist, so the cloud can be seen spreading in the dark
    if (s < 0) { rig.flash(b.x, b.h + 2.4, b.y, 14, ARMS.beam, 20 * Math.min(1, a / 0.15)); continue; }
    const shape = domeShape(s, safe), c = _c.copy(ARMS.thermo);
    if (b.core === 'white') c.lerp(ARMS.thermoCore, 0.62);
    if (shape.level > 0.004) {
      // the dome is a big light: the burst lamp throws the shadows of walls and monsters outward, the array light fills smoke and dust
      rig.burst(b.x, b.h + 4.4, b.y, 34, c, (b.core === 'white' ? 330 : 270) * shape.level);
      rig.flash(b.x, b.h + 2.4, b.y, 24, c, 34 * shape.level);
    }
    // what is left glows on for a few seconds
    if (s < 6) rig.flash(b.x, b.h + 1.0, b.y, 9, ARMS.rocket, 4 * Math.min(1, s / 0.5) * (1 - s / 6) ** 2);
  }
  // the railgun's line lights what it passes: three lights along the first stretch of it, gone with the afterglow
  for (const r of list.rails) {
    const g = railGlow(r.age, safe);
    if (g < 0.004) continue;
    const dx = r.x1 - r.x0, dz = r.y1 - r.y0, len = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < 3; i++) { const d = 4 + i * 8; rig.flash(r.x0 + (dx / len) * d, r.h0 + 0.5, r.y0 + (dz / len) * d, 10, ARMS.rail, 30 * g); }
  }
  // the white beam: its hot spot is a small sun close to the ground. It takes the burst lamp, so every monster and
  // rock near it throws a shadow that turns as the spot moves; the array light fills smoke, dust and steam.
  for (const r of list.rays) {
    rig.burst(r.x1, GROUND_Y + 1.25, r.y1, 17, ARMS.beam, 62 * r.level);
    rig.flash(r.x1, GROUND_Y + 0.9, r.y1, 9, ARMS.beam, 26 * r.level);
    rig.flash(r.x0 + (r.x1 - r.x0) * 0.45, r.h0 + (r.h1 - r.h0) * 0.45 + 0.3, r.y0 + (r.y1 - r.y0) * 0.45, 5.5, ARMS.beam, 7 * r.level);
  }
  // the molten line glows on: ONE orange light where it is freshest
  for (const b of list.burns) {
    const u = clamp01(b.age / b.dur), a = b.a0 + (b.a1 - b.a0) * Math.max(0, u - 0.18), c = Math.max(0, b.age - b.dur), k = Math.exp(-c / 2.2);
    if (k > 0.02) rig.flash(b.cx + Math.cos(a) * b.r, GROUND_Y + 0.7, b.cy + Math.sin(a) * b.r, 6.5, ARMS.rocket, 5 * k);
  }
  // the rotary cannon's rounds: ONE small light where the stream lands
  {
    let n = 0, x = 0, y = 0, z = 0;
    for (const s of list.shots) if (s.kind === 'rotary' && s.age >= 0.09 && s.age < 0.2) { x += s.x1; y += s.h1; z += s.y1; n++; }
    if (n) rig.flash(x / n, y / n + 0.5, z / n, 4.5, ARMS.rotary, safe ? 3 : 5);
  }
  // rockets in flight: ONE light at their middle, however many are in the air
  let n = 0, x = 0, y = 0, z = 0;
  for (const r of list.rockets) {
    if (r.age >= r.flight) continue;
    rocketPos(_v, r, r.age / r.flight);
    x += _v[0]; y += _v[1]; z += _v[2]; n++;
  }
  if (n) rig.flash(x / n, y / n, z / n, 8, ARMS.rocketLight, 8 * Math.sqrt(n));
  // rocket blasts: the newest ones flash on their own; all their embers together are ONE light
  let sum = 0; x = 0; z = 0;
  for (const b of list.blasts) {
    if (b.kind !== 'rocket') continue;
    const a = b.age;
    if (a < 0.4) rig.flash(b.x, b.h + 0.8, b.y, 6, ARMS.rocketLight, rig.spike(24 * Math.exp(-a / 0.1))); // small and soft: four of them land in a second
    if (a < 2.4) { const k = (1 - a / 2.4) ** 2 * Math.min(1, a / (safe ? 0.3 : 0.08)); sum += k; x += b.x * k; z += b.y * k; }
  }
  if (sum > 0.01) rig.flash(x / sum, GROUND_Y + 1.6, z / sum, 13, ARMS.rocketLight, 5.5 * Math.pow(sum, 0.75));
}
