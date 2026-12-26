/**
 * The shots of a railgun, in three ways: a clean line that is there at once, a slug that is seen to run and leaves a
 * corkscrew behind, and a channel torn into the air low over the ground. All numbers [Claude, for testing].
 */
import * as THREE from 'three';
import { GROUND_Y, WALL_H } from '../dims';
import type { Vec3 } from '../gl/geo';
import type { LightRig } from '../lights';
import { hash2, smoothstep } from '../noise';
import type { Burst, Strokes } from '../strokes';
import { C } from '../tiers';
import { LINE, type Ribbons } from './ribbon';

/** Far more colour than the grey-blue of the emergency light in the base. */
const BLUE = C('#4a86ff');
const PALE = C('#a4c8ff');
const STEAM: Vec3 = [0.62, 0.65, 0.72];
const DUST: Vec3 = [0.62, 0.53, 0.42];
const CHIPS: Burst = { out: [2, 9], up: [1.5, 5], size: [0.05, 0.16], life: 1.5, hot: 0.35, glow: 0.8, color: [0.09, 0.095, 0.11], tone: [0.6, 1.4], from: 0.15 };
const CLODS: Burst = { out: [1.2, 4.6], up: [2, 5.5], size: [0.05, 0.17], life: 1.7, hot: 0.12, glow: 0.6, color: [0.2, 0.16, 0.12], tone: [0.6, 1.3], from: 0.3 };

/** Seconds its line glows; tiles a second it runs (0 = there at once); how strong its lights are, and how fast they die. */
export const RAIL = [
  { glow: 0.5, runs: 0, burst: 62, long: 15, dies: 0.15 },
  { glow: 0.72, runs: 125, burst: 46, long: 8, dies: 0.13 },
  { glow: 0.5, runs: 0, burst: 66, long: 11, dies: 0.12 },
] as const;
export type RailForm = 0 | 1 | 2;

export interface RailShot {
  form: RailForm;
  /** The mouth: place on the map and height; which way; how far it flies. */
  x: number; y: number; h: number;
  angle: number;
  reach: number;
  seed: number;
  /** 0-1: how much of its light is left to it. When others have fired just now it is less. */
  strong: number;
  /** What it goes through: tiles from the mouth, and to its right. */
  hits: { far: number; side: number }[];
  /** Places beside the barrel where it lets off steam: tiles from the mouth, and half the width there. */
  vents: readonly (readonly [number, number])[];
  age: number;
}
const LAST = 3.2;
const _c = new THREE.Color();

export class RailShots {
  private shots: RailShot[] = [];

  fire(shot: Omit<RailShot, 'age'>): void {
    this.shots.push({ ...shot, age: 0 });
  }
  clear(): void {
    this.shots = [];
  }
  update(dt: number): void {
    for (const s of this.shots) s.age += dt;
    if (this.shots.length > 0 && (this.shots[0] as RailShot).age > LAST) this.shots.shift();
  }

  /** Height of its path, so many tiles out: it comes down to the ground at its end. */
  private height(s: RailShot, far: number): number {
    const low = s.form === 2 ? Math.min(1, far / 2.6) : 0;
    return s.h + (GROUND_Y + 0.3 - s.h) * (s.form === 2 ? 0.4 * (far / s.reach) + 0.6 * low : far / s.reach);
  }
  /** How far the slug has come. */
  private front(s: RailShot): number {
    const { runs } = RAIL[s.form];
    return runs === 0 ? s.reach : Math.min(s.reach, s.age * runs);
  }

  light(rig: LightRig, calm: boolean): void {
    for (const s of this.shots) {
      const look = RAIL[s.form];
      const k = s.strong * (calm ? 0.25 : 1);
      const [ca, sa] = [Math.cos(s.angle), Math.sin(s.angle)];
      const front = this.front(s);
      const since = look.runs > 0 ? Math.max(0, s.age - s.reach / look.runs) : s.age;
      const fall = Math.exp(-since / look.dies);
      if (fall < 0.02) continue;
      _c.copy(BLUE).lerp(PALE, 0.35 * fall);
      const from = s.form === 1 ? Math.max(0, front - 9) : 0.1;
      rig.line(s.x + ca * from, this.height(s, from), s.y + sa * from, s.x + ca * front, this.height(s, front), s.y + sa * front, s.form === 2 ? 5 : 7, _c, look.long * k * fall);
      // The one lamp with a shadow: at the mouth, or it runs with the slug and turns the shadows of all it passes.
      const at = s.form === 1 ? Math.min(front, 15) : s.form === 2 ? 1.9 : 0.8;
      rig.blast(s.x + ca * at, Math.max(GROUND_Y + 1, s.form === 2 ? GROUND_Y + 1.05 : WALL_H + 0.75), s.y + sa * at, s.form === 1 ? 11 : 17, _c, look.burst * k * fall);
    }
  }

  draw(b: Strokes, lines: Ribbons, sun: number): void {
    for (const s of this.shots) {
      const { form, age, seed, x, y } = s;
      const look = RAIL[form];
      const [ca, sa] = [Math.cos(s.angle), Math.sin(s.angle)];
      const front = this.front(s);
      const px = (far: number, side = 0): number => x + ca * far - sa * side;
      const pz = (far: number, side = 0): number => y + sa * far + ca * side;
      const dark = 0.8 * Math.min(1, sun);
      const line = (kind: number, a0: number, a1: number, wide: number, k: number, t: number, shade = dark): void =>
        lines.put(kind, px(a0), this.height(s, a0), pz(a0), px(a1), this.height(s, a1), pz(a1), wide, wide, BLUE.r * k, BLUE.g * k, BLUE.b * k, shade * (1 - t), t, seed);

      if (form === 0 && age < look.glow) {
        const t = age / look.glow;
        line(LINE.rail, 0, s.reach, 1.7, 9.5 * (1 - t) ** 1.7 + 0.8 * (1 - t), t);
      }
      if (form === 1) {
        if (front < s.reach) line(LINE.rail, Math.max(0, front - 7), front, 1.5, 9, 0);
        const t = Math.max(0, age - 0.05) / look.glow;
        if (t < 1) line(LINE.coil, 0, front, 1.5, 3.6 * (1 - t) ** 1.2, t);
        if (front < s.reach) b.disc(px(front), this.height(s, front), pz(front), 1.2, PALE.r * 7, PALE.g * 7, PALE.b * 7);
      }
      if (form === 2 && age < look.glow) line(LINE.torn, 0, s.reach, 1.9, 13, age / look.glow, 0.9 * Math.min(1, sun) + 0.1);

      // the mouth
      if (age < 0.14) {
        const k = (1 - age / 0.14) * (form === 2 ? 8 : 6);
        b.disc(px(0.1), s.h, pz(0.1), form === 2 ? 1.9 : 1.3, PALE.r * k, PALE.g * k, PALE.b * k);
      }
      if (age < 0.35) for (let i = 0; i < 12; i++) {
        const h = (n: number): number => hash2(i * 7 + n, seed, 21);
        b.spark(px(0), s.h, pz(0), s.angle + (h(1) - 0.5) * 1.5, 5 + h(2) * 9, h(3) * 2, age, 0.18 + h(4) * 0.17, GROUND_Y, 0.03, 5, 5.6, 8);
      }
      // steam out of the vents, to both sides
      if (age < 1.3) s.vents.forEach(([far, wide], i) => {
        for (const side of [-1, 1]) for (let j = 0; j < 2; j++) {
          const h = (n: number): number => hash2(i * 31 + j * 7 + n + side, seed, 37);
          const life = 0.6 + h(1) * 0.65, t = (age - 0.02) / life;
          if (t <= 0 || t >= 1) continue;
          const out = wide + (1 - (1 - t) ** 3) * (0.55 + h(2) * 0.55);
          b.smoke(px(far + (h(3) - 0.5) * 0.12, side * out), s.h + 0.05 + t * 0.35, pz(far + (h(3) - 0.5) * 0.12, side * out), 0.16 + t * 0.62, STEAM, 1, 0.55 * (1 - t) ** 1.4, h(4) * 6, h(5) * 9, 0.7);
        }
      });
      // what the path leaves in the air
      if (form !== 2 && age > 0.03 && age < 1.7) {
        const n = Math.min(34, Math.ceil(front / 0.62));
        for (let i = 0; i < n; i++) {
          const h = (q: number): number => hash2(i * 5 + q, seed, 43);
          const far = (i + h(1)) * 0.62, life = 0.8 + h(2) * 0.9, t = (age - (look.runs ? far / look.runs : 0)) / life;
          if (t <= 0 || t >= 1) continue;
          const side = (h(3) - 0.5) * 0.5 * t;
          b.smoke(px(far, side), this.height(s, far) + t * 0.5, pz(far, side), 0.2 + t * 0.75, STEAM, 0.8, 0.2 * Math.min(1, t * 9) * (1 - t), h(4) * 6, h(5) * 9, 0.8);
        }
      }
      if (form === 2) this.walls(b, s, px, pz);
      s.hits.forEach((hit, i) => this.hit(b, s, hit, i, px, pz));
    }
  }

  /** The air is thrown apart so close to the ground that it takes the dust along: two walls that roll away from each other. */
  private walls(b: Strokes, s: RailShot, px: (far: number, side?: number) => number, pz: (far: number, side?: number) => number): void {
    const { age, seed } = s;
    if (age > 2.4) return;
    b.from(true);
    const n = Math.ceil((s.reach - 2) / 0.5);
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const h = (q: number): number => hash2(i * 11 + q + side * 3, seed, 57);
      const life = 1.1 + h(1) * 1.2, t = (age - 0.015) / life;
      if (t <= 0 || t >= 1) continue;
      const far = 1.7 + (i + h(2)) * 0.5, out = 0.12 + (1 - (1 - t) ** 4) * (0.75 + h(3) * 0.6);
      b.smoke(px(far, side * out), GROUND_Y + 0.12 + t * (0.35 + h(4) * 0.4), pz(far, side * out), 0.34 + t * 1.15, DUST, 1, 0.75 * Math.min(1, t * 14) * (1 - t) ** 1.2, h(5) * 6, h(6) * 9, 0.35);
    }
    for (let i = 0; i < 46; i++) {
      const h = (q: number): number => hash2(i * 3 + q, seed, 61);
      const far = 1.6 + h(1) * (s.reach - 2.4), side = i % 2 ? 1 : -1;
      b.fragment(px(far), GROUND_Y + 0.1, pz(far), GROUND_Y, seed, i, age, CLODS, { angle: s.angle + (side * Math.PI) / 2, spread: 1.1 });
    }
    b.from(false);
  }

  /** Where it goes through something: chips and sparks out of the far side. */
  private hit(b: Strokes, s: RailShot, { far, side }: { far: number; side: number }, i: number, px: (far: number, side?: number) => number, pz: (far: number, side?: number) => number): void {
    const { runs } = RAIL[s.form];
    const age = s.age - (runs > 0 ? far / runs : 0.01 + far * 0.002);
    if (age < 0 || age > 1.5) return;
    const [x, z, h] = [px(far, side), pz(far, side), GROUND_Y + 0.4];
    const many = i < 5 ? 1 : 0.4;
    if (age < 0.12) {
      const k = (1 - age / 0.12) * 5;
      b.disc(x, h, z, 0.95, PALE.r * k, PALE.g * k, PALE.b * k);
    }
    for (let j = 0; j < 13 * many; j++) {
      const q = (n: number): number => hash2(j * 9 + n, s.seed + i * 17, 71);
      b.spark(x, h, z, s.angle + (q(1) - 0.5) * 1.3, 4 + q(2) * 10, 1 + q(3) * 3.5, age, 0.2 + q(4) * 0.4, GROUND_Y, 0.035, 9, 5.2, 2.4);
    }
    for (let j = 0; j < 9 * many; j++) b.fragment(x, h, z, GROUND_Y, s.seed + i * 5, j, age, CHIPS, { angle: s.angle, spread: 1.5 });
    if (age < 0.9) for (let j = 0; j < 3; j++) {
      const q = (n: number): number => hash2(j * 5 + n, s.seed + i * 23, 73), t = age / 0.9, out = (1 - (1 - t) ** 3) * (0.4 + q(1) * 0.9);
      b.smoke(x + Math.cos(s.angle) * out + (q(2) - 0.5) * 0.5 * t, h + t * 0.3, z + Math.sin(s.angle) * out + (q(3) - 0.5) * 0.5 * t, 0.3 + t * 0.8, DUST, 0.8, 0.45 * (1 - t) * smoothstep(0, 0.08, t), q(4) * 6, q(5) * 9, 0.4);
    }
  }
}
