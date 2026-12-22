// The light rig. Round 3 kept 16 lights switched on all the time; this one keeps almost none.
//
//   real three.js lights (6 objects in the scene, never more):
//     1 sky light            always on
//     1 sun with a shadow    day only
//     4 spot lamps           searchlights or headlights; the first two throw shadows
//   A lamp that is off is made invisible, so three.js builds the shaders WITHOUT it: an off lamp costs nothing,
//   not even a zero multiplication, and its shadow map is not drawn.
//
//   round 6 adds two more objects, both invisible (free) unless something uses them:
//     1 "burst" lamp          a low, very wide spot lamp pointing straight down with ONE flat shadow map: the white
//                             beam's hot spot or the thermobaric dome. It lights the ground all round like a point
//                             light and throws the shadows of walls and monsters outward, at a sixth of the cost of
//                             a point light's shadow cube.
//     1 "far" light           the distant flash of a background event, with a shadow (events.js)
//
//   everything else is not a three.js light at all:
//     room light strips and the generator -> the baked light map + one colour per room (lightmap.js)
//     muzzle flashes, blasts, the shell -> the shared light array (lit.js), also read by dust, smoke and beams
//
//   The shared light array holds MAX_FLASH (12) lights. When more ask for a place, the strongest win: every light
//   that reaches surfaces is first collected as a candidate with a score (brightness x reach), then the best
//   twelve are written. Lights of one kind are merged by whoever asks (twelve rockets in flight are ONE light at
//   their middle, the embers of a rocket carpet are ONE light), so a salvo cannot push the rest out.
import { hash2 } from '../core/rng.js';
import * as THREE from 'three';
import { shared, MAX_FLASH, MAX_CONE, MAX_ROOM } from './lit.js';
import { TIER, ROOM, GEN, LAMPS, FLASH, SKY_EVENT } from './look.js';
import { WALL_H, GROUND_Y, POD, shellPos, breachSpark } from './dims.js';
import { weaponLights } from './weapons.js';

const _c = new THREE.Color(), _v = new THREE.Vector3(), _p = [0, 0, 0], _spark = [0, 0, 0];
const CANDIDATES = 48;
/** The burst lamp: how wide it opens (radians from straight down) and how its light falls off with distance. */
export const BURST = { angle: 1.44, penumbra: 0.1, decay: 1.25 };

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
    const B = (this.burstLamp = new THREE.SpotLight(0xffffff, 0));
    B.castShadow = true;
    B.shadow.mapSize.set(sz, sz); // it opens very wide: with half of this its shadow on the floors inside showed the squares of the map (q=low puts up with that)
    B.shadow.camera.near = 0.25;
    B.shadow.bias = -0.004;
    B.shadow.normalBias = 0.03;
    B.shadow.radius = 4;
    B.angle = BURST.angle; B.penumbra = BURST.penumbra; B.decay = BURST.decay;
    B.visible = false;
    scene.add(B, B.target);
    this.burstAsk = { x: 0, y: 0, z: 0, reach: 1, r: 0, g: 0, b: 0, k: 0 };
    // the far light of a background event: a flash from beyond the edge of the picture, low over the land
    const F = (this.far = new THREE.DirectionalLight(0xffffff, 0));
    F.castShadow = true;
    F.shadow.mapSize.set(sz, sz);
    F.shadow.bias = -0.0008;
    F.shadow.normalBias = 0.04;
    F.shadow.radius = 2.5;
    F.visible = false;
    scene.add(F, F.target);
    this.lights = [this.hemi, this.sun, ...this.spots, B, F];
    this.cand = Array.from({ length: CANDIDATES }, () => ({ x: 0, y: 0, z: 0, reach: 0, r: 0, g: 0, b: 0, score: 0, own: false }));
    this.candN = 0;
    this.picking = false;
    this.ownPick = -1; // where in the array the big fire's own light ended up (its own smoke must not take it twice)
    this.asked = 0; // how many lights asked for a place in the array this frame
    this.safe = false;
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

  flash(x, y, z, reach, color, k, own = false) {
    if (k <= 0.001) return;
    if (this.picking) {
      // lights that reach surfaces: collected first, the strongest are kept (see pick)
      this.asked++;
      const score = k * Math.max(color.r, color.g, color.b) * reach;
      let c;
      if (this.candN < CANDIDATES) c = this.cand[this.candN++];
      else {
        c = this.cand[0];
        for (let i = 1; i < CANDIDATES; i++) if (this.cand[i].score < c.score) c = this.cand[i];
        if (c.score >= score) return;
      }
      c.x = x; c.y = y; c.z = z; c.reach = reach; c.r = color.r * k; c.g = color.g * k; c.b = color.b * k; c.score = score; c.own = own;
      return;
    }
    if (this.glowN >= MAX_FLASH) return;
    shared.uFlashPos.value[this.glowN].set(x, y, z, reach);
    shared.uFlashCol.value[this.glowN].set(color.r * k, color.g * k, color.b * k);
    this.glowN++;
  }

  /** Write the strongest candidates into the shared array (selection in place: nothing is created). */
  pick() {
    const C = this.cand, n = Math.min(MAX_FLASH, this.candN);
    this.ownPick = -1;
    for (let i = 0; i < n; i++) {
      let best = i;
      for (let j = i + 1; j < this.candN; j++) if (C[j].score > C[best].score) best = j;
      const c = C[best]; C[best] = C[i]; C[i] = c;
      shared.uFlashPos.value[i].set(c.x, c.y, c.z, c.reach);
      shared.uFlashCol.value[i].set(c.r, c.g, c.b);
      if (c.own) this.ownPick = i;
    }
    this.glowN = n;
    this.picking = false;
  }

  /** A transient spike of light. With flashes reduced it is cut to a third, so the picture changes less. */
  spike(k) { return this.safe ? k * 0.3 : k; }

  /** Round 7: how much of a small light standing at (x, y) is left to see beside the full fire (blast.js). */
  beside(list, x, y) { return this.blast && list.stages && list.stages.fire ? this.blast.outshine(list, x, y) : 1; }

  /** Ask for the burst lamp: an all-round light close to the ground at (x, y, z). The strongest request of the frame gets it. */
  burst(x, y, z, reach, color, k) {
    const q = this.burstAsk;
    if (k * reach <= q.k * q.reach) return;
    q.x = x; q.y = y; q.z = z; q.reach = reach; q.r = color.r; q.g = color.g; q.b = color.b; q.k = k;
  }

  apply(list, info, half) {
    const tier = TIER[list.light.tier], L = list.light, t = list.time;
    // a background event changes the light of the SKY only: how much there is (sky), a cold light it adds to a
    // night that has none (glow), a far flash, and the edge of a vast shadow (the mask is in lit.js)
    const E = list.event, sky = E ? E.sky : 1, glow = E ? E.glow : 0, G = SKY_EVENT.glow;
    let shade = 0;
    if (E && E.shade.level > 0.001) {
      const S = E.shade, cx = list.camera.x + S.x * (S.pos - S.radius), cz = list.camera.y + S.y * (S.pos - S.radius);
      shared.uShadeA.value.set(cx, cz, S.radius, S.soft);
      shared.uShadeK.value = S.level * SKY_EVENT.shade;
      // smoke and dust are not masked one by one: they take the shade of the middle of the picture, spread wide
      shade = S.level * SKY_EVENT.shade * (1 - Math.min(1, Math.max(0, (-S.pos + half.x) / (2 * half.x))));
    } else shared.uShadeK.value = 0;
    this.hemi.color.copy(tier.hemiSky).multiplyScalar(sky);
    this.hemi.color.r += G.r * glow; this.hemi.color.g += G.g * glow; this.hemi.color.b += G.b * glow;
    this.hemi.groundColor.copy(tier.hemiGround).multiplyScalar(sky);
    this.hemi.groundColor.r += G.r * glow * 0.25; this.hemi.groundColor.g += G.g * glow * 0.25; this.hemi.groundColor.b += G.b * glow * 0.25;
    this.sun.visible = !!tier.sun;
    if (tier.sun) {
      this.sun.color.copy(tier.sun).multiplyScalar(sky);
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
      shared.uSunCol.value.set(tier.sun.r, tier.sun.g, tier.sun.b).multiplyScalar(sky * (1 - shade));
    } else shared.uSunCol.value.set(0, 0, 0);
    shared.uKeyDir.value.copy(shared.uSunDir.value); shared.uKeyCol.value.copy(shared.uSunCol.value);
    shared.uAmbient.value.set(this.hemi.color.r, this.hemi.color.g, this.hemi.color.b).multiplyScalar(1 - shade);
    {
      const F = this.far, on = !!E && E.far.level > 0.002;
      F.visible = on;
      F.intensity = on ? E.far.level * (tier.sun ? SKY_EVENT.farDay : list.light.tier === 'dark' ? SKY_EVENT.farDark : SKY_EVENT.farNight) : 0;
      if (on) {
        F.color.copy(SKY_EVENT.farWhite).lerp(E.kind === 'blast' ? (list.stages && list.stages.fire ? SKY_EVENT.farAmber7 : SKY_EVENT.farAmber) : SKY_EVENT.farWarm, E.far.warm);
        if (half.x !== this.farHalf) {
          // its shadow map covers the picture; the light stands low, so the box is wide and flat
          this.farHalf = half.x;
          const w = Math.hypot(half.x, half.y) * 1.06 + 3;
          Object.assign(F.shadow.camera, { left: -w, right: w, top: w * 0.42 + 3, bottom: -w * 0.42 - 3, near: 1, far: 90 + w * 2 });
          F.shadow.camera.updateProjectionMatrix();
        }
        const d = 90 + Math.hypot(half.x, half.y);
        F.position.set(list.camera.x + E.far.x * d, E.far.y * d, list.camera.y + E.far.z * d);
        F.target.position.set(list.camera.x, 0, list.camera.y);
        F.target.updateMatrixWorld();
        // smoke and dust: without a sun the far light takes the sun's place for them; with one it joins the sky light
        if (!tier.sun) { shared.uKeyDir.value.set(E.far.x, E.far.y, E.far.z); shared.uKeyCol.value.set(F.color.r, F.color.g, F.color.b).multiplyScalar(F.intensity); }
        if (!tier.sun) { shared.uSunDir.value.set(E.far.x, E.far.y, E.far.z); shared.uSunCol.value.set(F.color.r, F.color.g, F.color.b).multiplyScalar(F.intensity * (E.kind === 'blast' && list.stages && list.stages.fire ? 0.8 : 2.4)); }
        else { const A = shared.uAmbient.value, k = F.intensity * 0.5; A.x += F.color.r * k; A.y += F.color.g * k; A.z += F.color.b * k; }
      }
    }
    // the air: smoke leans in a gust, dust hangs when the air is still (motes then show in the light of the sky)
    shared.uWind.value.set(E ? E.wind.x : 0, E ? E.wind.y : 0);
    shared.uAir.value = E ? E.air : t;
    { const k = E ? E.still * SKY_EVENT.mote : 0, A = shared.uAmbient.value; shared.uMoteSky.value.set(A.x * k, A.y * k, A.z * k); }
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
      const k = this.beside(list, c.x, c.z) * c.level * (d.focus ? Math.min(1, Math.max(0.1, Math.pow((c.reach - 1.5) / d.focus / 7, LAMPS.decay))) : 1);
      s.position.set(c.x, c.y, c.z);
      s.target.position.set(c.tx, c.ty, c.tz);
      s.target.updateMatrixWorld();
      s.color.copy(d.color);
      s.intensity = d.intensity * k;
      s.angle = d.angle;
      s.penumbra = d.penumbra;
      s.distance = c.reach; // three.js takes the far plane of the shadow camera from this (setting it here by hand would leave its projection stale)
      _v.set(c.tx - c.x, c.ty - c.y, c.tz - c.z).normalize();
      shared.uConeApex.value[i].set(c.x, c.y, c.z, c.reach);
      shared.uConeAxis.value[i].set(_v.x, _v.y, _v.z, Math.cos(d.angle));
      shared.uConeCol.value[i].set(d.color.r * d.intensity * k, d.color.g * d.intensity * k, d.color.b * d.intensity * k, Math.cos(d.angle * (1 - d.penumbra)));
    }
    shared.uConeN.value = this.coneN;

    // ---- the shared light array: everything that flashes
    this.glowN = 0;
    this.candN = 0; this.asked = 0; this.picking = true;
    this.safe = !!list.safe;
    this.burstAsk.k = 0;
    for (const b of list.blasts) {
      const a = b.age;
      if (b.kind !== 'shell') continue;
      if (list.stages && list.stages.fire) { // round 7: two uneven flames instead of one lamp in the middle, so that the lit ground is no disc; it cools to orange, not to red
        if (a < 1.5) for (let i = 0; i < 2; i++) {
          const w = hash2(b.id, i, 81) * 6.28, d = 0.5 + 0.9 * hash2(b.id, i, 82) + a * 0.6;
          this.flash(b.x + Math.cos(w) * d, b.h + (i ? 0.7 : 1.5), b.y + Math.sin(w) * d, i ? 8 : 12, FLASH.shell7, (i ? 0.4 : 0.6) * (this.spike(105 * Math.exp(-a / 0.2)) + 5 * Math.max(0, 1 - a / 1.5) ** 2));
        }
        continue;
      }
      if (a < 1.8) this.flash(b.x, b.h + 0.9, b.y, 11, a < 0.5 ? FLASH.blast : FLASH.ember, this.spike(120 * Math.exp(-a / 0.2)) + 6 * Math.max(0, 1 - a / 1.8) ** 2);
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
      else if (s < 0.09) this.flash(tu.x + 0.5 + ca * 0.75, WALL_H + 0.32, tu.y + 0.5 + sa * 0.75, 5.5, FLASH.muzzle, this.beside(list, tu.x, tu.y) * 11 * (1 - s / 0.09));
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
    weaponLights(this, list);
    this.pick();
    this.flashN = this.glowN;
    // the burst lamp
    {
      const B = this.burstLamp, q = this.burstAsk;
      B.visible = q.k > 0.01;
      B.intensity = B.visible ? q.k : 0;
      if (B.visible) {
        B.position.set(q.x, q.y, q.z);
        B.target.position.set(q.x, q.y - 1, q.z);
        B.target.updateMatrixWorld();
        B.color.setRGB(q.r, q.g, q.b);
        B.distance = q.reach;
      }
    }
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
