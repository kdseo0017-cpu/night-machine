// The light rig. Round 3 kept 16 lights switched on all the time; this one keeps almost none.
//
//   real three.js lights (6 objects in the scene, never more):
//     1 sky light            always on
//     1 sun with a shadow    day only
//     4 spot lamps           searchlights or headlights; the first two throw shadows
//   A lamp that is off is made invisible, so three.js builds the shaders WITHOUT it: an off lamp costs nothing,
//   not even a zero multiplication, and its shadow map is not drawn.
//
//   everything else is not a three.js light at all:
//     room light strips and the generator -> the baked light map + one colour per room (lightmap.js)
//     muzzle flashes, blasts, the shell -> the shared light array (lit.js), also read by dust, smoke and beams
import * as THREE from 'three';
import { shared, MAX_FLASH, MAX_CONE, MAX_ROOM } from './lit.js';
import { TIER, ROOM, GEN, LAMPS, FLASH } from './look.js';
import { WALL_H, GROUND_Y, POD, shellPos, breachSpark } from './dims.js';

const _c = new THREE.Color(), _v = new THREE.Vector3(), _p = [0, 0, 0], _spark = [0, 0, 0];

export class LightRig {
  constructor(scene, quality) {
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    const sz = quality === 'low' ? 1024 : 2048;
    this.sun.shadow.mapSize.set(sz, sz);
    Object.assign(this.sun.shadow.camera, { left: -34, right: 34, top: 24, bottom: -24, near: 1, far: 140 });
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
    // what the emitter meshes need to know (filled in apply)
    this.lampGlow = Array.from({ length: MAX_ROOM }, () => new THREE.Vector3());
    this.devGlow = new Float32Array(MAX_ROOM);
    this.genGlow = 1;
    this.cones = Array.from({ length: MAX_CONE }, () => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, reach: 1, level: 1, def: null }));
    this.coneN = 0;
    this.flashN = 0;
    this.glowN = 0;
  }

  cone(x, y, z, tx, ty, tz, def, level) {
    if (this.coneN >= MAX_CONE || level <= 0.01) return;
    const c = this.cones[this.coneN++];
    c.x = x; c.y = y; c.z = z; c.tx = tx; c.ty = ty; c.tz = tz; c.def = def; c.level = level;
    // a searchlight is focused on what it follows: its light ends a little behind the target
    c.reach = def.focus ? Math.min(def.range, Math.max(4, Math.hypot(tx - x, ty - y, tz - z) * def.focus + 1.5)) : def.range;
  }

  flash(x, y, z, reach, color, k) {
    if (this.glowN >= MAX_FLASH || k <= 0.001) return;
    shared.uFlashPos.value[this.glowN].set(x, y, z, reach);
    shared.uFlashCol.value[this.glowN].set(color.r * k, color.g * k, color.b * k);
    this.glowN++;
  }

  apply(list, info, half) {
    const tier = TIER[list.light.tier], L = list.light, t = list.time;
    this.hemi.color.copy(tier.hemiSky);
    this.hemi.groundColor.copy(tier.hemiGround);
    this.sun.visible = !!tier.sun;
    if (tier.sun) {
      this.sun.color.copy(tier.sun);
      this.sun.target.position.set(list.camera.x, 0, list.camera.y);
      if (half.x !== this.sunHalf) {
        // the sun's shadow map covers the picture, however far out the camera stands
        this.sunHalf = half.x;
        const k = Math.max(1, half.x / 26.7);
        Object.assign(this.sun.shadow.camera, { left: -34 * k, right: 34 * k, top: 24 * k, bottom: -24 * k });
        this.sun.shadow.camera.updateProjectionMatrix();
      }
      this.sun.position.set(list.camera.x + tier.sunDir[0] * 70, tier.sunDir[1] * 70, list.camera.y + tier.sunDir[2] * 70);
      this.sun.target.updateMatrixWorld();
      shared.uSunDir.value.set(tier.sunDir[0], tier.sunDir[1], tier.sunDir[2]).normalize();
      shared.uSunCol.value.set(tier.sun.r, tier.sun.g, tier.sun.b);
    } else shared.uSunCol.value.set(0, 0, 0);
    shared.uAmbient.value.set(tier.hemiSky.r, tier.hemiSky.g, tier.hemiSky.b);
    shared.uSkyIn.value = tier.skyIn;
    shared.uSpill.value = tier.spill;
    shared.uTime.value = t;

    // ---- rooms: one colour and level per room, straight from the draw list
    const home = L.home;
    const dim = ROOM.dimFloor + (1 - ROOM.dimFloor) * home;
    for (let i = 0; i < MAX_ROOM; i++) { shared.uRoomA.value[i].set(0, 0, 0, 1); shared.uRoomB.value[i].set(0, 0, 0, 0); this.lampGlow[i].set(0, 0, 0); this.devGlow[i] = 0; }
    for (const r of info.rooms) {
      const st = L.rooms[r.name] || L.rooms.default;
      const warm = st.warm * dim, em = st.emergency;
      // starved strips glow deeper: the colour sinks toward orange as the power drops
      _c.copy(ROOM.deep).lerp(ROOM.accent[r.name] || ROOM.warm, 0.25 + 0.75 * home);
      const E = ROOM.emergency;
      shared.uRoomA.value[r.index].set(
        _c.r * ROOM.warmLamp * warm + E.r * ROOM.emergencyLamp * em,
        _c.g * ROOM.warmLamp * warm + E.g * ROOM.emergencyLamp * em,
        _c.b * ROOM.warmLamp * warm + E.b * ROOM.emergencyLamp * em,
        1 + ROOM.dimNarrow * (1 - home) * st.warm + ROOM.emergencyNarrow * em,
      );
      shared.uRoomB.value[r.index].set(
        _c.r * ROOM.warmFill * warm + E.r * ROOM.emergencyFill * em,
        _c.g * ROOM.warmFill * warm + E.g * ROOM.emergencyFill * em,
        _c.b * ROOM.warmFill * warm + E.b * ROOM.emergencyFill * em,
        1 - (1 - ROOM.emergencySpill) * em, // emergency strips sit low inside the walls: little of their light gets out
      );
      const sw = ROOM.stripWarm * warm, se = ROOM.stripEmergency * em;
      this.lampGlow[r.index].set(_c.r * sw + E.r * se, _c.g * sw + E.g * se, _c.b * sw + E.b * se);
      this.devGlow[r.index] = st.warm * (0.45 + 0.55 * home);
    }
    // the heart: steady, with a slow breath (no flicker)
    const breath = 1 + 0.035 * Math.sin(t * 2.1) + 0.015 * Math.sin(t * 5.3 + 1);
    const gk = (GEN.run + (GEN.combat - GEN.run) * L.power) * breath;
    shared.uGenCol.value.set(GEN.color.r * gk, GEN.color.g * gk, GEN.color.b * gk);
    this.genGlow = (GEN.glowRun + (GEN.glowCombat - GEN.glowRun) * L.power) * breath;

    // ---- cones: searchlights follow their turret, headlights point ahead
    this.coneN = 0;
    if (tier.cone > 0) {
      for (let pass = 0; pass < 2; pass++) for (const tu of list.turrets) {
        // firing turrets first: the first two cones are the ones that throw shadows
        if (!tu.on || tu.kind !== 'basic' || !tu.beam || tu.ghost || (pass === 0) !== !!tu.firing) continue;
        const ca = Math.cos(tu.aim), sa = Math.sin(tu.aim);
        this.cone(tu.x + 0.5 + ca * 0.16 + sa * 0.27, WALL_H + 0.36, tu.y + 0.5 + sa * 0.16 - ca * 0.27, tu.beam.x, tu.beam.h, tu.beam.y, LAMPS.search, tu.lamp);
      }
      if (L.headlights > 0.01) {
        const def = list.light.tier === 'dark' ? LAMPS.headDark : LAMPS.headNight;
        const mid = (info.bounds.x0 + info.bounds.x1) / 2;
        for (const h of info.headlamps) {
          const out = h.x < mid ? -1 : 1;
          this.cone(h.x, 0.62, h.z - 0.05, h.x + out * 0.9, GROUND_Y, h.z - 5.2, def, L.headlights);
        }
      }
    }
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
      s.intensity = d.intensity * k;
      s.angle = d.angle;
      s.penumbra = d.penumbra;
      s.distance = c.reach;
      s.shadow.camera.far = c.reach;
      _v.set(c.tx - c.x, c.ty - c.y, c.tz - c.z).normalize();
      shared.uConeApex.value[i].set(c.x, c.y, c.z, c.reach);
      shared.uConeAxis.value[i].set(_v.x, _v.y, _v.z, Math.cos(d.angle));
      shared.uConeCol.value[i].set(d.color.r * d.intensity * k, d.color.g * d.intensity * k, d.color.b * d.intensity * k, Math.cos(d.angle * (1 - d.penumbra)));
    }
    shared.uConeN.value = this.coneN;

    // ---- the shared light array: everything that flashes
    this.glowN = 0;
    for (const b of list.blasts) {
      const a = b.age;
      if (b.kind !== 'shell') continue;
      if (a < 1.8) this.flash(b.x, b.h + 0.9, b.y, 11, a < 0.5 ? FLASH.blast : FLASH.ember, 120 * Math.exp(-a / 0.2) + 6 * Math.max(0, 1 - a / 1.8) ** 2);
    }
    for (const sh of list.shells) {
      if (sh.age >= sh.flight || sh.kind !== 'mortar') continue;
      shellPos(_p, sh, sh.age / sh.flight, 0);
      this.flash(_p[0], _p[1], _p[2], 4.5, FLASH.shell, 7);
    }
    for (const p of list.puffs) if (p.kind === 'breach' && p.age < 0.5) this.flash(p.x, 0.8, p.y, 6, FLASH.muzzle, 10 * (1 - p.age / 0.5));
    for (const tu of list.turrets) {
      const s = tu.sinceShot;
      // a powered mortar sits in the small orange glow of its own power ring: round base and thick barrel stay readable in the dark
      if (tu.on && tu.kind === 'mortar') this.flash(tu.x + 0.5, WALL_H + 1.25, tu.y + 0.5, 2.1, FLASH.power, 1.5);
      if (!tu.on || s < 0) continue;
      const ca = Math.cos(tu.aim), sa = Math.sin(tu.aim);
      if (tu.kind === 'mortar') { if (s < 0.16) this.flash(tu.x + 0.5 + ca * 0.4, WALL_H + 0.8, tu.y + 0.5 + sa * 0.4, 7, FLASH.muzzle, 30 * (1 - s / 0.16)); }
      else if (s < 0.09) this.flash(tu.x + 0.5 + ca * 0.75, WALL_H + 0.32, tu.y + 0.5 + sa * 0.75, 5.5, FLASH.muzzle, 11 * (1 - s / 0.09));
    }
    for (const o of list.otters) {
      const s = o.sinceShot;
      if (o.outfit === 'combat' && s >= 0 && s < 0.08) this.flash(o.x + Math.cos(o.facing) * 0.85, o.h + 0.62, o.y + Math.sin(o.facing) * 0.85, 4.5, FLASH.muzzle, 7 * (1 - s / 0.08));
    }
    // the sparks of a cut light strip flicker on the rubble and the broken wall ends
    for (let e = 0; e < info.rubble.length; e++) {
      if (!breachSpark(_spark, t, e) || _spark[0] > 0.3) continue;
      const b = info.rubble[e];
      this.flash(b.x - b.oz * _spark[1] * 0.45, WALL_H + 0.5, b.z + b.ox * _spark[1] * 0.45, 3.6, FLASH.spark, 9 * _spark[2] * (1 - _spark[0] / 0.3));
    }
    this.flashN = this.glowN;
    // lights that only smoke and dust see (surfaces already get them from the light map or do not need them)
    if (list.machine.speed > 0.05) {
      // exhaust smoke and the dust off the pods are rim-lit: red by the tail lamps, warm by the lit home
      for (const e of info.exhausts) this.flash(e.x + 0.42, 0.7, e.z - 0.1, 4.5, FLASH.tail, 6);
      _c.setRGB(0, 0, 0);
      for (const r of info.rooms) { const g = this.lampGlow[r.index]; _c.r += g.x; _c.g += g.y; _c.b += g.z; }
      const k = 2.4 / Math.max(1, info.rooms.length);
      const M = list.machine;
      for (let i = 0; i < M.pods.length && i < 6; i++) { const p = M.pods[i]; if (p.gone) continue; this.flash(p.cx - p.sx * 0.9 - M.dir.x * (POD.len / 2 + 0.4), 1.2, p.cy - M.dir.y * (POD.len / 2 + 0.4), 6, _c, k); }
    }
    // the dust that hangs in a breach is lit by the room behind it
    for (const b of info.rubble) if (b.room) { const g = this.lampGlow[b.room]; this.flash(b.x - b.ox * 0.6, 0.9, b.z - b.oz * 0.6, 4.5, _c.setRGB(g.x, g.y, g.z), 4.0); }
    if (info.gen) this.flash(info.gen.x, 1.0, info.gen.z, 3.2, GEN.color, 1.6 * this.genGlow);
    shared.uFlashN.value = this.flashN;
    shared.uGlowN.value = this.glowN;
  }

  count() {
    let active = 0, shadow = 0;
    for (const l of this.lights) {
      if (!l.visible || l.intensity <= 0) continue;
      active++;
      if (l.castShadow) shadow++;
    }
    return { lights: this.lights.length, activeLights: active, shadowLights: shadow };
  }
}
