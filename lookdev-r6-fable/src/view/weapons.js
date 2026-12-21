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
import { MLRS, rocketPos } from '../core/range.js';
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

const ROCKET_BODY = new THREE.Color().setRGB(0.62, 0.6, 0.52), ROCKET_NOSE = new THREE.Color().setRGB(0.75, 0.22, 0.1);

export class Weapons {
  constructor(scene, mats) {
    const B = (name, geo, mat, cap, o) => new Batch(scene, name, geo, mat, cap, o);
    const S = mats.solid;
    this.b = {
      mount: B('weaponMount', mountGeo(), S, 8),
      pod: B('rocketPod', mlrsPodGeo(), S, 2, { cast: true }),
      rod: B('rods', rodGeo(), S, 96),
      lamp: B('weaponLamps', lampGeo(), mats.unlit, 96, { receive: false, order: 3 }),
    };
    this.live = [this.b.pod, this.b.rod, this.b.lamp];
    this.count = -1;
  }

  sync(list) {
    const b = this.b, W = list.weapons;
    if (W.length !== this.count || list.map !== this.mapRef) {
      this.count = W.length; this.mapRef = list.map;
      b.mount.begin();
      for (const w of W) b.mount.put(mat(_m, w.x + 0.5, MOUNT_Y, w.y + 0.5));
      b.mount.end();
    }
    for (const x of this.live) x.begin();
    for (const w of W) {
      if (w.kind === 'mlrs') this.mlrs(w, list.time);
    }
    this.rockets(list);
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

const SMOKE = [0.3, 0.29, 0.28], SOOT = [0.13, 0.125, 0.12], PALE = [0.46, 0.44, 0.42];
const ROCKET_DEBRIS = { v0: 1.0, v1: 4.2, u0: 1.8, u1: 4.2, s0: 0.05, s1: 0.16, life: 7, hot: 0.5, col: [0.2, 0.19, 0.185], k0: 0.5, k1: 0.9 };

// ---------------------------------------------------------------------------------------------------- effects

/** Everything the weapons put into the air this frame. `fx` is the effect pool (see fx.js). */
export function weaponFx(fx, list) {
  const t = list.time, safe = !!list.safe;
  for (const w of list.weapons) {
    if (w.kind === 'mlrs') mlrsFx(fx, w, t, safe);
  }
  for (const r of list.rockets) rocketFx(fx, r);
  for (const b of list.blasts) {
    if (b.kind === 'rocket') rocketBlastFx(fx, b, safe);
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
      fx.streak(P[0], P[1], P[2], P[0] + bx * (JET + 0.9), WASH_Y, P[2] + bz * (JET + 0.9), 1.7, 1.5 * env, 0.55 * env, 0.1 * env);
      fx.disc(P[0], P[1], P[2], 0.9, 5 * env, 3.8 * env, 2.0 * env);
      fx.disc(sx, WASH_Y + 0.3, sz, 5.4, 1.0 * env, 0.36 * env, 0.08 * env);
      // the column: burning gas streaming straight back over the deck, widening as it goes
      const N1 = 22;
      for (let i = 0; i < N1; i++) {
        const c = t * 3.1 + i / N1, u = c - Math.floor(c), seed = Math.floor(c) * N1 + i, d = u * JET;
        const j = (hash2(seed, 1, 301) - 0.5) * 0.9 * u;
        fx.fire(P[0] + bx * d + px * j, jetY(P, d) + 0.05 + u * 0.2, P[2] + bz * d + pz * j, 0.5 + u * 1.5, (3.4 - 0.6 * u) * env, (1.75 - 1.0 * u) * env, (0.55 - 0.45 * u) * env, 0.75 * env * Math.min(1, u * 9), seed, seed);
      }
      // at its end it has lost its speed and billows out: forward a little, and far out to both sides
      const N2 = 44, run = MLRS.back - JET;
      for (let i = 0; i < N2; i++) {
        const c = t * 1.5 + i / N2 + hash2(i, 2, 302), u = c - Math.floor(c), seed = Math.floor(c) * N2 + i;
        // a third rolls on straight back, the rest is thrown out to the two sides
        const h = hash2(seed, 3, 303), a = h < 0.34 ? (h / 0.34 - 0.5) * 0.9 : (h < 0.67 ? 1 : -1) * (0.75 + hash2(seed, 9, 303) * 0.95), d = 0.2 + u * run * (0.75 + 0.5 * hash2(seed, 4, 304));
        const dx = bx * Math.cos(a) - bz * Math.sin(a), dz = bz * Math.cos(a) + bx * Math.sin(a), k = (1 - u) ** 0.9 * env;
        fx.fire(sx + dx * d, WASH_Y + 0.1 + u * 0.9, sz + dz * d, 1.0 + u * 2.0, 3.8 * k, (1.6 - 1.0 * u) * k, 0.3 * k * (1 - u), 0.85 * k * Math.min(1, u * 12), seed * 1.7, seed);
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
  if (fx.decal.n < fx.decal.cap) fx.decal.put(_m.compose(_p.set(b.x, gy + 0.07, b.y), _q.identity(), _s.set(2.5, 1, 2.3)), _c.setRGB(0.72 * Math.min(1, a / 0.08) * Math.max(0, 1 - a / 16), hash2(id, 3, 9), 0));
  // a rocket's own flash is small and short; with flashes reduced it is softer still
  const fk = safe ? 0.45 : 1;
  if (a < 0.12) { const k = (1 - a / 0.12) * fk; fx.disc(b.x, gy + 0.5, b.y, 1.5 + a * 9, 7 * k, 5 * k, 2.6 * k); }
  if (a < 0.3) { const k = (1 - a / 0.3) ** 2 * fk; fx.ring(b.x, gy + 0.25, b.y, 0.9 + a * 8.5, 1.3 * k, 0.6 * k, 0.2 * k); }
  if (a < 0.55) for (let i = 0; i < 7; i++) {
    const r = hash2(i, id, 21) * TAU, d = (0.15 + hash2(i, id, 22) * 0.6) * Math.min(1, a / 0.14), k = (1 - a / 0.55) ** 1.5, s = 0.4 + hash2(i, id, 23) * 0.45 + a * 1.2;
    fx.fire(b.x + Math.cos(r) * d, gy + 0.35 + a * 1.3, b.y + Math.sin(r) * d, s, 3.6 * k, (0.9 + hash2(i, id, 24) * 0.6) * k, 0.16 * k, 0.9 * k, r + a * 2, i);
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

// ---------------------------------------------------------------------------------------------------- light

/** What the weapons throw into the shared light array. `rig` is the light rig (see lights.js). */
export function weaponLights(rig, list) {
  const t = list.time, safe = rig.safe;
  for (const w of list.weapons) {
    // every test weapon stands in the small pale pool of its own work lamp, so it can be read in the dark
    rig.flash(w.x + 0.5, MOUNT_Y + 1.5, w.y + 0.5, 2.6, ARMS.rifle, 2.2);
    if (w.kind === 'mlrs') {
      const env = backblast(w.salvo, w.salvoLen, safe);
      if (env > 0) {
        // the backblast is one steady light for the whole salvo (a slow, shallow waver; none with flashes reduced)
        const P = blastPath(_path, w), waver = safe ? 1 : 1 + 0.05 * Math.sin(t * 7.3) + 0.03 * Math.sin(t * 11.9 + 1);
        rig.flash(P[5], WASH_Y + 1.0, P[6], 11, ARMS.rocket, (safe ? 26 : 40) * env * waver);
        rig.flash(P[0] + P[3] * 0.9, P[1] + 0.5, P[2] + P[4] * 0.9, 6, ARMS.rocketCore, (safe ? 8 : 12) * env);
      }
    }
  }
  // rockets in flight: ONE light at their middle, however many are in the air
  let n = 0, x = 0, y = 0, z = 0;
  for (const r of list.rockets) {
    if (r.age >= r.flight) continue;
    rocketPos(_v, r, r.age / r.flight);
    x += _v[0]; y += _v[1]; z += _v[2]; n++;
  }
  if (n) rig.flash(x / n, y / n, z / n, 8, ARMS.rocket, 8 * Math.sqrt(n));
  // rocket blasts: the newest ones flash on their own; all their embers together are ONE light
  let sum = 0; x = 0; z = 0;
  for (const b of list.blasts) {
    if (b.kind !== 'rocket') continue;
    const a = b.age;
    if (a < 0.3) rig.flash(b.x, b.h + 0.8, b.y, 7.5, ARMS.rocket, rig.spike(70 * Math.exp(-a / 0.07)));
    if (a < 2.4) { const k = (1 - a / 2.4) ** 2 * Math.min(1, a / (safe ? 0.3 : 0.08)); sum += k; x += b.x * k; z += b.y * k; }
  }
  if (sum > 0.01) rig.flash(x / sum, GROUND_Y + 1.6, z / sum, 13, ARMS.rocket, 5.5 * Math.pow(sum, 0.75));
}
