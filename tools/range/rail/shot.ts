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
import { buildGun, FORMS, poseGun, type FormId } from './guns';
import { buildHulk, LINES, poseHulk } from './hulk';
import { LAYOUT, Wake, type WakeKind } from './wake';

/** Seconds: of loading, between a shot and the next loading; tiles a second: of the slug, and of what the ground sees of it. */
export const PACE = { charge: 1.5, rest: 1.25, slug: 170, dust: 58 };
const BLUE = new THREE.Color('#4d86ff');
const PALE = new THREE.Color('#86a9ff');
const SPARK = new THREE.Color('#ffd2a0');
/** Dust under the line takes a paler light than the air itself has: else it looks dyed. */
const ONDUST = new THREE.Color('#a3bbf2');
/** Where the slug strikes, iron burns: warm, and slower to go out than the blue. */
const EARTH = new THREE.Color('#ffb070');
/** Whoever stands this close to the line dies; further out they are only thrown aside, up to `gust`. */
const NEAR = { dies: 0.62, gust: 2.1 };
const HULK = { from: 15.4, stop: 13.7, pace: 0.42, falls: 6.5, behind: 5.2 };

const DUST = [0.3, 0.255, 0.205] as const;
const KINDS: Record<'furrow' | 'torn' | 'muzzle' | 'earth' | 'shell', { bake: string; order: number; kind: WakeKind }> = {
  furrow: { bake: 'furrow', order: 4, kind: { size: 0.86, repeat: true, torn: false, warp: 2.2, thin: [0.9, 2.6], dust: DUST, smoke: DUST, gain: 0, lift: 0, outside: true, front: 1 } },
  earth: { bake: 'earth', order: 5, kind: { size: 1.12, repeat: false, torn: false, warp: 2, thin: [1.1, 3], dust: [0.2, 0.165, 0.13], smoke: DUST, gain: 0, lift: 0, outside: true, front: 0 } },
  shell: { bake: 'earth', order: 6, kind: { size: 0.8, repeat: false, torn: false, warp: 2, thin: [0.7, 2.1], dust: [0.2, 0.2, 0.205], smoke: DUST, gain: 0, lift: 0, outside: true, front: 0 } },
  muzzle: { bake: 'muzzle', order: 7, kind: { size: 1.05, repeat: false, torn: false, warp: 2.2, thin: [0.5, 1.8], dust: DUST, smoke: [0.23, 0.235, 0.25], gain: 0.3, lift: 1.25, outside: false, front: 0 } },
  torn: { bake: 'torn', order: 8, kind: { size: 0.8, repeat: true, torn: true, warp: 1.8, thin: [0.32, 0.8], dust: DUST, smoke: DUST, gain: 0.85, lift: 0, outside: false, front: 0 } },
};
type Part = keyof typeof KINDS;

const SPLINTERS: Burst = { out: [5, 19], up: [1, 8.5], size: [0.04, 0.22], life: 2.6, hot: 0.13, glow: 0.45, color: [0.17, 0.175, 0.185], tone: [0.6, 1.5], from: 0.3 };
const CLODS: Burst = { out: [2, 11], up: [3, 11], size: [0.05, 0.24], life: 2.8, hot: 0, color: [0.13, 0.1, 0.075], tone: [0.5, 1.3], from: 0.5 };
const CHIPS: Burst = { out: [0.4, 3], up: [2, 6], size: [0.03, 0.13], life: 1.7, hot: 0.12, color: [0.17, 0.175, 0.185], tone: [0.6, 1.4], from: 0.4 };
const GRIT: Burst = { out: [0.1, 0.9], up: [0, 0.9], size: [0.02, 0.06], life: 1.6, hot: 0, color: [0.2, 0.19, 0.175], tone: [0.6, 1.2], from: 0.12 };

/** Where a gun stands: the middle of its block, in tiles from the corner of the base, and which way is out. */
export interface Place {
  x: number;
  y: number;
  angle: number;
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
  turn: number;
  spin: number;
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
  private form: FormId = 'ship';
  private guns: Gun[] = [];
  private shots: Shot[] = [];
  private readonly wakes: Record<Part, Wake[]> = { furrow: [], torn: [], muzzle: [], earth: [], shell: [] };
  private loaded = false;
  private gone = false;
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

  set(form: FormId, places: readonly Place[], deck: { x: number; y: number; size: number }): void {
    if (this.rig) {
      this.rig.removeFromParent();
      this.rig.dispose();
    }
    this.form = form;
    this.deck = { x: deck.x, y: deck.y, size: deck.size };
    this.rig = buildModel(() => buildGun(form));
    this.stage.scene.add(this.rig);
    this.guns = places.map((place, i) => ({ place, x: deck.x + place.x, z: deck.y + place.y, aim: place.angle, charge: 0, since: -1, wait: 0.5 + i * 0.75, turn: i, spin: 0 }));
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
      const want = t.on ? Math.atan2(pz - g.z, px - g.x) : g.place.angle;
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
      // The disc gathers speed, and one shot takes most of it away.
      const speed = g.since >= 0 ? 7 : 5 + 34 * g.charge * g.charge;
      g.spin += (speed - g.spin) * (1 - Math.exp(-dt * (g.since >= 0 ? 16 : 6)));
      g.turn += g.spin * dt;
      draw = Math.max(draw, g.since >= 0 ? 0.62 * Math.exp(-g.since / 0.35) : 0.5 * smoothstep(0.1, 1, g.charge));
    }
    this.dim += (draw - this.dim) * (1 - Math.exp(-dt * 14));
    this.stage.quake(this.hold ? 0 : Math.max(...this.guns.map((g) => (g.since < 0 ? 0.16 * g.charge ** 3 : 0))));

    this.rig.begin();
    for (const g of this.guns) poseGun(this.rig, this.form, { x: g.x, y: WALL_H, z: g.z, yaw: -g.aim, charge: Math.min(1, g.charge), since: g.since, turn: g.turn });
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
    const { mouth, up } = FORMS[this.form];
    return out.set(g.x + Math.cos(g.aim) * (mouth - back), WALL_H + up, g.z + Math.sin(g.aim) * (mouth - back));
  }

  private fire(g: Gun, show: Show): void {
    const t = this.target;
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
    this.shots.push({ gun: g, from, to, angle, hit: alive ? reach - 1.75 : 0, out: alive ? reach + 1.75 : 0, age: 0.012, seed: hash2(this.seeds++, 3, 7), slot });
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
      if (g.since < 0 && g.charge > 0.03) {
        // What shines between the rails lies on the gun and on the wall beside it, no further.
        const far = this.form === 'disc' ? 0.4 : -0.2 + 2.2 * g.charge;
        for (const [at, k] of [[-0.2, 1], [far, 0.7]] as const) rig.flash(g.x + Math.cos(g.aim) * at, WALL_H + 0.95, g.z + Math.sin(g.aim) * at, 2.1, BLUE, 1.7 * k * smoothstep(0, 1, g.charge) * (0.4 + 0.6 * g.charge));
      }
    }
    for (const s of this.shots) {
      const { from, to, age } = s;
      const long = _a.copy(to).sub(from).length();
      const way = _a.normalize();
      const glow = age < 0.6 ? 15 * Math.exp(-age / 0.045) + 2.6 * Math.exp(-age / 0.15) : 0;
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
        rig.flash(from.x + way.x * (s.out + 0.3), 0.8, from.z + way.z * (s.out + 0.3), 4.6, SPARK, 10 * Math.exp(-q / 0.2) * soft);
      }
      if (age > 0.1) rig.flash(to.x, 0.7, to.z, 5, EARTH, 8 * Math.exp(-(age - 0.1) / 0.22) * soft);
    }
  }

  /** The current between the rails: a restless knot of light that works its way out from the breech, and threads that hang behind it. */
  private current(s: Strokes, g: Gun, soft: number): void {
    const F = LIVE[this.form];
    if (!F || g.since >= 0 || g.charge < 0.02) return;
    const now = Math.floor(g.charge * PACE.charge * 24);
    const c = Math.cos(g.aim);
    const d = Math.sin(g.aim);
    const y = WALL_H + F.up;
    const head = F.from + (F.to - F.from) * smoothstep(0, 1.02, g.charge) ** 0.8;
    const k = (0.25 + 0.75 * g.charge * g.charge) * soft;
    const put = (along: number, across: number): [number, number] => [g.x + c * along - d * across, g.z + d * along + c * across];
    for (let t = 0; t < 5; t++) {
      // Each thread is a few crooked steps long and lives for two or three pictures.
      const life = Math.floor((now + t * 1.7) / 2.5);
      const q = (i: number): number => hash2(life * 7 + t, i, 77);
      const at = head - (head - F.from) * q(1) ** 1.6;
      const long = 0.16 + 0.5 * q(2);
      let [x0, z0] = put(at - long, (q(3) - 0.5) * F.wide);
      for (let i = 1; i <= 5; i++) {
        const [x1, z1] = put(at - long + (long * i) / 5, (q(3 + i) - 0.5) * F.wide);
        const b = k * (0.7 + 1.6 * q(9)) * (1.1 - 0.12 * i);
        s.streak(x0, y, z0, x1, y, z1, 0.022, b * 0.5, b * 0.95, b * 2.2);
        x0 = x1;
        z0 = z1;
      }
    }
    const [hx, hz] = put(head, 0);
    s.disc(hx, y, hz, F.wide * (1.1 + 0.9 * g.charge), 0.5 * k, 0.95 * k, 2.3 * k);
    s.disc(hx, y, hz, F.wide * 0.45, 2.2 * k, 2.8 * k, 3.6 * k);
    const [bx, bz] = put(F.from, 0);
    s.disc(bx, y, bz, F.wide * 1.5, 0.22 * k, 0.45 * k, 1.2 * k);
  }

  draw(s: Strokes, { ground, sun, calm }: { ground: number; sun: number; calm: boolean }): void {
    const h = (i: number, k: number): number => hash2(i, k, 71);
    s.from(false);
    for (const g of this.guns) this.current(s, g, calm ? 0.6 : 1);
    for (const w of Object.values(this.wakes).flat()) w.hide();
    const soft = calm ? 0.45 : 1;
    for (const shot of this.shots) {
      const { from, to, age, seed, angle, slot } = shot;
      const long = _a.copy(to).sub(from).length();
      const way = _a.clone().normalize();
      const at = (d: number): [number, number, number] => [from.x + way.x * d, from.y + way.y * d, from.z + way.z * d];
      const S = Math.floor(seed * 9999);
      if (this.loaded) {
        const g0 = new THREE.Vector3(from.x, ground + 0.02, from.z);
        const g1 = new THREE.Vector3(to.x, ground + 0.02, to.z);
        this.wakes.furrow[slot]?.show(g0, g1, age, PACE.dust, seed, 1, ONDUST, 0.14, 2.3 * soft);
        this.wakes.torn[slot]?.show(from, _b.set(...at(long - 0.2)), age, PACE.slug, seed, 1, BLUE, 1, soft);
        this.wakes.muzzle[slot]?.show(from, to, age, 1e6, 0, 1, PALE, 0.1, 2.4 * soft);
        const e = long / PACE.slug + 0.02;
        this.wakes.earth[slot]?.show(g1, _b.copy(g1).multiplyScalar(2).sub(g0), age - e, 1e6, 0, 1, EARTH, 0.3, 3.4 * soft);
        if (shot.hit > 0) {
          const back = new THREE.Vector3(from.x + way.x * (shot.out - 0.5), ground + 0.05, from.z + way.z * (shot.out - 0.5));
          this.wakes.shell[slot]?.show(back, g1, age - 0.06, 1e6, 0, 1, SPARK, 0.24, 2.6 * soft);
        }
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
      s.mark(to.x + way.x * 0.7, ground, to.z + way.z * 0.7, 2.2, 0.85 * (1 - smoothstep(3.2, 4, age)), seed);

      if (shot.hit > 0) {
        const [ix, iy, iz] = at(shot.hit);
        const [ox, oy, oz] = at(shot.out);
        // Out behind it flies what the slug has pushed out of it: narrow, fast, far; in front only a few chips come back.
        for (let i = 0; i < 74; i++) s.fragment(ox, oy, oz, ground, S + 1, i, age, SPLINTERS, { angle, spread: i < 44 ? 0.42 : 1.25 });
        for (let i = 0; i < 20; i++) s.fragment(ix, iy + 0.2, iz, ground, S + 2, i, age, CHIPS, { angle: angle + Math.PI, spread: 2.6 });
        for (let i = 0; i < 46; i++) {
          const q = h(S + i, 11);
          s.spark(ox, oy + 0.1, oz, angle + (h(S + i, 12) - 0.5) * (0.35 + 0.7 * q), 9 + 15 * h(S + i, 13), 1 + 4 * h(S + i, 14), age, 0.25 + 0.4 * q, ground, 0.024, 4.4 * soft, 2.3 * soft, 0.9 * soft);
          if (i < 14) s.spark(ix, iy + 0.1, iz, angle + Math.PI + (h(S + i, 15) - 0.5) * 2.4, 3 + 6 * h(S + i, 16), 2 + 3 * h(S + i, 17), age, 0.16 + 0.24 * q, ground, 0.03, 4 * soft, 2.4 * soft, 1.2 * soft);
        }
      }
      for (let i = 0; i < 56; i++) s.fragment(to.x + way.x * 0.6, ground + 0.1, to.z + way.z * 0.6, ground, S + 3, i, age - long / PACE.slug, CLODS, { angle, spread: 1.5 });

      s.from(false);
      // Drops of iron and copper that the rails lose.
      for (let i = 0; i < 16; i++) s.spark(from.x, from.y, from.z, angle + (h(S + i, 21) - 0.5) * 0.9, 5 + 12 * h(S + i, 22), 0.5 + 2.5 * h(S + i, 23), age, 0.14 + 0.35 * h(S + i, 24), ground, 0.026, 3.4 * soft, 2.0 * soft, 1.1 * soft);
      this.shaken(s, shot, ground, sun, h, S);
      // For a few moments the current still jumps from rail to rail.
      if (age < 0.26 && this.form !== 'blade') {
        const step = Math.floor(age / 0.05);
        for (let k = 0; k < 2; k++) {
          const d = 0.35 + h(S + step * 5 + k, 31) * 1.9;
          const p = this.mouth(shot.gun, _b, d);
          let w = -0.16;
          let x0 = p.x + Math.sin(angle) * 0.16;
          let z0 = p.z - Math.cos(angle) * 0.16;
          for (let i = 1; i <= 4; i++) {
            w = -0.16 + 0.08 * i;
            const j = i < 4 ? (h(S + step * 11 + k * 3 + i, 32) - 0.5) * 0.22 : 0;
            const x1 = p.x - Math.sin(angle) * w + Math.cos(angle) * j;
            const z1 = p.z + Math.cos(angle) * w + Math.sin(angle) * j;
            const b = (1 - age / 0.26) * 5 * soft;
            s.streak(x0, p.y + 0.3, z0, x1, p.y + 0.3, z1, 0.028, b * 0.55, b * 0.8, b * 1.3);
            x0 = x1;
            z0 = z1;
          }
        }
      }
    }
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
    this.hulk.removeFromParent();
    this.hulk.dispose();
    this.rig?.removeFromParent();
    this.rig?.dispose();
  }
}
/** Where the current runs, along the gun, over the wall, and how wide the gap is. */
const LIVE: Partial<Record<FormId, { from: number; to: number; up: number; wide: number }>> = {
  ship: { from: -0.38, to: 2.7, up: 0.86, wide: 0.24 },
  jaws: { from: -0.3, to: 2.3, up: 0.8, wide: 0.17 },
  blade: { from: 0.1, to: 2.5, up: 0.78, wide: 0.06 },
  disc: { from: 1.15, to: 1.85, up: 0.84, wide: 0.07 },
};
const SEARCH = { ...LAMPS.search, range: 24, angle: 0.2, focus: 1.6, intensity: 120 };
/** Tiles by which the target comes beside the middle of the side. */
const AIDE = -0.9;
