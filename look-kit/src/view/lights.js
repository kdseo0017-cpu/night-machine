// The light rig of the kit's stage: round 7's rig without its weapons and background events.
//
//   real three.js lights: one sky light, one sun with a shadow (day only), four spot lamps (searchlights, headlights),
//   of which the first two throw shadows. A lamp that is off is invisible and costs nothing.
//   everything else is not a three.js light: room strips and the heart come from the baked light map (lightmap.js),
//   muzzle flashes and blasts from the shared light array (lit.js), which smoke, dust and beams read too.
import * as THREE from 'three';
import { shared, MAX_FLASH, MAX_CONE, MAX_ROOM } from './lit.js';
import { ROOM, GEN, LAMPS } from './look.js';

const _c = new THREE.Color(), _v = new THREE.Vector3();
const CANDIDATES = 48;

export class LightRig {
  constructor(scene, quality) {
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    const sz = quality === 'low' ? 1024 : 2048;
    this.sun.shadow.mapSize.set(sz, sz);
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 140;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    scene.add(this.hemi, this.sun, this.sun.target);
    this.spots = [];
    for (let i = 0; i < MAX_CONE; i++) {
      const s = new THREE.SpotLight(0xffffff, 0);
      s.castShadow = i < 2;
      const m = quality === 'low' ? 512 : 1024;
      s.shadow.mapSize.set(m, m);
      s.shadow.camera.near = 0.5;
      s.shadow.bias = -0.003;
      s.shadow.normalBias = 0.02;
      s.shadow.radius = 2;
      s.decay = LAMPS.decay;
      s.visible = false;
      scene.add(s, s.target);
      this.spots.push(s);
    }
    shared.uConeDecay.value = LAMPS.decay;
    this.lights = [this.hemi, this.sun, ...this.spots];
    this.cand = Array.from({ length: CANDIDATES }, () => ({ x: 0, y: 0, z: 0, reach: 0, r: 0, g: 0, b: 0, score: 0 }));
    this.candN = 0;
    this.cones = Array.from({ length: MAX_CONE }, () => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, reach: 1, level: 1, def: null }));
    this.coneN = 0;
    this.lampGlow = Array.from({ length: MAX_ROOM }, () => new THREE.Vector3());
    this.genGlow = 1;
    this.sunHalf = 0;
  }

  begin() { this.candN = 0; this.coneN = 0; }

  /** A searchlight or headlight for this frame. The first two throw shadows: ask for the most important first. */
  cone(x, y, z, tx, ty, tz, kind, level) {
    if (this.coneN >= MAX_CONE || level <= 0.01) return;
    const c = this.cones[this.coneN++], def = LAMPS[kind];
    c.x = x; c.y = y; c.z = z; c.tx = tx; c.ty = ty; c.tz = tz; c.def = def; c.level = level;
    // a searchlight is focused on what it follows: its light ends a little behind the target
    c.reach = def.focus ? Math.min(def.range, Math.max(4, Math.hypot(tx - x, ty - y, tz - z) * def.focus + 1.5)) : def.range;
  }

  /** A short light for this frame; when more than twelve ask, the strongest win. */
  flash(x, y, z, reach, col, k) {
    if (k <= 0.001) return;
    const score = k * Math.max(col[0], col[1], col[2]) * reach;
    let c;
    if (this.candN < CANDIDATES) c = this.cand[this.candN++];
    else {
      c = this.cand[0];
      for (let i = 1; i < CANDIDATES; i++) if (this.cand[i].score < c.score) c = this.cand[i];
      if (c.score >= score) return;
    }
    c.x = x; c.y = y; c.z = z; c.reach = reach; c.r = col[0] * k; c.g = col[1] * k; c.b = col[2] * k; c.score = score;
  }

  /**
   * frame: { time, tier, camera: { x, y }, home (0..1), power (0..1), rooms: [{ index, accent, warm, emergency }], gen }
   * Call it after every cone() and flash() of the frame.
   */
  apply(frame, half) {
    const tier = frame.tier, t = frame.time;
    this.hemi.color.copy(tier.hemiSky);
    this.hemi.groundColor.copy(tier.hemiGround);
    this.sun.visible = !!tier.sun;
    if (tier.sun) {
      this.sun.color.copy(tier.sun);
      const cx = Math.round(frame.camera.x * 4) / 4, cz = Math.round(frame.camera.y * 4) / 4;
      this.sun.target.position.set(cx, 0, cz);
      if (half.x !== this.sunHalf) {
        // the sun's shadow map covers the picture and no more, so close-ups get fine shadows
        this.sunHalf = half.x;
        const w = Math.max(6, half.x * 1.12 + 3), h = Math.max(5, half.y * 1.12 + 3);
        Object.assign(this.sun.shadow.camera, { left: -w, right: w, top: h, bottom: -h });
        this.sun.shadow.camera.updateProjectionMatrix();
      }
      this.sun.position.set(cx + tier.sunDir[0] * 70, tier.sunDir[1] * 70, cz + tier.sunDir[2] * 70);
      this.sun.target.updateMatrixWorld();
      shared.uSunDir.value.set(tier.sunDir[0], tier.sunDir[1], tier.sunDir[2]).normalize();
      shared.uSunCol.value.set(tier.sun.r, tier.sun.g, tier.sun.b);
    } else shared.uSunCol.value.set(0, 0, 0);
    shared.uKeyDir.value.copy(shared.uSunDir.value); shared.uKeyCol.value.copy(shared.uSunCol.value);
    shared.uAmbient.value.set(this.hemi.color.r, this.hemi.color.g, this.hemi.color.b);
    shared.uShadeK.value = 0;
    shared.uSkyIn.value = tier.skyIn;
    shared.uSpill.value = tier.spill;
    shared.uTime.value = t; shared.uAir.value = t;

    // ---- rooms: one colour and level per room
    const home = frame.home, dim = ROOM.dimFloor + (1 - ROOM.dimFloor) * home, E = ROOM.emergency;
    for (let i = 0; i < MAX_ROOM; i++) { shared.uRoomA.value[i].set(0, 0, 0, 1); shared.uRoomB.value[i].set(0, 0, 0, 0); this.lampGlow[i].set(0, 0, 0); }
    for (const r of frame.rooms) {
      const warm = r.warm * dim, em = r.emergency;
      // starved strips glow deeper: the colour sinks toward orange as the power drops
      _c.copy(ROOM.deep).lerp(r.accent || ROOM.warm, 0.25 + 0.75 * home);
      shared.uRoomA.value[r.index].set(_c.r * ROOM.warmLamp * warm + E.r * ROOM.emergencyLamp * em, _c.g * ROOM.warmLamp * warm + E.g * ROOM.emergencyLamp * em, _c.b * ROOM.warmLamp * warm + E.b * ROOM.emergencyLamp * em, 1 + ROOM.dimNarrow * (1 - home) * r.warm + ROOM.emergencyNarrow * em);
      shared.uRoomB.value[r.index].set(_c.r * ROOM.warmFill * warm + E.r * ROOM.emergencyFill * em, _c.g * ROOM.warmFill * warm + E.g * ROOM.emergencyFill * em, _c.b * ROOM.warmFill * warm + E.b * ROOM.emergencyFill * em, 1 - (1 - ROOM.emergencySpill) * em);
      const sw = ROOM.stripWarm * warm, se = ROOM.stripEmergency * em;
      this.lampGlow[r.index].set(_c.r * sw + E.r * se, _c.g * sw + E.g * se, _c.b * sw + E.b * se);
    }
    // the heart: steady, with a slow breath (no flicker); gen = how strongly it burns (0..1, 1.3 = the second tier)
    const breath = 1 + 0.035 * Math.sin(t * 2.1) + 0.015 * Math.sin(t * 5.3 + 1), gk = frame.gen * breath * (GEN.run + (GEN.combat - GEN.run) * frame.power);
    shared.uGenCol.value.set(GEN.color.r * gk, GEN.color.g * gk, GEN.color.b * gk);
    this.genGlow = frame.gen * breath * (GEN.glowRun + (GEN.glowCombat - GEN.glowRun) * frame.power);

    // ---- cones
    for (let i = 0; i < MAX_CONE; i++) {
      const s = this.spots[i], on = i < this.coneN;
      s.visible = on;
      if (!on) { s.intensity = 0; continue; }
      const c = this.cones[i], d = c.def;
      // a searchlight that follows something close is turned down, so what it lights is always about as bright
      const k = c.level * (d.focus ? Math.min(1, Math.max(0.1, Math.pow((c.reach - 1.5) / d.focus / 7, LAMPS.decay))) : 1);
      s.position.set(c.x, c.y, c.z);
      s.target.position.set(c.tx, c.ty, c.tz);
      s.target.updateMatrixWorld();
      s.color.copy(d.color);
      s.intensity = d.intensity * k; s.angle = d.angle; s.penumbra = d.penumbra; s.distance = c.reach;
      _v.set(c.tx - c.x, c.ty - c.y, c.tz - c.z).normalize();
      shared.uConeApex.value[i].set(c.x, c.y, c.z, c.reach);
      shared.uConeAxis.value[i].set(_v.x, _v.y, _v.z, Math.cos(d.angle));
      shared.uConeCol.value[i].set(d.color.r * d.intensity * k, d.color.g * d.intensity * k, d.color.b * d.intensity * k, Math.cos(d.angle * (1 - d.penumbra)));
    }
    shared.uConeN.value = this.coneN;

    // ---- the shared light array: the strongest twelve
    const C = this.cand, n = Math.min(MAX_FLASH, this.candN);
    for (let i = 0; i < n; i++) {
      let best = i;
      for (let j = i + 1; j < this.candN; j++) if (C[j].score > C[best].score) best = j;
      const c = C[best]; C[best] = C[i]; C[i] = c;
      shared.uFlashPos.value[i].set(c.x, c.y, c.z, c.reach);
      shared.uFlashCol.value[i].set(c.r, c.g, c.b);
    }
    shared.uFlashN.value = n;
    let g = n;
    if (frame.genAt && g < MAX_FLASH) {
      // only smoke sees this one: the heart lights the haze over it
      shared.uFlashPos.value[g].set(frame.genAt.x, 1.0, frame.genAt.z, 3.2);
      shared.uFlashCol.value[g].set(GEN.color.r, GEN.color.g, GEN.color.b).multiplyScalar(1.6 * this.genGlow);
      g++;
    }
    shared.uGlowN.value = g;
  }

  count() {
    let active = 0, shadow = 0;
    for (const l of this.lights) if (l.visible && l.intensity > 0) { active++; if (l.castShadow) shadow++; }
    return { activeLights: active, shadowLights: shadow };
  }
}
