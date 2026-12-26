/**
 * What burns in a fight: the jets of the flame projectors, the small fires they leave on the ground, and the monsters
 * that stand in them. The rules only say, several times a second, that a jet burns; everything else here is looks.
 */
import * as THREE from 'three';
import { lookOf } from '../looks';
import type { Quality } from '../painter';
import type { Spot } from '../session';
import { FLAME, type Show } from '../show';
import { GROUND_Y, WALL_H } from './dims';
import { FIRE, loadBake, type Bake } from './gl/baked';
import { BENDS, Jets, looped, Standing, type Between } from './gl/fire';
import { SHAPE } from './gl/sprites';
import type { LightRig } from './lights';
import { flame } from './models';
import { SPOT, type Scars } from './fx/scars';
import { hash2, smoothstep } from './noise';
import type { Strokes } from './strokes';

/** Seconds after its nozzle has shut within which a jet that is called for again just burns on; later it is lit anew. [Claude, for testing] */
const AGAIN = 0.35;
/** How fast the bakes are played: a little slower than life they weigh more, and the eyes have less to follow. [Claude, for testing] */
const PACE = { jet: 0.74, fire: 0.8, spread: 0.12 };
/**
 * Seen from near, a jet fills so much of the picture that its flicker is more than three flashes a second. So near (tiles
 * from top to bottom of the picture) it burns evenly, and from the second number on just as it was baked; `from` = the
 * moments of the bake in which that sets in, when it has grown. With reduced flashing it always does, and slower. [Claude, for testing]
 */
const EVEN = { near: [14, 20], from: [24, 34], pace: 0.5 } as const;
/**
 * How far from its turret the bake is seen to burn at its own size, in tiles, measured on pictures: it is drawn as much longer or
 * shorter, with its lamps and its fires on the ground, as the picture has to end where the heat ends.
 */
const SEEN = 5.2;
/** Tiles that fuel flies in a second, for how a swinging jet bends. [Claude, for testing] */
const FLIES = 15;
/** The most a jet turns from one of its `BENDS` to the next, in radians: a little more than the nozzle's own speed makes. */
const FOLDS = 0.17;
/** Seconds between two memories of where a nozzle looked, and how many of them there are. */
const LOOK = { every: 0.05, kept: 16 };
const MOST_JETS = 12;
const MOST_FIRES = 140;
/** Seconds in which the burning jet turns into its own end, or back. */
const TURNS = 0.24;
const COLOR = { jet: new THREE.Color(1, 0.46, 0.13), ground: new THREE.Color(1, 0.36, 0.08) };
/** The light of one jet: near the nozzle and where it spreads; how far, how strong, and how much of it wavers. [Claude, for testing] */
const LAMPS = [
  { ahead: 1.1, up: 0.55, reach: 4.2, k: 3.4 },
  { ahead: 3, up: 0.7, reach: 6, k: 5.4 },
] as const;
const WAVER = 0.07;
/**
 * Fires on the ground: from when on and how often a jet leaves one, for how many seconds it burns, and how large it is.
 * `pool` of them stand together where the fuel has run into one puddle, within `apart` tiles. [Claude, for testing]
 */
const LEFT = { after: 0.85, every: 0.14, life: [1.4, 3.8], size: [0.65, 2.1], near: 1.5, far: 4.6, wide: 0.34, pool: 5, apart: 0.42, most: 56 } as const;
/** From which heat on (0-1) a monster itself burns, and from where on it stands in full fire. [Claude, for testing] */
const ALIGHT = { from: 0.16, full: 0.6, up: 0.75, size: 1.7, front: 0.18, smoke: 0.22, shell: { size: 0.85, bright: 0.6 } };
/** Height over the ground in which a jet runs out: over most of those it burns, so that they stand in it and not on it. */
const OVER = 0.92;

interface Burning {
  tile: number;
  x: number;
  y: number;
  /** How much longer it is than the bake. */
  long: number;
  /** Seconds since it was lit, since the last word of it, and since the nozzle has shut (-1 = it is open). */
  age: number;
  heard: number;
  /** Seconds it burns on after the last word of it. */
  holds: number;
  shut: number;
  /** Which way the nozzle looked, the newest first, and seconds since the newest. */
  looks: number[];
  since: number;
  seed: number;
  drops: number;
  /** Where in its moments it was when the nozzle shut. */
  last: number;
  /** 0-1: how far it has turned into its own end, and how far into that end it is. */
  ends: number;
  ending: number;
  /** 0-1: how bright its light is. */
  glows: number;
}
interface Left {
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
  seed: number;
}

const { nozzle: NOZZLE } = flame.PLAN;
const between = (x: readonly [number, number], k: number): number => x[0] + (x[1] - x[0]) * k;

export class Flames {
  private jets: Jets | null = null;
  private standing: Standing | null = null;
  private readonly burning = new Map<number, Burning>();
  /** Those that burn out while a new one leaves the same nozzle. */
  /** Who never stands in these flames, by id (fx.ts, `Stage`). */
  readonly spared = new Set<number>();
  private dying: Burning[] = [];
  private left: Left[] = [];
  private seeds = 1;
  private now = 0;
  private gone = false;
  private calm = false;
  bakedMB = 0;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, quality: Quality) {
    const load = (name: string, use: (bake: Bake) => void): void => void loadBake(renderer, name, quality, () => this.gone, FIRE).then((bake) => {
      if (!bake?.steady) return bake?.dispose();
      if (this.gone) return bake.dispose();
      this.bakedMB += bake.bytes / 1048576;
      this.bakes.push(bake);
      use(bake);
    });
    load('jet', (bake) => {
      this.jets = new Jets(scene, MOST_JETS, bake, 9);
      this.final = bake.frames.length - 1;
    });
    load('fire', (bake) => (this.standing = new Standing(scene, MOST_FIRES, bake, 7)));
  }
  private readonly bakes: Bake[] = [];
  /** The last moment of the jet's bake. */
  private final = 0;

  /** A jet burns out of the projector on this tile, as far as `reach`, for so many seconds more unless it is called for again. */
  burns(tile: number, from: Spot, angle: number, reach: number, holds: number): void {
    const jet = this.burning.get(tile);
    if (jet && jet.shut < AGAIN) {
      if (jet.shut >= 0) jet.age = jet.last + jet.shut;
      jet.heard = 0;
      jet.holds = holds;
      jet.shut = -1;
      return;
    }
    // The last of the fuel burns out while the new catches fire.
    if (jet) this.dying.push(jet);
    this.burning.set(tile, { tile, x: from.x, y: from.y, long: reach / SEEN, age: 0, heard: 0, holds, shut: -1, looks: Array<number>(LOOK.kept).fill(angle), since: 0, seed: this.seeds++, drops: 0, last: 0, ends: 0, ending: 0, glows: 0 });
  }

  /** 0-1: how hot the air is where a jet burns. */
  get heat(): number {
    return Math.max(0, ...this.all.map((j) => smoothstep(0.1, 0.5, j.age) * (j.shut < 0 ? 1 : 1 - smoothstep(0.2, 0.9, j.shut))));
  }

  private get all(): Burning[] {
    return [...this.dying, ...this.burning.values()];
  }

  clear(): void {
    this.burning.clear();
    this.dying = [];
    this.left = [];
  }

  update(show: Show, passes: number): void {
    this.now += passes;
    if (passes <= 0) return;
    const { passed } = show;
    for (const f of this.left) {
      f.age += passes;
      f.x -= passed.x;
      f.y -= passed.y;
    }
    this.left = this.left.filter((f) => f.age < f.life);
    for (const j of this.all) {
      // One lit just now has not burned through the time before, however long the last picture stood.
      const dt = j.age === 0 ? Math.min(passes, 0.05) : passes;
      j.age += dt;
      j.heard += dt;
      if (j.shut >= 0) j.shut += dt;
      else if (j.heard > j.holds) {
        j.shut = 0;
        j.last = j.age;
        if (j.ends === 0) j.ending = 0;
      }
      j.ends = Math.max(0, Math.min(1, j.ends + (j.shut < 0 ? -dt : dt) / TURNS));
      j.ending += dt * PACE.jet;
      j.glows += ((j.shut < 0 && j.age > 0.1 ? 1 : 0) - j.glows) * (1 - Math.exp(-dt / (j.shut < 0 ? 0.16 : 0.28)));
      // The nozzle is shut: what has left it flies on as it was sent.
      const view = j.shut < 0 ? show.mounts.get(j.tile) : undefined;
      const angle = view && !Number.isNaN(view.angle) ? view.angle : (j.looks[0] as number);
      // Not round the long way when it passes the left.
      const was = j.looks[0] as number;
      const to = was + Math.atan2(Math.sin(angle - was), Math.cos(angle - was));
      // A gun may come round to its target in the moment it fires: nothing has flown the old way yet.
      if (j.age === dt) j.looks.fill(to);
      for (j.since += dt; j.since >= LOOK.every; j.since -= LOOK.every) {
        j.looks.unshift(to);
        j.looks.length = LOOK.kept;
      }
      j.looks[0] = to;
      if (j.shut >= 0 || j.age < LEFT.after) continue;
      for (; j.drops < j.age - LEFT.after; j.drops += LEFT.every) {
        const n = this.seeds++;
        const pool = Math.floor(j.drops / LEFT.every / LEFT.pool) * 131 + j.tile;
        const far = j.long * between([LEFT.near, LEFT.far], Math.sqrt(hash2(pool, 1, 7)));
        const a = to + (hash2(pool, 2, 7) - 0.5) * 2 * LEFT.wide;
        const off = LEFT.apart * Math.sqrt(hash2(n, 5, 7));
        const round = hash2(n, 6, 7) * Math.PI * 2;
        // One tall tongue among small ones, not a row of candles.
        const size = between(LEFT.size, hash2(n, 4, 7) ** 2.2 * (1 - 0.5 * (off / LEFT.apart)));
        this.left.push({ x: j.x + Math.cos(a) * far + Math.cos(round) * off * 1.5, y: j.y + Math.sin(a) * far + Math.sin(round) * off, age: 0, life: between(LEFT.life, hash2(n, 3, 7)), size, seed: n });
      }
    }
    if (this.left.length > LEFT.most) this.left.splice(0, this.left.length - LEFT.most);
    const { long } = this;
    for (const [tile, j] of this.burning) if (j.shut > long) this.burning.delete(tile);
    this.dying = this.dying.filter((j) => j.shut <= long);
  }

  /** Seconds its last fuel burns. */
  private get long(): number {
    return this.jets ? (this.final - this.jets.steady.dies) / this.jets.steady.fps / PACE.jet : 0.6;
  }

  /** How bright a jet is, 0-1, with a slow soft waver: never a flicker. */
  private shine(j: Burning): number {
    return j.glows * (1 + WAVER * (0.6 * Math.sin(this.now * 7.1 + j.seed) + 0.4 * Math.sin(this.now * 12.7 + j.seed * 2.3)));
  }

  light(rig: LightRig, calm: boolean): void {
    this.calm = calm;
    for (const j of this.all) {
      const k = this.shine(j) * (calm ? 0.7 : 1);
      LAMPS.forEach((l, i) => {
        const ahead = l.ahead * j.long;
        const a = this.lookedAt(j, ahead);
        // Its light walks out with the fuel.
        rig.flash(j.x + Math.cos(a) * ahead, GROUND_Y + l.up + (i === 0 ? 0.6 : 0), j.y + Math.sin(a) * ahead, l.reach * Math.sqrt(j.long), COLOR.jet, l.k * k * (i === 0 ? 1 : smoothstep(0.15, 0.6, j.age)));
      });
    }
    // The fires on the ground share one lamp: the middle of them.
    let [x, y, sum] = [0, 0, 0];
    for (const f of this.left) {
      const k = this.lit(f) * f.size;
      x += f.x * k;
      y += f.y * k;
      sum += k;
    }
    if (sum > 0.3 && this.all.every((j) => j.shut >= 0)) rig.flash(x / sum, GROUND_Y + 0.5, y / sum, 4.5, COLOR.ground, Math.min(1.8, sum * 0.3));
  }

  private lookedAt(j: Burning, far: number): number {
    const k = Math.min(LOOK.kept - 1.001, far / (FLIES * j.long) / LOOK.every);
    const i = Math.floor(k);
    return (j.looks[i] as number) + ((j.looks[i + 1] as number) - (j.looks[i] as number)) * (k - i);
  }
  /** The way it runs, from the nozzle outward; never bent so far that the strip it is drawn on folds over. */
  private bent(j: Burning, long: number): number[] {
    const bends = Array.from({ length: BENDS }, (_, i) => this.lookedAt(j, (i / (BENDS - 1)) * long));
    for (let i = 1; i < BENDS; i++) bends[i] = (bends[i - 1] as number) + Math.max(-FOLDS, Math.min(FOLDS, (bends[i] as number) - (bends[i - 1] as number)));
    return bends;
  }
  private lit(f: Left): number {
    return smoothstep(0, 0.25, f.age) * (1 - smoothstep(f.life * 0.55, f.life, f.age));
  }

  draw(show: Show, s: Strokes, ground: number, aboard: ReadonlyMap<number, number>, dying: readonly { id: number; def: string; x: number; y: number; age: number; heat: number }[], scars: Scars | null): void {
    const { jets, standing } = this;
    if (jets) {
      jets.begin();
      const { fps, loop, dies, long, x0 } = jets.steady;
      const last = loop[1];
      const near = this.calm ? 1 : 1 - smoothstep(EVEN.near[0], EVEN.near[1], show.camera.view);
      const moment = (age: number, pace: number): Between => {
        const at = age * fps * pace;
        return at < last ? [Math.floor(at), Math.floor(at) + 1 < last ? Math.floor(at) + 1 : loop[0], at % 1] : looped(loop, at - last);
      };
      for (const j of this.all) {
        const age = j.shut < 0 ? j.age : j.last + j.shut;
        const pace = PACE.jet * (this.calm ? EVEN.pace : 1) * (1 + PACE.spread * (hash2(j.seed, 10, 7) - 0.5));
        const now = moment(age, pace);
        const e = dies + j.ending * fps;
        // One that was cut short before it had grown has no such end: it only fades.
        const short = j.shut >= 0 && j.last < 0.5;
        jets.put({
          at: [j.x + Math.cos(j.looks[0] as number) * NOZZLE.ahead, WALL_H + NOZZLE.up, j.y + Math.sin(j.looks[0] as number) * NOZZLE.ahead],
          low: ground + OVER,
          bends: this.bent(j, (long + x0) * j.long),
          now, then: [Math.min(Math.floor(e), this.final), Math.min(Math.floor(e) + 1, this.final), e % 1],
          mixed: smoothstep(0, 1, j.ends),
          mirrored: hash2(j.seed, 5, 7) > 0.5, long: j.long, bright: short ? 1 - smoothstep(0, 0.3, j.shut) : 1,
          even: near * smoothstep(EVEN.from[0], EVEN.from[1], age * fps * pace),
        });
      }
      jets.end();
    }
    s.from(true);
    if (standing) {
      standing.begin();
      for (const f of this.left) {
        const k = this.lit(f);
        const seed = hash2(f.seed, 6, 7);
        standing.put(f.x, ground + 0.12, f.y, f.size * (0.7 + 0.3 * k), this.now * PACE.fire * (1 + PACE.spread * seed) + seed * 9, seed > 0.5, k, 0.45 * k, true);
      }
      const alight = (id: number, def: string, x: number, y: number, up: number, heat: number, out: boolean): void => {
        // On a shell the fire only licks: its glow is what one reads.
        const { size, bright } = lookOf(def).shell ? ALIGHT.shell : { size: 1, bright: 1 };
        const k = smoothstep(ALIGHT.from, ALIGHT.full, heat);
        if (k <= 0.02 || this.spared.has(id)) return;
        const seed = hash2(id, 8, 7);
        standing.put(x, up, y + ALIGHT.front * size, ALIGHT.size * size * (0.75 + 0.35 * k), this.now * PACE.fire * (1 + PACE.spread * seed) + seed * 9, seed > 0.5, bright * (0.35 + 0.65 * k), ALIGHT.smoke * k, out);
      };
      for (const [id, m] of show.monsters) if (m.heat > ALIGHT.from) alight(id, m.def, m.x, m.y, (aboard.get(id) ?? ground) + ALIGHT.up, m.heat, !aboard.has(id));
      for (const d of dying) if (d.heat > ALIGHT.from) alight(d.id, d.def, d.x, d.y, ground + 0.3, d.heat * (1 - smoothstep(0.7, 1.6, d.age)), true);
      standing.end();
    }
    // The ground glows through under it, and where nothing burns yet a scorched place is left.
    for (const f of this.left) if (scars) scars.put(f, f.age, f.x, f.y, f.size * 0.45, f.size * 0.42, hash2(f.seed, 9, 8) * 6.28, 0.5 * smoothstep(0, 0.5, f.age), SPOT, hash2(f.seed, 9, 7));
    else s.mark(f.x, ground, f.y, f.size * 0.85, 0.5 * smoothstep(0, 0.5, f.age) * (1 - smoothstep(f.life * 0.8, f.life, f.age)), hash2(f.seed, 9, 7));
    s.from(false);
  }

  /** The small flame that waits beside a nozzle, ready to light the fuel. */
  pilot(s: Strokes, x: number, y: number, angle: number, at: { ahead: number; side: number; up: number }, strength: number): void {
    if (strength <= 0.02) return;
    const [c, n] = [Math.cos(angle), Math.sin(angle)];
    const px = x + c * at.ahead - n * at.side;
    const py = y + n * at.ahead + c * at.side;
    const h = WALL_H + at.up;
    const k = strength * (1 + 0.1 * Math.sin(this.now * 9 + x * 3));
    s.streak(px - c * 0.03, h, py - n * 0.03, px + c * 0.2 * k, h + 0.02, py + n * 0.2 * k, 0.13, 2.4 * k, 1.25 * k, 0.35 * k, SHAPE.flame);
    s.disc(px + c * 0.07, h + 0.03, py + n * 0.07, 0.34, 0.5 * k, 0.2 * k, 0.045 * k);
  }

  dispose(): void {
    this.gone = true;
    this.jets?.dispose();
    this.standing?.dispose();
    for (const b of this.bakes) b.dispose();
  }
}
