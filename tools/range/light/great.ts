/**
 * The great white beam and its whole course: it charges, holds its breath, strikes one round place, pours into it for five
 * seconds, swells once more and snaps off. For looking only; every number is [Claude, for testing].
 */
import * as THREE from 'three';
import type { Board } from '../../../src/sim/battle/battle';
import type { Show } from '../../../src/ui/show';
import { GROUND_Y, WALL_H } from '../../../src/ui/look/dims';
import { Pillar, type Standing } from '../../../src/ui/look/fx/pillar';
import { Scorch } from '../../../src/ui/look/fx/scorch';
import { LINE, type Ribbons } from '../../../src/ui/look/fx/ribbon';
import type { Ray } from '../../../src/ui/look/fx/sweep';
import type { LightRig } from '../../../src/ui/look/lights';
import type { Vec3 } from '../../../src/ui/look/gl/geo';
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
/** Tiles across of the round place it burns: three sizes to compare. */
export const SIZES = [7, 5, 9] as const;
/** Seconds between two looks at the crowd, the last one so long before the shot; a new place must be better by this factor. */
const AIMS = { every: 0.3, last: 0.8, better: 1.15 };
/** Tiles from the wall to the rim of the place, at the least; and how far out and aside its middle may lie. */
const PLACE = { clear: 1.3, out: 8, side: 6 };
/** Whoever is still on the way will be elsewhere when the light comes: he counts for less than one who presses at the wall. */
const PRESS = { within: 3, others: 0.45 };
/** Seconds into the burning when it swells for the last blow; when it begins to thin. */
const LAST_BLOW = 4.35;
const THINS = 4.8;
export interface Plan {
  /** Its middle, in tiles from the corner of the base; and the prisms it shoots over, if it has no free line over the wall. */
  at: { x: number; y: number };
  prisms: readonly { x: number; y: number }[];
  /** From the generator and from the bank of capacitors to its foot. */
  runs: readonly (readonly Spot[])[];
  bank: { x: number; y: number; yaw: number };
  /** Which body: the gun with shells, the furnace with twelve ports, the open mirror. */
  body: 0 | 1 | 2;
}
export const PLANS: readonly Plan[] = [
  {
    at: { x: 4.5, y: 1.5 }, prisms: [],
    runs: [[[6.0, 3.7], [6.5, 3.7], [6.5, 2.3], [6.0, 2.3]], [[1.6, 3.0], [1.6, 2.3], [3.0, 2.3]]], bank: { x: 1.6, y: 4.0, yaw: Math.PI / 2 }, body: 0,
  },
  {
    at: { x: 1.5, y: 6.5 }, prisms: [{ x: 4.5, y: 0.5 }],
    runs: [[[3.6, 6.05], [3.6, 6.4], [3.0, 6.4]], [[4.1, 7.35], [3.0, 7.35]]], bank: { x: 5.0, y: 7.45, yaw: 0 }, body: 0,
  },
  {
    // A large base, three by three modules: the outer wall lies farther off than one stretch of the beam may be long.
    at: { x: 1.5, y: 6.5 }, prisms: [{ x: 4.5, y: -8.5 }, { x: -4.5, y: -17.5 }],
    runs: [[[3.6, 6.05], [3.6, 6.4], [3.0, 6.4]], [[4.1, 7.35], [3.0, 7.35]]], bank: { x: 5.0, y: 7.45, yaw: 0 }, body: 0,
  },
];
const HERE = PLANS[0] as Plan;
/** Two more bodies, to be seen as pictures. */
export const OTHERS: readonly Plan[] = [{ ...HERE, body: 1 }, { ...HERE, body: 2 }];
/** They were drawn for two by two tiles. */
const GROWN = 1.5;
const EARTH: Burst = { out: [4, 13], up: [2.5, 8.5], size: [0.08, 0.34], life: 2.4, hot: 0.4, glow: 0.8, color: [0.3, 0.22, 0.15], tone: [0.5, 1.2], from: 0.5 };
const SPIT: Burst = { out: [2, 8], up: [2.2, 6.5], size: [0.05, 0.17], life: 1.3, hot: 1, glow: 1.2, color: [0.06, 0.05, 0.045], tone: [0.7, 1.4], from: 0.35 };
const REEK: Vec3 = [0.3, 0.26, 0.235];
/** Seconds until the blow reaches somebody so far from the rim. */
const reached = (rim: number): number => (rim <= 0 ? 0 : -Math.log(Math.max(0.02, 1 - rim / 17)) / 2.3);
const HOT = new THREE.Color(1, 0.36, 0.1);
const WARM = new THREE.Color(1, 0.95, 0.86);
const GOLD = new THREE.Color(1, 0.76, 0.42);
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
  private day = 0;
  plan: Plan = PLANS[0] as Plan;
  /** The round place it has chosen. */
  readonly place = { x: 0, y: 0 };
  size: number = SIZES[0];
  readonly standing: Standing = { x: 0, y: 0, radius: 3.5, wide: 0, k: 0, solid: 0, on: -1, off: -1 };
  private look = 0;
  private held = -Math.PI / 2;
  /** Seconds it charges: the long course, or the short one of a gun whose capacitors are full. */
  charge: number = COURSE.charge;

  private readonly pillar: Pillar;

  constructor(private readonly range: Range) {
    this.pillar = new Pillar(range.scene);
  }
  /** 0-1: how much the eye closes before it, and how hot the air over the ground is. */
  get glare(): number {
    return Math.min(1, this.standing.k);
  }
  get shimmer(): number {
    return this.standing.on < 0 ? 0 : this.standing.off < 0 ? 1 : Math.exp(-this.standing.off * 0.3);
  }
  hide(): void {
    this.pillar.hide();
  }
  dispose(): void {
    this.pillar.dispose();
  }

  get course(): number {
    return this.charge + COURSE.sweep + COURSE.rest;
  }
  begin(at: number): void {
    this.t = at;
    this.look = 0;
    this.lit = 0;
    this.doomed.clear();
    this.scorch.clear();
    this.standing.on = this.standing.off = -1;
    this.pillar.hide();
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

  /** Tries round places before the wall and takes the one with the most in it. */
  private choose(board: Board, show: Show): void {
    const { place } = this, { box } = board.d, R = this.size / 2;
    const count = (x: number, y: number): number => {
      let n = 0;
      for (const m of board.b.monsters) {
        const v = show.monsters.get(m.id), mx = v ? v.x : m.x + 0.5, my = v ? v.y : m.y + 0.5;
        if (Math.hypot(mx - x, my - y) < R) n += box.y - my < PRESS.within ? 1 : PRESS.others;
      }
      return n;
    };
    // Not where rocks stand, for the sake of the picture.
    const rocks = (x: number, y: number): number => {
      let n = 0;
      for (let ty = Math.floor(y - R); ty < y + R; ty++) for (let tx = Math.floor(x - R); tx < x + R; tx++) if ((board.d.land[ty * board.d.width + tx] ?? 0) > 0) n += 9;
      return n;
    };
    let best = this.look > 0 ? count(place.x, place.y) * AIMS.better : -1;
    for (let out = 0; out <= PLACE.out; out += 0.5) for (let side = -PLACE.side; side <= PLACE.side; side += 0.5) {
      const x = this.from.x + side, y = box.y - PLACE.clear - R - out, n = count(x, y) - 0.05 * Math.abs(side) - 0.1 * out - rocks(x, y);
      if (n > best) {
        best = n;
        [place.x, place.y] = [x, y];
      }
    }
    this.look = this.t + AIMS.every;
  }

  update(dt: number, now: number, board: Board, show: Show, bodies: readonly [Rig, Rig, Rig], glass: Rig): void {
    const { range, ray, spot } = this;
    const { deck } = board.b;
    this.now = now;
    this.day = show.daylight * (1 - show.gloom);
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
    // It keeps looking for the thickest of the crowd until shortly before the shot.
    if (t > this.look && t / this.charge > 0.5 && t < this.charge - Math.min(AIMS.last, this.charge * 0.25)) this.choose(board, show);
    // It turns to where it begins while it still charges, slowly, and holds still.
    if (this.look === 0) [this.place.x, this.place.y] = [this.from.x, board.d.box.y - PLACE.clear - this.size / 2 - 1.5];
    [spot.x, spot.y] = [this.place.x, this.place.y];
    const straight = -Math.PI / 2;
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
    this.stand(on, show);
    this.burn(board, show, now);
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
    }
  }

  /** The pillar: there at once at full strength, soft waves while it pours, one swelling at the end, then a thread. */
  private stand(on: number, show: Show, calm = false): void {
    const { standing: s, spot, now } = this, end = on - COURSE.sweep;
    Object.assign(s, { x: spot.x, y: spot.y, radius: this.size / 2, on, off: end });
    const swell = on < LAST_BLOW ? 0 : Math.sin(Math.PI * clamp01((on - LAST_BLOW) / (THINS + 0.12 - LAST_BLOW)));
    const thin = smooth((on - THINS) / (COURSE.sweep - THINS));
    s.wide = (smooth(on / 0.045) + 0.06 * Math.exp(-on * 5) * Math.sin(on * 30) + 0.08 * swell) * (1 - 0.985 * thin);
    s.k = on < 0 || end > 0 ? 0 : smooth(on / 0.03) * (1 + 0.07 * Math.sin(now * 5.3) + 0.4 * swell + 0.45 * Math.exp(-on * 4)) * (1 - 0.35 * thin);
    s.solid = smooth((on - 0.22) / 0.35);
    this.pillar.set(s, show.ground, calm);
  }

  /** What stands in it is a black outline and gone; round it they burn, layer by layer; farther off they are pushed back. */
  private burn(board: Board, show: Show, now: number): void {
    const { spot, standing } = this, { on, off } = standing, R = standing.radius;
    if (on < 0 || off > 3) return;
    const front = R + 17 * (1 - Math.exp(-2.3 * on));
    for (let i = board.b.monsters.length - 1; i >= 0; i--) {
      const m = board.b.monsters[i];
      if (!m) continue;
      const v = show.monsters.get(m.id), x = v ? v.x : m.x + 0.5, y = v ? v.y : m.y + 0.5;
      const far = Math.hypot(x - spot.x, y - spot.y), away = Math.atan2(y - spot.y, x - spot.x), chance = hash2(m.id, 1, 71);
      if (far < R + 0.15 && off < 0) {
        if (v) v.heat = 0.34;
        // From the middle outward, in the first moments; who comes later is gone at once.
        if (on > 0.2 + 0.3 * (far / R) + 0.1 * chance) this.range.kill(m.id, { angle: away, thrown: 0, heat: 1, after: 0, ash: true });
        continue;
      }
      if (far > front) continue;
      const since = on - reached(far - R), rim = far - R;
      if (v) {
        // The blow: bent away from it and dazed for a moment; and nobody walks on into the blaze.
        const push = 1.7 * Math.exp(-rim * 0.16) * smooth(since / 0.16) * (1 - smooth((since - 0.5) / 2.2));
        const back = off < 0 ? 0.7 * smooth((on - 0.8) / 2.5) * smoothstep(R * 1.4, 0, rim) : 0;
        v.x += Math.cos(away) * (push + back);
        v.y += Math.sin(away) * (push + back);
        if (since < 1.6) v.stun = Math.max(v.stun, 0.15);
        if (rim < R * 1.1) v.heat = Math.max(v.heat, 0.55 * smooth(since / (0.8 + 2 * (rim / R))) * (off < 0 ? 1 : 0.6));
      }
      if (rim < 1.3) {
        // Burnt away layer by layer.
        if (on > 0.5 + rim * 2.6 + chance * 0.8) {
          this.range.kill(m.id, { angle: away, thrown: 0, heat: 1, after: 0, ash: true });
          this.scorch.ash(now, x, y, away);
        }
      } else if (rim < R * 1.1 && chance < 0.8 && since > 0.1 + 5 * hash2(m.id, 2, 71) * (rim / R)) {
        const thrown = since < 0.6 ? 1 : 0.35;
        this.range.kill(m.id, { angle: away, thrown, heat: 0.95, after: 0 });
        this.scorch.kindle(now + 0.3, x + Math.cos(away) * thrown * 1.4, y + Math.sin(away) * thrown * 1.4, 0.7 + 0.6 * chance);
      }
    }
  }

  light(rig: LightRig, calm: boolean): void {
    const { t, out } = this, soft = calm ? 0.45 : 1;
    const k = t < this.charge ? this.load ** 2 * (1 - 0.8 * this.hush) : Math.exp(-Math.max(0, t - this.charge - COURSE.sweep) * 0.9);
    rig.flash(this.x, WALL_H + 1.7, this.y, 5.5, out > 0 ? WHITE : HOT, (out > 0 ? 3.5 * out : 7 * k) * soft);
    const { standing } = this, R = standing.radius, on = standing.on, off = standing.off;
    if (standing.k > 0) {
      // One lamp throws the shadows, all of them away from the pillar.
      const wave = 0.92 + 0.08 * Math.sin(this.now * 5.3) + 0.35 * Math.exp(-on * 3), k = standing.k * wave * soft;
      rig.blast(standing.x, 1.5 + R * 0.35, standing.y, 15 + R * 3.4, WARM, 74 * k, 1.5);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * (0.25 + i / 2);
        rig.flash(standing.x + Math.cos(a) * R * 1.35, 0.9, standing.y + Math.sin(a) * R * 1.35, R * 1.7 + 2, GOLD, 8 * k);
      }
    } else if (off > 0 && off < 30) {
      // What still glows lights the ground round it and the smoke over it from below.
      rig.blast(standing.x, 1.1, standing.y, R * 4, HOT, 34 * soft * Math.exp(-off * 0.3), 1.5);
      rig.flash(standing.x, 0.4, standing.y, R * 3, HOT, 70 * soft * Math.exp(-off * 0.2));
      rig.flash(standing.x + 1, 4, standing.y - 1.5, R * 2.6, HOT, 60 * soft * Math.exp(-off * 0.24));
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

  /** Dust of the blow, what streams outward while it pours, a rain of embers, and the tall smoke that stays. */
  private air(b: Strokes, now: number, calm: boolean): void {
    const { x, y, radius: R, on, off } = this.standing;
    if (on < 0) return;
    b.from(true);
    // The blaze is far stronger than the lamps the smoke knows of.
    const y0 = GROUND_Y, lit = 1 + 6 * Math.min(1, this.standing.k) * (1 - this.day);
    if (on < 2.6) {
      const far = R + 15 * (1 - Math.exp(-2.1 * on)), t = on / 2.6;
      for (let i = 0; i < 64; i++) {
        const a = ((i + hash2(i, 1, 91)) / 64) * Math.PI * 2, d = far * (0.84 + 0.2 * hash2(i, 2, 91));
        b.smoke(x + Math.cos(a) * d, y0 + 0.25 + t * hash2(i, 3, 91), y + Math.sin(a) * d, 0.7 + 2.1 * t, DUST, lit, 0.24 * Math.min(1, on * 14) * (1 - t) ** 1.5, i, i * 3.1, 0.6);
      }
      for (let i = 0; i < 70; i++) {
        const a = hash2(i, 4, 91) * Math.PI * 2;
        b.fragment(x + Math.cos(a) * R * 0.9, y0 + 0.1, y + Math.sin(a) * R * 0.9, y0, 73, i, on, EARTH, { angle: a, spread: 0.3 });
      }
    }
    if (off < 0) {
      // Outward all the time: slag, sparks, and dust along the ground.
      const slag = 46, stone = Math.floor(now * slag);
      for (let i = 0; i < 60; i++) {
        const n = stone - i, a = hash2(n, 5, 91) * Math.PI * 2;
        if (now - n / slag < on) b.fragment(x + Math.cos(a) * R * 0.96, y0 + 0.12, y + Math.sin(a) * R * 0.96, y0, 9, n % 4096, now - n / slag, SPIT, { angle: a, spread: 0.7 });
      }
      const rate = 150, spark = Math.floor(now * rate);
      for (let i = 0; i < 100; i++) {
        const n = spark - i, h = (q: number): number => hash2(n * 7 + q, 2, 93), a = h(1) * Math.PI * 2;
        if (now - n / rate < on) b.spark(x + Math.cos(a) * R, y0 + 0.1, y + Math.sin(a) * R, a + (h(2) - 0.5) * 0.4, 5 + h(4) * 13, 1 + h(5) * 4, now - n / rate, 0.3 + h(6) * 0.5, y0, 0.06, 13, 8.2, 3.6);
      }
      const puffs = 46, first = Math.floor(now * puffs);
      for (let i = 0; i < 50; i++) {
        const n = first - i, age = now - n / puffs, t = age / 1.08;
        if (t >= 1 || age > on) continue;
        const a = hash2(n, 3, 93) * Math.PI * 2, d = R * 1.02 + 6.5 * (1 - Math.exp(-2.2 * age));
        b.smoke(x + Math.cos(a) * d, y0 + 0.2 + t * 0.6, y + Math.sin(a) * d, 0.45 + t * 1.5, DUST, lit, 0.4 * Math.min(1, t * 7) * (1 - t), n % 7, n % 97, 0.5);
      }
    }
    // Embers come down round it, and for long after.
    const fall = off < 0 ? smooth((on - 0.7) / 1.2) : Math.exp(-off * 0.16);
    for (let i = 0; i < 90 * fall; i++) {
      const life = 2.2 + 1.6 * hash2(i, 1, 95), t = (now / life + hash2(i, 2, 95)) % 1, a = hash2(i, 3, 95) * Math.PI * 2, d = R * (1.05 + 1.15 * hash2(i, 4, 95) ** 0.8);
      const c = (calm ? 0.9 : 1.3) * (1 - t) * Math.min(1, t * 8);
      b.disc(x + Math.cos(a) * d + Math.sin(now * 1.7 + i) * 0.25 + t, y0 + 3.4 * (1 - t), y + Math.sin(a) * d - t * 0.4, 0.13, c * 4, c * 1.35, c * 0.28);
    }
    // The smoke: a ring of it while the light stands, then one high column.
    const rise = off < 0 ? 0.55 * smooth((on - 1) / 2) : 1 - 0.75 * smooth((off - 7) / 14);
    for (let i = 0; i < 60; i++) {
      const life = 4.5 + 3 * hash2(i, 1, 97), t = (now / life + hash2(i, 2, 97)) % 1, a = hash2(i, 3, 97) * Math.PI * 2;
      const ring = off < 0 ? 1.15 + 0.5 * hash2(i, 4, 97) : 0.95 * hash2(i, 4, 97) ** 0.6, up = 0.3 + 9 * t ** 0.85;
      const seen = off >= 0 ? smooth((off - 0.15 - t * 2) / 1.4) : 1;
      b.smoke(x + Math.cos(a) * R * ring * (1 - 0.35 * t) + t * 2.2, y0 + up, y + Math.sin(a) * R * ring * (1 - 0.35 * t) - t * 2.4, 1 + 2.6 * t, REEK, 1 - 0.55 * t, 0.62 * rise * seen * smoothstep(0, 0.12, t) * (1 - t) ** 1.1, i + t, i * 7, 0.7);
    }
    b.from(false);
  }

  draw(b: Strokes, ribbons: Ribbons, calm: boolean): void {
    const { t, now, ray, load, hush, out } = this;
    const { x, y } = this, { x: ox, y: oy } = this.deck;
    this.scorch.draw(b, now, calm);
    this.air(b, now, calm);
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
      if (out > 0) ribbons.put(LINE.razor, ax, ah, ay, ray.tx, GROUND_Y, ray.ty, 0.9, 0.9, k, k, k, 0.5, 0, 39);
      b.disc(this.mouth.x, this.mouth.h, this.mouth.y, 1.2, 1.7 * k, 1.7 * k, 1.66 * k);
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
