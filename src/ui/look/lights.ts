/**
 * The light rig. Real three.js lights, never more than six of which four throw shadows:
 *
 *   1 sky light            always on
 *   1 sun, with a shadow   by day only
 *   2 spot lamps, shadows  the searchlights that matter most
 *   1 "burst" lamp, shadow a low, very wide lamp pointing straight down: a blast that throws the shadows of walls and
 *                          monsters outward, at a sixth of the price of a point light
 *
 * A lamp that is off is invisible, so that three.js builds the shaders without it and it costs nothing. Everything else
 * is no three.js light at all: the rooms and the heart come from the light map, and flashes, fires, glowing machines
 * and the other searchlights from the shared arrays (gl/lit.ts), where the strongest eight win a place.
 */
import * as THREE from 'three';
import type { Quality } from '../painter';
import { LEAN_FLASH } from './gl/lean';
import { MAX_CONE, MAX_FLASH, MAX_LINE, shared, ZONES } from './gl/lit';
import { GREAT, greats, noShaft } from './gl/veil';
import { scheme } from './scheme';
import { SHARING, Sharing, type Budget } from './sharing';
import { HEART, LAMPS, ROOM, SUN_DIR, type LampDef, type Tier } from './tiers';

const SHADOW_SPOTS = 2;
const CANDIDATES = 48;
/** The game, and the weapons on trial. */
const ASKERS = 8;
const BURST = { angle: 1.44, penumbra: 0.1, decay: 1.25 };
const _c = new THREE.Color();
const _v = new THREE.Vector3();

interface Cone {
  key: number;
  x: number; y: number; z: number;
  tx: number; ty: number; tz: number;
  reach: number;
  level: number;
  /** How much its shadow matters. */
  weight: number;
  def: LampDef;
}

/** Seconds in which a searchlight goes down, or comes up, when the places are not enough for all. [Claude, for testing] */
const PLACE_SECONDS = 0.5;
/** In the light version the sun's shadow is drawn anew with every so many pictures; one that is a picture old is not seen. [Claude, for testing] */
const SHADOW_EVERY = 2;

export class LightRig {
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 1);
  private readonly spots: THREE.SpotLight[] = [];
  private readonly burst = new THREE.SpotLight(0xffffff, 0);
  private readonly cand = Array.from({ length: CANDIDATES }, () => ({ x: 0, y: 0, z: 0, reach: 0, r: 0, g: 0, b: 0, score: 0, tag: 0, owner: 0 }));
  private candN = 0;
  private glowN = 0;
  private picking = false;
  /** The strongest blast of each who asks for one; `ask` is the one that gets the lamp. */
  private readonly asks = Array.from({ length: ASKERS }, () => ({ x: 0, y: 0, z: 0, reach: 1, color: new THREE.Color(), k: 0, angle: BURST.angle as number }));
  private ask = this.asks[0] as LightRig['asks'][number];
  private keeper = 0;
  /** Who asks from now on: 0 = the game, 1 and up = the weapons on trial (sharing.ts). */
  owner = 0;
  readonly sharing = new Sharing();
  private readonly lines = Array.from({ length: 4 * MAX_LINE }, () => ({ a: new THREE.Vector4(), b: new THREE.Vector3(), c: new THREE.Vector3(), score: 0, i: 0, owner: 0 }));
  private lineN = 0;
  private cones: Cone[] = [];
  /** The searchlights that had the shadows in the last frame keep them while they shine. */
  private shadowed: number[] = [];
  /** The lamps that have a place among the MAX_CONE, and how far each has come up, 0-1. */
  private readonly places = new Map<number, number>();
  private then = 0;
  private sunHalf = 0;
  /** Brightness of the strips themselves, per zone. */
  readonly strips = Array.from({ length: ZONES }, () => new THREE.Color());
  private readonly all: THREE.Light[];
  /** Only the sun is a lamp of three.js; everything else comes from the shared arrays, without a shadow. */
  private readonly lean: boolean;
  private pictures = 0;

  constructor(
    private readonly scene: THREE.Scene,
    quality: Quality,
    renderer?: Pick<THREE.WebGLRenderer, 'initRenderTarget'>,
  ) {
    this.lean = quality === 'light';
    const big = quality === 'high' ? 2048 : 1024;
    const small = quality === 'low' ? 512 : 1024;
    const { sun, burst } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(big, big);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    scene.add(this.hemi, sun, sun.target);
    shared.uConeDecay.value = LAMPS.decay;
    if (this.lean) {
      // The card compares the depths itself and mixes four of them in one read.
      const depthTexture = new THREE.DepthTexture(big, big, THREE.UnsignedIntType);
      depthTexture.compareFunction = THREE.LessEqualCompare;
      depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
      sun.shadow.map = new THREE.WebGLRenderTarget(big, big, { depthTexture, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      sun.shadow.autoUpdate = false;
      // By night no shadow is drawn into it. The shaders read it all the same, and without this a painter that begins by
      // night (another quality, a graphics card that dropped the picture) draws nothing at all.
      renderer?.initRenderTarget(sun.shadow.map);
      shared.uSunMap.value = depthTexture;
      shared.uSunMat.value = sun.shadow.matrix;
      this.all = [this.hemi, sun];
      return;
    }
    for (let i = 0; i < SHADOW_SPOTS; i++) {
      const s = new THREE.SpotLight(0xffffff, 0);
      s.castShadow = true;
      s.shadow.mapSize.set(small, small);
      s.shadow.camera.near = 0.5;
      s.shadow.bias = -0.003;
      s.shadow.normalBias = 0.02;
      s.shadow.radius = 2;
      s.decay = LAMPS.decay;
      s.visible = false;
      scene.add(s, s.target);
      this.spots.push(s);
    }
    burst.castShadow = true;
    burst.shadow.mapSize.set(small, small);
    burst.shadow.camera.near = 0.25;
    burst.shadow.bias = -0.004;
    burst.shadow.normalBias = 0.03;
    burst.shadow.radius = 4;
    burst.angle = BURST.angle;
    burst.penumbra = BURST.penumbra;
    burst.decay = BURST.decay;
    burst.visible = false;
    scene.add(burst, burst.target);
    this.all = [this.hemi, sun, ...this.spots, burst];
  }

  // ---- asking for light, between begin and apply

  begin(): void {
    noShaft();
    shared.uLineN.value = 0;
    this.lineN = 0;
    this.owner = 0;
    this.candN = 0;
    this.glowN = 0;
    this.picking = true;
    this.cones = [];
    for (const q of this.asks) q.k = 0;
  }

  /** A point of light on surfaces and particles. The strongest win a place; who gives a `tag` can ask for it (`place`). */
  flash(x: number, y: number, z: number, reach: number, color: THREE.Color, k: number, tag = 0): void {
    if (k <= 0.001) return;
    if (!this.picking) {
      if (this.glowN >= MAX_FLASH) return;
      (shared.uFlashPos.value[this.glowN] as THREE.Vector4).set(x, y, z, reach);
      (shared.uFlashCol.value[this.glowN] as THREE.Vector3).set(color.r * k, color.g * k, color.b * k);
      this.glowN++;
      return;
    }
    const score = k * Math.max(color.r, color.g, color.b) * reach;
    let c = this.cand[0] as (typeof this.cand)[number];
    if (this.candN < CANDIDATES) c = this.cand[this.candN++] as typeof c;
    else {
      for (const q of this.cand) if (q.score < c.score) c = q;
      if (c.score >= score) return;
    }
    c.x = x;
    c.y = y;
    c.z = z;
    c.reach = reach;
    c.r = color.r * k;
    c.g = color.g * k;
    c.b = color.b * k;
    c.score = score;
    c.tag = tag;
    c.owner = this.owner;
  }

  /** A light as long as a line, without a shadow. The strongest win a place. */
  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, reach: number, color: THREE.Color, k: number): void {
    const l = this.lines[this.lineN];
    if (k <= 0.001 || !l) return;
    l.a.set(ax, ay, az, reach);
    l.b.set(bx, by, bz);
    l.c.set(color.r * k, color.g * k, color.b * k);
    l.score = k * reach * (1 + Math.hypot(bx - ax, by - ay, bz - az));
    l.i = this.lineN++;
    l.owner = this.owner;
  }

  /** An all-round light close to the ground that throws shadows. The strongest request of the frame gets the lamp. */
  blast(x: number, y: number, z: number, reach: number, color: THREE.Color, k: number, angle = BURST.angle): void {
    const q = this.asks[Math.min(this.owner, ASKERS - 1)] as LightRig['ask'];
    if (k * reach <= q.k * q.reach) return;
    q.x = x;
    q.y = y;
    q.z = z;
    q.reach = reach;
    q.color.copy(color);
    q.k = k;
    q.angle = angle;
  }

  /** A searchlight or a headlight. `key` tells it from the others. */
  cone(key: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, def: LampDef, level: number, weight: number): void {
    if (level <= 0.01) return;
    // A searchlight is focused on what it follows: its light ends a little behind the target.
    const far = Math.hypot(tx - x, ty - y, tz - z);
    const reach = def.focus ? Math.min(def.range, Math.max(4, far * def.focus + 1.5)) : def.range;
    this.cones.push({ key, x, y, z, tx, ty, tz, reach, level, weight, def });
  }

  /** All have asked: those on trial share what there is (sharing.ts). */
  share(dt: number, budget: Budget): void {
    this.owner = 0;
    const { asks } = this, power = (q: LightRig['ask']): number => q.k * q.reach;
    let best = this.keeper;
    asks.forEach((q, i) => {
      if (power(q) > power(asks[best] as LightRig['ask']) * (best === this.keeper ? SHARING.takes : 1)) best = i;
    });
    asks.forEach((q, i) => {
      if (i === best || q.k <= 0.01) return;
      this.owner = i;
      this.flash(q.x, q.y, q.z, q.reach, q.color, q.k * SHARING.without);
    });
    this.owner = 0;
    this.keeper = best;
    this.ask = asks[best] as LightRig['ask'];
    this.sharing.settle(this.cand, this.candN, dt, budget);
    // The strongest of all light the smoke of the others from afar.
    greats.begin();
    for (let i = 0; i < this.candN; i++) {
      const c = this.cand[i] as LightRig['cand'][number];
      greats.add(c.owner, c.x, c.y, c.z, c.x, c.y, c.z, c.r, c.g, c.b);
    }
    for (let i = 0; i < this.lineN; i++) {
      const l = this.lines[i] as LightRig['lines'][number];
      greats.add(l.owner, l.a.x, l.a.y, l.a.z, l.b.x, l.b.y, l.b.z, l.c.x, l.c.y, l.c.z);
    }
    const { x, y, z, color, k } = this.ask;
    greats.add(best, x, y, z, x, y, z, color.r * k, color.g * k, color.b * k);
    greats.end(this.lean ? GREAT.light : GREAT.most);
  }

  private writeLines(): void {
    const all = this.lines.slice(0, this.lineN);
    if (all.length > MAX_LINE) all.sort((p, q) => q.score - p.score).splice(MAX_LINE);
    all.sort((p, q) => p.i - q.i).forEach((l, i) => {
      (shared.uLineA.value[i] as THREE.Vector4).copy(l.a);
      (shared.uLineB.value[i] as THREE.Vector3).copy(l.b);
      (shared.uLineCol.value[i] as THREE.Vector3).copy(l.c);
    });
    shared.uLineN.value = all.length;
  }

  // ---- writing it all down

  /**
   * `glow` = warm and cold light of each zone, `home` = share of the power the home gets, `drive` = how hard the heart
   * burns. The zones' light is dimmed to a floor and sinks to a deeper amber when home is short of power.
   */
  apply(tier: Tier, camera: { x: number; y: number }, half: { x: number; y: number }, glow: readonly { warm: number; cold: number }[], home: number, heart: number, time: number): void {
    const { hemi, sun } = this;
    hemi.color.copy(tier.hemiSky);
    hemi.groundColor.copy(tier.hemiGround);
    const day = Math.max(tier.sun.r, tier.sun.g, tier.sun.b);
    // One lamp more or less is another set of shaders: in the light version it stays, and only its shadow rests.
    sun.visible = this.lean || day > 0.01;
    sun.color.copy(tier.sun);
    if (day > 0.01) {
      const wide = Math.max(12, half.x);
      if (Math.abs(wide - this.sunHalf) > 0.01) {
        // The shadow map covers the picture, however far out the camera stands.
        this.sunHalf = wide;
        const w = Math.hypot(half.x, half.y) + 4;
        Object.assign(sun.shadow.camera, { left: -w, right: w, top: w * 0.8, bottom: -w * 0.8, near: 1, far: 70 + w * 2 });
        sun.shadow.camera.updateProjectionMatrix();
      }
      // Whole texels only: otherwise the edges of the shadows crawl while the camera moves.
      const grid = (2 * this.sunHalf) / 1024;
      const cx = Math.round(camera.x / grid) * grid;
      const cz = Math.round(camera.y / grid) * grid;
      const d = 40 + this.sunHalf;
      sun.target.position.set(cx, 0, cz);
      sun.position.set(cx + SUN_DIR.x * d, SUN_DIR.y * d, cz + SUN_DIR.z * d);
      sun.target.updateMatrixWorld();
      if (this.lean && this.pictures++ % SHADOW_EVERY === 0) sun.shadow.needsUpdate = true;
    }
    shared.uSunDir.value.copy(SUN_DIR);
    shared.uSunCol.value.set(tier.sun.r, tier.sun.g, tier.sun.b);
    shared.uSkyLow.value.set(tier.hemiGround.r, tier.hemiGround.g, tier.hemiGround.b);
    shared.uAmbient.value.set(tier.hemiSky.r, tier.hemiSky.g, tier.hemiSky.b);
    shared.uSkyIn.value = tier.skyIn;
    shared.uSpill.value = tier.spill;
    shared.uTime.value = time;

    const dim = ROOM.dimFloor + (1 - ROOM.dimFloor) * home;
    _c.copy(scheme.light.deep).lerp(scheme.light.warm, 0.25 + 0.75 * home);
    const { emergency, strip } = scheme.light;
    const E = emergency.color;
    for (let i = 0; i < ZONES; i++) {
      const g = glow[i] ?? { warm: 0, cold: 0 };
      const warm = g.warm * dim;
      const cold = g.cold;
      const light = (kw: number, kc: number): [number, number, number] => [_c.r * kw * warm + E.r * kc * cold, _c.g * kw * warm + E.g * kc * cold, _c.b * kw * warm + E.b * kc * cold];
      (shared.uLamp.value[i] as THREE.Vector4).set(...light(ROOM.warmLamp, emergency.lamp), 1 + ROOM.dimNarrow * (1 - home) * g.warm + emergency.narrow * Math.min(1, cold));
      (shared.uFill.value[i] as THREE.Vector4).set(...light(ROOM.warmFill, emergency.fill), 1 - (1 - ROOM.emergencySpill) * Math.min(1, cold));
      (this.strips[i] as THREE.Color).setRGB(...light(strip, emergency.strip));
    }
    const breath = 1 + 0.035 * Math.sin(time * 2.1) + 0.015 * Math.sin(time * 5.3 + 1);
    const k = HEART.light * heart * breath;
    shared.uHeartCol.value.set(HEART.color.r * k, HEART.color.g * k, HEART.color.b * k);

    this.applyCones(Math.max(0, Math.min(0.1, time - this.then)));
    this.then = time;
    this.pick();
    this.writeLines();
    const { burst, ask } = this;
    if (this.lean) {
      shared.uBurst.value.set(ask.x, ask.y, ask.z, ask.k > 0.01 ? ask.reach : 0);
      shared.uBurstCol.value.set(ask.color.r * ask.k, ask.color.g * ask.k, ask.color.b * ask.k);
      return;
    }
    burst.visible = ask.k > 0.01;
    burst.intensity = burst.visible ? ask.k : 0;
    if (burst.visible) {
      burst.position.set(ask.x, ask.y, ask.z);
      burst.target.position.set(ask.x, ask.y - 1, ask.z);
      burst.target.updateMatrixWorld();
      burst.angle = ask.angle;
      burst.color.copy(ask.color);
      burst.distance = ask.reach;
    }
  }

  /**
   * With more lamps than places the ones that shine keep theirs, unless another matters clearly more. Then the old one
   * goes down before the new one comes up: twelve lamps that took turns from picture to picture were flashes.
   */
  private seat(dt: number): void {
    const { places } = this;
    const here = new Set(this.cones.map((c) => c.key));
    for (const key of places.keys()) if (!here.has(key)) places.delete(key);
    const crowded = this.cones.length > MAX_CONE;
    const chosen = new Set<number>();
    if (!crowded) for (const c of this.cones) chosen.add(c.key);
    else {
      // One after another, and rather where no other lamp stands: no side of the base is to fire into the dark.
      const taken: Cone[] = [];
      const rank = (c: Cone): number => (c.def.low ? -10 : 0) + c.weight + (places.has(c.key) ? 0.75 : 0) - 0.3 * taken.filter((t) => Math.hypot(t.x - c.x, t.z - c.z) < 3).length;
      const left = [...this.cones].sort((p, q) => p.key - q.key);
      while (taken.length < MAX_CONE) {
        const best = left.reduce((p, q) => (rank(q) > rank(p) ? q : p));
        left.splice(left.indexOf(best), 1);
        taken.push(best);
        chosen.add(best.key);
      }
    }
    for (const [key, k] of places) {
      const next = k + (chosen.has(key) ? dt : -dt) / PLACE_SECONDS;
      if (next <= 0) places.delete(key);
      else places.set(key, Math.min(1, next));
    }
    for (const key of chosen) if (!places.has(key) && places.size < MAX_CONE) places.set(key, crowded ? 0.01 : 1);
    this.cones = this.cones.filter((c) => places.has(c.key));
  }

  private applyCones(dt: number): void {
    this.seat(dt);
    // The ones that had a shadow keep it, so that shadows do not jump from lamp to lamp.
    const rank = (c: Cone): number => (c.def.low ? -10 : 0) + c.weight + (this.shadowed.includes(c.key) ? 0.75 : 0);
    this.cones.sort((p, q) => rank(q) - rank(p) || p.key - q.key);
    // Two that take turns shine for a moment together; on a base with very many of them there are more than places.
    const n = Math.min(MAX_CONE, this.cones.length);
    /** The low ones never ask for a shadow; they weigh least and come last. */
    const high = this.cones.slice(0, n).filter((c) => !c.def.low).length;
    this.shadowed = this.cones.slice(0, this.spots.length).map((c) => c.key);
    for (let i = 0; i < n; i++) {
      const c = this.cones[i] as Cone;
      const d = c.def;
      // One that follows something close is turned down, so that what it lights is always about as bright.
      const k = c.level * (this.places.get(c.key) ?? 1) * (d.focus ? Math.min(1, Math.max(0.13, ((c.reach - 1.2) / d.focus / 7) ** LAMPS.decay)) : 1);
      // Close by it opens, so that it still covers a few of them.
      const angle = d.angle * (d.focus ? 1 + 1.1 * Math.min(1, Math.max(0, 1 - (c.reach - 4) / 8)) : 1);
      _v.set(c.tx - c.x, c.ty - c.y, c.tz - c.z).normalize();
      (shared.uConeApex.value[i] as THREE.Vector4).set(c.x, c.y, c.z, c.reach);
      (shared.uConeAxis.value[i] as THREE.Vector4).set(_v.x, _v.y, _v.z, Math.cos(angle));
      (shared.uConeCol.value[i] as THREE.Vector4).set(d.color.r * d.intensity * k, d.color.g * d.intensity * k, d.color.b * d.intensity * k, Math.cos(angle * (1 - d.penumbra)));
      shared.uConeAir.value[i] = d.air;
      shared.uConeLow.value[i] = d.low ? 1 : 0;
      const s = this.spots[i];
      if (!s) continue;
      s.position.set(c.x, c.y, c.z);
      s.target.position.set(c.tx, c.ty, c.tz);
      s.target.updateMatrixWorld();
      s.color.copy(d.color);
      s.intensity = d.intensity * k;
      s.angle = angle;
      s.penumbra = d.penumbra;
      s.distance = c.reach;
    }
    // Both lamps are there or neither, so that few kinds of shaders are needed.
    this.spots.forEach((s, i) => {
      s.visible = high > 0;
      if (i >= high) s.intensity = 0;
      s.shadow.autoUpdate = i < high;
    });
    shared.uConeN.value = n;
    shared.uConeFrom.value = high > 0 ? this.spots.length : 0;
  }

  /** After `apply`: which of the shared lights a tagged one has become, or -1. */
  place(tag: number): number {
    return this.tags.indexOf(tag);
  }
  private readonly tags: number[] = [];

  private pick(): void {
    const C = this.cand;
    const n = Math.min(this.lean ? LEAN_FLASH : MAX_FLASH, this.candN);
    this.tags.length = 0;
    for (let i = 0; i < n; i++) {
      let best = i;
      for (let j = i + 1; j < this.candN; j++) if ((C[j] as { score: number }).score > (C[best] as { score: number }).score) best = j;
      const c = C[best] as (typeof C)[number];
      C[best] = C[i] as typeof c;
      C[i] = c;
      (shared.uFlashPos.value[i] as THREE.Vector4).set(c.x, c.y, c.z, c.reach);
      (shared.uFlashCol.value[i] as THREE.Vector3).set(c.r, c.g, c.b);
      this.tags.push(c.tag);
    }
    this.glowN = n;
    this.picking = false;
    shared.uFlashN.value = shared.uGlowN.value = n;
  }

  /** After `apply`: a light that only smoke and dust see, where the light map already lights the surfaces. */
  glowOnly(x: number, y: number, z: number, reach: number, color: THREE.Color, k: number): void {
    this.flash(x, y, z, reach, color, k);
    shared.uGlowN.value = this.glowN;
  }

  get coneCount(): number {
    return shared.uConeN.value;
  }

  count(): { lights: number; shadowLights: number } {
    const on = this.all.filter((l) => l.visible && l.intensity > 0);
    return { lights: on.length, shadowLights: on.filter((l) => l.castShadow).length };
  }

  /** The picture that comes now has the sun's shadows as they are now, though they are drawn only for every second one. */
  shadowsNow(): void {
    this.sun.shadow.needsUpdate = true;
  }

  /** How many sets of lamps can be on together: sun, spot lamps and the lamp of a blast, each on or off. */
  get sets(): number {
    return this.lean ? 1 : 8;
  }
  /** Runs `each` with one of these sets on, so that its shaders can be built ahead. */
  withSet(set: number, each: () => void): void {
    if (this.lean) return each();
    const was = this.all.map((l) => l.visible);
    this.sun.visible = (set & 1) !== 0;
    for (const s of this.spots) s.visible = (set & 2) !== 0;
    this.burst.visible = (set & 4) !== 0;
    each();
    this.all.forEach((l, i) => (l.visible = was[i] as boolean));
  }

  dispose(): void {
    for (const l of this.all) {
      this.scene.remove(l);
      if (l instanceof THREE.SpotLight || l instanceof THREE.DirectionalLight) this.scene.remove(l.target);
      l.dispose();
    }
    if (this.lean) shared.uSunMap.value?.dispose();
    shared.uSunMap.value = null;
  }
}
