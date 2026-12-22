// The light rig: one sky light, one sun with a shadow (off in the dark), two headlamps with shadows. A lamp that is off is
// made invisible, so the shaders are built without it. Everything else is no lamp at all: the light strips of the rooms
// and the generator come from the baked light maps (lightmap.js); a few small lights that only smoke sees go through the
// shared array (lit.js).
//
// Where the dark lies the light of the sky is taken away place by place (darkfield.js); the rig only says what light the
// free land has, and what is left under the dark.
import * as THREE from 'three';
import { shared, MAX_FLASH, MAX_CONE, MAX_ROOM } from './lit.js';
import { DK } from './darkfield.js';
import { SKY, ROOM, GEN, LAMPS, FLASH } from './look.js';
import { GROUND_Y, POD } from './dims.js';

const _c = new THREE.Color(), _v = new THREE.Vector3();
const mix = (a, b, t) => a + (b - a) * t;

export class LightRig {
  constructor(scene, quality) {
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    const sz = quality === 'low' ? 1024 : 2048, S = (this.sun = new THREE.DirectionalLight(0xffffff, 1));
    S.castShadow = true; S.shadow.mapSize.set(sz, sz);
    S.shadow.bias = -0.0009; S.shadow.normalBias = 0.05; S.shadow.radius = 2.5;
    scene.add(this.hemi, S, S.target);
    this.spots = [];
    for (let i = 0; i < MAX_CONE; i++) {
      const s = new THREE.SpotLight(0xffffff, 0), m = quality === 'low' ? 512 : 1024;
      s.castShadow = true; s.shadow.mapSize.set(m, m); s.shadow.camera.near = 0.5; s.shadow.bias = -0.003; s.shadow.normalBias = 0.02; s.shadow.radius = 2;
      s.decay = LAMPS.decay; s.penumbra = LAMPS.penumbra; s.visible = false;
      scene.add(s, s.target); this.spots.push(s);
    }
    shared.uConeDecay.value = LAMPS.decay;
    this.lights = [this.hemi, S, ...this.spots];
    // what the emitter meshes need to know (filled in apply)
    this.lampGlow = Array.from({ length: MAX_ROOM }, () => new THREE.Vector3());
    this.devGlow = new Float32Array(MAX_ROOM);
    this.genGlow = 1;
    this.coneN = 0; this.glowN = 0;
    // the look of this moment: the sky's numbers and the dark's, mixed by how far the dark lies over the base
    this.now = { ...SKY.dark };
  }

  flash(x, y, z, reach, color, k) {
    if (k <= 0.001 || this.glowN >= MAX_FLASH) return;
    shared.uFlashPos.value[this.glowN].set(x, y, z, reach);
    shared.uFlashCol.value[this.glowN].set(color.r * k, color.g * k, color.b * k);
    this.glowN++;
  }

  apply(list, info, half) {
    const L = list.light, T = SKY[L.tier], D = SKY.dark, t = list.time, gone = list.dark && list.dark.on ? (L.tier === 'dark' ? 1 : list.dark.sky) : 0;
    for (const k of ['exposure', 'skyIn', 'spill', 'bloom', 'ao', 'vignette', 'beam', 'mote']) this.now[k] = mix(T[k], D[k], gone);
    this.now.eyes = T.eyes; this.now.floor = T.floor;
    const ks = mix(1, T.late.sky, L.late), ku = mix(1, T.late.sun, L.late);
    this.hemi.color.copy(T.hemiSky).multiplyScalar(ks); this.hemi.groundColor.copy(T.hemiGround).multiplyScalar(ks);
    DK.uDkSky.value.set(D.hemiSky.r, D.hemiSky.g, D.hemiSky.b); DK.uDkGnd.value.set(D.hemiGround.r, D.hemiGround.g, D.hemiGround.b);
    const S = this.sun; S.visible = !!T.sun;
    if (T.sun) {
      S.color.copy(T.sun).multiplyScalar(ku);
      _v.set(...T.sunDir).normalize();
      // the shadow map lies along the light: wide as the picture, and long enough for a low sun
      const w = Math.hypot(half.x, half.y) + 4;
      if (w !== this.sunW) { this.sunW = w; Object.assign(S.shadow.camera, { left: -w, right: w, top: w * 0.62 + 6, bottom: -w * 0.62 - 6, near: 1, far: w * 2 + 80 }); S.shadow.camera.updateProjectionMatrix(); }
      S.target.position.set(list.camera.x, 0, list.camera.y); S.target.updateMatrixWorld();
      S.position.copy(S.target.position).addScaledVector(_v, w + 40);
      shared.uSunDir.value.copy(_v); shared.uSunCol.value.set(S.color.r, S.color.g, S.color.b).multiplyScalar(1 - gone);
    } else shared.uSunCol.value.set(0, 0, 0);
    shared.uKeyDir.value.copy(shared.uSunDir.value); shared.uKeyCol.value.copy(shared.uSunCol.value);
    shared.uAmbient.value.set(mix(this.hemi.color.r, D.hemiSky.r, gone), mix(this.hemi.color.g, D.hemiSky.g, gone), mix(this.hemi.color.b, D.hemiSky.b, gone));
    shared.uAir.value = t; shared.uTime.value = t;
    shared.uSkyIn.value = this.now.skyIn; shared.uSpill.value = this.now.spill;

    // ---- rooms: one colour and level per room, straight from the draw list
    const dim = ROOM.dimFloor + (1 - ROOM.dimFloor) * L.home;
    for (let i = 0; i < MAX_ROOM; i++) { shared.uRoomA.value[i].set(0, 0, 0, 1); shared.uRoomB.value[i].set(0, 0, 0, 0); this.lampGlow[i].set(0, 0, 0); this.devGlow[i] = 0; }
    for (const r of info.rooms) {
      const lv = (L.rooms[r.name] || L.rooms.default).warm, warm = lv * dim;
      // a strip that dies glows deeper on its way out
      _c.copy(ROOM.deep).lerp(ROOM.accent[r.name] || ROOM.warm, (0.25 + 0.75 * L.home) * (0.2 + 0.8 * lv));
      shared.uRoomA.value[r.index].set(_c.r * ROOM.warmLamp * warm, _c.g * ROOM.warmLamp * warm, _c.b * ROOM.warmLamp * warm, 1 + ROOM.dimNarrow * (1 - L.home * lv));
      shared.uRoomB.value[r.index].set(_c.r * ROOM.warmFill * warm, _c.g * ROOM.warmFill * warm, _c.b * ROOM.warmFill * warm, 1);
      const sw = ROOM.stripWarm * warm;
      this.lampGlow[r.index].set(_c.r * sw, _c.g * sw, _c.b * sw);
      this.devGlow[r.index] = lv * (0.45 + 0.55 * L.home);
    }
    // the heart: steady, with a slow breath (no flicker)
    const breath = 1 + 0.035 * Math.sin(t * 2.1) + 0.015 * Math.sin(t * 5.3 + 1), gk = GEN.run * breath * L.gen;
    shared.uGenCol.value.set(GEN.color.r * gk, GEN.color.g * gk, GEN.color.b * gk);
    this.genGlow = GEN.glow * breath * L.gen;

    // ---- the headlamps point ahead; the dark shortens their beams
    this.coneN = 0;
    const A = LAMPS.headFar, B = LAMPS.headNear, e = L.eaten, mid = (info.bounds.x0 + info.bounds.x1) / 2;
    const range = mix(A.range, B.range, e), power = mix(A.intensity, B.intensity, e) * L.headlights, angle = mix(A.angle, B.angle, e);
    for (let i = 0; i < MAX_CONE; i++) {
      const s = this.spots[i], h = info.headlamps[i];
      s.visible = !!h && L.headlights > 0.01;
      if (!s.visible) { s.intensity = 0; continue; }
      const out = h.x < mid ? -1 : 1;
      s.position.set(h.x, 0.62, h.z - 0.05); s.target.position.set(h.x + out * 0.9, GROUND_Y, h.z - 5.2); s.target.updateMatrixWorld();
      s.color.copy(LAMPS.color); s.intensity = power; s.angle = angle; s.distance = range;
      _v.copy(s.target.position).sub(s.position).normalize();
      const n = this.coneN++;
      shared.uConeApex.value[n].set(s.position.x, s.position.y, s.position.z, range);
      shared.uConeAxis.value[n].set(_v.x, _v.y, _v.z, Math.cos(angle));
      shared.uConeCol.value[n].set(LAMPS.color.r * power, LAMPS.color.g * power, LAMPS.color.b * power, Math.cos(angle * (1 - LAMPS.penumbra)));
    }
    shared.uConeN.value = this.coneN;

    // ---- lights that only smoke and dust see (surfaces get them from the light maps)
    this.glowN = 0;
    const M = list.machine;
    if (M.speed > 0.05) {
      for (const x of info.exhausts) this.flash(x.x + 0.42, 0.7, x.z - 0.1, 4.5, FLASH.tail, 6);
      _c.setRGB(0, 0, 0);
      for (const r of info.rooms) { const g = this.lampGlow[r.index]; _c.r += g.x; _c.g += g.y; _c.b += g.z; }
      const k = 2.4 / Math.max(1, info.rooms.length);
      for (let i = 0; i < M.pods.length && i < 4; i++) { const p = M.pods[i]; this.flash(p.cx - p.sx * 0.9 - M.dir.x * (POD.len / 2 + 0.4), 1.2, p.cy - M.dir.y * (POD.len / 2 + 0.4), 6, _c, k); }
    }
    if (info.gen) this.flash(info.gen.x, 1.0, info.gen.z, 3.2, GEN.color, 1.6 * this.genGlow);
    shared.uFlashN.value = 0; shared.uGlowN.value = this.glowN;
  }

  count() {
    let active = 0, shadow = 0;
    for (const l of this.lights) if (l.visible && l.intensity > 0) { active++; if (l.castShadow) shadow++; }
    return { lights: this.lights.length, activeLights: active, shadowLights: shadow };
  }
}
