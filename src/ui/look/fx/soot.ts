/**
 * Soot on the walls of the base, from what struck the ground before them. It stays until somebody repairs that wall, and
 * goes with the repair, as much of it as of the damage; from a wall that is whole wind and dust take it within a day. One
 * number for every tile. And soot on the rocks that stand in burnt ground: they ask the land (land.ts), and it stays as long
 * as that does. The wall and the rock of the game know nothing of it: whoever makes a Soot lays it over their shaders.
 * For looking only: nothing of it is saved. [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import type { Board } from '../../../sim/battle/battle';
import { calendarTick, hourTicks } from '../../../sim/battle/calendar';
import { smoothstep } from '../noise';
import { type Land, WHEN_PARS } from './land';
import { SOIL_NOISE, type Blow } from './soil';

/** From how far a blow blackens a wall, in its own reach: wholly, and not at all; and how much one blow does. */
const REACH = { full: 1.1, none: 3.2, one: 0.55 } as const;
/** Hours after the last blow until wind and dust have cleaned a whole wall. */
const WIND = 24;

/** Hours of the game, counted on from day to day. */
export const hourOf = ({ b, clock, config }: Board): number => calendarTick(b, clock) / hourTicks(config);

const none = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat);
none.needsUpdate = true;
const SOOT_PARS = /* glsl */ `
  uniform sampler2D uSoot; uniform vec2 uSootOf;
  ${SOIL_NOISE}
  // how black the wall is there: in tongues that climb it, never the same twice
  float nmSootAt(vec3 p) {
    if (uSootOf.x <= 0.0) return 0.0;
    float s = textureLod(uSoot, p.xz * uSootOf, 0.0).r; if (s < 0.01) return 0.0;
    vec2 q = p.xz + p.y * vec2(0.37, 0.23);
    return smoothstep(0.0, 0.5, s * 1.2 + 0.12 - soN(q * 1.3) * 0.4 - soN(q * 4.1) * 0.25 - soN(q * 11.0) * 0.12) * min(1.0, 0.45 + s);
  }`;

// A rock: black on the side that looks at burnt ground, less on top of it.
const ROCK = /* glsl */ `
  {
    vec3 n = normalize(cross(dFdx(vNmW), dFdy(vNmW))); if (n.y < 0.0) n = -n;
    float s = max(nmWhen(vNmW.xz + n.xz * 0.7).x * mix(1.0, 0.6, n.y * n.y), 0.5 * nmWhen(vNmW.xz).x);
    vec2 q = vNmW.xz + uLand.xy + vNmW.y * vec2(0.37, 0.23);
    float black = smoothstep(0.1, 0.75, s * 1.15 - 0.3 * soN(q * 1.7) - 0.22 * soN(q * 5.0) - 0.1 * soN(q * 15.0));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.3, 0.275, 0.25), black);
  }`;

export class Soot {
  /** 0-1, by tile. */
  private readonly on = new Map<number, number>();
  /** How damaged those tiles were when last looked at. */
  private readonly was = new Map<number, number>();
  /** What the last blow left there, and at which hour. */
  private readonly last = new Map<number, { much: number; at: number }>();
  /** Seconds are too short to look for rocks in every picture: they are built when the first one is seen. */
  private looks = 0;
  private map: THREE.DataTexture | null = null;
  /** The map, and one over its size; 0 = no wall has any. */
  private readonly uniforms = { uSoot: { value: none as THREE.Texture }, uSootOf: { value: new THREE.Vector2() } };
  private readonly undo: (() => void)[] = [];

  /** `scene` = where the walls and the rocks are, `land` = what the land says of its marks. */
  constructor(private readonly scene?: THREE.Scene, private readonly land?: Land['uniforms']) {
    scene?.traverse((o) => {
      const { material } = o as THREE.Mesh;
      if (material instanceof THREE.Material && material.name === 'wall') this.over(material, this.uniforms, SOOT_PARS, '  diffuseColor.rgb *= 1.0 - 0.86 * nmSootAt( vRock );');
    });
    this.rocks();
  }
  /** The rocks have a model of their own; it is built when the first one comes into view. */
  private rocks(): void {
    if (this.looks < 0 || this.looks++ % 30 > 0 || !this.land) return;
    const { land } = this;
    this.scene?.traverse((o) => {
      const material = (o as { rigs?: Record<string, THREE.Mesh> }).rigs?.rock?.material;
      if (this.looks < 0 || !(material instanceof THREE.Material)) return;
      this.over(material, land, `${SOIL_NOISE}\n${WHEN_PARS}`, ROCK);
      this.looks = -1;
    });
  }
  private over(material: THREE.Material, uniforms: Record<string, THREE.IUniform>, pars: string, main: string): void {
    const { onBeforeCompile, customProgramCacheKey } = material;
    const key = customProgramCacheKey.call(material);
    material.onBeforeCompile = (sh, renderer) => {
      onBeforeCompile.call(material, sh, renderer);
      Object.assign(sh.uniforms, uniforms);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${pars}`).replace('#include <color_fragment>', `#include <color_fragment>\n${main}`);
    };
    material.customProgramCacheKey = () => `${key} soot`;
    material.needsUpdate = true;
    this.undo.push(() => {
      Object.assign(material, { onBeforeCompile, customProgramCacheKey });
      material.needsUpdate = true;
    });
  }

  /** `blows` = what struck the ground since the last time; `hour` = hours of the game, counted on from day to day. */
  update({ b, d, map, cfg }: Board, blows: readonly Blow[], hour: number): void {
    this.rocks();
    let changed = false;
    for (const [tile, much] of this.on) {
      const base = map.base[String(tile)];
      const now = base?.wrecked ? (cfg.structures[base.def]?.hp ?? 0) : (b.damage[String(tile)] ?? 0);
      const was = this.was.get(tile) ?? 0;
      this.was.set(tile, now);
      const last = this.last.get(tile) ?? { much, at: hour };
      let left = base ? (now < was ? (much * now) / was : much) : 0;
      if (now === 0) left = Math.min(left, last.much * (1 - (hour - last.at) / WIND));
      else Object.assign(last, { much, at: hour });
      // A step so small is not seen, and the map is not written for it.
      if (left === much || (now === 0 && left > 0.01 && much - left < 0.004)) continue;
      changed = true;
      if (left > 0.01) this.on.set(tile, left);
      else this.forget(tile);
    }
    for (const blow of blows) {
      const to = blow.to ?? blow;
      const far = blow.wide * REACH.none;
      const [vx, vy] = [to.x - blow.x, to.y - blow.y];
      for (let y = Math.floor(Math.min(blow.y, to.y) - far); y <= Math.max(blow.y, to.y) + far; y++) for (let x = Math.floor(Math.min(blow.x, to.x) - far); x <= Math.max(blow.x, to.x) + far; x++) {
        const tile = y * d.width + x;
        if (x < 0 || y < 0 || x >= d.width || !map.base[String(tile)]) continue;
        const [px, py] = [x + 0.5 - blow.x, y + 0.5 - blow.y];
        const u = Math.max(0, Math.min(1, (px * vx + py * vy) / Math.max(1e-6, vx * vx + vy * vy)));
        const k = REACH.one * (1 - smoothstep(REACH.full, REACH.none, Math.hypot(px - vx * u, py - vy * u) / blow.wide));
        if (k <= 0.01) continue;
        const much = this.on.get(tile) ?? 0;
        if (!this.was.has(tile)) this.was.set(tile, b.damage[String(tile)] ?? 0);
        this.on.set(tile, much + (1 - much) * k);
        this.last.set(tile, { much: much + (1 - much) * k, at: hour });
        changed = true;
      }
    }
    if (changed) this.write(d.width, d.height);
  }

  private forget(tile: number): void {
    this.on.delete(tile);
    this.was.delete(tile);
    this.last.delete(tile);
  }

  private write(w: number, h: number): void {
    if (!this.map || this.map.image.width !== w || this.map.image.height !== h) {
      this.map?.dispose();
      this.map = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat);
      this.map.magFilter = this.map.minFilter = THREE.LinearFilter;
      this.map.unpackAlignment = 1;
    }
    const data = this.map.image.data as Uint8Array;
    data.fill(0);
    for (const [tile, much] of this.on) data[tile] = Math.round(255 * much);
    this.map.needsUpdate = true;
    this.uniforms.uSoot.value = this.map;
    this.uniforms.uSootOf.value.set(this.on.size > 0 ? 1 / w : 0, 1 / h);
  }

  /** 0-1: how black that tile is. */
  at(tile: number): number {
    return this.on.get(tile) ?? 0;
  }

  clear(): void {
    this.on.clear();
    this.was.clear();
    this.last.clear();
    this.uniforms.uSootOf.value.set(0, 0);
  }
  dispose(): void {
    this.clear();
    for (const back of this.undo) back();
    this.uniforms.uSoot.value = none;
    this.map?.dispose();
  }
}
