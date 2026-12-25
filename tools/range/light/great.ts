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

/** Seconds. `hush` = the breath of silence at the end of the charge; `groan` = how long it dies away; `after` = how long the eye still sees the beam. */
export const COURSE = { charge: 6, short: 2.4, hush: 0.12, sweep: 5, groan: 3.5, rest: 26, after: 0.15 } as const;
const RISE = 0.05;
const FADE = 0.035;
type Spot = readonly [number, number];
interface Arc { far: number; half: number; mid: number }
/** Whoever is still on the way will be elsewhere when the light comes: he counts for less than one who presses at the wall. */
const PRESS = { within: 2.6, others: 0.3 };
/** Seconds between two looks at the crowd, the last one so long before the shot; a new way must be better by this factor. */
const AIMS = { every: 0.3, last: 0.8, better: 1.15 };
/** Tiles from the wall's outer face to a straight cut, the nearest and the farthest. */
const CUT = { least: 0.85, most: 5 };
/** Tiles the line is long, whatever arc it takes; how far out it may lie, from the wall's outer face and from its axis. */
const LINE_LONG = 8.3;
const REACH = { least: 3.4, most: 8.6, clear: 0.7 };
export interface Plan {
  /** Its middle, in tiles from the corner of the base; and the prisms it shoots over, if it has no free line over the wall. */
  at: { x: number; y: number };
  prisms: readonly { x: number; y: number }[];
  /** The line on the ground is an arc round the last of them (or the gun): how far out, half its angle, and which way its middle lies. */
  arc: Arc;
  /** From the generator and from the bank of capacitors to its foot. */
  runs: readonly (readonly Spot[])[];
  bank: { x: number; y: number; yaw: number };
  /** Which body: the gun with shells, the furnace with twelve ports, the open mirror. */
  body: 0 | 1 | 2;
}
export const PLANS: readonly Plan[] = [
  {
    at: { x: 4.5, y: 1.5 }, prisms: [], arc: { far: 4.7, half: 0.88, mid: -Math.PI / 2 },
    runs: [[[6.0, 3.7], [6.5, 3.7], [6.5, 2.3], [6.0, 2.3]], [[1.6, 3.0], [1.6, 2.3], [3.0, 2.3]]], bank: { x: 1.6, y: 4.0, yaw: Math.PI / 2 }, body: 0,
  },
  {
    at: { x: 1.5, y: 6.5 }, prisms: [{ x: 4.5, y: 0.5 }], arc: { far: 4.1, half: 0.95, mid: -Math.PI / 2 },
    runs: [[[3.6, 6.05], [3.6, 6.4], [3.0, 6.4]], [[4.1, 7.35], [3.0, 7.35]]], bank: { x: 5.0, y: 7.45, yaw: 0 }, body: 0,
  },
  {
    // A large base, three by three modules: the outer wall lies farther off than one stretch of the beam may be long.
    at: { x: 1.5, y: 6.5 }, prisms: [{ x: 4.5, y: -8.5 }, { x: -4.5, y: -17.5 }], arc: { far: 4.1, half: 0.95, mid: -Math.PI / 2 },
    runs: [[[3.6, 6.05], [3.6, 6.4], [3.0, 6.4]], [[4.1, 7.35], [3.0, 7.35]]], bank: { x: 5.0, y: 7.45, yaw: 0 }, body: 0,
  },
];
const HERE = PLANS[0] as Plan;
/** Two more bodies, to be seen as pictures. */
export const OTHERS: readonly Plan[] = [{ ...HERE, body: 1 }, { ...HERE, body: 2 }];
/** They were drawn for two by two tiles. */
const GROWN = 1.5;
const BURNS = { ash: 0.95, throws: 1.8, outline: 0.42 };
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
  private readonly ray: Ray = { x: 0, h: 0, y: 0, tx: 0, ty: 0, wide: 0, at: 0, k: 0, razor: true };
  private readonly spot = { x: 0, y: 0 };
  private readonly mouth = { x: 0, y: 0, h: 0 };
  private lit = 0;
  private rumble = 0;
  private x = 0;
  private y = 0;
  /** Where the light leaves for the ground: the gun itself, or the prism. */
  private readonly from = { x: 0, y: 0 };
  private readonly deck = { x: 0, y: 0 };
  private turned = 0;
  plan: Plan = PLANS[0] as Plan;
  /** The arc it has chosen, and whether it runs the other way round; or a straight cut: `far` = to its middle, `half` = tiles. */
  private readonly arc = { far: 0, half: 0, mid: 0, way: 1, straight: false };
  private look = 0;
  private held = -Math.PI / 2;
  /** Seconds it charges: the long course, or the short one of a gun whose capacitors are full. */
  charge: number = COURSE.charge;

  constructor(private readonly range: Range, private readonly sweeps: Sweeps) {}

  get course(): number {
    return this.charge + COURSE.sweep + COURSE.rest;
  }
  begin(at: number): void {
    this.t = at;
    Object.assign(this.arc, this.plan.arc, { straight: false });
    this.look = 0;
    this.lit = 0;
    this.doomed.clear();
    this.scorch.clear();
  }
  fire(): void {
    if (this.t > this.charge + COURSE.sweep || this.t < this.charge - 2) this.t = this.charge - 2;
  }

  /** 0-1: how much it takes, and 1 while it holds its breath. */
  private get load(): number {
    return clamp01(this.t / (this.charge - COURSE.hush));
  }
  private get hush(): number {
    const u = this.t - (this.charge - COURSE.hush);
    return u < 0 || this.t >= this.charge ? 0 : smooth(u / 0.03);
  }
  private get out(): number {
    const on = this.t - this.charge;
    return on < 0 || on > COURSE.sweep + FADE ? 0 : smooth(on / RISE) * (1 - smooth((on - COURSE.sweep) / FADE));
  }
  /** The lamps of the base sink while it charges, are almost out in the silence, and come back as it dies away. */
  get dim(): number {
    const { t, load } = this, end = this.charge + COURSE.sweep;
    if (t < this.charge) return 0.86 * load ** 1.1 + 0.1 * this.hush + 0.04 * load * Math.sin(t * 5.1) * Math.sin(t * 3.3);
    // The blow sets the lamps swinging.
    const on = t - this.charge;
    if (t < end) return 0.66 + 0.22 * Math.exp(-on * 0.9) * Math.sin(on * 6.5) + 0.03 * Math.sin(t * 7);
    return 0.66 * (1 - smooth((t - end) / COURSE.groan));
  }

  /** How bright the foot of its lines is. */
  get foot(): number {
    return 0.12 + 0.9 * this.load * (this.t < this.charge ? 1 - 0.8 * this.hush : Math.exp(-Math.max(0, this.t - this.charge - COURSE.sweep) * 1.2)) + 1.3 * this.out;
  }

  /** 0-1: how hot the lines are, all along: white at the end of the charge. */
  get wire(): number {
    const end = this.t - this.charge - COURSE.sweep;
    return this.t < this.charge ? this.load ** 2.4 : end < 0 ? 0.9 : 0.9 * Math.exp(-end * 1.1);
  }

  /** Where on the ground the line runs, 0-1. */
  private way(s: number, out: { x: number; y: number }): void {
    const { far, half, mid, way, straight } = this.arc, off = mix(-half, half, s) * way;
    const a = straight ? mid + Math.atan2(off, far) : mid + off, d = straight ? Math.hypot(far, off) : far;
    out.x = this.from.x + Math.cos(a) * d;
    out.y = this.from.y + Math.sin(a) * d;
  }

  /** Tries arcs about its axis and takes the one that burns the most; none that touches the wall. */
  private choose(board: Board, show: Show): void {
    const { arc, from, plan } = this, { box } = board.d, { mid } = plan.arc;
    const worth = (x: number, y: number): number => {
      const out = Math.max(box.x - x, x - box.x - box.w, box.y - y, y - box.y - box.h);
      return out < PRESS.within ? 1 : PRESS.others;
    };
    // What the way it holds would burn now: another one must be clearly better.
    let best = -1;
    if (this.look > 0) {
      best = 0;
      const { far, half, mid: a, straight } = arc;
      for (const m of board.b.monsters) {
        const v = show.monsters.get(m.id), x = v ? v.x : m.x + 0.5, y = v ? v.y : m.y + 0.5, dx = x - from.x, dy = y - from.y, off = Math.atan2(dy, dx) - a;
        const on = straight
          ? Math.abs(dx * Math.cos(a) + dy * Math.sin(a) - far) < BURNS.ash && Math.abs(dx * Math.sin(a) - dy * Math.cos(a)) < half
          : Math.abs(Math.hypot(dx, dy) - far) < BURNS.ash && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < half;
        if (on) best += worth(x, y);
      }
      best *= AIMS.better;
    }
    for (let far = REACH.least; far <= REACH.most; far += 0.35) {
      const half = Math.min(1.05, LINE_LONG / 2 / far);
      for (let turn = -0.6; turn <= 0.61; turn += 0.1) {
        const a = mid + turn;
        let clear = true;
        for (const end of [a - half, a + half]) {
          const x = from.x + Math.cos(end) * far - box.x, y = from.y + Math.sin(end) * far - box.y;
          if (x > -REACH.clear && y > -REACH.clear && x < box.w + REACH.clear && y < box.h + REACH.clear) clear = false;
        }
        if (!clear) continue;
        let n = 0;
        for (const m of board.b.monsters) {
          const v = show.monsters.get(m.id), dx = (v ? v.x : m.x + 0.5) - from.x, dy = (v ? v.y : m.y + 0.5) - from.y, off = Math.atan2(dy, dx) - a;
          if (Math.abs(Math.hypot(dx, dy) - far) < BURNS.ash && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < half) n += worth(dx + from.x, dy + from.y);
        }
        n -= Math.abs(turn) * 0.5;
        if (n > best) {
          best = n;
          [arc.far, arc.half, arc.mid, arc.straight] = [far, half, a, false];
        }
      }
    }
    // Straight along the wall, close to it: what an arc about the gun can never reach.
    const [nx, ny] = [Math.round(Math.cos(mid)), Math.round(Math.sin(mid))];
    const face = nx !== 0 ? (nx > 0 ? box.x + box.w - from.x : from.x - box.x) : ny > 0 ? box.y + box.h - from.y : from.y - box.y;
    for (let out = CUT.least; out <= CUT.most; out += 0.3) {
      const far = face + out;
      let n = 0;
      for (const m of board.b.monsters) {
        const v = show.monsters.get(m.id), dx = (v ? v.x : m.x + 0.5) - from.x, dy = (v ? v.y : m.y + 0.5) - from.y;
        if (Math.abs(dx * nx + dy * ny - far) < BURNS.ash && Math.abs(dx * ny - dy * nx) < LINE_LONG / 2) n += worth(dx + from.x, dy + from.y);
      }
      if (n > best) {
        best = n;
        [arc.far, arc.half, arc.mid, arc.straight] = [far, LINE_LONG / 2, Math.atan2(ny, nx), true];
      }
    }
    this.look = this.t + AIMS.every;
  }

  update(dt: number, now: number, board: Board, show: Show, bodies: readonly [Rig, Rig, Rig], glass: Rig): void {
    const { range, ray, spot } = this;
    const { deck } = board.b;
    this.now = now;
    const { at, prisms } = this.plan, prism = prisms[prisms.length - 1];
    [this.deck.x, this.deck.y] = [deck.x, deck.y];
    this.x = deck.x + at.x;
    this.y = deck.y + at.y;
    this.from.x = deck.x + (prism ?? at).x;
    this.from.y = deck.y + (prism ?? at).y;
    const was = this.t;
    this.t += dt;
    if (this.t >= this.course) {
      this.t -= this.course;
      this.look = 0;
      this.lit = 0;
    }
    const { t, load, hush, out } = this;
    const on = t - this.charge, end = on - COURSE.sweep;
    const s = clamp01((on - 0.25) / (COURSE.sweep - 0.25));
    // It keeps looking for the thickest of the crowd until shortly before the shot.
    if (t > this.look && t / this.charge > 0.5 && t < this.charge - Math.min(AIMS.last, this.charge * 0.25)) this.choose(board, show);
    // It turns to where it begins while it still charges, slowly, and holds still.
    this.way(s, spot);
    const straight = this.plan.arc.mid;
    const aimed = Math.atan2(spot.y - this.from.y, spot.x - this.from.x);
    // Heavy: it swings over to a new aim, and follows the light exactly once it burns.
    this.held = on >= 0 ? aimed : this.held + Math.atan2(Math.sin(aimed - this.held), Math.cos(aimed - this.held)) * (1 - Math.exp(-dt * 7));
    const toward = this.held;
    const first = prisms[0];
    const look = first ? Math.atan2(first.y - at.y, first.x - at.x) : toward, u = t / this.charge;
    const ready = smooth((u - 0.57) / 0.33) * (1 - smooth((end - 2.4) / 3.4));
    this.aim = mix(straight, look, ready);
    this.turned = mix(straight, toward, ready);
    for (let i = 0; i < prisms.length; i++) {
      const p = prisms[i] as { x: number; y: number }, next = prisms[i + 1];
      guns.posePrism(glass, { x: deck.x + p.x, y: WALL_H, z: deck.y + p.y, aim: next ? Math.atan2(next.y - p.y, next.x - p.x) : this.turned, out });
    }
    const shake = out > 0 ? 0.014 * Math.sin(now * 71) : load > 0.5 && t < this.charge ? 0.006 * (load - 0.5) * 2 * (1 - hush) * Math.sin(now * 67) : 0;
    const kick = on < 0 ? 0 : (1 - Math.exp(-on * 24)) * (end < 0 ? 0.5 + 0.16 * Math.cos(on * 9) * Math.exp(-on * 2.6) : 0.5 * (1 - smooth((end - 0.6) / 2.4)));
    // Its shells open in two heavy pushes, and shut when it has cooled.
    const open = t < this.charge ? 0.4 * smooth((u - 0.08) / 0.14) + 0.6 * smooth((u - 0.44) / 0.2) : 1 - smooth((end - 3.4) / 2.6);
    const heat = t < this.charge ? load ** 1.25 : end < 0 ? 1 : 0.72 * Math.exp(-end * 0.42);
    const live = (0.93 + 0.07 * Math.sin(now * 19) * Math.sin(now * 31)) * (1 - 0.6 * hush);
    const which = this.plan.body;
    if (which > 0) {
      const at = { x: this.x, y: WALL_H, z: this.y, aim: this.aim, fill: t < this.charge ? load : heat, live, out, scale: GROWN };
      if (which === 1) guns.posePot(bodies[1], at);
      else guns.poseDish(bodies[2], at);
    } else guns.poseGreat(bodies[0], { x: this.x, y: WALL_H, z: this.y, aim: this.aim, open, heat, kick: kick + shake, live, out });

    if (was < this.charge && t >= this.charge) {
      range.shove('wall', -Math.cos(look), -Math.sin(look));
      this.scorch.strike(now, spot.x, spot.y);
      // Everyone on board flinches, and the outer walls feel it.
      for (const o of board.b.otters) {
        const v = show.otters.get(o.id);
        if (v) v.hurt = 1;
      }
    }
    // A slow heavy tremor while it burns; before that the ground begins to stir.
    this.rumble -= dt;
    if (this.rumble < 0 && (out > 0.5 || (load > 0.75 && hush === 0 && t < this.charge))) {
      const a = hash2(Math.floor(now * 3), 3, 7) * Math.PI * 2;
      range.shove(out > 0.5 ? 'lever' : 'mortar', Math.cos(a), Math.sin(a));
      this.rumble = 0.42;
    }
    ray.k = out;
    if (out > 0) {
      const own = [guns.GREAT, guns.POT, guns.DISH][which] as { front: number; up: number }, grown = which ? GROWN : 1, front = own.front * grown - (which ? 0 : kick);
      this.mouth.x = ray.x = this.x + Math.cos(this.aim) * front;
      this.mouth.y = ray.y = this.y + Math.sin(this.aim) * front;
      this.mouth.h = ray.h = WALL_H + own.up * grown;
      if (prism) {
        ray.x = this.from.x + Math.cos(this.turned) * guns.PRISM.front;
        ray.y = this.from.y + Math.sin(this.turned) * guns.PRISM.front;
        ray.h = WALL_H + guns.PRISM.up;
      }
      ray.tx = spot.x;
      ray.ty = spot.y;
      ray.wide = 0.9;
      ray.at = 1;
      this.sweeps.shine(0, ray);
      // Back over where it has been: across the ray, against the way it goes.
      this.scorch.touch(now, spot.x, spot.y, toward - (Math.PI / 2) * this.arc.way, out);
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
        // For a moment only a black outline in the white.
        if (v) v.heat = 0.5;
        if (now - since < BURNS.outline) continue;
        doomed.delete(m.id);
        this.scorch.ash(now, x, y, away);
        this.range.kill(m.id, { angle: away, thrown: 0, heat: 1, after: 0, ash: true });
        continue;
      }
      if (far < BURNS.ash) doomed.set(m.id, now);
      else if (far < BURNS.throws) {
        // Beside its way they are not burnt to nothing, but thrown, and singed. Who stands in its way waits for it.
        const { arc, from } = this, beside = Math.abs((arc.straight ? (x - from.x) * Math.cos(arc.mid) + (y - from.y) * Math.sin(arc.mid) : Math.hypot(x - from.x, y - from.y)) - arc.far);
        if (beside > BURNS.ash && hash2(m.id, 1, 71) < 0.75) this.range.kill(m.id, { angle: away, thrown: 1, heat: 0.9, after: 0 });
      }
    }
  }

  light(rig: LightRig, calm: boolean): void {
    const { t, out } = this, soft = calm ? 0.45 : 1;
    const k = t < this.charge ? this.load ** 2 * (1 - 0.8 * this.hush) : Math.exp(-Math.max(0, t - this.charge - COURSE.sweep) * 0.9);
    rig.flash(this.x, WALL_H + 1.7, this.y, 5.5, out > 0 ? WHITE : HOT, (out > 0 ? 3.5 * out : 7 * k) * soft);
    // What lies glowing on the ground lights the smoke over it from below.
    const s = clamp01((t - this.charge - 0.25) / (COURSE.sweep - 0.25));
    if (t > this.charge) for (let i = 0; i < 4; i++) {
      const at = 0.1 + i * 0.27;
      if (s < at) break;
      this.way(at, _at);
      rig.flash(_at.x, 0.1, _at.y, 4.6, HOT, 15 * soft * Math.exp(-(t - this.charge - at * COURSE.sweep) * 0.24));
    }
    // The mouth lights the whole base while it burns.
    if (out > 0) {
      const { prisms } = this.plan, { deck } = this;
      rig.flash(this.mouth.x, WALL_H + 3, this.mouth.y + (prisms.length > 0 ? 0 : 1.5), 13, WHITE, 13 * out * soft);
      let ax = this.mouth.x, ay = this.mouth.y;
      for (const p of prisms) {
        const [px, py] = [deck.x + p.x, deck.y + p.y];
        rig.flash((ax + px) / 2, WALL_H + 2.2, (ay + py) / 2, 8, WHITE, 10 * out * soft);
        rig.flash(px, WALL_H + 1.8, py, 6, WHITE, 9 * out * soft);
        [ax, ay] = [px, py];
      }
    }
  }

  draw(b: Strokes, ribbons: Ribbons, calm: boolean): void {
    const { t, now, ray, load, hush, out } = this;
    const { x, y } = this, { x: ox, y: oy } = this.deck;
    this.scorch.draw(b, now, calm);
    const { prisms } = this.plan, since = t - this.charge, late = since - COURSE.sweep - FADE;
    // When it has gone the eye still sees it for a moment.
    const ghost = late > -FADE && late < COURSE.after ? 0.16 * (1 - Math.max(0, late) / COURSE.after) ** 1.5 : 0;
    if (out > 0 || ghost > 0) {
      const k = out * (calm ? 0.6 : 1), g = Math.max(ghost, 0);
      if (g > 0) ribbons.put(LINE.shaft, ray.x, ray.h, ray.y, ray.tx, 0, ray.ty, 0.3, 0.3, 9 * g, 9 * g, 9 * g, 0, 0, 36);
      let ax = this.mouth.x, ay = this.mouth.y, ah = this.mouth.h;
      for (let i = 0; i < prisms.length; i++) {
        const p = prisms[i] as { x: number; y: number }, px = ox + p.x, py = oy + p.y, h = WALL_H + guns.PRISM.up;
        // High over the heads of everyone, from the gun to the lens and on to the next.
        if (out > 0) ribbons.put(LINE.razor, ax, ah, ay, px, h, py, 0.9, 0.9, k, k, k, 0.5, 0, 40 + i);
        if (g > 0) ribbons.put(LINE.shaft, ax, ah, ay, px, h, py, 0.3, 0.3, 9 * g, 9 * g, 9 * g, 0, 0, 46 + i);
        // The lens flashes as the light reaches it, and shines from then on.
        const flash = Math.exp(-Math.max(0, since - 0.05 * i) * 9) * (calm ? 0.3 : 1);
        b.disc(px, h, py, 1.1 + 1.3 * flash, (0.9 + 3.5 * flash) * k, (0.9 + 3.5 * flash) * k, (0.87 + 3.4 * flash) * k);
        [ax, ay, ah] = [px, py, h];
      }
      b.disc(this.mouth.x, this.mouth.h, this.mouth.y, 1.2, 1.7 * k, 1.7 * k, 1.66 * k);
      b.disc(ray.tx, 0, ray.ty, 6, 0.4 * k, 0.4 * k, 0.38 * k);
    }
    if (t < this.charge) {
      const pull = load * (1 - hush);
      // Power that is drawn along the lines: short, dull runs of light, closer and faster.
      const { runs } = this.plan;
      for (let r = 0; r < runs.length; r++) {
        const run = runs[r] as readonly Spot[];
        let long = 0;
        for (let i = 1; i < run.length; i++) long += Math.hypot(run[i]![0] - run[i - 1]![0], run[i]![1] - run[i - 1]![1]);
        for (let j = 0; j < 3; j++) {
          let d = ((3.2 * (t / this.charge) + 5 * (t / this.charge) ** 2 + j / 3) % 1) * long;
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
        const floor = py < oy + 1 || px < ox + 1 || py > oy + 8 || px > ox + 8 ? WALL_H : 0;
        if (py < oy + 0.1 || px < ox + 0.1 || py > oy + 8.9 || px > ox + 8.9) continue;
        const beat = 0.55 + 0.4 * hash2(i, 3, 73), age = hush > 0 ? 5 : ((now + hash2(i, 4, 73)) % beat);
        b.fragment(px, floor, py, floor, i, 3, stir > hash2(i, 5, 73) ? age : 5, HOP);
        if (stir > 0.2) b.smoke(px, floor + 0.08 + age * 0.2, py, 0.16 + 0.4 * Math.min(1, age), DUST, 1, 0.22 * stir * (1 - hush) * Math.max(0, 1 - age / beat), i, i * 2, 0.3);
      }
      const c = load ** 4 * (1 - 0.85 * hush);
      b.disc(x, WALL_H + 0.9, y, 2.2, 0.5 * c, 0.2 * c, 0.07 * c);
    } else {
      // Dust shaken from the walls and the roof beams by the blow; and after it the hot body smokes.
      const on = t - this.charge;
      if (on < 1.6) for (let i = 0; i < 40; i++) {
        const px = ox + 0.4 + 8.2 * hash2(i, 1, 79), py = oy + 0.4 + 8.2 * hash2(i, 2, 79), u = on / (0.8 + 0.8 * hash2(i, 3, 79));
        if (u < 1) b.smoke(px, 1.2 - 0.6 * u, py, 0.2 + 0.7 * u, DUST, 1, 0.3 * Math.min(1, u * 8) * (1 - u), i, i * 2, 0.4);
      }
      const end = on - COURSE.sweep;
      if (end > 0) {
        const [ca, sa] = [Math.cos(this.aim), Math.sin(this.aim)];
        // Steam blows out of both flanks of the breech, hard at first, and rises from the coils.
        for (let i = 0; i < 44; i++) {
          const u = (now * 1.1 + i / 44) % 1, side = i % 2 ? 1 : -1, k = Math.exp(-Math.max(0, end - 0.9) * 0.9) * smooth(end / 0.12), far = 0.7 + 2.3 * (1 - (1 - u) ** 2) * (0.6 + 0.4 * k), back = -0.7 + (hash2(i, 1, 85) - 0.5) * 0.3 - u * 0.5 * hash2(i, 2, 85);
          b.smoke(x + ca * back - sa * side * far, WALL_H + 0.5 + u * 0.9, y + sa * back + ca * side * far, 0.22 + 0.95 * u, STEAM, 1, 0.5 * k * Math.min(1, u * 9) * (1 - u), i, i * 1.7, 0.6);
        }
        for (let i = 0; i < 16; i++) {
          const u = (now * 0.55 + i / 16) % 1, k = Math.exp(-end * 0.3), along = (hash2(i, 1, 83) - 0.5) * 1.7, side = (hash2(i, 2, 83) - 0.5) * 0.6;
          b.smoke(x + ca * along - sa * side + u * 0.5, WALL_H + 0.8 + u * 1.2, y + sa * along + ca * side - u * 0.4, 0.25 + 0.9 * u, STEAM, 1, 0.26 * k * Math.min(1, u * 5) * (1 - u), i, i, 0.5);
        }
      }
    }
  }
}
const _at = { x: 0, y: 0 };
const DUST: [number, number, number] = [0.5, 0.43, 0.35];
const STEAM: [number, number, number] = [0.6, 0.58, 0.55];
