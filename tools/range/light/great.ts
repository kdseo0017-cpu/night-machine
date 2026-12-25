/**
 * The great white beam and its whole course: it charges, holds its breath, strikes, rakes outward from the crowd before
 * the wall, and dies away groaning. For looking only; every number is [Claude, for testing].
 */
import * as THREE from 'three';
import type { Board } from '../../../src/sim/battle/battle';
import type { Show } from '../../../src/ui/show';
import { WALL_H } from '../../../src/ui/look/dims';
import { Scorch } from '../../../src/ui/look/fx/scorch';
import { LINE, type Ribbons } from '../../../src/ui/look/fx/ribbon';
import type { Ray, Sweeps } from '../../../src/ui/look/fx/sweep';
import type { LightRig } from '../../../src/ui/look/lights';
import type { Rig } from '../../../src/ui/look/models';
import { hash2, smoothstep } from '../../../src/ui/look/noise';
import type { Burst, Strokes } from '../../../src/ui/look/strokes';
import type { Range } from '../packs/light';
import * as guns from './guns';

/** Seconds. `hush` = the breath of silence at the end of the charge; `groan` = how long it dies away. */
export const COURSE = { charge: 7, hush: 0.5, sweep: 5, groan: 3.5, rest: 7 } as const;
const LONG = COURSE.charge + COURSE.sweep + COURSE.rest;
const RISE = 0.09;
const FADE = 0.5;
/** Its middle, in tiles from the corner of the base. */
const AT = { x: 2.5, y: 1.5 };
/** From the generator and from the bank of capacitors to its foot. */
export const RUNS = [[[4.4, 3.1], [4.4, 1.95], [4.0, 1.95]], [[5.6, 1.15], [4.0, 1.15]]] as const;
export const BANK = { x: 6.5, y: 1.5 };
/** Radians from straight out, and tiles from its middle: where the line begins and where it ends. */
const PATH = { from: -0.6, to: 0.64, near: 3.25, far: 9.6 };
const BURNS = { ash: 0.85, throws: 1.9, outline: 0.14 };
const HOT = new THREE.Color(1, 0.36, 0.1);
const WHITE = new THREE.Color(0.94, 0.97, 1);
const HOP: Burst = { out: [0, 0.12], up: [0.5, 1.5], size: [0.05, 0.12], life: 9, hot: 0, color: [0.32, 0.27, 0.22], tone: [0.5, 1.2] };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (v: number): number => smoothstep(0, 1, v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export class Great {
  t = 0;
  private now = 0;
  private aim = 0;
  private readonly scorch = new Scorch();
  private readonly doomed = new Map<number, number>();
  private readonly ray: Ray = { x: 0, h: 0, y: 0, tx: 0, ty: 0, wide: 0, at: 0, k: 0 };
  private readonly spot = { x: 0, y: 0 };
  private lit = 0;
  private rumble = 0;
  private x = 0;
  private y = 0;

  constructor(private readonly range: Range, private readonly sweeps: Sweeps) {}

  get course(): number {
    return LONG;
  }
  begin(at: number): void {
    this.t = at;
    this.lit = 0;
    this.doomed.clear();
    this.scorch.clear();
  }
  fire(): void {
    if (this.t > COURSE.charge + COURSE.sweep || this.t < COURSE.charge - 2) this.t = COURSE.charge - 2;
  }

  /** 0-1: how much it takes, and 1 while it holds its breath. */
  private get load(): number {
    return clamp01(this.t / (COURSE.charge - COURSE.hush));
  }
  private get hush(): number {
    const u = this.t - (COURSE.charge - COURSE.hush);
    return u < 0 || this.t >= COURSE.charge ? 0 : smooth(u / 0.12);
  }
  private get out(): number {
    const on = this.t - COURSE.charge;
    return on < 0 || on > COURSE.sweep + FADE ? 0 : smooth(on / RISE) * (1 - smooth((on - COURSE.sweep) / FADE));
  }
  /** The lamps of the base sink while it charges, are almost out in the silence, and come back as it dies away. */
  get dim(): number {
    const { t, load } = this, end = COURSE.charge + COURSE.sweep;
    if (t < COURSE.charge) return 0.7 * load ** 1.2 + 0.22 * this.hush + 0.05 * load * Math.sin(t * 5.1) * Math.sin(t * 3.3);
    if (t < end) return 0.72 + 0.04 * Math.sin(t * 7);
    return 0.72 * (1 - smooth((t - end) / COURSE.groan));
  }

  /** How bright the foot of its lines is. */
  get foot(): number {
    return 0.12 + 0.9 * this.load * (this.t < COURSE.charge ? 1 - 0.8 * this.hush : Math.exp(-Math.max(0, this.t - COURSE.charge - COURSE.sweep) * 1.2)) + 1.3 * this.out;
  }

  /** Where on the ground the line runs, 0-1. */
  private way(s: number, out: { x: number; y: number }): void {
    const a = -Math.PI / 2 + mix(PATH.from, PATH.to, s) + 0.02 * Math.sin(s * 9), d = mix(PATH.near, PATH.far, s ** 1.12) + 0.05 * Math.sin(s * 13 + 1);
    out.x = this.x + Math.cos(a) * d;
    out.y = this.y + Math.sin(a) * d;
  }

  update(dt: number, now: number, board: Board, show: Show, body: Rig): void {
    const { range, ray, spot } = this;
    const { deck } = board.b;
    this.now = now;
    this.x = deck.x + AT.x;
    this.y = deck.y + AT.y;
    const was = this.t;
    this.t += dt;
    if (this.t >= LONG) {
      this.t -= LONG;
      this.lit = 0;
    }
    const { t, load, hush, out } = this;
    const on = t - COURSE.charge, end = on - COURSE.sweep;
    const s = clamp01((on - 0.25) / (COURSE.sweep - 0.25));
    // It turns to where it begins while it still charges, slowly, and holds still.
    this.way(s, spot);
    const straight = -Math.PI / 2;
    const toward = Math.atan2(spot.y - this.y, spot.x - this.x);
    this.aim = mix(straight, toward, smooth((t - 3) / 2.6) * (1 - smooth((end - 2.4) / 3.4)));
    const shake = out > 0 ? 0.014 * Math.sin(now * 71) : load > 0.5 && t < COURSE.charge ? 0.006 * (load - 0.5) * 2 * (1 - hush) * Math.sin(now * 67) : 0;
    const kick = on < 0 ? 0 : 0.42 * (1 - Math.exp(-on * 22)) * (end < 0 ? 0.86 + 0.14 * Math.cos(on * 9) * Math.exp(-on * 3) : 0.86 * (1 - smooth((end - 0.7) / 2.4)));
    // Its shells open in two heavy pushes, and shut when it has cooled.
    const open = t < COURSE.charge ? 0.4 * smooth((t - 0.7) / 0.9) + 0.6 * smooth((t - 3.1) / 1.4) : 1 - smooth((end - 2.8) / 2.6);
    const heat = t < COURSE.charge ? load ** 1.25 : end < 0 ? 1 : Math.exp(-end * 0.75);
    const live = (0.93 + 0.07 * Math.sin(now * 19) * Math.sin(now * 31)) * (1 - 0.72 * hush);
    guns.poseGreat(body, { x: this.x, y: WALL_H, z: this.y, aim: this.aim, open, heat, kick: kick + shake, live, out });

    if (was < COURSE.charge && t >= COURSE.charge) {
      range.shove('wall', -Math.cos(toward), -Math.sin(toward));
      this.scorch.strike(now, spot.x, spot.y);
    }
    // A slow heavy tremor while it burns; before that the ground begins to stir.
    this.rumble -= dt;
    if (this.rumble < 0 && (out > 0.5 || (load > 0.75 && hush === 0 && t < COURSE.charge))) {
      const a = hash2(Math.floor(now * 3), 3, 7) * Math.PI * 2;
      range.shove(out > 0.5 ? 'lever' : 'mortar', Math.cos(a), Math.sin(a));
      this.rumble = 0.42;
    }
    ray.k = out;
    if (out > 0) {
      const { GREAT } = guns, front = GREAT.front - kick;
      ray.x = this.x + Math.cos(this.aim) * front;
      ray.y = this.y + Math.sin(this.aim) * front;
      ray.h = WALL_H + GREAT.up;
      ray.tx = spot.x;
      ray.ty = spot.y;
      ray.wide = 0.95;
      ray.at = 1.05;
      this.sweeps.shine(0, ray);
      this.scorch.touch(now, spot.x, spot.y, toward, out);
      this.kindle(s, now);
      this.burn(board, show, now);
    }
  }

  /** What lies dry beside its way is on fire before it comes. */
  private kindle(s: number, now: number): void {
    const n = 30;
    while (this.lit < n && this.lit / n < s + 0.16) {
      const i = this.lit++;
      this.way(Math.min(1, i / n + 0.05), _at);
      const a = hash2(i, 3, 67) * Math.PI * 2, d = 0.75 + 1.1 * hash2(i, 4, 67);
      this.scorch.kindle(now + 0.25 * hash2(i, 5, 67), _at.x + Math.cos(a) * d, _at.y + Math.sin(a) * d, 0.55 + 0.6 * hash2(i, 6, 67));
    }
  }

  private burn(board: Board, show: Show, now: number): void {
    const { spot, doomed } = this;
    for (let i = board.b.monsters.length - 1; i >= 0; i--) {
      const m = board.b.monsters[i];
      if (!m) continue;
      const v = show.monsters.get(m.id), x = v ? v.x : m.x + 0.5, y = v ? v.y : m.y + 0.5;
      const far = Math.hypot(x - spot.x, y - spot.y), since = doomed.get(m.id);
      const away = Math.atan2(y - spot.y, x - spot.x);
      if (since !== undefined) {
        if (now - since < BURNS.outline) continue;
        doomed.delete(m.id);
        this.scorch.ash(now, x, y, away);
        this.range.kill(m.id, { angle: away, thrown: 0, heat: 1, after: 0, ash: true });
      } else if (far < BURNS.ash) doomed.set(m.id, now);
      // Close by it is not burnt to nothing, but thrown, and singed.
      else if (far < BURNS.throws && hash2(m.id, 1, 71) < 0.8) this.range.kill(m.id, { angle: away, thrown: 1, heat: 0.9, after: 0 });
    }
  }

  light(rig: LightRig, calm: boolean): void {
    const { t, out } = this, soft = calm ? 0.45 : 1;
    const k = t < COURSE.charge ? this.load ** 2 * (1 - 0.8 * this.hush) : Math.exp(-Math.max(0, t - COURSE.charge - COURSE.sweep) * 0.9);
    rig.flash(this.x, WALL_H + 1.7, this.y, 5.5, out > 0 ? WHITE : HOT, (out > 0 ? 3.5 * out : 7 * k) * soft);
    // What lies glowing on the ground lights the smoke over it from below.
    const s = clamp01((t - COURSE.charge - 0.25) / (COURSE.sweep - 0.25));
    if (t > COURSE.charge) for (let i = 0; i < 4; i++) {
      const at = 0.1 + i * 0.27;
      if (s < at) break;
      this.way(at, _at);
      rig.flash(_at.x, 0.1, _at.y, 4.6, HOT, 15 * soft * Math.exp(-(t - COURSE.charge - at * COURSE.sweep) * 0.24));
    }
    // The mouth lights the whole base while it burns.
    if (out > 0) rig.flash(this.ray.x, WALL_H + 3, this.ray.y + 1.5, 13, WHITE, 13 * out * soft);
  }

  draw(b: Strokes, ribbons: Ribbons, calm: boolean): void {
    const { t, now, ray, load, hush, out } = this;
    const { x, y } = this;
    this.scorch.draw(b, now, calm);
    if (out > 0) {
      // The glow in the air round it: wide, and wider still.
      const k = out * (calm ? 0.6 : 1), end = 0.02;
      ribbons.put(LINE.shaft, ray.x, ray.h, ray.y, ray.tx, end, ray.ty, 4.4, 5.5, 0.17 * k, 0.19 * k, 0.22 * k, 0, 0, 31);
      ribbons.put(LINE.shaft, ray.x, ray.h, ray.y, ray.tx, end, ray.ty, 0.5, 0.6, 5 * k, 5 * k, 5 * k, 0, 0, 32);
      b.disc(ray.x, ray.h, ray.y, 2.6, 2.4 * k, 2.4 * k, 2.3 * k);
      b.disc(ray.tx, 0, ray.ty, 7, 0.42 * k, 0.41 * k, 0.38 * k);
    }
    if (t < COURSE.charge) {
      const pull = load * (1 - hush);
      // Power that is drawn along the lines: short, dull runs of light, closer and faster.
      const ox = x - AT.x, oy = y - AT.y;
      for (let r = 0; r < RUNS.length; r++) {
        const run = RUNS[r] as readonly (readonly [number, number])[];
        let long = 0;
        for (let i = 1; i < run.length; i++) long += Math.hypot(run[i]![0] - run[i - 1]![0], run[i]![1] - run[i - 1]![1]);
        for (let j = 0; j < 3; j++) {
          let d = ((0.5 * t + 0.13 * t * t + j / 3) % 1) * long;
          for (let i = 1; i < run.length; i++) {
            const [ax, ay] = run[i - 1] as readonly [number, number], [bx, by] = run[i] as readonly [number, number], l = Math.hypot(bx - ax, by - ay);
            if (d > l) {
              d -= l;
              continue;
            }
            const u = Math.max(0, d - 0.3) / l, v = d / l, c = 1.6 * pull;
            b.streak(ox + mix(ax, bx, u), 0.11, oy + mix(ay, by, u), ox + mix(ax, bx, v), 0.11, oy + mix(ay, by, v), 0.2, 2.2 * c, 0.8 * c, 0.2 * c);
            break;
          }
        }
      }
      // Dust and small stones on the wall and the floor stir, and lie still when it holds its breath.
      const stir = clamp01((load - 0.3) / 0.7);
      for (let i = 0; i < 34; i++) {
        const a = hash2(i, 1, 73) * Math.PI * 2, d = 1.55 + 1.7 * hash2(i, 2, 73), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        const floor = py < y - AT.y + 1 || px < x - AT.x + 1 ? WALL_H : 0;
        if (py < y - AT.y + 0.1 || px < x - AT.x + 0.1) continue;
        const beat = 0.55 + 0.4 * hash2(i, 3, 73), age = hush > 0 ? 5 : ((now + hash2(i, 4, 73)) % beat);
        b.fragment(px, floor, py, floor, i, 3, stir > hash2(i, 5, 73) ? age : 5, HOP);
        if (stir > 0.2) b.smoke(px, floor + 0.08 + age * 0.2, py, 0.16 + 0.4 * Math.min(1, age), DUST, 1, 0.22 * stir * (1 - hush) * Math.max(0, 1 - age / beat), i, i * 2, 0.3);
      }
      const c = load ** 4 * (1 - 0.85 * hush);
      b.disc(x, WALL_H + 0.9, y, 2.2, 0.5 * c, 0.2 * c, 0.07 * c);
    } else {
      // Dust shaken from the walls and the roof beams by the blow; and after it the hot body smokes.
      const on = t - COURSE.charge;
      if (on < 1.6) for (let i = 0; i < 40; i++) {
        const px = x - AT.x + 0.4 + 8.2 * hash2(i, 1, 79), py = y - AT.y + 0.4 + 8.2 * hash2(i, 2, 79), u = on / (0.8 + 0.8 * hash2(i, 3, 79));
        if (u < 1) b.smoke(px, 1.2 - 0.6 * u, py, 0.2 + 0.7 * u, DUST, 1, 0.3 * Math.min(1, u * 8) * (1 - u), i, i * 2, 0.4);
      }
      const end = on - COURSE.sweep;
      if (end > 0) for (let i = 0; i < 16; i++) {
        const u = ((now * 0.55 + i / 16) % 1), k = Math.exp(-end * 0.5);
        const a = this.aim, along = (hash2(i, 1, 83) - 0.5) * 1.7, side = (hash2(i, 2, 83) - 0.5) * 0.8;
        b.smoke(x + Math.cos(a) * along - Math.sin(a) * side + u * 0.5, WALL_H + 0.8 + u * 1.2, y + Math.sin(a) * along + Math.cos(a) * side - u * 0.4, 0.25 + 0.9 * u, STEAM, 1, 0.3 * k * Math.min(1, u * 5) * (1 - u), i, i, 0.5);
      }
    }
  }
}
const _at = { x: 0, y: 0 };
const DUST: [number, number, number] = [0.5, 0.43, 0.35];
const STEAM: [number, number, number] = [0.6, 0.58, 0.55];
