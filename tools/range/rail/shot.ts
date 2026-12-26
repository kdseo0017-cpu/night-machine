/**
 * The railgun on the firing range: it charges, it fires, and one sees what that does. Pictures only, no rule of the game:
 * every number here is a number of the look. [Claude, for testing]
 */
import * as THREE from 'three';
import type { Board } from '../../../src/sim/battle/battle';
import type { Show } from '../../../src/ui/show';
import { GROUND_Y, WALL_H } from '../../../src/ui/look/dims';
import type { Guest, Stage } from '../../../src/ui/look/fx';
import { loadBake } from '../../../src/ui/look/gl/baked';
import { LAMPS } from '../../../src/ui/look/tiers';
import type { LightRig } from '../../../src/ui/look/lights';
import type { Rig } from '../../../src/ui/look/models';
import { hash2, smoothstep } from '../../../src/ui/look/noise';
import { buildModel } from '../../../src/ui/look/stamp';
import type { Burst, Strokes } from '../../../src/ui/look/strokes';
import { Bend } from '../../../src/ui/look/gl/bend';
import { GLAZED } from '../../../src/ui/look/fx/scars';
import { buildGun, front, GUN, poseGun } from './guns';
import { buildHulk, LINES, poseHulk } from './hulk';
import { Rings } from './rings';
import { LAYOUT, Wake, type WakeKind } from './wake';

/** Seconds: of loading, between a shot and the next loading; tiles a second: of the slug, and of what the ground sees of it. */
export const PACE = { charge: 1.1, rest: 2.4, slug: 170, dust: 58 };
const BLUE = new THREE.Color('#2a8cff');
const PALE = new THREE.Color('#9cc4ff');
const SPARK = new THREE.Color('#ffd2a0');
/** Dust under the line takes a paler light than the air itself has: else it looks dyed. */
const ONDUST = new THREE.Color('#a3bbf2');
/** Where the slug strikes the ground: cold as well. No fire, no soot. */
const EARTH = new THREE.Color('#a9c6ff');
/** Whoever stands this close to the line dies; further out they are only thrown aside, up to `gust`. */
const NEAR = { dies: 0.62, gust: 2.1 };
const HULK = { from: 15.4, stop: 13.7, pace: 0.42, falls: 6.5, behind: 5.2 };

const DUST = [0.3, 0.255, 0.205] as const;
const KINDS: Record<'furrow' | 'torn' | 'muzzle' | 'earth' | 'shell', { bake: string; order: number; kind: WakeKind }> = {
  furrow: { bake: 'furrow', order: 4, kind: { size: 0.86, repeat: true, torn: false, warp: 2.2, thin: [0.9, 2.6], dust: DUST, smoke: DUST, gain: 0, lift: 0, outside: true } },
  earth: { bake: 'earth', order: 5, kind: { size: 1.12, repeat: false, torn: false, warp: 2, thin: [1.1, 3], dust: [0.2, 0.165, 0.13], smoke: DUST, gain: 0, lift: 0, outside: true } },
  shell: { bake: 'earth', order: 6, kind: { size: 0.8, repeat: false, torn: false, warp: 2, thin: [0.7, 2.1], dust: [0.2, 0.2, 0.205], smoke: DUST, gain: 0, lift: 0, outside: true } },
  muzzle: { bake: 'muzzle', order: 7, kind: { size: 0.72, repeat: false, torn: false, warp: 2.2, thin: [0.1, 0.55], dust: DUST, smoke: [0.3, 0.33, 0.38], gain: 0.55, lift: 1.25, outside: false } },
  torn: { bake: 'torn', order: 8, kind: { size: 0.34, repeat: true, torn: true, slow: 0.36, warp: 1.8, thin: [1.5, 2.3], dust: DUST, smoke: DUST, gain: 0.85, lift: 0, outside: false } },
};
type Part = keyof typeof KINDS;

const SPLINTERS: Burst = { out: [5, 19], up: [1, 8.5], size: [0.04, 0.22], life: 2.6, hot: 0.13, glow: 0.45, color: [0.17, 0.175, 0.185], tone: [0.6, 1.5], from: 0.3 };
const CLODS: Burst = { out: [2, 11], up: [3, 11], size: [0.05, 0.24], life: 2.8, hot: 0, color: [0.13, 0.1, 0.075], tone: [0.5, 1.3], from: 0.5 };
const CHIPS: Burst = { out: [0.4, 3], up: [2, 6], size: [0.03, 0.13], life: 1.7, hot: 0.12, color: [0.17, 0.175, 0.185], tone: [0.6, 1.4], from: 0.4 };
/** What comes out of the back of the small ones: dark fluid and pieces of their shell. */
const FLUID: Burst = { out: [3, 13], up: [0.5, 4], size: [0.03, 0.13], life: 1.6, hot: 0, color: [0.035, 0.012, 0.014], tone: [0.6, 1.5], from: 0.35 };
const SHARDS: Burst = { out: [4, 16], up: [1, 6], size: [0.03, 0.14], life: 2, hot: 0, color: [0.1, 0.1, 0.11], tone: [0.6, 1.4], from: 0.35 };
/** Where the rings of vapour hang, in tiles from the mouth, and half their width; the last stands behind the target. */
const RINGS = [[1.15, 0.56], [2.5, 0.72], [4.6, 0.6], [6.1, 0.8], [16.2, 0.72]] as const;
const GRIT: Burst = { out: [0.1, 0.9], up: [0, 0.9], size: [0.02, 0.06], life: 1.6, hot: 0, color: [0.2, 0.19, 0.175], tone: [0.6, 1.2], from: 0.12 };

/** Where a gun stands: the middle of its block, in tiles from the corner of the base, and which way is out. */
export interface Place {
  x: number;
  y: number;
  angle: number;
  /** Holds this direction, whatever comes. */
  aim?: number;
}
interface Gun {
  place: Place;
  /** Where its middle is on the map. */
  x: number;
  z: number;
  aim: number;
  charge: number;
  since: number;
  /** Seconds until it begins to load. */
  wait: number;
}
interface Shot {
  gun: Gun;
  from: THREE.Vector3;
  to: THREE.Vector3;
  angle: number;
  /** Tiles from the mouth to the front and the back of the target; 0 = there was none. */
  hit: number;
  out: number;
  age: number;
  seed: number;
  slot: number;
  /** Whom it went through: where, and how far along the line. */
  through: { x: number; z: number; at: number; id: number }[];
}
export interface Field {
  strike(who: { id: number; angle: number; thrown: number; heat: number }[]): void;
  shove(from: { x: number; y: number }, reach: number, far: number, seconds: number): void;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const SLOTS = 3;

export class RailTrial implements Guest {
  private readonly hulk: Rig;
  private rig: Rig | null = null;
  private guns: Gun[] = [];
  private shots: Shot[] = [];
  private readonly wakes: Record<Part, Wake[]> = { furrow: [], torn: [], muzzle: [], earth: [], shell: [] };
  private readonly rings: Rings;
  private readonly bends: Bend[];
  private loaded = false;
  private gone = false;
  /** Shots so far. */
  fired = 0;
  private seeds = 1;
  private target = { on: true, x: 0, z: 0, yaw: 0, far: HULK.from, walk: 0, hits: [-1, -1] as [number, number], dead: -1, back: 0 };
  private deck = { x: 0, y: 0, size: 9 };
  /** Goes on by itself; off = it waits at `hold`, for still pictures. */
  hold: { charge: number; since: number } | null = null;
  night = true;
  /** No target stands there. */
  empty = false;
  dim = 0;

  constructor(private readonly stage: Stage, private readonly field: Field) {
    this.rings = new Rings(stage.over, SLOTS * RINGS.length);
    this.bends = Array.from({ length: SLOTS }, () => new Bend(stage.over));
    this.hulk = buildModel(() => buildHulk());
    stage.scene.add(this.hulk);
    void this.load();
  }
  private async load(): Promise<void> {
    for (const part of Object.keys(KINDS) as Part[]) {
      const { bake, order, kind } = KINDS[part];
      const made = await loadBake(this.stage.renderer, bake, this.stage.quality, () => this.gone, LAYOUT);
      if (!made) throw new Error(`no bake ${bake}: see tools/range/rail/README.md`);
      for (let i = 0; i < SLOTS; i++) this.wakes[part].push(new Wake(this.stage.over, made, kind, order));
    }
    this.loaded = true;
  }
  ready(): boolean {
    return this.loaded;
  }

  set(places: readonly Place[], deck: { x: number; y: number; size: number }): void {
    this.deck = { x: deck.x, y: deck.y, size: deck.size };
    if (!this.rig) this.stage.scene.add((this.rig = buildModel(() => buildGun())));
    this.guns = places.map((place, i) => ({ place, x: deck.x + place.x, z: deck.y + place.y, aim: place.aim ?? place.angle, charge: 0, since: -1, wait: 0.5 + i * 0.75 }));
    this.shots = [];
    this.hold = null;
    this.rise();
  }
  /** Seconds until the first one begins to load. */
  wind(seconds: number): void {
    this.guns.forEach((g, i) => Object.assign(g, { charge: 0, since: -1, wait: seconds + i * 0.75 }));
  }
  private rise(): void {
    Object.assign(this.target, { on: !this.empty, far: HULK.from, walk: 0, hits: [-1, -1], dead: -1, back: 0 });
  }

  update(dt: number, _board: Board, show: Show): void {
    const t = this.target;
    const lead = this.guns[0];
    if (!lead || !this.rig) return;
    if (dt > 0) {
      t.hits.forEach((h, i) => h >= 0 && (t.hits[i] = h + dt));
      if (t.dead >= 0) t.dead += dt;
      if (t.dead > HULK.falls) this.rise();
      const last = Math.max(...t.hits);
      const near = Math.min(...t.hits.filter((h) => h >= 0), 9);
      if (t.dead < 0 && near > 0.9 && t.far > HULK.stop) {
        t.far -= dt * HULK.pace;
        t.walk += dt * HULK.pace;
      }
      if (near < 0.5 && last >= 0) t.back = Math.min(0.5, t.back + dt * 1.3 * (1 - near / 0.5));
    }
    // It comes straight at the middle of the side the guns stand on.
    const a = lead.place.angle;
    const mid = this.deck.size / 2;
    t.on = !this.empty;
    t.x = this.deck.x + mid + Math.cos(a) * (t.far + t.back + 1.5) - Math.sin(a) * AIDE;
    t.z = this.deck.y + mid + Math.sin(a) * (t.far + t.back + 1.5) + Math.cos(a) * AIDE;
    t.yaw = -(a + Math.PI);
    for (const s of this.shots) s.age += dt;
    this.shots = this.shots.filter((s) => s.age < 4);

    let draw = 0;
    for (const g of this.guns) {
      const next = t.hits[0] < 0 ? 0 : 1;
      const [px, pz] = this.point(LINES[next] as number, 0);
      const want = g.place.aim !== undefined ? g.place.aim : t.on ? Math.atan2(pz - g.z, px - g.x) : g.place.angle;
      g.aim += Math.max(-0.5 * dt, Math.min(0.5 * dt, want - g.aim)) * (g.since >= 0 && g.since < 0.5 ? 0 : 1);
      if (this.hold) {
        g.charge = this.hold.charge;
        g.since = this.hold.since;
      } else if (g.since >= 0) {
        g.since += dt;
        if (g.since > PACE.rest) Object.assign(g, { since: -1, charge: 0 });
      } else if (g.wait > 0) g.wait -= dt;
      else {
        g.charge += dt / PACE.charge;
        if (g.charge >= 1) this.fire(g, show);
      }
      draw = Math.max(draw, g.since >= 0 ? 0.62 * Math.exp(-g.since / 0.35) : 0.5 * smoothstep(0.1, 1, g.charge));
    }
    this.dim += (draw - this.dim) * (1 - Math.exp(-dt * 14));
    this.stage.quake(this.hold ? 0 : Math.max(...this.guns.map((g) => (g.since < 0 ? 0.16 * g.charge ** 3 : 0))));

    this.rig.begin();
    for (const g of this.guns) poseGun(this.rig, { x: g.x, y: WALL_H, z: g.z, yaw: -g.place.angle, turn: g.place.angle - g.aim, charge: Math.min(1, g.charge), since: g.since });
    this.rig.end();
    this.hulk.begin();
    if (t.on) poseHulk(this.hulk, { x: t.x, y: GROUND_Y, z: t.z, yaw: t.yaw, walk: t.walk, hits: t.hits, dead: t.dead, scale: t.dead > HULK.falls - 0.7 ? Math.max(0.01, (HULK.falls - t.dead) / 0.7) : 1 } as Parameters<typeof poseHulk>[1]);
    this.hulk.end();
    // Whoever would walk through it goes by unseen under its shell.
    if (t.on && dt > 0) {
      const under: number[] = [];
      for (const [id, m] of show.monsters) {
        const dx = m.x - t.x;
        const dy = m.y - t.z;
        if (((dx * Math.cos(a) + dy * Math.sin(a)) / 2.0) ** 2 + ((-dx * Math.sin(a) + dy * Math.cos(a)) / 1.55) ** 2 < 1) under.push(id);
      }
      if (under.length > 0) this.hide(under);
    }
  }
  /** Set by the page: takes monsters off the map without a sound. */
  hide: (ids: number[]) => void = () => {};

  /** A point of the target, across and along its own body, on the map. */
  private point(across: number, along: number): [number, number] {
    const { x, z, yaw } = this.target;
    return [x + Math.cos(yaw) * along + Math.sin(yaw) * across, z - Math.sin(yaw) * along + Math.cos(yaw) * across];
  }
  private mouth(g: Gun, out: THREE.Vector3, back = 0): THREE.Vector3 {
    const { mouth, up } = GUN;
    return out.set(g.x + Math.cos(g.aim) * (mouth - back), WALL_H + up, g.z + Math.sin(g.aim) * (mouth - back));
  }

  private fire(g: Gun, show: Show): void {
    const t = this.target;
    this.fired++;
    Object.assign(g, { charge: 1, since: 0.012 });
    const from = this.mouth(g, new THREE.Vector3());
    const alive = t.on && t.dead < 0;
    const angle = g.aim;
    const reach = t.on ? Math.hypot(t.x - from.x, t.z - from.z) : 9;
    // It goes down a little all the way, through the middle of the target's height, into the ground far behind it.
    const far = t.on ? reach + HULK.behind : 16;
    const to = new THREE.Vector3(from.x + Math.cos(angle) * far, GROUND_Y, from.z + Math.sin(angle) * far);
    const used = new Set(this.shots.map((s) => s.slot));
    const slot = [0, 1, 2].find((i) => !used.has(i)) ?? this.shots.shift()?.slot ?? 0;
    const through: Shot['through'] = [];
    this.shots.push({ gun: g, from, to, angle, hit: alive ? reach - 1.75 : 0, out: alive ? reach + 1.75 : 0, age: 0.012, seed: hash2(this.seeds++, 3, 7), slot, through });
    if (alive) {
      const k = t.hits[0] < 0 ? 0 : 1;
      t.hits[k] = 0;
      if (k === 1) t.dead = 0;
    }
    this.stage.shove('wall', -Math.cos(angle), -Math.sin(angle));
    // ---- the crowd along the line
    const die: { id: number; angle: number; thrown: number; heat: number }[] = [];
    for (const [id, m] of show.monsters) {
      const dx = m.x - from.x;
      const dy = m.y - from.z;
      const along = dx * Math.cos(angle) + dy * Math.sin(angle);
      const beside = -dx * Math.sin(angle) + dy * Math.cos(angle);
      if (along < -0.5 || along > far + 0.8 || Math.abs(beside) > NEAR.dies) continue;
      // Along with the slug, and out to the side it was struck on.
      through.push({ x: m.x, z: m.y, at: along, id });
      die.push({ id, angle: angle + Math.sign(beside) * (0.35 + 0.9 * Math.abs(beside)), thrown: 1.5 - 0.9 * Math.abs(beside) + 0.5 * hash2(id, 4, 4), heat: 0 });
    }
    this.field.strike(die);
    for (let s = 0.8; s < far; s += 1.6) this.field.shove({ x: from.x + Math.cos(angle) * s, y: from.z + Math.sin(angle) * s }, NEAR.gust, 1.3, 0.7);
  }

  light(rig: LightRig, calm: boolean): void {
    const soft = calm ? 0.4 : 1;
    // The searchlights of the two corners hold the largest of them, and sink with all other lamps while the gun draws.
    if (this.target.on && this.night) for (const [i, y] of [0.5, 8.5].entries()) {
      const [px, pz] = this.point(i ? 0.5 : -0.5, 0.4 - i);
      rig.cone(990001 + i, this.deck.x + 8.5, WALL_H + 0.9, this.deck.y + y, px, 0.4, pz, SEARCH, (1 - this.dim) * 1.15, 5);
    }
    for (const g of this.guns) {
      // What shines in the slot lies cold on the edges of the turret, on the deck and on the floor of the base beside it.
      const cold = g.since >= 0 ? 0.9 * Math.exp(-g.since / 0.3) : g.charge > 0.02 ? 0.1 + 0.9 * g.charge ** 1.7 : 0;
      if (cold < 0.01) continue;
      const far = g.since >= 0 ? 0.6 : front(Math.min(1, g.charge));
      const at = GUN.from + (GUN.mouth - GUN.from) * far * 0.6;
      rig.flash(g.x + Math.cos(g.aim) * at, WALL_H + GUN.up + 0.45, g.z + Math.sin(g.aim) * at, 2.6, BLUE, 2.6 * cold * soft);
      rig.flash(g.x - Math.cos(g.aim) * 0.35, WALL_H + GUN.up + 0.8, g.z - Math.sin(g.aim) * 0.35, 4.2, BLUE, 2.5 * cold * soft);
    }
    for (const s of this.shots) {
      const { from, to, age } = s;
      const long = _a.copy(to).sub(from).length();
      const way = _a.normalize();
      const glow = age < 0.6 ? 14 * Math.exp(-age / 0.045) + 1.5 * Math.exp(-age / 0.16) : 0;
      if (glow > 0.02) rig.line(from.x, from.y, from.z, to.x, to.y + 0.3, to.z, 4.6, BLUE, glow * soft);
      if (age < 0.5) rig.flash(from.x + way.x * 0.5, from.y + 0.35, from.z + way.z * 0.5, 5.5, PALE, 11 * Math.exp(-age / 0.055) * soft);
      // One lamp with a shadow runs out along the line and is gone: every shadow beside it turns once.
      const run = Math.min(1, age / 0.13);
      if (age < 0.34) {
        const at = (0.12 + 0.88 * run) * long * 0.8;
        rig.blast(from.x + way.x * at, Math.max(1.0, from.y + way.y * at + 0.5), from.z + way.z * at, 7.5, PALE, 15 * (1 - smoothstep(0.08, 0.3, age)) * soft);
      }
      if (s.hit > 0) {
        const q = s.age;
        rig.flash(from.x + way.x * s.hit, 1.1, from.z + way.z * s.hit, 3.6, SPARK, 9 * Math.exp(-q / 0.09) * soft);
        rig.flash(from.x + way.x * (s.out + 0.3), 0.8, from.z + way.z * (s.out + 0.3), 4.6, SPARK, 7 * Math.exp(-q / 0.12) * soft);
      }
      if (age > 0.1) rig.flash(to.x, 0.7, to.z, 4.6, EARTH, 6 * Math.exp(-(age - 0.1) / 0.12) * soft);
    }
  }

  /** In the last moments the current jumps: two to four hard, crooked threads between the rails and round them. */
  private arcs(s: Strokes, g: Gun, soft: number): void {
    const left = (1 - g.charge) * PACE.charge;
    const late = g.since >= 0 ? g.since < 0.2 : left < 0.4 && g.charge > 0;
    if (!late) return;
    const clock = g.since >= 0 ? 90 + g.since : PACE.charge - left;
    const c = Math.cos(g.aim);
    const d = Math.sin(g.aim);
    const k = (g.since >= 0 ? 1 - g.since / 0.2 : 0.45 + 0.55 * (1 - left / 0.4)) * soft;
    for (let t = 0; t < 4; t++) {
      // Each stands for about a tenth of a second at its own place, and the next strikes somewhere else.
      const beat = clock / (0.085 + 0.02 * t) + t * 0.37;
      const life = Math.floor(beat);
      const q = (i: number): number => hash2(life * 7 + t, i, 77);
      if (q(0) < (g.since >= 0 ? 0.25 : 0.3)) continue;
      const round = t % 2 === 1; // over the back of a rail and down its flank, or straight across the slot
      const at = GUN.from + 0.15 + (GUN.mouth - GUN.from - 0.3) * q(1);
      const side = q(2) < 0.5 ? -1 : 1;
      const [w0, w1] = round ? [side * GUN.gap, side * (GUN.gap + 0.42)] : [-GUN.gap, GUN.gap];
      const lean = (q(3) - 0.5) * (round ? 0.9 : 0.6);
      const steps = round ? 6 : 5;
      let px = 0;
      let py = 0;
      let pz = 0;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const jag = i === 0 || i === steps ? 0 : (q(10 + i) - 0.5) * 0.34;
        const along = Math.min(GUN.mouth - 0.08, at + lean * f + jag);
        const across = w0 + (w1 - w0) * f + (i === 0 || i === steps ? 0 : (q(20 + i) - 0.5) * 0.1);
        const x = g.x + c * along - d * across;
        const z = g.z + d * along + c * across;
        const y = WALL_H + GUN.up + (round ? 0.3 + 0.16 * Math.sin(f * Math.PI) - 0.28 * f * f : 0.16 + 0.14 * Math.sin(f * Math.PI));
        if (i > 0) {
          const b = k * (1.6 + 2.2 * q(30)) * (1 - 0.5 * (beat - life));
          s.streak(px, py, pz, x, y, z, 0.026 + 0.014 * q(40 + i), b * 0.75, b * 1.15, b * 1.9);
        }
        [px, py, pz] = [x, y, z];
      }
    }
  }

  /** The heat leaves as pale vapour: out of the slot, out of the fins at the back of the turret and those of the deck. */
  private hiss(s: Strokes, g: Gun, sun: number): void {
    const a = g.since;
    if (a < 0.12 || a > 2.4) return;
    const c = Math.cos(g.aim);
    const d = Math.sin(g.aim);
    const e = Math.cos(g.place.angle);
    const f = Math.sin(g.place.angle);
    const lit = 1.15 + 0.35 * sun + 0.9 * Math.exp(-a / 0.35);
    for (let i = 0; i < 54; i++) {
      const q = (k: number): number => hash2(i, k, 53);
      const kind = i % 9;
      // One puff after the other, fewer and weaker as it cools.
      const born = 0.1 + 1.35 * q(1) ** 1.4;
      const t = a - born;
      const life = 0.5 + 0.5 * q(2);
      if (t < 0 || t > life) continue;
      const fast = 1 - Math.exp(-t * 5);
      let x: number;
      let z: number;
      let y: number;
      if (kind < 5) { // the slot: up, and a little to both sides
        const along = GUN.from + (GUN.mouth - GUN.from) * q(3);
        const across = (q(4) - 0.5) * (0.2 + 0.7 * fast);
        [x, z, y] = [g.x + c * along - d * across, g.z + d * along + c * across, WALL_H + GUN.up + 0.25 + 0.5 * fast];
      } else if (kind < 7) { // the fins of the turret: two jets, back and out
        const side = kind === 5 ? -1 : 1;
        const go = 0.95 * fast * (0.6 + 0.6 * q(3));
        const along = -1.15 - go * 0.75;
        const across = side * (0.7 + go * 0.7) + (q(4) - 0.5) * 0.15;
        [x, z, y] = [g.x + c * along - d * across, g.z + d * along + c * across, WALL_H + 1.1 + 0.2 * fast];
      } else { // the fins of the deck: straight up out of their trough
        const along = -1.72 + (q(3) - 0.5) * 0.7;
        const across = -0.5 - 0.5 * fast * q(5) + (q(4) - 0.5) * 0.5;
        [x, z, y] = [g.x + e * along - f * across, g.z + f * along + e * across, WALL_H + 0.4 + 0.5 * fast];
      }
      s.smoke(x + 0.12 * t, y, z - 0.1 * t, 0.26 + 0.85 * fast * (0.6 + 0.6 * q(6)), [0.6, 0.7, 0.86], lit * (1 - 0.35 * sun), 0.24 * smoothstep(0, 0.12, t) * (1 - t / life) ** 1.2 * (1 - 0.6 * smoothstep(0.5, 2.2, a)), q(7) * 6 + t * 0.6, q(8), 0);
    }
  }

  draw(s: Strokes, { ground, sun, calm }: { ground: number; sun: number; calm: boolean }): void {
    const h = (i: number, k: number): number => hash2(i, k, 71);
    s.from(false);
    for (const g of this.guns) {
      this.arcs(s, g, calm ? 0.5 : 1);
      this.hiss(s, g, sun);
    }
    this.rings.begin();
    for (const b of this.bends) b.hide();
    for (const w of Object.values(this.wakes).flat()) w.hide();
    const soft = calm ? 0.45 : 1;
    for (const shot of this.shots) {
      const { from, to, age, seed, angle, slot } = shot;
      const long = _a.copy(to).sub(from).length();
      const way = _a.clone().normalize();
      const at = (d: number): [number, number, number] => [from.x + way.x * d, from.y + way.y * d, from.z + way.z * d];
      const S = Math.floor(seed * 9999);
      if (this.loaded) {
        // One cone of pressure from the mouth; nothing of it shines.
        this.bends[slot]?.show(from.x - way.x * 0.6, from.y, from.z - way.z * 0.6, angle, 7.5 * (1 - Math.exp(-age * 6)), 7, 0.62);
        const g0 = new THREE.Vector3(from.x, ground + 0.02, from.z);
        const g1 = new THREE.Vector3(to.x, ground + 0.02, to.z);
        this.wakes.furrow[slot]?.show(g0, g1, age, PACE.dust, seed, 0.8, ONDUST, 0.12, 1.7 * soft);
        this.wakes.torn[slot]?.show(from, _b.set(...at(long - 0.2)), age, PACE.slug, seed, 1, BLUE, 1, soft);
        this.wakes.muzzle[slot]?.show(from, to, age, 1e6, 0, 1, PALE, 0.1, 2.4 * soft);
        const e = long / PACE.slug + 0.02;
        this.wakes.earth[slot]?.show(g1, _b.copy(g1).multiplyScalar(2).sub(g0), age - e, 1e6, 0, 1, EARTH, 0.14, 2.0 * soft);
        if (shot.hit > 0) {
          const back = new THREE.Vector3(from.x + way.x * (shot.out - 0.5), ground + 0.05, from.z + way.z * (shot.out - 0.5));
          this.wakes.shell[slot]?.show(back, g1, age - 0.06, 1e6, 0, 0.85, PALE, 0.14, 1.8 * soft);
        }
      }
      // The way of the slug: for two pictures a needle, thinner than anything else here, from the mouth to the end.
      if (age < 0.085) {
        const k = (age < 0.05 ? 1 : 1 - (age - 0.05) / 0.035) * soft;
        const [ex, ey, ez] = at(long);
        s.streak(from.x, from.y, from.z, ex, ey, ez, 0.034, 5 * k, 7 * k, 9.5 * k);
      }
      RINGS.forEach(([d, size], i) => {
        const far = i === RINGS.length - 1 && shot.hit > 0 ? shot.out + 1.3 : d;
        if (far > long - 1.5 || (shot.hit > 0 && far > shot.hit - 0.8 && far < shot.out + 0.4)) return;
        const [x, y, z] = at(far + (h(S, 60 + i) - 0.5) * 0.8);
        // Askew, each its own way, so that from above one looks a little into it.
        const lean = _b.set(way.x - way.z * (h(S, 70 + i) - 0.5) * 0.3, way.y + (h(S, 80 + i) < 0.5 ? -1 : 1) * (0.2 + 0.2 * h(S, 85 + i)), way.z + way.x * (h(S, 70 + i) - 0.5) * 0.3);
        const q = Math.max(0, age - far / PACE.slug);
        this.rings.put(new THREE.Vector3(x + way.x * 0.5 * (1 - Math.exp(-q * 3)) + 0.22 * q, y + 0.05 * q, z + way.z * 0.5 * (1 - Math.exp(-q * 3)) - 0.16 * q), lean, size * (0.85 + 0.3 * h(S, 90 + i)), q, 1.75 + 0.45 * h(S, 95 + i), h(S, 65 + i), PALE, soft * (0.5 * Math.exp(-q / 0.07) + 0.075 * Math.exp(-q / 0.7)));
      });
      // At the mouth: a burst of plasma, short and hard, no ball of fire.
      if (age < 0.1) {
        const k = (1 - age / 0.1) * soft;
        for (let i = 0; i < 11; i++) {
          const a = angle + (h(S + i, 24) - 0.5) * 1.5 * h(S + i, 25);
          const far = (0.35 + 1.5 * h(S + i, 26)) * (0.45 + age * 7);
          const kink = a + (h(S + i, 27) - 0.5) * 0.9;
          const mx = from.x + Math.cos(a) * far * 0.6;
          const mz = from.z + Math.sin(a) * far * 0.6;
          s.streak(from.x, from.y, from.z, mx, from.y, mz, 0.05, 2.2 * k, 3.4 * k, 5.5 * k);
          s.streak(mx, from.y, mz, mx + Math.cos(kink) * far * 0.4, from.y, mz + Math.sin(kink) * far * 0.4, 0.03, 1.4 * k, 2.4 * k, 4.6 * k);
        }
        s.disc(from.x, from.y, from.z, 0.5, 2.4 * k, 3.3 * k, 4.6 * k);
      }
      // The ground under the line stays torn: a row of dark scars, none like another.
      s.from(true);
      const n = Math.floor(long / 0.75);
      for (let i = 1; i < n; i++) {
        if (h(S + i, 1) < 0.35) continue;
        const [x, , z] = at((i + h(S + i, 2)) * 0.75);
        const off = (h(S + i, 3) - 0.5) * 0.35;
        s.mark(x - way.z * off, ground, z + way.x * off, 0.35 + 0.55 * h(S + i, 4), 0.42 * smoothstep(0, 0.1, age) * (1 - smoothstep(3, 4, age)), h(S + i, 5));
      }
      // And where it came low its bed is glass: that stays.
      if (age > 0.02) this.stage.scars.put(shot, age, from.x + way.x * long * 0.55, from.z + way.z * long * 0.55, long * 0.45, 0.5, angle, 0.95, GLAZED, h(S, 6));
      s.mark(to.x + way.x * 0.7, ground, to.z + way.z * 0.7, 2.2, 0.85 * (1 - smoothstep(3.2, 4, age)), seed);

      if (shot.hit > 0) {
        const [ix, iy, iz] = at(shot.hit);
        const [ox, oy, oz] = at(shot.out);
        // Out behind it flies what the slug has pushed out of it: narrow, fast, far; in front only a few chips come back.
        for (let i = 0; i < 74; i++) s.fragment(ox, oy, oz, ground, S + 1, i, age, SPLINTERS, { angle, spread: i < 44 ? 0.42 : 1.25 });
        for (let i = 0; i < 20; i++) s.fragment(ix, iy + 0.2, iz, ground, S + 2, i, age, CHIPS, { angle: angle + Math.PI, spread: 2.6 });
        for (let i = 0; i < 46; i++) {
          const q = h(S + i, 11);
          s.spark(ox, oy + 0.1, oz, angle + (h(S + i, 12) - 0.5) * (0.35 + 0.7 * q), 9 + 15 * h(S + i, 13), 1 + 4 * h(S + i, 14), age, 0.25 + 0.4 * q, ground, 0.024, (2.6 + 1.6 * q) * soft, (3.4 - 1.3 * q) * soft, (4.8 - 4 * q) * soft);
          if (i < 14) s.spark(ix, iy + 0.1, iz, angle + Math.PI + (h(S + i, 15) - 0.5) * 2.4, 3 + 6 * h(S + i, 16), 2 + 3 * h(S + i, 17), age, 0.16 + 0.24 * q, ground, 0.03, 4 * soft, 2.4 * soft, 1.2 * soft);
        }
      }
      // Through the small ones as if they were not there: what they were made of leaves them at the back.
      for (const [n1, v] of shot.through.slice(0, 9).entries()) {
        const q = age - Math.max(0, v.at) / PACE.slug;
        if (q <= 0) continue;
        const y = Math.min(from.y + way.y * Math.max(0, v.at), ground + 0.55);
        const V = S + 40 + n1 * 17;
        for (let i = 0; i < 9; i++) s.fragment(v.x, y, v.z, ground, V, i, q, FLUID, { angle, spread: 0.5 });
        for (let i = 0; i < 6; i++) s.fragment(v.x, y, v.z, ground, V + 1, i, q, SHARDS, { angle, spread: 0.7 });
        for (let i = 0; i < 9; i++) {
          const w = h(V + i, 14) ** 1.5; // from blue-white to orange
          s.spark(v.x, y, v.z, angle + (h(V + i, 12) - 0.5) * 0.55, 7 + 16 * h(V + i, 13), 0.5 + 3 * h(V + i, 15), q, 0.16 + 0.34 * h(V + i, 16), ground, 0.024, (2.4 + 1.4 * w) * soft, (3.2 - 1.2 * w) * soft, (4.6 - 3.9 * w) * soft);
        }
        for (let i = 0; i < 3; i++) s.mark(v.x + way.x * (0.4 + i * 0.75 + h(V, i)), ground, v.z + way.z * (0.4 + i * 0.75 + h(V, i)) + (h(V, 5 + i) - 0.5) * 0.3, 0.5 - 0.1 * i, 0.75 * smoothstep(0.05, 0.25, q) * (1 - smoothstep(3, 4, age)), h(V, 8 + i));
      }
      for (let i = 0; i < 56; i++) s.fragment(to.x + way.x * 0.6, ground + 0.1, to.z + way.z * 0.6, ground, S + 3, i, age - long / PACE.slug, CLODS, { angle, spread: 1.5 });

      s.from(false);
      // Drops of iron and copper that the rails lose.
      for (let i = 0; i < 16; i++) s.spark(from.x, from.y, from.z, angle + (h(S + i, 21) - 0.5) * 0.9, 5 + 12 * h(S + i, 22), 0.5 + 2.5 * h(S + i, 23), age, 0.14 + 0.35 * h(S + i, 24), ground, 0.026, 3.4 * soft, 2.0 * soft, 1.1 * soft);
      this.shaken(s, shot, ground, sun, h, S);
    }
    this.rings.end();
  }

  /** The blow goes through the block into the walls: what lay on them and in their joints comes down. */
  private shaken(s: Strokes, { gun, age, angle }: Shot, ground: number, sun: number, h: (i: number, k: number) => number, S: number): void {
    if (age > 1.9) return;
    const { deck } = this;
    const lit = 0.55 + 0.5 * sun;
    const a = gun.place.angle;
    const ux = Math.round(Math.cos(a));
    const uz = Math.round(Math.sin(a));
    const edge = deck.size / 2;
    const [cx, cz] = [deck.x + edge, deck.y + edge];
    for (let i = 0; i < 46; i++) {
      // Along the outer edge, more of it near the gun; some inside, along the inner edge of the wall.
      const inside = i % 3 === 0;
      const w = (h(S + i, 41) - 0.5) * 2;
      const along = Math.sign(w) * w * w * edge + (ux !== 0 ? gun.z - cz : gun.x - cx) * (1 - Math.abs(w) * 0.9);
      const off = inside ? edge - 1.02 - 0.1 * h(S + i, 42) : edge + 0.04;
      const x = cx + ux * off + (ux !== 0 ? 0 : Math.max(-edge, Math.min(edge, along)));
      const z = cz + uz * off + (uz !== 0 ? 0 : Math.max(-edge, Math.min(edge, along)));
      const wait = 0.03 + 0.05 * Math.abs(along) * 0.4 + 0.1 * h(S + i, 43);
      const q = age - wait;
      if (q <= 0) continue;
      const floor = inside ? 0 : ground;
      const y = Math.max(floor + 0.12, WALL_H - 0.6 * q - 2.4 * q * q);
      const out = (inside ? -1 : 1) * (0.05 + 0.4 * q * h(S + i, 44));
      s.from(!inside);
      s.smoke(x + ux * out, y, z + uz * out, 0.16 + 0.5 * q * (0.6 + h(S + i, 45)), [0.36, 0.33, 0.29], lit, 0.3 * smoothstep(0, 0.08, q) * (1 - smoothstep(0.35, 1.5, q)), h(S + i, 46) * 6, h(S + i, 47), 0);
      if (i % 2 === 0) s.fragment(x, WALL_H, z, floor, S + 5, i, q, GRIT, { angle: angle + (inside ? Math.PI : 0), spread: 1.6 });
    }
    // Round the block itself the dust jumps off the wall.
    s.from(false);
    for (let i = 0; i < 12; i++) {
      const t = ((i + h(S + i, 51)) / 12) * Math.PI * 2;
      const r = 1.05 + 0.6 * (1 - Math.exp(-age * 4)) * h(S + i, 52);
      s.smoke(gun.x + Math.cos(t) * r, WALL_H + 0.08, gun.z + Math.sin(t) * r, 0.25 + 0.4 * age, [0.36, 0.34, 0.31], lit, 0.2 * smoothstep(0, 0.05, age) * (1 - smoothstep(0.15, 0.9, age)), t, h(S + i, 53), 0);
    }
  }

  over(): boolean {
    return this.shots.length > 0;
  }
  dispose(): void {
    this.gone = true;
    for (const w of Object.values(this.wakes).flat()) w.dispose();
    for (const b of this.bends) b.dispose();
    this.rings.dispose();
    this.hulk.removeFromParent();
    this.hulk.dispose();
    this.rig?.removeFromParent();
    this.rig?.dispose();
  }
}
const SEARCH = { ...LAMPS.search, range: 24, angle: 0.2, focus: 1.6, intensity: 120 };
/** Tiles by which the target comes beside the middle of the side. */
const AIDE = -0.9;
