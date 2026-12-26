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
import { wind } from '../../../src/ui/look/gl/wind';
import type { Rig } from '../../../src/ui/look/models';
import { hash2, smoothstep } from '../../../src/ui/look/noise';
import { buildModel, litRig } from '../../../src/ui/look/stamp';
import type { Burst, Strokes } from '../../../src/ui/look/strokes';
import { Bend } from '../../../src/ui/look/gl/bend';
import { GLAZED } from '../../../src/ui/look/fx/scars';
import { buildGun, front, GUN, poseGun } from './guns';
import { buildHulk, LINES, poseHulk } from './hulk';
import { Rings } from './rings';
import { Bow, BOW, type Way } from './bow';
import { Plates, type Throw } from './plates';
import { burnSlot } from './slot';
import { Trail } from './trail';
import { LAYOUT, Wake, type WakeKind } from './wake';

/** Half the width of the cut that the slug leaves in the smoke of others, in tiles. [Claude, for testing] */
const SLIT = 0.34;
/** Seconds: of loading, and between a shot and the next loading; the last moments of loading in which the slot blazes up. */
export const PACE = { charge: 1.1, rest: 2.4, blaze: 0.4 };
/** Two shots within this time share one light: it stays until the second has gone, and that one adds little of its own. */
const SHARED = 0.34;
/** Until this long after a shot, another one lights the ground only this much, and its needle and glow are this bright: more than two great flashes a second never come from railguns alone. */
const AFTER = { within: 1, light: 0.2, needle: 0.4 };
/** When a railgun fires, the lights of the base sag once, softly: by how much, and the seconds down and up again. Shots within `shared` seconds are one sag. */
const SAG = { deep: 0.4, down: 0.1, up: 0.5, shared: 1 };
/** Every other shot goes into the crowd beside the big one: this far from straight ahead. */
const LANE = 0.235;
const BLUE = new THREE.Color('#2a8cff');
/** The light of the needle itself. */
const HARD = new THREE.Color('#6ea8ff');
const PALE = new THREE.Color('#9cc4ff');
const FIRE = new THREE.Color('#ff9a4a');
/** What glows in a body that was torn open. */
const WOUND = new THREE.Color('#e8bfa0');
const SPARK = new THREE.Color('#ffd2a0');
/** Dust under the line takes a paler light than the air itself has: else it looks dyed. */
const ONDUST = new THREE.Color('#a3bbf2');
/** Where the slug strikes the ground: cold as well. No fire, no soot. */
const EARTH = new THREE.Color('#a9c6ff');
/** Whoever stands this close to the line dies; further out they are only knocked aside (bow.ts). */
const NEAR = { dies: 0.6 };
const HULK = { from: 15.4, stop: 13.7, pace: 0.42, falls: 6.5, behind: 6.9 };

const DUST = [0.24, 0.19, 0.138] as const;
const KINDS: Record<'furrow' | 'earth' | 'shell', { bake: string; order: number; kind: WakeKind }> = {
  furrow: { bake: 'furrow', order: 4, kind: { size: 0.8, repeat: true, torn: false, warp: 2.2, thin: [0.9, 2.5], dust: DUST, smoke: DUST, gain: 0, lift: 0, outside: true } },
  earth: { bake: 'earth', order: 5, kind: { size: 1.05, repeat: false, torn: false, warp: 2, thin: [0.8, 2.4], dust: [0.13, 0.108, 0.086], smoke: DUST, gain: 0, lift: 0, outside: true } },
  shell: { bake: 'earth', order: 6, kind: { size: 0.95, repeat: false, torn: false, warp: 2, thin: [0.6, 2], dust: [0.15, 0.145, 0.14], smoke: DUST, gain: 0, lift: 0, outside: true } },
};
type Part = keyof typeof KINDS;

const SPLINTERS: Burst = { out: [6, 24], up: [1, 8], size: [0.05, 0.27], life: 2.6, hot: 0.13, glow: 0.45, color: [0.17, 0.175, 0.185], tone: [0.6, 1.5], from: 0.3 };
const CLODS: Burst = { out: [2, 11], up: [3, 11], size: [0.05, 0.24], life: 2.8, hot: 0, color: [0.13, 0.1, 0.075], tone: [0.5, 1.3], from: 0.5 };
const CHIPS: Burst = { out: [0.4, 3], up: [2, 6], size: [0.03, 0.13], life: 1.7, hot: 0.12, color: [0.17, 0.175, 0.185], tone: [0.6, 1.4], from: 0.4 };
/** What comes out of the back of the small ones: dark fluid and pieces of their shell. */
const FLUID: Burst = { out: [3, 15], up: [0.5, 4.5], size: [0.05, 0.2], life: 1.8, hot: 0, color: [0.035, 0.012, 0.014], tone: [0.6, 1.5], from: 0.35 };
/** The big pieces of a small monster, and what is broken out of the back of the big one. */
const HALVES = { out: [3.5, 7], up: [3, 5.5], size: [0.26, 0.5], life: 2.6, color: [0.085, 0.09, 0.105] } as const;
const SLABS = { out: [6, 13], up: [2.5, 6.5], size: [0.28, 0.95], life: 3.4, color: [0.17, 0.175, 0.185] } as const;
/** Sand that is torn up under the path. */
const SAND: Burst = { out: [1.2, 5.5], up: [3, 9], size: [0.04, 0.2], life: 1.9, hot: 0, color: [0.2, 0.15, 0.1], tone: [0.6, 1.4], from: 0.2 };
const SHARDS: Burst = { out: [4, 19], up: [1.5, 7], size: [0.06, 0.26], life: 2, hot: 0, color: [0.1, 0.1, 0.11], tone: [0.6, 1.4], from: 0.35 };
/** Where rings of vapour stand round the path, in tiles from the mouth, and half their width; the last stands behind the target. */
const RINGS = [[2.3, 0.6], [4.7, 0.82], [7.1, 0.68], [10.4, 0.86], [13.4, 0.74]] as const;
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
  /** How many of the six in its cassette are left. Looks only: when the last is gone, the range gives it six new ones. */
  left: number;
  /** Seconds until it begins to load. */
  wait: number;
  /** Its next shot goes at the big one, not into the crowd beside it. */
  big: boolean;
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
  /** Until when its light stands at its full height, and how much of it is its own. */
  until: number;
  share: number;
}
export interface Field {
  strike(who: { id: number; angle: number; after: number; thrown: number; heat: number }[]): void;
  /** The front of pressure goes over the crowd: looks only, nobody is moved in the rules. */
  sweep?(way: Way): void;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const SLOTS = 3;

/** 0-1: how far the slot has blazed up in the last moments of loading. */
const blaze = (charge: number): number => smoothstep(1 - PACE.blaze / PACE.charge, 1, charge) ** 1.4;
/** 0-1: the light of a shot is there at once and only sinks from then on, slowly while the slug flies: no second flash. */
const level = ({ age, until }: Shot): number => Math.exp(-Math.min(age, until) / 0.13 - Math.max(0, age - until) / 0.055);
/** A spark's colour as it cools: blue-white, pale, dull orange; `t` = 0-1 of its life. */
function cooling(t: number): [number, number, number] {
  const a = smoothstep(0.2, 0.6, t);
  return [2.6 + 0.6 * a, 3.4 - 2.3 * a, 4.8 - 4.5 * a];
}

export class RailTrial implements Guest {
  private readonly hulk: Rig;
  private rig: Rig | null = null;
  private guns: Gun[] = [];
  private shots: Shot[] = [];
  private readonly wakes: Record<Part, Wake[]> = { furrow: [], earth: [], shell: [] };
  private readonly rings: Rings;
  private readonly bows: Bow[];
  private readonly trails: Trail[];
  private readonly plates: Plates;
  /** Seconds between the first shots of two guns. */
  gap = 0.75;
  /** The first shot goes at the big one. */
  first = false;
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
  /** 0..1: how far the lights of the base have sagged. */
  private sunk = 0;
  /** Seconds that they still stay down, and since the first shot of this sag. */
  private low = 0;
  private since = 9;
  private calm = false;
  /** Where the generator's fire burns, in tiles of the base. */
  hearth: { x: number; y: number } | null = null;
  /** What the painter takes from the lights of the rooms and its searchlights (Guest.sag), and this file from its own: 0 = nothing. */
  get sag(): number {
    return SAG.deep * (this.calm ? 0.5 : 1) * smoothstep(0, 1, this.sunk);
  }

  constructor(private readonly stage: Stage, private readonly field: Field) {
    this.rings = new Rings(stage.over, SLOTS * RINGS.length);
    this.bows = Array.from({ length: SLOTS }, () => new Bow(stage.over));
    this.trails = Array.from({ length: SLOTS }, () => new Trail(stage.over));
    this.plates = new Plates(stage.scene, 160);
    this.bends = Array.from({ length: SLOTS }, () => new Bend(stage.over));
    this.hulk = buildModel(() => buildHulk());
    stage.scene.add(this.hulk);
    void this.load();
  }
  private async load(): Promise<void> {
    for (const part of Object.keys(KINDS) as Part[]) {
      const { bake, order, kind } = KINDS[part];
      const made = await loadBake(this.stage.renderer, bake, this.stage.quality, () => this.gone, LAYOUT);
      // Taken away while its sheets were still on their way: nothing is missing.
      if (this.gone) {
        made?.dispose();
        return;
      }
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
    if (!this.rig) this.stage.scene.add((this.rig = buildModel(() => buildGun(), (rig) => litRig(rig, { edge: true }))));
    this.guns = places.map((place, i) => ({ place, x: deck.x + place.x, z: deck.y + place.y, aim: place.aim ?? place.angle, charge: 0, since: -1, left: 6, wait: 0.5 + i * this.gap, big: this.first !== (i % 2 === 1) }));
    this.shots = [];
    this.hold = null;
    this.rise();
  }
  /** Seconds until the first one begins to load. */
  wind(seconds: number): void {
    this.guns.forEach((g, i) => Object.assign(g, { charge: 0, since: -1, left: 6, wait: seconds + i * this.gap, big: this.first !== (i % 2 === 1) }));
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

    for (const g of this.guns) {
      const next = t.hits[0] < 0 ? 0 : 1;
      const [px, pz] = this.point(LINES[next] as number, 0);
      const want = g.place.aim !== undefined ? g.place.aim : t.on && !g.big ? g.place.angle + LANE : t.on ? Math.atan2(pz - g.z, px - g.x) : g.place.angle;
      g.aim += Math.max(-0.5 * dt, Math.min(0.5 * dt, want - g.aim)) * (g.since >= 0 && g.since < 0.5 ? 0 : 1);
      if (this.hold) {
        g.charge = this.hold.charge;
        g.since = this.hold.since;
      } else if (g.since >= 0) {
        g.since += dt;
        if (g.since > PACE.rest) Object.assign(g, { since: -1, charge: 0, left: g.left || 6 });
      } else if (g.wait > 0) g.wait -= dt;
      else {
        g.charge += dt / PACE.charge;
        if (g.charge >= 1) this.fire(g, show);
      }
    }
    // Who fires within a third of a second of another shares its light.
    const soon = Math.min(9, ...this.guns.filter((g) => g.since < 0 && g.charge > 0).map((g) => (1 - g.charge) * PACE.charge));
    for (const x of this.shots) if (x.share === 1 && x.age + soon < SHARED) x.until = Math.max(x.until, x.age + soon + 0.1);
    // Who fires within the second keeps them down, instead of letting them beat.
    this.since += dt;
    this.low -= dt;
    if (this.low > 0 && this.since + soon < SAG.shared) this.low = Math.max(this.low, soon + SAG.down);
    this.sunk = Math.max(0, Math.min(1, this.sunk + (this.low > 0 ? dt / SAG.down : -dt / SAG.up)));
    this.stage.quake(this.hold ? 0 : Math.max(...this.guns.map((g) => (g.since < 0 ? 0.12 * g.charge ** 3 + 0.22 * blaze(g.charge) : 0))));

    this.rig.begin();
    for (const g of this.guns) poseGun(this.rig, { x: g.x, y: WALL_H, z: g.z, yaw: -g.place.angle, turn: g.place.angle - g.aim, charge: Math.min(1, g.charge), since: g.since, left: g.left, dark: this.night ? 1 : 0 });
    this.rig.end();
    this.hulk.begin();
    if (t.on) poseHulk(this.hulk, { x: t.x, y: GROUND_Y, z: t.z, yaw: t.yaw, walk: t.walk, hits: t.hits, dead: t.dead, scale: t.dead > HULK.falls - 0.7 ? Math.max(0.01, (HULK.falls - t.dead) / 0.7) : 1 } as Parameters<typeof poseHulk>[1]);
    this.hulk.end();
  }
  /** Looks only: the crowd parts before the big one and closes behind it. Gives how far aside a place is seen. */
  round(x: number, y: number): [number, number] {
    const { on, x: tx, z: tz, yaw, dead } = this.target;
    if (!on || dead > 1) return [0, 0];
    const [c, d] = [Math.cos(yaw), -Math.sin(yaw)];
    const along = ((x - tx) * c + (y - tz) * d) / 3;
    const across = -(x - tx) * d + (y - tz) * c;
    const wide = 1.95 * Math.exp(-(along ** 4));
    const more = Math.sign(across || 1) * Math.sqrt(across * across + wide * wide * Math.exp(-((across / 3.2) ** 2))) - across;
    return [-d * more, c * more];
  }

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
    Object.assign(g, { charge: 1, since: 0.012, left: g.left - 1 });
    const from = this.mouth(g, new THREE.Vector3());
    const big = g.big || !t.on;
    g.big = !g.big;
    const alive = t.on && t.dead < 0 && big;
    const angle = g.aim;
    const reach = t.on && big ? Math.hypot(t.x - from.x, t.z - from.z) : 13;
    // It goes down a little all the way, through the middle of the target's height, into the ground far behind it.
    const far = reach + HULK.behind;
    const to = new THREE.Vector3(from.x + Math.cos(angle) * far, GROUND_Y, from.z + Math.sin(angle) * far);
    const used = new Set(this.shots.map((s) => s.slot));
    const slot = [0, 1, 2].find((i) => !used.has(i)) ?? this.shots.shift()?.slot ?? 0;
    const through: Shot['through'] = [];
    this.shots.push({ gun: g, from, to, angle, hit: alive ? reach - 1.75 : 0, out: alive ? reach + 1.75 : 0, age: 0.012, seed: hash2(this.seeds++, 3, 7), slot, through, until: far / BOW.slug + 0.03, share: this.shots.some((x) => x.age < AFTER.within && x.age > 0.012) ? AFTER.light : 1 });
    if (alive) {
      const k = t.hits[0] < 0 ? 0 : 1;
      t.hits[k] = 0;
      if (k === 1) t.dead = 0;
    }
    if (this.sunk <= 0) this.since = 0;
    this.low = SAG.down;
    this.stage.shove('wall', -Math.cos(angle), -Math.sin(angle));
    // ---- the crowd along the line
    const die: { id: number; angle: number; after: number; thrown: number; heat: number }[] = [];
    for (const [id, m] of show.monsters) {
      const dx = m.x - from.x;
      const dy = m.y - from.z;
      const along = dx * Math.cos(angle) + dy * Math.sin(angle);
      const beside = -dx * Math.sin(angle) + dy * Math.cos(angle);
      if (along < -0.5 || along > far + 0.8 || Math.abs(beside) > NEAR.dies) continue;
      // Along with the slug, and out to the side it was struck on.
      through.push({ x: m.x, z: m.y, at: along, id });
      die.push({ id, after: Math.max(0, along) / BOW.slug, angle: angle + (beside < 0 ? -1 : 1) * (0.55 + 0.6 * hash2(id, 5, 4)), thrown: 1.9 - 0.7 * Math.abs(beside) + 0.6 * hash2(id, 4, 4), heat: 0 });
    }
    this.field.strike(die);
    this.field.sweep?.({ x: from.x, y: from.z, angle, long: far });
  }

  light(rig: LightRig, calm: boolean): void {
    this.calm = calm;
    // The generator answers with a short flare of its fire, while the lamps sink.
    if (this.hearth && this.since < 0.6) rig.flash(this.deck.x + this.hearth.x, 1.1, this.deck.y + this.hearth.y, 3, FIRE, 1.6 * smoothstep(0, 0.05, this.since) * Math.exp(-this.since / 0.18) * (calm ? 0.5 : 1));
    const soft = calm ? 0.4 : 1;
    // The searchlights of the two corners hold the largest of them, and sink with all other lamps while the gun draws.
    if (this.target.on && this.night) for (const [i, y] of [0.5, 8.5].entries()) {
      const [px, pz] = this.point(i ? 0.5 : -0.5, 0.4 - i);
      rig.cone(990001 + i, this.deck.x + 8.5, WALL_H + 0.9, this.deck.y + y, px, 0.4, pz, SEARCH, (1 - this.sag) * 1.15, 5);
    }
    if (this.night) for (const g of this.guns) {
      // The chips behind it and the lamps on the wall before it: just enough for the upper edges of the rails.
      const c = Math.cos(g.place.angle);
      const d = Math.sin(g.place.angle);
      rig.flash(g.x + c * GUN.deck, WALL_H + 1.5, g.z + d * GUN.deck, 4.6, BLUE, 0.8);
      rig.flash(g.x + c * 2.6 - d * 1.2, WALL_H + 2.1, g.z + d * 2.6 + c * 1.2, 4.4, LAMPS.search.color, 1.5 * (1 - this.sag));
    }
    for (const g of this.guns) {
      // What shines in the slot lies cold on the edges of the turret, on the deck and on the floor of the base beside it.
      const cold = g.since >= 0 ? 2.1 * Math.exp(-g.since / 0.07) + 0.6 * Math.exp(-g.since / 0.35) : g.charge > 0.02 ? 0.12 + 0.6 * g.charge ** 1.7 + 2 * blaze(g.charge) ** 1.5 : 0;
      if (cold < 0.01) continue;
      const far = g.since >= 0 ? 0.6 : front(Math.min(1, g.charge));
      const at = GUN.from + (GUN.mouth - GUN.from) * far * 0.85;
      rig.flash(g.x + Math.cos(g.aim) * at, WALL_H + GUN.up + 0.5, g.z + Math.sin(g.aim) * at, 3.2, BLUE, 3.6 * cold * soft);
      rig.flash(g.x - Math.cos(g.aim) * 0.35, WALL_H + GUN.up + 0.8, g.z - Math.sin(g.aim) * 0.35, 4.2, BLUE, 2.5 * cold * soft);
    }
    for (const s of this.shots) {
      const { from, to, age } = s;
      wind.slit(rig.owner, from, to, SLIT, age, BOW.slug);
      const long = _a.copy(to).sub(from).length();
      const way = _a.normalize();
      const lum = level(s) * s.share;
      // The light is there over the whole way at once, faster than the slug: if it ran along with it, every place beside
      // the line would brighten twice, and one shot would count as two flashes.
      const glow = 28 * lum + 1.4 * Math.exp(-age / 0.16);
      if (glow > 0.03) rig.line(from.x, from.y, from.z, to.x, Math.max(GROUND_Y + 0.3, to.y), to.z, 6.6, HARD, glow * soft);
      if (age < 0.5) rig.flash(from.x + way.x * 0.5, from.y + 0.35, from.z + way.z * 0.5, 5.5, PALE, 12 * lum * soft);
      // One lamp with a shadow, short of the big one.
      if (lum > 0.02) {
        const at = Math.min(0.4 * long, 5);
        rig.blast(from.x + way.x * at, Math.max(0.7, from.y + way.y * at), from.z + way.z * at, 11, HARD, 32 * lum * soft);
      }
      if (s.hit > 0) {
        const q = age - s.out / BOW.slug;
        rig.flash(from.x + way.x * (s.out + 0.6), 0.9, from.z + way.z * (s.out + 0.6), 5.5, HARD, 15 * lum * soft);
        // The hole goes on glowing, and its light falls out behind.
        if (q > 0) rig.flash(from.x + way.x * (s.out + 0.4 + 2.4 * Math.min(1, q / 0.5)), 0.9, from.z + way.z * (s.out + 0.4 + 2.4 * Math.min(1, q / 0.5)), 4.2, SPARK, 4.5 * Math.exp(-q / 0.4) * soft);
      }
      // Each body that it tore open burns inside for a moment: that is what one sees them fly apart by.
      for (const v of s.through.slice(0, 6)) {
        const q = age - Math.max(0, v.at) / BOW.slug;
        if (q <= 0 || q > 0.9) continue;
        const off = 0.5 + 1.6 * Math.min(1, q / 0.4);
        rig.flash(v.x + way.x * off, 0.9, v.z + way.z * off, 3.2, q < 0.2 ? PALE : WOUND, 2.2 * Math.min(1, q / 0.12) * Math.exp(-q / 0.3) * soft);
      }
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
    const k = (g.since >= 0 ? 0.8 * (1 - g.since / 0.2) : 0.6 + 1.1 * (1 - left / 0.4)) * soft;
    for (let t = 0; t < 4; t++) {
      // Each stands for about a tenth of a second at its own place, and the next strikes somewhere else.
      const beat = clock / (0.085 + 0.02 * t) + t * 0.37;
      const life = Math.floor(beat);
      const q = (i: number): number => hash2(life * 7 + t, i, 77);
      if (q(0) < (g.since >= 0 ? 0.25 : 0.3)) continue;
      const round = t % 2 === 1; // over the back of a rail and down its flank, or straight across the slot
      // The third jumps from tip to tip at the mouth, and bulges out of it.
      const tip = t === 2;
      const at = tip ? GUN.mouth - 0.1 : GUN.from + 0.15 + (GUN.mouth - GUN.from - 0.3) * q(1);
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
        const along = tip ? at + (0.18 + 0.3 * q(5)) * Math.sin(f * Math.PI) + 0.6 * jag : Math.min(GUN.mouth - 0.08, at + lean * f + jag);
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
        const along = GUN.deck + (q(3) - 0.5) * 0.7;
        const across = -0.6 - 0.5 * fast * q(5) + (q(4) - 0.5) * 0.5;
        [x, z, y] = [g.x + e * along - f * across, g.z + f * along + e * across, WALL_H + 0.4 + 0.5 * fast];
      }
      s.smoke(x + 0.12 * t, y, z - 0.1 * t, 0.26 + 0.85 * fast * (0.6 + 0.6 * q(6)), [0.6, 0.7, 0.86], lit * (1 - 0.35 * sun), 0.24 * smoothstep(0, 0.12, t) * (1 - t / life) ** 1.2 * (1 - 0.6 * smoothstep(0.5, 2.2, a)), q(7) * 6 + t * 0.6, q(8), 0);
    }
  }

  draw(s: Strokes, { ground, sun, calm }: { ground: number; sun: number; calm: boolean }): void {
    const h = (i: number, k: number): number => hash2(i, k, 71);
    s.from(false);
    for (const g of this.guns) {
      burnSlot(s, { x: g.x, z: g.z, y: WALL_H, aim: g.aim, charge: Math.min(1, g.charge), since: g.since }, calm ? 0.5 : 1);
      this.arcs(s, g, calm ? 0.5 : 1);
      this.hiss(s, g, sun);
    }
    this.rings.begin();
    this.plates.begin();
    for (const x of [...this.bows, ...this.trails]) x.hide();
    for (const b of this.bends) b.hide();
    for (const w of Object.values(this.wakes).flat()) w.hide();
    for (const shot of this.shots) {
      const soft = (calm ? 0.5 : 1) * (shot.share < 1 ? AFTER.needle : 1);
      const { from, to, age, seed, angle, slot } = shot;
      const long = _a.copy(to).sub(from).length();
      const way = _a.clone().normalize();
      const at = (d: number): [number, number, number] => [from.x + way.x * d, from.y + way.y * d, from.z + way.z * d];
      const S = Math.floor(seed * 9999);
      if (this.loaded) {
        const way2 = { x: from.x, y: from.z, angle, long };
        this.bows[slot]?.show(way2, ground, age, seed, HARD, (2.1 * level(shot) + 1.15 * Math.exp(-age / 0.18)) * shot.share * soft);
        this.trails[slot]?.show(from, to, age, BOW.slug, seed, soft);
        const g0 = new THREE.Vector3(from.x, ground + 0.02, from.z);
        const g1 = new THREE.Vector3(to.x, ground + 0.02, to.z);
        this.wakes.furrow[slot]?.show(g0, g1, age, BOW.slug, seed, 0.95, ONDUST, 0.09, 1.5 * soft);
        const e = long / BOW.slug + 0.02;
        this.wakes.earth[slot]?.show(g1, _b.copy(g1).multiplyScalar(2).sub(g0), age - e, 1e6, 0, 0.6, EARTH, 0.1, 2.0 * soft);
        if (shot.hit > 0) {
          const back = new THREE.Vector3(from.x + way.x * (shot.out - 0.5), ground + 0.05, from.z + way.z * (shot.out - 0.5));
          const q = age - shot.out / BOW.slug;
          this.wakes.shell[slot]?.show(back, g1, q, 1e6, 0, 0.9, PALE, 0.1, 2.0 * soft);
          // The air is pushed out behind it in a cone of its own.
          this.bends[slot]?.show(from.x + way.x * (shot.out - 0.4), 0.7, from.z + way.z * (shot.out - 0.4), angle, 5.5 * (1 - Math.exp(-Math.max(0, q) * 7)), 5.2, 0.5);
        }
      }
      RINGS.forEach(([d, size], i) => {
        const far = shot.hit > 0 && i === RINGS.length - 1 ? shot.out + 1.9 : d;
        if (far > long - 1.5 || (shot.hit > 0 && far > shot.hit - 0.7 && far < shot.out + 0.6)) return;
        const [x, y, z] = at(far + (h(S, 60 + i) - 0.5) * 2);
        // Upright, each a little askew in its own way, so that one just looks into it.
        const tip = 0.12 + 0.5 * h(S, 85 + i) ** 1.5;
        const lean = _b.set(way.x - way.z * (h(S, 70 + i) - 0.5) * 0.9, (h(S, 80 + i) < 0.5 ? -1 : 1) * tip, way.z + way.x * (h(S, 70 + i) - 0.5) * 0.9);
        // About every second one lacks a side.
        const turn = h(S, 75 + i) * Math.PI * 2;
        const gap = new THREE.Vector4(-way.z * Math.cos(turn), Math.sin(turn), way.x * Math.cos(turn), h(S, 78 + i) < 0.55 ? 0.97 : 0.35);
        const q = Math.max(0, age - far / BOW.slug);
        // They drift apart: each a little forward, and with the wind.
        const go = (0.25 + 0.5 * h(S, 97 + i)) * (1 - Math.exp(-q * 2)) + 0.16 * q;
        this.rings.put(new THREE.Vector3(x + way.x * go, y + 0.05 * q, z + way.z * go - 0.14 * q), lean, size * (0.55 + 0.8 * h(S, 90 + i)), q, 1.05 + 0.45 * h(S, 95 + i), h(S, 65 + i), PALE, soft * 0.3 * Math.exp(-q / 0.08), gap);
      });
      // At the mouth: a forked burst of plasma, short and hard; no star, no ball of fire.
      if (age < 0.13) {
        const k = (1 - age / 0.13) ** 0.8 * soft * shot.share;
        for (let i = 0; i < 9; i++) {
          // Each tongue is torn: it runs crooked, forks once, and no two are of a length.
          const side = i % 2 ? 1 : -1;
          let a = angle + side * (0.06 + 0.95 * h(S + i, 24) ** 1.4);
          const reach = (0.8 + 2.3 * h(S + i, 26)) * (1.25 - 0.8 * Math.abs(a - angle)) * (0.55 + age * 5);
          let [x, z] = [from.x, from.z];
          const y = from.y;
          for (let n = 0; n < 4; n++) {
            const step = reach * (0.34 - 0.06 * n);
            const [nx, nz] = [x + Math.cos(a) * step, z + Math.sin(a) * step];
            const thin = 0.085 * (1 - n * 0.2);
            const b = k * (1.25 - 0.24 * n);
            s.streak(x, y, z, nx, y, nz, thin, 3.4 * b, 5.2 * b, 8.2 * b);
            if (n === 1) {
              const f = a + side * (0.45 + 0.5 * h(S + i, 27));
              s.streak(nx, y, nz, nx + Math.cos(f) * step * 1.1, y, nz + Math.sin(f) * step * 1.1, 0.045, 1.6 * b, 2.9 * b, 5.8 * b);
            }
            [x, z] = [nx, nz];
            a += (h(S + i * 7 + n, 28) - 0.5) * 0.95;
          }
        }
      }
      // The ground under the line stays torn: a row of dark scars, none like another.
      s.from(true);
      const n = Math.floor(long / 0.3);
      for (let i = 1; i < n; i++) {
        const [x, , z] = at((i + 0.15 * h(S + i, 2)) * 0.3);
        const off = (h(S + i, 3) - 0.5) * 0.06;
        s.mark(x - way.z * off, ground, z + way.x * off, 0.5 + 0.08 * h(S + i, 4), 0.5 * smoothstep(0, 0.1, age) * (1 - smoothstep(3, 4, age)), h(S + i, 5));
      }
      // And where it came low its bed is glass: that stays.
      if (age > 0.02) this.stage.scars.put(shot, age, from.x + way.x * long * 0.55, from.z + way.z * long * 0.55, long * 0.45, 0.5, angle, 0.95, GLAZED, h(S, 6));
      s.mark(to.x + way.x * 0.7, ground, to.z + way.z * 0.7, 2.2, 0.85 * (1 - smoothstep(3.2, 4, age)), seed);

      if (shot.hit > 0) {
        const [ix, iy, iz] = at(shot.hit);
        const [ox, oy, oz] = at(shot.out);
        const q = age - shot.out / BOW.slug;
        if (q > 0) {
          // Out of its back: heavy plates of its shell, splinters among them, and a cone of sparks.
          for (let i = 0; i < 17; i++) this.plates.put(ox - way.x * 0.3, oy + 0.2, oz - way.z * 0.3, ground, S + 7, i, q, { ...SLABS, angle, spread: i < 11 ? 0.75 : 1.7 } satisfies Throw);
          for (let i = 0; i < 90; i++) s.fragment(ox, oy, oz, ground, S + 1, i, q, SPLINTERS, { angle, spread: i < 64 ? 0.62 : 1.5 });
          for (let i = 0; i < 110; i++) {
            const r = (k: number): number => hash2(i * 13 + k, S, 91);
            const life = 0.32 + 0.8 * r(11) ** 1.5;
            const [r1, g1, b1] = cooling(q / (0.35 + 0.4 * life));
            const lean = (r(12) + r(17) - 1) * 0.62;
            s.spark(ox + way.x * 0.2, oy + 0.25, oz + way.z * 0.2, angle + lean, (6 + 21 * r(13) ** 1.3) * (1.1 - Math.abs(lean)), 1 + 4.4 * r(14), q, life, ground, 0.034 + 0.03 * r(19), 1.7 * r1 * soft, 1.7 * g1 * soft, 1.7 * b1 * soft);
          }
          if (q < 0.15) for (let i = 0; i < 6; i++) {
            const a = angle + (h(S + i, 97) - 0.5) * 0.6;
            const far = (1.4 + 3.2 * h(S + i, 98)) * (0.5 + q * 4);
            const b = (1 - q / 0.15) ** 1.4 * (0.5 + h(S + i, 99)) * soft * shot.share;
            s.streak(ox - way.x * 0.3, oy, oz - way.z * 0.3, ox + Math.cos(a) * far, Math.max(ground + 0.1, oy - 0.3), oz + Math.sin(a) * far, 0.08 + 0.14 * h(S + i, 96), 1.1 * b, 1.8 * b, 3.3 * b);
          }
          const ember = (1.5 * Math.exp(-q / 0.5) + 2 * Math.exp(-q / 0.1)) * soft;
          s.disc(ox - way.x * 0.15, oy + 0.1, oz - way.z * 0.15, 0.5, 2.4 * ember, 0.85 * ember, 0.2 * ember);
          // In front only a small hole: a point of heat, and a few chips.
          s.disc(ix + way.x * 0.12, iy + 0.1, iz + way.z * 0.12, 0.15, 1.8 * ember, 0.7 * ember, 0.18 * ember);
          for (let i = 0; i < 9; i++) s.fragment(ix, iy + 0.2, iz, ground, S + 2, i, q, CHIPS, { angle: angle + Math.PI, spread: 1.8 });
        }
      }
      // Through the small ones as if they were not there: what they were made of leaves them at the back.
      for (const [n1, v] of shot.through.slice(0, 14).entries()) {
        const q = age - Math.max(0, v.at) / BOW.slug;
        if (q <= 0) continue;
        const y = Math.min(from.y + way.y * Math.max(0, v.at), ground + 0.55);
        const V = S + 40 + n1 * 17;
        for (let i = 0; i < 9; i++) s.fragment(v.x, y, v.z, ground, V, i, q, FLUID, { angle, spread: i < 5 ? 0.45 : 1.5 });
        for (let i = 0; i < 8; i++) s.fragment(v.x, y, v.z, ground, V + 1, i, q, SHARDS, { angle, spread: i < 4 ? 0.6 : 2.4 });
        // Two halves of its shell are thrown to the left and the right of the line.
        for (const side of [-1, 1]) this.plates.put(v.x, y, v.z, ground, V + 5 + side, 0, q, { ...HALVES, angle: angle + side * 0.85, spread: 0.7 });
        if (q < 0.09) s.disc(v.x + way.x * 0.25, y, v.z + way.z * 0.25, 0.55, 1.6 * (1 - q / 0.09) * soft, 2.3 * (1 - q / 0.09) * soft, 3.6 * (1 - q / 0.09) * soft);
        for (let i = 0; i < 9; i++) {
          const w = h(V + i, 14) ** 1.5; // from blue-white to orange
          s.spark(v.x, y, v.z, angle + (h(V + i, 12) - 0.5) * 0.55, 7 + 16 * h(V + i, 13), 0.5 + 3 * h(V + i, 15), q, 0.16 + 0.34 * h(V + i, 16), ground, 0.024, (2.4 + 1.4 * w) * soft, (3.2 - 1.2 * w) * soft, (4.6 - 3.9 * w) * soft);
        }
        for (let i = 0; i < 3; i++) s.mark(v.x + way.x * (0.4 + i * 0.75 + h(V, i)), ground, v.z + way.z * (0.4 + i * 0.75 + h(V, i)) + (h(V, 5 + i) - 0.5) * 0.3, 0.5 - 0.1 * i, 0.75 * smoothstep(0.05, 0.25, q) * (1 - smoothstep(3, 4, age)), h(V, 8 + i));
      }
      // Sand torn up on both sides of the furrow, along the whole path.
      for (let i = 0; i < 150; i++) {
        const d = long * (i + h(S + i, 31)) / 150;
        const [x, , z] = at(d);
        s.fragment(x, ground + 0.05, z, ground, S + 9, i, age - d / BOW.slug, SAND, { angle: angle + (i % 2 ? 1 : -1) * 1.3, spread: 0.9 });
      }
      for (let i = 0; i < 40; i++) s.fragment(to.x + way.x * 0.6, ground + 0.1, to.z + way.z * 0.6, ground, S + 3, i, age - long / BOW.slug, CLODS, { angle, spread: 1.5 });

      s.from(false);
      // Drops of iron and copper that the rails lose.
      for (let i = 0; i < 16; i++) s.spark(from.x, from.y, from.z, angle + (h(S + i, 21) - 0.5) * 0.9, 5 + 12 * h(S + i, 22), 0.5 + 2.5 * h(S + i, 23), age, 0.14 + 0.35 * h(S + i, 24), ground, 0.026, 3.4 * soft, 2.0 * soft, 1.1 * soft);
      this.shaken(s, shot, ground, sun, h, S);
    }
    this.rings.end();
    this.plates.end();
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
      s.smoke(x + ux * out, y, z + uz * out, 0.16 + 0.5 * q * (0.6 + h(S + i, 45)), [0.36, 0.33, 0.29], lit, 0.5 * smoothstep(0, 0.05, q) * (1 - smoothstep(0.35, 1.5, q)), h(S + i, 46) * 6, h(S + i, 47), 0);
      if (i % 2 === 0) s.fragment(x, WALL_H, z, floor, S + 5, i, q, GRIT, { angle: angle + (inside ? Math.PI : 0), spread: 1.6 });
    }
    // Round the block itself the dust jumps off the wall.
    s.from(false);
    for (let i = 0; i < 26; i++) {
      const t = ((i + h(S + i, 51)) / 26) * Math.PI * 2;
      const r = 1.05 + 0.95 * (1 - Math.exp(-age * 4)) * h(S + i, 52);
      s.smoke(gun.x + Math.cos(t) * r, WALL_H + 0.08, gun.z + Math.sin(t) * r, 0.3 + 0.7 * age, [0.36, 0.34, 0.31], lit, 0.38 * smoothstep(0, 0.05, age) * (1 - smoothstep(0.15, 0.9, age)), t, h(S + i, 53), 0);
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
    this.plates.dispose();
    for (const x of [...this.bows, ...this.trails]) x.dispose();
    this.hulk.removeFromParent();
    this.hulk.dispose();
    this.rig?.removeFromParent();
    this.rig?.dispose();
  }
}
const SEARCH = { ...LAMPS.search, range: 24, angle: 0.2, focus: 1.6, intensity: 120 };
/** Tiles by which the target comes beside the middle of the side. */
const AIDE = -0.9;
