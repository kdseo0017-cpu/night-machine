/** The brushes the effects are painted with: a puff, a flame, a disc of light, a streak, a tumbling fragment, a mark. */
import * as THREE from 'three';
import { Batch, uploadRange } from './gl/batch';
import { addFaces, Mesher, paint, shardFaces, type Vec3 } from './gl/geo';
import { lit } from './gl/lit';
import { Crowding } from './gl/crowding';
import { glowMaterial, puffMaterial, scorchMaterial, SHAPE, Sprites } from './gl/sprites';
import { smokes } from './gl/veil';
import { hash2, rng } from './noise';

const TAU = 2 * Math.PI;
const PUFFS = 3072;
const GLOWS = 1024;
const FRAGMENTS = 2048;
const MARKS = 96;
const CASINGS = 384;
const SHELLS = 16;

/** How a burst of fragments flies: speeds outward and upward (tiles/s), sizes, seconds, share of hot ones, colour, tones. */
export interface Burst {
  out: readonly [number, number];
  up: readonly [number, number];
  size: readonly [number, number];
  life: number;
  hot: number;
  /** How hot those are at first: 1 = white, as iron out of a blast; 0.4 = embers. */
  glow?: number;
  color: Vec3;
  tone: readonly [number, number];
  /** Radius they start in. */
  from?: number;
}

export class Strokes {
  private readonly puffs: Sprites;
  private readonly glows: Sprites;
  private readonly scorch: Batch;
  private readonly fragments: Batch;
  private readonly casings: Batch;
  private readonly shells: Batch;
  /** Puffs, lights and scraps have a fixed number of places; when they get tight, the small and faint go first. */
  private readonly smokes = new Crowding(PUFFS);
  private readonly sparks = new Crowding(GLOWS);
  private readonly scraps = new Crowding(FRAGMENTS);
  private readonly heat = new THREE.InstancedBufferAttribute(new Float32Array(FRAGMENTS), 1);
  private readonly heatRange = { start: 0, count: 0 };
  private readonly own: { dispose(): void }[];
  /** Added to a puff's last number while what is painted comes from outside the base. */
  private outside = 0;
  /** Whose things are painted now: 0 = the game's own, 1.. = the weapons on trial. Their own blows do not move them (gl/wind.ts). */
  owner = 0;

  constructor(scene: THREE.Scene) {
    this.puffs = new Sprites(scene, 'puffs', puffMaterial(), PUFFS, 8);
    smokes(this.puffs.mesh, { at: 'vec3(vAt.x, nmY, vAt.y)', y: 'wp.y', low: true, lit: true });
    this.glows = new Sprites(scene, 'glows', glowMaterial(), GLOWS, 10);
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const dark = scorchMaterial();
    this.scorch = new Batch(scene, 'scorch', flat, dark, MARKS, { receive: false, order: 1 });
    const b = new Mesher();
    addFaces(b, shardFaces(rng(77), 0.5, 0.36, 0.42, 7, { depth: [0.4, 0.9], keepBottom: false }), paint([1, 1, 1], 1));
    const shard = b.geometry();
    this.heat.setUsage(THREE.DynamicDrawUsage);
    shard.setAttribute('iHeat', this.heat);
    // Small loose things leave no depth: the contact shadow would print each of them a dozen times on the ground round it.
    const stone = lit(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, depthWrite: false }), { vmat: false, heat: true });
    this.fragments = new Batch(scene, 'fragments', shard, stone, FRAGMENTS, { cast: false, order: 4 });
    const c = new Mesher();
    c.cyl(0, 0, 0, 0.5, 1, 6, paint('#a87a2a', 0.4, 0.5), { axis: 'x', bevel: 0, smooth: false });
    const tube = c.geometry();
    const brass = lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5, depthWrite: false }), { vmat: false });
    this.casings = new Batch(scene, 'casings', tube, brass, CASINGS, { cast: false, order: 4 });
    // A mortar shell, its nose along +x: a fat body with a pale band, and fins.
    const h = new Mesher();
    const [iron, band] = [paint('#7d8489', 0.55, 0.3), paint('#e6e0cc', 0.5, 0.2)];
    h.cyl(0.02, 0, 0, 0.23, 0.42, 10, iron, { axis: 'x' });
    h.cyl(0.36, 0, 0, 0.22, 0.28, 10, iron, { axis: 'x', r2: 0.05 });
    h.cyl(0.14, 0, 0, 0.245, 0.08, 10, band, { axis: 'x', bevel: 0 });
    h.cyl(-0.25, 0, 0, 0.1, 0.12, 10, iron, { axis: 'x', r2: 0.23, cap: false });
    h.cyl(-0.36, 0, 0, 0.1, 0.1, 8, iron, { axis: 'x', cap: false });
    h.cyl(-0.412, 0, 0, 0.001, 0.004, 8, band, { axis: 'x', r2: 0.1, cap: false });
    for (let i = 0; i < 2; i++) h.box(-0.38, i ? -0.2 : -0.02, 0, 0.16, i ? 0.4 : 0.04, i ? 0.04 : 0.4, iron, { bevel: 0 });
    const bomb = h.geometry();
    const steel = lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 }), { vmat: false });
    this.shells = new Batch(scene, 'shells', bomb, steel, SHELLS, { cast: false });
    this.own = [flat, dark, shard, stone, tube, brass, bomb, steel];
  }

  /** `dt` = seconds since the last picture. */
  begin(dt = 0): void {
    this.smokes.begin(dt);
    this.sparks.begin(dt);
    this.scraps.begin(dt);
    for (const p of [this.puffs, this.glows, this.scorch, this.fragments, this.casings, this.shells]) p.begin();
  }
  /** How full the pools were in the last picture: 1 = no place left, above it = some had to go. */
  get full(): { puffs: number; glows: number; fragments: number; marks: number; casings: number } {
    return { puffs: this.smokes.wanted / PUFFS, glows: this.sparks.wanted / GLOWS, fragments: this.scraps.wanted / FRAGMENTS, marks: this.scorch.count / MARKS, casings: this.casings.count / CASINGS };
  }

  end(): void {
    for (const p of [this.puffs, this.glows, this.scorch, this.fragments, this.casings, this.shells]) p.end();
    if (this.fragments.count > 0) uploadRange(this.heat, this.heatRange, this.fragments.count);
  }

  /** What follows comes from outside: its smoke and dust stop at the base. */
  from(outside: boolean): void {
    this.outside = outside ? 2 : 0;
  }

  smoke(x: number, y: number, z: number, size: number, color: Vec3, k: number, alpha: number, turn: number, seed: number, through: number): void {
    if (alpha <= 0.004) return;
    const left = this.smokes.share(size * alpha);
    if (left > 0) this.puffs.put(x, y, z, size, color[0] * k, color[1] * k, color[2] * k, alpha * left, turn, 0, seed, through + this.outside, this.owner);
  }
  fire(x: number, y: number, z: number, size: number, r: number, g: number, b: number, alpha: number, turn: number, seed: number): void {
    const left = this.smokes.share(size * alpha * Math.max(1, r));
    if (left > 0) this.puffs.put(x, y, z, size, r, g, b, alpha * left, turn, 1, seed, this.outside);
  }
  disc(x: number, y: number, z: number, size: number, r: number, g: number, b: number): void {
    const k = this.sparks.share(size * size * Math.max(r, g, b));
    if (k > 0) this.glows.put(x, y, z, size, r * k, g * k, b * k, SHAPE.disc, 0, 0, 0, 0);
  }
  streak(ax: number, ay: number, az: number, bx: number, by: number, bz: number, width: number, r: number, g: number, b: number, shape: number = SHAPE.streak, since = -1): void {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 1e-4;
    const k = this.sparks.share(len * width * Math.max(r, g, b));
    if (k > 0) this.glows.put((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, len, r * k, g * k, b * k, shape, dx / len, dy / len, dz / len, width, since < 0 ? -1 : this.owner, since);
  }

  mark(x: number, y: number, z: number, size: number, dark: number, seed: number): void {
    if (this.scorch.count >= MARKS || dark <= 0.01) return;
    _m.compose(_p.set(x, y + 0.03, z), _q.identity(), _s.set(size, 1, size * 0.94));
    this.scorch.put(_m, _c.setRGB(dark, seed, 0));
  }

  /** One spark, thrown and falling: the piece of its way it covers in a twentieth of a second. */
  spark(x: number, y: number, z: number, turn: number, out: number, up: number, age: number, life: number, floor: number, width: number, r: number, g: number, b: number): void {
    if (age > life) return;
    const was = Math.max(0, age - 0.05);
    const k = 1 - age / life;
    const far = out * age * (1 - 0.4 * (age / life));
    const near = out * was * (1 - 0.4 * (was / life));
    const h = (t: number): number => Math.max(floor + 0.02, y + up * t - 9 * t * t);
    this.streak(x + Math.cos(turn) * near, h(was), z + Math.sin(turn) * near, x + Math.cos(turn) * far, h(age), z + Math.sin(turn) * far, width, r * k, g * k, b * k, SHAPE.streak, age);
  }

  /** One fragment on its way: thrown, one bounce, then at rest until it is gone. All of it follows from seed and age. */
  fragment(x: number, y: number, z: number, floor: number, seed: number, i: number, age: number, o: Burst, toward?: { angle: number; spread: number }): void {
    let left = Math.min(1, (o.life - age) / 0.7);
    if (left <= 0 || age < 0 || this.fragments.count >= FRAGMENTS) return;
    const h = (k: number): number => hash2(i * 13 + k, seed, 91);
    const a = toward ? toward.angle + (h(1) - 0.5) * toward.spread : h(1) * TAU;
    const v = o.out[0] + h(2) * (o.out[1] - o.out[0]);
    const up = o.up[0] + h(3) * (o.up[1] - o.up[0]);
    const g = 13;
    const size = o.size[0] + h(4) * h(4) * (o.size[1] - o.size[0]);
    // The oldest go before the fresh ones of the same size.
    left *= this.scraps.share(size * left * (1 - 0.7 * Math.min(1, age / o.life)));
    if (left <= 0) return;
    const land = (up + Math.sqrt(up * up + 2 * g * Math.max(0, y - floor))) / g;
    let d: number;
    let py: number;
    let spun: number;
    if (age < land) {
      d = v * age;
      py = y + up * age - 0.5 * g * age * age;
      spun = age;
    } else {
      const t = age - land;
      const up2 = 0.32 * (g * land - up);
      const rest = (2 * up2) / g;
      d = v * land + v * 0.4 * Math.min(t, rest);
      py = t < rest ? floor + up2 * t - 0.5 * g * t * t : floor;
      spun = land + Math.min(t, rest) * 0.6;
    }
    const spin = (h(5) - 0.5) * 22 * spun;
    _q.setFromEuler(_e.set(spin, a + spin * 0.6, h(6) * TAU + spin * 0.8));
    const r = (o.from ?? 0) * Math.sqrt(h(12));
    const b = h(13) * TAU;
    _m.compose(_p.set(x + Math.cos(a) * d + Math.cos(b) * r, py + size * 0.3, z + Math.sin(a) * d + Math.sin(b) * r), _q, _s.set(size * left, size * (0.45 + h(7) * 0.7) * left, size * (0.6 + h(8) * 0.7) * left));
    // Hot ones cool to ash within a second.
    this.heat.array[this.fragments.count] = h(9) < o.hot ? (o.glow ?? 1) * Math.max(0, 1 - age / (0.4 + h(10) * 0.4)) : 0;
    const k = o.tone[0] + h(11) * (o.tone[1] - o.tone[0]);
    this.fragments.put(_m, _c.setRGB(o.color[0] * k, o.color[1] * k, o.color[2] * k));
  }

  /** An empty casing: thrown out sideways, one small hop on the wall, and it is gone. `turn` = which way it flies, `far` = how much faster than the basic turret throws its own. */
  casing(x: number, y: number, z: number, floor: number, turn: number, seed: number, age: number, life: number, size: number, far = 1): void {
    const left = Math.min(1, (life - age) / 0.2);
    if (left <= 0 || age < 0 || this.casings.count >= CASINGS) return;
    const h = (k: number): number => hash2(k, seed, 93);
    const a = turn + (h(1) - 0.5) * 0.7;
    const v = (0.8 + h(2) * 0.5) * far;
    const up = 1.5 + h(3) * 0.7;
    const g = 11;
    const land = (up + Math.sqrt(up * up + 2 * g * Math.max(0, y - floor))) / g;
    const t = Math.max(0, age - land);
    const hop = 0.9;
    const rest = (2 * hop) / g;
    const d = v * Math.min(age, land) + v * 0.35 * Math.min(t, rest);
    const py = age < land ? y + up * age - 0.5 * g * age * age : t < rest ? floor + hop * t - 0.5 * g * t * t : floor;
    const spun = Math.min(age, land) + Math.min(t, rest) * 0.5;
    _q.setFromEuler(_e.set(0, h(4) * TAU + spun * (h(5) - 0.5) * 30, t < rest ? spun * 14 : 0));
    _m.compose(_p.set(x + Math.cos(a) * d, py + size * 0.25, z + Math.sin(a) * d), _q, _s.set(size * left, size * 0.42 * left, size * 0.42 * left));
    this.casings.put(_m);
  }

  /** A mortar shell on its way from a to b. */
  shell(ax: number, ay: number, az: number, bx: number, by: number, bz: number, size: number): void {
    _d.set(bx - ax, by - ay, bz - az).normalize();
    this.shells.put(_m.compose(_p.set(bx, by, bz), _q.setFromUnitVectors(_x, _d), _s.setScalar(size)));
  }

  dispose(): void {
    for (const p of [this.puffs, this.glows, this.scorch, this.fragments, this.casings, this.shells, ...this.own]) p.dispose();
  }
}

const _x = new THREE.Vector3(1, 0, 0);
const _d = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();
