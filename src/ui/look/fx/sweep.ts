/**
 * Light so strong that it melts the ground: what a white beam does where it strikes, on its way there and behind it.
 * Who sends it says on every picture where it comes from and where it lies (`shine`); the rest follows from that.
 * All numbers [Claude, for testing].
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import type { Vec3 } from '../gl/geo';
import type { LightRig } from '../lights';
import { hash2, smoothstep } from '../noise';
import type { Strokes } from '../strokes';
import { C } from '../tiers';
import type { Melt } from './melt';
import { LINE, type Ribbons } from './ribbon';

const WHITE = C('#fff8ee');
/** What it sends over the brown ground: cooler, or all of it would look like lamplight. */
const COLD = C('#d3e4ff', 1.12);
const CLEAR = C('#eef1f5', 1.08);
const EMBER = C('#ff7a26');
const STEAM: Vec3 = [0.72, 0.7, 0.67];
const SOOT: Vec3 = [0.05, 0.047, 0.045];

export interface Ray {
  /** Where the light comes from. */
  x: number; h: number; y: number;
  /** Where it strikes the ground. */
  tx: number; ty: number;
  /** How broad it is at both ends. */
  wide: number; at: number;
  /** 0-1. Below `MELTS` it only shines. */
  k: number;
  /** Dense as a blade; what flies from the ground is then painted by who sends it (`Scorch`). */
  razor?: boolean;
}
const MELTS = 0.55;
/** Steps in which the melted ground is laid, in tiles; for how many seconds it steams. */
const STEP = 0.14;
const STEAMS = 7;
const TRAIL = 160;
interface Laid { x: number; y: number; at: number; half: number; path: number }
interface Path { x: number; y: number; nx: number; ny: number; at: number; on: boolean }

/** Half the angle of the lamp at the spot, in radians: so flat that a monster throws a shadow several times its own height. */
const FLAT = 1.5;
/** Light that arrives: for the shadows, along the shaft, from the ground that glows behind it. */
const LIGHT = { spot: 60, reach: 16, high: 0.78, shaft: 2.6, glow: 4.2 };

export class Sweeps {
  private rays: { ray: Ray; path: number }[] = [];
  private paths = new Map<number, Path>();
  private readonly trail: Laid[] = [];
  private next = 0;
  private now = 0;

  constructor(private readonly melt: Melt) {}

  begin(now: number): void {
    this.now = now;
    this.rays.length = 0;
  }
  clear(): void {
    this.rays.length = this.trail.length = this.next = 0;
    this.paths.clear();
    this.melt.clear();
  }

  /** `path` tells one line on the ground from another. */
  shine(path: number, ray: Ray): void {
    if (ray.k <= 0.004) return;
    this.rays.push({ ray, path });
    const { now } = this;
    const { tx, ty } = ray;
    let p = this.paths.get(path);
    if (!p) this.paths.set(path, (p = { x: tx, y: ty, nx: 0, ny: 0, at: now, on: false }));
    if (ray.k < MELTS) {
      if (p.on) this.end(p, 1, ray.at * 0.5);
      p.on = false;
      return;
    }
    if (!p.on) {
      Object.assign(p, { x: tx, y: ty, nx: 0, ny: 0, at: now, on: true });
      return;
    }
    const gone = Math.hypot(tx - p.x, ty - p.y);
    if (gone < STEP) return;
    // A slow computer may jump: the way is laid in small steps all the same.
    const n = Math.min(24, Math.floor(gone / STEP));
    const [nx, ny] = [-(ty - p.y) / gone, (tx - p.x) / gone];
    const half = ray.at * 0.5;
    if (p.nx === 0 && p.ny === 0) {
      [p.nx, p.ny] = [nx, ny];
      this.end(p, -1, half);
    }
    const was = { ...p };
    for (let i = 0; i < n; i++) {
      const [a, b] = [i / n, (i + 1) / n];
      const mix = (u: number, v: number, t: number): number => u + (v - u) * t;
      this.melt.lay(mix(was.x, tx, a), mix(was.y, ty, a), mix(was.x, tx, b), mix(was.y, ty, b), mix(was.nx, nx, a), mix(was.ny, ny, a), mix(was.nx, nx, b), mix(was.ny, ny, b), mix(was.at, now, a), mix(was.at, now, b), half, 1);
    }
    Object.assign(p, { x: tx, y: ty, nx, ny, at: now });
    const last = this.trail[(this.next + TRAIL - 1) % TRAIL];
    if (!last || last.path !== path || Math.hypot(last.x - tx, last.y - ty) > 0.3) {
      this.trail[this.next] = { x: tx, y: ty, at: now, half, path };
      this.next = (this.next + 1) % TRAIL;
    }
  }

  /** A strip begins and ends round. `way` = 1 at its end, -1 at its beginning. */
  private end(p: Path, way: 1 | -1, half: number): void {
    const [dx, dy] = [p.ny * way * half * 1.9, -p.nx * way * half * 1.9];
    this.melt.lay(p.x, p.y, p.x + dx, p.y + dy, p.nx, p.ny, p.nx, p.ny, p.at, p.at, half, -1);
  }

  /** 0-1: how dazzling it is now, for the eye that has to get used to it. */
  get glare(): number {
    return this.rays.reduce((k, { ray }) => Math.max(k, ray.k), 0);
  }
  /** 0-1: how hot the air over the ground is. */
  get heat(): number {
    const p = this.trail[(this.next + TRAIL - 1) % TRAIL];
    return p ? Math.max(0, 1 - (this.now - p.at) / 5) : 0;
  }

  light(rig: LightRig, calm: boolean): void {
    const soft = calm ? 0.4 : 1;
    // One lamp throws shadows. With several rays it stands between them, or with the strongest.
    let sum = 0, x = 0, y = 0, best = 0;
    for (const { ray } of this.rays) best = Math.max(best, ray.k * ray.at);
    const first = this.rays.find(({ ray }) => ray.k * ray.at === best)?.ray;
    for (const { ray } of this.rays) {
      const near = first && Math.hypot(ray.tx - first.tx, ray.ty - first.ty) < 5;
      if (near) {
        sum += ray.k;
        x += ray.tx * ray.k;
        y += ray.ty * ray.k;
      }
      rig.line(ray.x, ray.h, ray.y, ray.tx, GROUND_Y + 0.3, ray.ty, 4.2, ray.razor ? CLEAR : COLD, LIGHT.shaft * ray.k * Math.min(1, ray.at) * soft);
      if (!near) rig.flash(ray.tx, GROUND_Y + 1, ray.ty, 8, COLD, 26 * ray.k * soft);
      else if (this.rays.length > 1) rig.flash(ray.tx, GROUND_Y + 0.6, ray.ty, 2.4, COLD, 7 * ray.k * soft);
    }
    if (sum > 0) rig.blast(x / sum, GROUND_Y + LIGHT.high, y / sum, LIGHT.reach, first?.razor ? CLEAR : COLD, LIGHT.spot * Math.min(1, sum) ** 1.5 * soft, FLAT);
    // The melted ground shines by itself: two long lights on each line.
    for (const path of this.paths.keys()) {
      let a: Laid | null = null, b: Laid | null = null, m: Laid | null = null;
      for (const p of this.trail) {
        if (p.path !== path || this.now - p.at > 9) continue;
        if (!a || p.at < a.at) a = p;
        if (!b || p.at > b.at) b = p;
      }
      if (!a || !b || a === b) continue;
      const half = (a.at + b.at) / 2;
      for (const p of this.trail) if (p.path === path && p.at >= a.at && p.at <= b.at && (!m || Math.abs(p.at - half) < Math.abs(m.at - half))) m = p;
      if (!m) continue;
      this.ember(rig, a, m);
      this.ember(rig, m, b);
    }
  }

  private ember(rig: LightRig, p: Laid, q: Laid): void {
    const k = Math.exp(-(this.now - (p.at + q.at) / 2) / 2.6) * Math.min(1, p.half * 2.4);
    rig.line(p.x, GROUND_Y + 0.16, p.y, q.x, GROUND_Y + 0.16, q.y, 3.4, EMBER, LIGHT.glow * k);
  }

  draw(b: Strokes, lines: Ribbons, sun: number, calm: boolean): void {
    const { now } = this;
    b.from(true);
    for (const { ray, path } of this.rays) {
      const { k } = ray;
      const seed = path * 13.7;
      const live = k * (calm ? 0.8 : 1);
      if (ray.razor) {
        lines.put(LINE.razor, ray.x, ray.h, ray.y, ray.tx, GROUND_Y, ray.ty, ray.wide, ray.at, live, live, live, 0.75 * Math.min(1, sun) * k, 0, seed);
        b.disc(ray.tx, GROUND_Y + 0.14, ray.ty, 1.1, 17 * live, 17 * live, 16.6 * live);
        b.disc(ray.tx, GROUND_Y + 0.14, ray.ty, 3.1, 1.5 * live, 1.47 * live, 1.4 * live);
        continue;
      }
      // The shaft: a broad pale body and a hard thin heart in it.
      const bright = 0.9 + 0.7 * live;
      lines.put(LINE.shaft, ray.x, ray.h, ray.y, ray.tx, GROUND_Y, ray.ty, ray.wide, ray.at, WHITE.r * live * bright, WHITE.g * live * bright, WHITE.b * live * bright, 0.55 * Math.min(1, sun) * k, 0, seed);
      lines.put(LINE.shaft, ray.x, ray.h, ray.y, ray.tx, GROUND_Y, ray.ty, ray.wide * 0.34, ray.at * 0.4, 4.6 * live ** 2, 4.6 * live ** 2, 4.5 * live ** 2, 0, 0, seed + 1);
      lines.put(LINE.shaft, ray.x, ray.h, ray.y, ray.tx, GROUND_Y, ray.ty, ray.wide * 2.6, ray.at * 3, 0.1 * live, 0.115 * live, 0.14 * live, 0, 0, seed + 2);
      // where it strikes
      const y = GROUND_Y + 0.14, s = ray.at;
      b.disc(ray.tx, y, ray.ty, s * 1.5, 17 * live, 16.5 * live, 15.5 * live);
      b.disc(ray.tx, y, ray.ty, s * 3.4, 0.8 * live, 0.76 * live, 0.7 * live);
      if (k < MELTS) continue;
      const rate = 64, first = Math.floor(now * rate);
      for (let i = 0; i < 40; i++) {
        const n = first - i;
        const h = (q: number): number => hash2(n * 7 + q, path, 83);
        const age = now - n / rate;
        b.spark(ray.tx + (h(1) - 0.5) * s, y, ray.ty + (h(2) - 0.5) * s, h(3) * Math.PI * 2, 1.5 + h(4) * 5.5, 2 + h(5) * 5, age, 0.25 + h(6) * 0.4, GROUND_Y, 0.045, 11, 6.4, 2.6);
      }
    }
    // Behind it the ground steams: black at first, then pale.
    for (const p of this.trail) {
      const age = now - p.at;
      if (age > STEAMS) continue;
      const seed = Math.round(p.at * 97) + p.path * 31;
      for (let j = 0; j < 5; j++) {
        const h = (q: number): number => hash2(j * 5 + q, seed, 89);
        const life = 1.3 + h(1) * 1.6, t = (age - 0.05 - j * 0.85 - h(7) * 0.5) / life;
        if (t <= 0 || t >= 1) continue;
        const dirt = j === 0;
        b.smoke(p.x + (h(2) - 0.5) * p.half * 2 + t * 0.35, GROUND_Y + 0.15 + t * (0.9 + h(3)), p.y + (h(4) - 0.5) * p.half * 2 - t * 0.3, (0.3 + t * 1.15) * Math.min(1.25, 0.55 + p.half), dirt ? SOOT : STEAM, 1, (dirt ? 0.5 : 0.62 - j * 0.06) * smoothstep(0, 0.15, t) * (1 - t), h(5) * 6, h(6) * 9, 0.6);
      }
    }
    b.from(false);
  }
}
