// Short-lived effects: muzzle flashes, tracers, the mortar shell and its trail, blasts, smoke, dust.
// Four instanced batches of flat sprites. Nothing here keeps state between frames: every sprite is a
// function of the ages in the draw list, so the same list always gives the same picture.
import * as THREE from 'three';
import { GROUND_Y, WALL_H } from './dims.js';
import { hash2 } from '../core/rng.js';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _r = new THREE.Quaternion();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _c = new THREE.Color();
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

/** How high the mortar shell climbs, and how much of that height is shown as an upward shift on a top-down screen. */
export const SHELL_PEAK = 5.5;
const SHELL_SCREEN_LIFT = 0.5;

class Sprites {
  constructor(scene, name, material, cap, alpha = false) {
    const g = new THREE.PlaneGeometry(1, 1);
    if (alpha) {
      this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
      this.alpha.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('iAlpha', this.alpha);
    }
    this.mesh = new THREE.InstancedMesh(g, material, cap);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.count = 0;
    this.mesh.renderOrder = 10;
    this.cap = cap;
    this.n = 0;
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(matrix, color, alpha = 1) {
    if (this.n >= this.cap) return;
    this.mesh.setMatrixAt(this.n, matrix);
    this.mesh.setColorAt(this.n, color);
    if (this.alpha) this.alpha.array[this.n] = alpha;
    this.n++;
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    if (this.alpha) this.alpha.needsUpdate = true;
  }
}

export class Fx {
  constructor(scene, mats) {
    const m = mats.m;
    this.decal = new Sprites(scene, 'fxDecal', m.fxDecal, 48, true);
    this.smoke = new Sprites(scene, 'fxSmoke', m.fxSmoke, 420, true);
    this.glow = new Sprites(scene, 'fxGlow', m.fxGlow, 700);
    this.flash = new Sprites(scene, 'fxFlash', m.fxFlash, 24);
    this.decal.mesh.renderOrder = 5;
    this.smoke.mesh.renderOrder = 8;
    this.camQ = new THREE.Quaternion();
    this.lift = 0;
  }

  /** Sprite that faces the camera. */
  bill(batch, x, y, z, sx, sy, roll, color, alpha) {
    _r.setFromAxisAngle(AXIS_Z, roll);
    _q.copy(this.camQ).multiply(_r);
    batch.put(_m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, 1)), color, alpha);
  }
  /** Sprite lying flat (decals on the ground, light pools). */
  flat(batch, x, y, z, sx, sz, yaw, color, alpha) {
    _r.setFromAxisAngle(AXIS_Z, yaw);
    _q.copy(FLAT).multiply(_r);
    batch.put(_m.compose(_p.set(x, y, z), _q, _s.set(sx, sz, 1)), color, alpha);
  }
  /** Streak from a to b, lying roughly flat (tracers, sparks). */
  streak(batch, ax, ay, az, bx, by, bz, width, color) {
    _x.set(bx - ax, by - ay, bz - az);
    const len = _x.length() || 1e-4;
    _x.multiplyScalar(1 / len);
    _y.set(0, 1, 0).cross(_x);
    if (_y.lengthSq() < 1e-6) _y.set(1, 0, 0);
    _y.normalize();
    _z.crossVectors(_x, _y);
    _m.makeBasis(_x.multiplyScalar(len), _y.multiplyScalar(width), _z);
    _m.setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    batch.put(_m, color);
  }

  sync(list, info, camera) {
    this.camQ.copy(camera.quaternion);
    // a straight-down camera cannot show height, so the shell's height is also drawn as a shift up the screen
    const tilt = (list.camera.tilt * Math.PI) / 180;
    this.lift = SHELL_SCREEN_LIFT * Math.max(0, (Math.sin(tilt) - 0.9) / 0.1);
    for (const b of [this.decal, this.smoke, this.glow, this.flash]) b.begin();
    const night = list.light.tier !== 'day';
    // unlit smoke and dust are scaled by how much light the tier has, so they never glow in the dark
    const SG = list.light.tier === 'day' ? 1 : list.light.tier === 'night' ? 0.2 : 0.3;
    const SHAFT = list.light.tier === 'day' ? 0.35 : 1;
    const t = list.time;

    // ---- muzzle flashes
    const muzzle = (x, y, z, facing, since, size) => {
      if (since < 0 || since > 0.07) return;
      const k = 1 - since / 0.07;
      _c.setRGB(3.2 * k, 2.3 * k, 1.1 * k);
      _r.setFromAxisAngle(AXIS_Z, -facing);
      _q.copy(FLAT).multiply(_r);
      this.flash.put(_m.compose(_p.set(x + Math.cos(facing) * size * 0.22, y, z + Math.sin(facing) * size * 0.22), _q, _s.set(size, size * 0.8, 1)), _c);
    };
    for (const o of list.otters) if (o.outfit === 'combat') muzzle(o.x + Math.cos(o.facing) * 0.62, (o.h || 0) + 0.52, o.y + Math.sin(o.facing) * 0.62, o.facing, o.sinceShot ?? -1, 0.95);
    for (const tu of list.turrets) {
      if (!tu.on || tu.ghost) continue;
      if (tu.kind === 'basic' && tu.beam && SHAFT > 0) {
        const ca = Math.cos(tu.aim), sa = Math.sin(tu.aim), x = tu.x + 0.5, z = tu.y + 0.5;
        _c.setRGB(0.07 * SHAFT, 0.056 * SHAFT, 0.034 * SHAFT);
        this.streak(this.glow, x + ca * 0.6, WALL_H + 0.3, z + sa * 0.6, x + ca * 4.6, GROUND_Y + 0.25, z + sa * 4.6, 2.3, _c);
      }
      if (tu.kind === 'basic' && tu.firing) muzzle(tu.x + 0.5 + Math.cos(tu.aim) * 0.56, WALL_H + 0.3, tu.y + 0.5 + Math.sin(tu.aim) * 0.56, tu.aim, tu.sinceShot ?? -1, 1.25);
      if (tu.kind === 'mortar') {
        const s = tu.sinceShot ?? -1;
        if (s >= 0 && s < 0.14) {
          const k = 1 - s / 0.14;
          _c.setRGB(4 * k, 2.6 * k, 1.2 * k);
          this.bill(this.glow, tu.x + 0.5 + Math.cos(tu.aim) * 0.3, WALL_H + 0.8, tu.y + 0.5 + Math.sin(tu.aim) * 0.3, 1.5, 1.5, 0, _c);
        }
        if (s >= 0 && s < 1.6) {
          for (let i = 0; i < 5; i++) {
            const a = s / 1.6, r = hash2(i, 11, 5) * 6.28;
            _c.setRGB(0.3 * SG, 0.29 * SG, 0.28 * SG);
            this.bill(this.smoke, tu.x + 0.5 + Math.cos(r) * a * 0.5, WALL_H + 0.7 + a * 0.6, tu.y + 0.5 + Math.sin(r) * a * 0.5, 0.5 + a, 0.5 + a, r, _c, 0.4 * (1 - a));
          }
        }
      }
    }

    // ---- tracers: a short bright streak racing from the muzzle to the target, then a spark where it lands
    for (const s of list.shots) {
      const life = s.kind === 'turret' ? 0.07 : 0.06;
      const dx = s.x1 - s.x0, dy = s.h1 - s.h0, dz = s.y1 - s.y0, len = Math.hypot(dx, dy, dz) || 1;
      if (s.age < life) {
        const head = Math.min(1, (s.age / life) * 1.15 + 0.12), tail = Math.max(0, head - 2.6 / len);
        _c.setRGB(3.0, 2.2, 1.0);
        this.streak(this.glow, s.x0 + dx * tail, s.h0 + dy * tail, s.y0 + dz * tail, s.x0 + dx * head, s.h0 + dy * head, s.y0 + dz * head, s.kind === 'turret' ? 0.16 : 0.11, _c);
      } else if (s.age < life + 0.09) {
        const k = 1 - (s.age - life) / 0.09;
        _c.setRGB(2.2 * k, 1.4 * k, 0.6 * k);
        this.bill(this.glow, s.x1, s.h1 + 0.1, s.y1, 0.5, 0.5, 0, _c);
      }
    }

    // ---- mortar shells: the shell and a glowing trail along its arc
    for (const sh of list.shells) {
      const u = Math.min(1, sh.age / sh.flight);
      const fade = sh.age > sh.flight ? Math.max(0, 1 - (sh.age - sh.flight) / 0.7) : 1;
      const at = (v) => {
        const h = WALL_H + 0.6 + (GROUND_Y - WALL_H - 0.6) * v + 4 * SHELL_PEAK * v * (1 - v);
        return [sh.x0 + (sh.x1 - sh.x0) * v, h, sh.y0 + (sh.y1 - sh.y0) * v - h * this.lift];
      };
      const N = 46;
      for (let i = 0; i < N; i++) {
        const v = u - (i / N) * Math.min(u, 0.75);
        if (v < 0) break;
        const [x, y, z] = at(v), k = fade * Math.pow(1 - i / N, 1.4);
        _c.setRGB(1.5 * k, 0.75 * k, 0.28 * k);
        this.bill(this.glow, x, y, z, 0.42 - (i / N) * 0.2, 0.42 - (i / N) * 0.2, 0, _c);
        if (i % 6 === 3) {
          _c.setRGB(0.32, 0.3, 0.28);
          this.bill(this.smoke, x, y, z, 0.5 + (i / N) * 0.7, 0.5 + (i / N) * 0.7, i, _c, 0.2 * k);
        }
      }
      if (sh.age <= sh.flight) {
        const [x, y, z] = at(u);
        _c.setRGB(4, 3, 1.6);
        this.bill(this.glow, x, y, z, 0.5, 0.5, 0, _c);
      }
    }

    // ---- blasts
    for (const b of list.blasts) {
      const a = b.age, id = b.id || 0, P = b.power ?? 1;
      const gy = b.h ?? GROUND_Y;
      // scorch mark that stays
      _c.setRGB(0.012, 0.01, 0.009);
      this.flat(this.decal, b.x, gy + 0.02, b.y, 3.4 * P, 3.0 * P, id, _c, 0.75 * Math.min(1, a / 0.1) * Math.max(0, 1 - a / 40));
      if (a < 0.16) {
        const k = 1 - a / 0.16;
        _c.setRGB(6 * k, 5 * k, 3.4 * k);
        this.bill(this.glow, b.x, gy + 0.6, b.y, (1.5 + a * 9) * P, (1.5 + a * 9) * P, 0, _c);
      }
      if (a < 0.65) {
        // fireball lobes
        for (let i = 0; i < 9; i++) {
          const r = hash2(i, id, 21) * 6.28, d = (0.25 + hash2(i, id, 22) * 0.75) * Math.min(1, a / 0.2) * 1.25 * P;
          const k = Math.pow(1 - a / 0.65, 1.6);
          _c.setRGB(2.1 * k, 0.72 * k, 0.15 * k);
          const s = (0.42 + hash2(i, id, 23) * 0.5 + a * 1.2) * P;
          this.bill(this.glow, b.x + Math.cos(r) * d, gy + 0.4 + a * 1.4, b.y + Math.sin(r) * d, s, s, r, _c);
        }
      }
      if (a < 0.9) {
        // sparks thrown outward
        for (let i = 0; i < 30; i++) {
          const r = hash2(i, id, 31) * 6.28, v = 3 + hash2(i, id, 32) * 6.5, up = 2 + hash2(i, id, 33) * 4;
          const life = 0.35 + hash2(i, id, 34) * 0.55;
          if (a > life) continue;
          const pos = (tt) => [b.x + Math.cos(r) * v * tt * (1 - tt * 0.5), Math.max(gy + 0.02, gy + 0.2 + up * tt - 9 * tt * tt), b.y + Math.sin(r) * v * tt * (1 - tt * 0.5)];
          const p1 = pos(a), p0 = pos(Math.max(0, a - 0.045)), k = 1 - a / life;
          _c.setRGB(3.2 * k, 1.7 * k, 0.5 * k);
          this.streak(this.glow, p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], 0.07, _c);
        }
      }
      if (a < 3.2) {
        for (let i = 0; i < 12; i++) {
          const r = hash2(i, id, 41) * 6.28, d = hash2(i, id, 42) * 1.3 * P;
          const k = a / 3.2, grow = 0.9 + k * 2.2;
          const g = 0.1 + hash2(i, id, 43) * 0.12;
          _c.setRGB(g * 1.1 * SG, g * SG, g * 0.92 * SG);
          this.bill(this.smoke, b.x + Math.cos(r) * d * (0.5 + k), gy + 0.5 + k * 2.4, b.y + Math.sin(r) * d * (0.5 + k) + k * 0.3, grow * P, grow * P, r + k, _c, 0.55 * Math.min(1, a / 0.15) * Math.pow(1 - k, 1.3));
        }
      }
    }

    // ---- puffs: dust from a breach, from blows on the wall, from a monster going down
    for (const p of list.puffs || []) {
      const big = p.kind === 'breach', life = big ? 2.6 : p.kind === 'death' ? 0.6 : 0.5;
      if (p.age > life) continue;
      const n = big ? 16 : p.kind === 'death' ? 6 : 4, k = p.age / life;
      for (let i = 0; i < n; i++) {
        const r = hash2(i, p.id, 51) * 6.28, d = hash2(i, p.id, 52) * (big ? 1.2 : 0.3);
        const grow = (big ? 0.8 + k * 2.0 : 0.25 + k * 0.5) * (0.7 + hash2(i, p.id, 53) * 0.6);
        if (p.kind === 'death') _c.setRGB(0.1 * SG, 0.05 * SG, 0.09 * SG);
        else { const g = (big ? 0.2 + hash2(i, p.id, 54) * 0.12 : 0.26) * SG; _c.setRGB(g * 1.12, g, g * 0.86); }
        const spread = Math.min(1, p.age / (big ? 0.7 : 0.15));
        this.bill(this.smoke, p.x + Math.cos(r) * d * spread, (p.h || 0) + 0.3 + k * (big ? 1.6 : 0.4), p.y + Math.sin(r) * d * spread, grow, grow, r, _c, (big ? 0.5 : 0.5) * Math.pow(1 - k, 1.2) * Math.min(1, p.age / 0.06));
      }
    }

    // ---- while the machine drives: exhaust plumes left behind, dust off the tracks
    if (list.machine.moving) {
      const speed = list.machine.speed || 3;
      const tint = list.light.tier === 'dark' ? [0.2, 0.15, 0.13] : list.light.tier === 'night' ? [0.05, 0.055, 0.065] : [0.26, 0.25, 0.24];
      info.exhausts.forEach((ex, e) => {
        const N = 34, life = 3.4;
        for (let i = 0; i < N; i++) {
          const age = (((t + (i / N) * life + e * 0.37) % life) + life) % life, k = age / life;
          const seed = Math.floor((t + (i / N) * life + e * 0.37) / life) * N + i;
          const wob = (hash2(seed, e, 61) - 0.5) * 1.3 * k;
          const g = 0.75 + hash2(seed, e, 62) * 0.5;
          // near the stack the smoke catches the tail lamps; further back the dark swallows it
          const lit = list.light.tier === 'dark' ? Math.pow(1 - k, 2.2) : list.light.tier === 'night' ? 0.4 + 0.6 * Math.pow(1 - k, 2) : 1;
          _c.setRGB(tint[0] * g * lit, tint[1] * g * lit, tint[2] * g * lit);
          const s = 0.45 + k * 2.4;
          this.bill(this.smoke, ex.x + wob, 1.3 + k * 1.8, ex.z + 0.1 + age * speed * 0.62, s, s, seed, _c, 0.62 * Math.min(1, age / 0.12) * Math.pow(1 - k, 1.1));
        }
      });
      if (list.light.tier !== 'dark') {
        info.treads.forEach((tr, e) => {
          const N = 14, life = 1.5;
          for (let i = 0; i < N; i++) {
            const age = (((t + (i / N) * life + e * 0.21) % life) + life) % life, k = age / life;
            const seed = Math.floor((t + (i / N) * life + e * 0.21) / life) * N + i;
            const g = list.light.tier === 'night' ? 0.05 : 0.25;
            _c.setRGB(g * 1.15, g, g * 0.85);
            const s = 0.5 + k * 1.6;
            this.bill(this.smoke, tr.cx + (hash2(seed, e, 71) - 0.5) * tr.w, GROUND_Y + 0.2 + k * 0.5, tr.z1 + 0.2 + age * speed * 0.8, s, s, seed, _c, 0.4 * (1 - k));
          }
        });
      }
    }
    for (const b of [this.decal, this.smoke, this.glow, this.flash]) b.end();
  }
}
