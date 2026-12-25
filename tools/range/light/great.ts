/**
 * The great white beam and its whole course: it charges, holds its breath, strikes one round place, pours into it for five
 * seconds, swells once more and snaps off. For looking only; every number is [Claude, for testing].
 */
import * as THREE from 'three';
import type { Board } from '../../../src/sim/battle/battle';
import type { Show } from '../../../src/ui/show';
import { GROUND_Y, WALL_H } from '../../../src/ui/look/dims';
import type { Bake, Moment } from '../../../src/ui/look/gl/baked';
import { type Cloud } from '../../../src/ui/look/gl/clouds';
import { Torn, type Standing } from '../../../src/ui/look/fx/torn';
import { Scorch } from '../../../src/ui/look/fx/scorch';
import { LINE, type Ribbons } from '../../../src/ui/look/fx/ribbon';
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
/** Seconds the light takes from the top of the picture to the ground: two or three pictures. [Claude, for testing] */
const FALL = 0.075;
type Spot = readonly [number, number];
/** Tiles across of the round place it burns: three sizes to compare. */
export const SIZES = [7, 5, 9] as const;
/** Seconds between two looks at the crowd, the last one so long before the shot; a new place must be better by this factor. */
const AIMS = { every: 0.3, last: 0.8, better: 1.15 };
/** Tiles from the wall to the rim of the place, at the least; and how far out and aside its middle may lie. */
const PLACE = { clear: 1.3, out: 8, side: 6 };
/** Whoever is still on the way will be elsewhere when the light comes: he counts for less than one who presses at the wall. */
const PRESS = { within: 3, others: 0.45 };
/** The bake: its radius in tiles, and how bright its fire and the light inside its smoke are drawn. [Claude, for testing] */
const STRIKE = { radius: 4.5, fire: 0.15, inner: 0.3, self: 9 };
/** How strongly it shines on the world, 0-1: full at once, and a little more to the end. The computed light wavers too much for that. */
const steady = (on: number): number => 0.82 + 0.18 * smooth(on / 4.4);
/** With flashes reduced it is less than half as strong and swells up instead of striking. */
const gentle = (on: number): number => 0.45 * (0.3 + 0.7 * smooth(on / 0.9));
export interface Plan {
  /** Its middle, in tiles from the corner of the base; and the prisms it shoots over, if it has no free line over the wall. */
  at: { x: number; y: number };
  prisms: readonly { x: number; y: number }[];
  /** From the generator and from the bank of capacitors to its foot. */
  runs: readonly (readonly Spot[])[];
  bank: { x: number; y: number; yaw: number };
  /** Which body: the gun with shells, the furnace with twelve ports, the open mirror. */
  body: 0 | 1 | 2 | 3;
  /** Seconds between the shot and the strike: the light goes up into the sky first, and comes down on the place. */
  lead?: number;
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
  {
    // It looks straight up; far above, out of sight, the light is turned and falls on the place.
    at: { x: 1.5, y: 6.5 }, prisms: [],
    runs: [[[3.6, 6.05], [3.6, 6.4], [3.0, 6.4]], [[4.1, 7.35], [3.0, 7.35]]], bank: { x: 5.0, y: 7.45, yaw: 0 }, body: 3, lead: 0.42,
  },
  {
    // The gun stands inside and shoots at a lens on the wall; that turns the light up, and it falls out of the sky.
    at: { x: 1.5, y: 6.5 }, prisms: [{ x: 4.5, y: 0.5 }],
    runs: [[[3.6, 6.05], [3.6, 6.4], [3.0, 6.4]], [[4.1, 7.35], [3.0, 7.35]]], bank: { x: 5.0, y: 7.45, yaw: 0 }, body: 0, lead: 0.42,
  },
];
const HERE = PLANS[0] as Plan;
/** Two more bodies, to be seen as pictures. */
export const OTHERS: readonly Plan[] = [{ ...HERE, body: 1 }, { ...HERE, body: 2 }];
/** They were drawn for two by two tiles. */
const GROWN = 1.5;
const EARTH: Burst = { out: [4, 13], up: [2.5, 8.5], size: [0.06, 0.24], life: 2.4, hot: 0.05, glow: 0.3, color: [0.3, 0.22, 0.15], tone: [0.5, 1.2], from: 0.5 };
const SPIT: Burst = { out: [2, 8], up: [2.2, 6.5], size: [0.05, 0.17], life: 1.3, hot: 1, glow: 1.2, color: [0.06, 0.05, 0.045], tone: [0.7, 1.4], from: 0.35 };
const SPLASH: Burst = { out: [5, 15], up: [4, 10], size: [0.08, 0.2], life: 2.4, hot: 1, glow: 1.3, color: [0.07, 0.055, 0.05], tone: [0.7, 1.4], from: 0.4 };
const LIFT: Burst = { out: [0.3, 2.6], up: [3.5, 7.5], size: [0.14, 0.42], life: 1.6, hot: 0.55, glow: 0.7, color: [0.2, 0.15, 0.11], tone: [0.5, 1.3], from: 0.3 };
/** Seconds before the blow from which on the place is lit from above. [Claude, for testing] */
const PILOT = 2.6;
/** Torn out of the ground at the foot and swept away low over it, as long as it burns. */
const SWEEP: Burst = { out: [11, 24], up: [0.6, 2.6], size: [0.05, 0.2], life: 0.9, hot: 0.25, glow: 0.6, color: [0.34, 0.33, 0.32], tone: [0.5, 1.4], from: 0.4 };
/** Seconds until the blow reaches somebody so far from the rim. */
const reached = (rim: number): number => (rim <= 0 ? 0 : -Math.log(Math.max(0.02, 1 - rim / 17)) / 2.3);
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
  private readonly ray = { x: 0, h: 0, y: 0, tx: 0, ty: 0 };
  private readonly spot = { x: 0, y: 0 };
  private readonly mouth = { x: 0, y: 0, h: 0 };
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
  readonly standing: Standing = { x: 0, y: 0, radius: 3.5, on: -1, off: -1 };
  private look = 0;
  private held = -Math.PI / 2;
  /** Seconds it charges: the long course, or the short one of a gun whose capacitors are full. */
  charge: number = COURSE.charge;

  private readonly torn: Torn;
  /** 0-1: how strongly the strike shines now, as computed with its smoke; and the place somebody has marked for it, in tiles from the corner of the base. */
  private power = 0;
  mark: { x: number; y: number } | null = null;

  constructor(private readonly range: Range) {
    this.torn = new Torn(range.scene);
  }
  /** 0-1: how much the eye closes: hard at the blow, less while it stands, and blind for a moment when it is gone. */
  get glare(): number {
    const { on, off } = this.standing;
    if (on < 0) return this.plan.lead && this.out > 0 ? 0.5 : 0;
    return off < 0 ? 0.62 + 0.14 * Math.exp(-on * 1.6) : 1 - smooth((off - 0.7) / 1.5);
  }
  get shimmer(): number {
    return this.standing.on < 0 ? 0 : this.standing.off < 0 ? 1 : Math.exp(-this.standing.off * 0.3);
  }
  hide(): void {
    this.torn.hide();
  }
  /** Everything it throws up, computed beforehand: dust, glowing vapour and soot round a thin core (tools/range/bake/strike.cpp). False = nothing of it is seen now. */
  matter(cloud: Cloud | undefined, bake: Bake | null, calm: boolean): boolean {
    const { x, y, radius: R, on } = this.standing;
    this.power = 0;
    if (!cloud || !bake) return false;
    const last = (bake.frames[bake.frames.length - 1] as Moment).t, fade = on < -FALL ? 0 : 1 - smooth((on - last + 1.8) / 2.6);
    if (fade <= 0.003) {
      cloud.hide();
      return false;
    }
    cloud.play(x, GROUND_Y, y, Math.max(0.03, on), R / STRIKE.radius, STRIKE.fire * (1 - 0.48 * smooth((on - 0.8) / 2.6)) * (calm ? 0.45 : 1), STRIKE.inner * (on < COURSE.sweep ? 1 : Math.exp(-(on - COURSE.sweep) * 9)), (calm ? 0.5 : 1), on < COURSE.sweep ? STRIKE.self * smooth((on + 0.02) / 0.03) * steady(on) * (1 + 0.8 * Math.exp(-on * 2.4)) * (calm ? 1.3 * gentle(on) : 1) : 0, fade * (1 - 0.25 * smooth((on - COURSE.sweep) / 3)), on < 0 ? -15 * (-on / FALL) : 99);
    this.power = on >= 0 && on < last ? 1 : 0;
    return true;
  }
  dispose(): void {
    this.torn.dispose();
  }

  get course(): number {
    return this.charge + COURSE.sweep + COURSE.rest;
  }
  begin(at: number): void {
    this.t = at;
    this.look = 0;
    this.scorch.clear();
    this.standing.on = this.standing.off = -1;
    this.torn.hide();
  }
  fire(): void {
    if (this.t > this.charge + COURSE.sweep || this.t < this.charge - 2) this.t = this.charge - 2;
  }

  /** The second in which the light leaves the gun; it strikes at `charge`. */
  private get shot(): number {
    return this.charge - (this.plan.lead ?? 0);
  }
  /** The light that goes up from the gun, for the shaft that is laid over the picture; null = it aims at the ground itself. */
  get rising(): { x: number; h: number; y: number; k: number; age: number } | null {
    if (!this.plan.lead) return null;
    return { x: this.from.x, h: WALL_H + (this.plan.body === 3 ? guns.SKY.up : guns.PRISM.up + 0.3), y: this.from.y, k: this.out * (this.t < this.charge ? 1 : 0.5 + 0.5 * Math.exp(-(this.t - this.charge) * 6)), age: Math.max(0, this.t - this.shot) };
  }
  /** Seconds until the light strikes, while the place already shows it; below 0 = it has. */
  get before(): number {
    return this.charge - this.t;
  }
  /** 0-1: how much it takes, and 1 while it holds its breath. */
  private get load(): number {
    return clamp01(this.t / (this.shot - COURSE.hush));
  }
  private get hush(): number {
    const u = this.t - (this.shot - COURSE.hush);
    return u < 0 || this.t >= this.shot ? 0 : smooth(u / 0.03);
  }
  private get out(): number {
    const on = this.t - this.charge, since = this.t - this.shot;
    return since < 0 || on > COURSE.sweep + FADE ? 0 : smooth(since / RISE) * (1 - smooth((on - COURSE.sweep) / FADE));
  }
  /** The lamps of the base sink while it charges, are almost out in the silence, and come back as it dies away. */
  get dim(): number {
    const { t, load } = this, end = this.charge + COURSE.sweep;
    if (t < this.shot) return 0.86 * load ** 1.1 + 0.1 * this.hush + 0.04 * load * Math.sin(t * 5.1) * Math.sin(t * 3.3);
    // The blow sets the lamps swinging.
    const on = t - this.charge;
    if (t < end) return 0.66 + 0.22 * Math.exp(-on * 0.9) * Math.sin(on * 6.5) + 0.03 * Math.sin(t * 7);
    return 0.66 * (1 - smooth((t - end) / COURSE.groan));
  }

  /** How bright the foot of its lines is. */
  get foot(): number {
    return 0.12 + 0.9 * this.load * (this.t < this.shot ? 1 - 0.8 * this.hush : Math.exp(-Math.max(0, this.t - this.charge - COURSE.sweep) * 1.2)) + 1.3 * this.out;
  }

  /** 0-1: how hot the lines are, all along: white at the end of the charge. */
  get wire(): number {
    const end = this.t - this.charge - COURSE.sweep;
    return this.t < this.shot ? this.load ** 2.4 : end < 0 ? 0.9 : 0.9 * Math.exp(-end * 1.1);
  }

  /** Tries round places before the wall and takes the one with the most in it. */
  private choose(board: Board, show: Show): void {
    const { place, mark } = this, { box } = board.d, R = this.size / 2;
    this.look = this.t + AIMS.every;
    if (mark) {
      [place.x, place.y] = [this.deck.x + mark.x, this.deck.y + mark.y];
      return;
    }
    const count = (x: number, y: number): number => {
      let n = 0;
      for (const m of board.b.monsters) {
        const v = show.monsters.get(m.id), mx = v ? v.x : m.x + 0.5, my = v ? v.y : m.y + 0.5;
        if (Math.hypot(mx - x, my - y) < R) n += box.y - my < PRESS.within ? 1 : PRESS.others;
      }
      return n;
    };
    let best = this.look > 0 ? count(place.x, place.y) * AIMS.better : -1;
    for (let out = 0; out <= PLACE.out; out += 0.5) for (let side = -PLACE.side; side <= PLACE.side; side += 0.5) {
      const x = this.from.x + side, y = box.y - PLACE.clear - R - out, n = count(x, y) - 0.05 * Math.abs(side) - 0.1 * out;
      if (n > best) {
        best = n;
        [place.x, place.y] = [x, y];
      }
    }
  }

  update(dt: number, now: number, board: Board, show: Show, bodies: readonly [Rig, Rig, Rig, Rig], glass: Rig): void {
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
    const { shot } = this, lit = t - shot;
    const shake = out > 0 ? 0.014 * Math.sin(now * 71) : load > 0.5 && t < shot ? 0.006 * (load - 0.5) * 2 * (1 - hush) * Math.sin(now * 67) : 0;
    const kick = lit < 0 ? 0 : (1 - Math.exp(-lit * 24)) * (end < 0 ? 0.5 + 0.16 * Math.cos(lit * 9) * Math.exp(-lit * 2.6) : 0.5 * (1 - smooth((end - 0.6) / 2.4)));
    // Its shells open in two heavy pushes, and shut when it has cooled.
    const open = t < shot ? 0.4 * smooth((u - 0.08) / 0.14) + 0.6 * smooth((u - 0.44) / 0.2) : 1 - smooth((end - 3.4) / 2.6);
    const heat = t < shot ? load ** 1.25 : end < 0 ? 1 : 0.72 * Math.exp(-end * 0.42);
    const live = (0.93 + 0.07 * Math.sin(now * 19) * Math.sin(now * 31)) * (1 - 0.6 * hush);
    const which = this.plan.body;
    if (which === 3) guns.poseSky(bodies[3], { x: this.x, y: WALL_H, z: this.y, open, heat, kick: 2 * kick + 6 * shake, live, out });
    else if (which > 0) {
      const at = { x: this.x, y: WALL_H, z: this.y, aim: this.aim, fill: t < this.charge ? load : heat, live, out, scale: GROWN };
      if (which === 1) guns.posePot(bodies[1], at);
      else guns.poseDish(bodies[2], at);
    } else guns.poseGreat(bodies[0], { x: this.x, y: WALL_H, z: this.y, aim: this.aim, open, heat, kick: kick + shake, live, out });

    if (this.plan.lead && was < shot && t >= shot) range.shove('blast', 0, 1);
    if (was < this.charge && t >= this.charge) {
      range.shove('wall', -Math.cos(look), -Math.sin(look));
      // Everyone on board flinches, and the outer walls feel it.
      for (const o of board.b.otters) {
        const v = show.otters.get(o.id);
        if (v) v.hurt = 1;
      }
    }
    // They turn their backs to the light and cower as long as it stands.
    if (on > 0.5 && end < 0.4) for (const o of board.b.otters) {
      const v = show.otters.get(o.id);
      if (v) v.angle = Math.atan2(o.y + 0.5 - spot.y, o.x + 0.5 - spot.x);
    }
    // A slow heavy tremor while it burns; before that the ground begins to stir.
    this.rumble -= dt;
    if (this.rumble < 0 && (out > 0.5 || (load > 0.75 && hush === 0 && t < this.charge))) {
      const a = hash2(Math.floor(now * 3), 3, 7) * Math.PI * 2;
      range.shove(out > 0.5 ? (on > 4.2 ? 'wall' : on > 2.4 ? 'blast' : 'lever') : 'mortar', Math.cos(a), Math.sin(a));
      this.rumble = 0.42;
    }
    this.stand(on, show);
    this.burn(board, show, now);
    if (out > 0 && which < 3) {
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
    }
  }

  private stand(on: number, show: Show): void {
    const { standing: s, spot } = this;
    [s.x, s.y, s.radius, s.on, s.off] = [spot.x, spot.y, this.size / 2, on, on - COURSE.sweep];
    this.torn.set(s, show.ground);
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
        if (v && on > 0.1) v.heat = 0.16;
        // From the middle outward, in the first moments; who comes later is gone at once.
        if (on > 0.2 + 0.3 * (far / R) + 0.1 * chance) this.range.kill(m.id, { angle: away, thrown: 0, heat: 1, after: 0, ash: true });
        continue;
      }
      if (far > front) continue;
      const since = on - reached(far - R), rim = far - R;
      if (v) {
        // The blow: bent away from it and dazed for a moment; and nobody walks on into the blaze.
        const push = 1.7 * Math.exp(-rim * 0.16) * smooth(since / 0.16) * (1 - smooth((since - 0.5) / 2.2));
        const back = off < 0 ? 0.9 * smooth((on - 0.6) / 2.5) * smoothstep(R * 2.4, 0, rim) : 0;
        // They stagger, turn their backs and forget the wall as long as it stands.
        const sway = off < 0.6 ? 0.13 * Math.sin(now * (5 + 3 * chance) + m.id) * smoothstep(R * 3, 0, rim) : 0;
        v.x += Math.cos(away) * (push + back) - Math.sin(away) * sway;
        v.y += Math.sin(away) * (push + back) + Math.cos(away) * sway;
        if (off < 0.6 && rim < R * 3) {
          v.stun = Math.max(v.stun, 0.15);
          v.angle = away + 1.2 * sway;
          v.act = 'stand';
          v.beat = 0;
        }
        if (rim < R * 1.1) v.heat = Math.max(v.heat, 0.12 * smooth(since / (0.8 + 2 * (rim / R))) * (off < 0 ? 1 : 0.6));
      }
      if (rim < 1.3) {
        // Burnt away layer by layer.
        if (on > 0.5 + rim * 2.6 + chance * 0.8) {
          this.range.kill(m.id, { angle: away, thrown: 0, heat: 1, after: 0, ash: true });
          this.scorch.ash(now, x, y, away);
        }
      } else if (rim < R * 1.1 && chance < 0.8 && since > 0.1 + 5 * hash2(m.id, 2, 71) * (rim / R)) {
        const thrown = since < 0.6 ? 1 : 0.35;
        // Near it they are ash before they fall; farther out black outlines that are thrown over.
        const ash = rim < R * (0.25 + 0.35 * chance);
        this.range.kill(m.id, { angle: away, thrown, heat: 0.15, after: 0, ash });
        if (ash) this.scorch.ash(now, x, y, away);
      }
    }
  }

  light(rig: LightRig, calm: boolean): void {
    const { t, out } = this, soft = calm ? 0.45 : 1;
    const k = t < this.shot ? this.load ** 2 * (1 - 0.8 * this.hush) : Math.exp(-Math.max(0, t - this.charge - COURSE.sweep) * 0.9);
    rig.flash(this.x, WALL_H + 1.7, this.y, 5.5, out > 0 ? WHITE : HOT, (out > 0 ? 3.5 * out : 7 * k) * soft);
    const { standing } = this, R = standing.radius, on = standing.on, off = standing.off;
    // The picture of the first touch is already lit: the matter is drawn after the lamps.
    const power = on >= 0 && on < 0.1 ? 1 : this.power;
    // While it charges the place is already lit from above, faint and cold, more and more; whoever stands there casts a shadow.
    const left = this.charge - t, sky = !!this.plan.lead;
    if (left > 0 && left < PILOT) {
      const u = 1 - left / PILOT, k = (0.12 + u ** 2.2) * (1 + 0.2 * Math.sin(t * 23) * Math.sin(t * 11)) * soft;
      if (sky && out > 0) {
        // The light that leaves the gun is the moment: hard, and with long shadows through the rooms.
        rig.blast(this.from.x, WALL_H + 2.4, this.from.y, 30, WHITE, 78 * out * soft, 1.3);
        rig.flash(this.spot.x, 7, this.spot.y, 14, WHITE, (330 + 130 * smooth(1 - left / (this.plan.lead ?? 1))) * soft);
      } else rig.blast(this.spot.x - 1, 4.5, this.spot.y + 1, 18, WHITE, 32 * k, 1.5);
      rig.flash(this.spot.x, 1.2, this.spot.y, 7, WHITE, 22 * k);
    }
    if (sky && out > 0) {
      rig.flash(this.from.x, WALL_H + 2.6, this.from.y, 15, WHITE, (on < 0 ? 9 : 20) * out * soft);
      rig.flash(this.from.x, WALL_H + 0.8, this.from.y, 4, WHITE, 14 * out * soft);
    }
    if (on >= 0 && off < 0) {
      // One lamp throws the shadows; it is as strong as the light that can be seen.
      const k = 1.8 * power * steady(on) * (1 + 0.12 * Math.exp(-on * 3)) * (calm ? gentle(on) : 1);
      // It dies away slowly to about twenty tiles: beyond that it is still night, and the long shadows run out into it.
      rig.blast(standing.x, 3.2, standing.y, 30, WHITE, 78 * k, 1.455);
      rig.flash(standing.x, 0.7, standing.y, 5.5, WHITE, 70 * k);
      // What lights the dust: from the middle outward, and a little from above, or its billows would have no shape.
      rig.flash(standing.x, 3.5, standing.y, R * 5, WHITE, 24 * k);
      rig.flash(standing.x - R * 0.7, 11, standing.y - R * 1.2, 21, WHITE, 5 * k);
    } else if (off >= 0 && off < 30) {
      // What still glows lights the ground round it and the smoke over it from below.
      rig.blast(standing.x, 0.9, standing.y, R * 3.6, HOT, 13 * soft * Math.exp(-off * 0.25), 1.5);
      rig.flash(standing.x, 0.3, standing.y, R * 3, HOT, 300 * soft * Math.exp(-off * 0.62));
      // The eye opens again, and the hanging smoke stands out from the night.
      rig.flash(standing.x - R * 4.5, 16, standing.y + R * 2, R * 10, WHITE, 380 * smooth((off - 0.5) / 1.5) * Math.exp(-off * 0.05));
    }
    // The mouth lights the whole base while it burns.
    if (out > 0 && this.plan.body !== 3) {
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
    const { x, y, radius: R, on, off } = this.standing, left = this.charge - this.t;
    if (on < 0) {
      // The sand over the place begins to hop, more and more of it.
      if (left > 0 && left < 1.1) for (let i = 0; i < 60 * (1 - left / 1.1); i++) {
        const t = (now * (3 + 2 * hash2(i, 1, 97)) + hash2(i, 2, 97)) % 1, a = hash2(i, 3, 97) * Math.PI * 2, d = 2.6 * hash2(i, 4, 97) ** 0.6, c = 0.9 / (1 + d);
        b.disc(this.spot.x + Math.cos(a) * d, GROUND_Y + 0.05 + 1.2 * t * (1 - t), this.spot.y + Math.sin(a) * d - 0.5 * t * (1 - t), 0.035, c, c * 0.95, c * 0.88);
      }
      return;
    }
    b.from(true);
    const y0 = GROUND_Y;
    // Heavy molten splashes, thrown in arcs by the blow; and stones.
    if (on < 2.6) for (let i = 0; i < 64; i++) {
      const a = hash2(i, 4, 91) * Math.PI * 2, melt = i < 12;
      b.fragment(x + Math.cos(a) * R * 0.6 * hash2(i, 8, 91), y0 + 0.1, y + Math.sin(a) * R * 0.6 * hash2(i, 9, 91), y0, melt ? 71 : 73, i, on, melt ? SPLASH : EARTH, { angle: a, spread: 0.3 });
    }
    // Pieces of the ground lift at the rim, more and larger ones the longer it stands.
    if (off < 0) {
      const lifts = 40, first = Math.floor(now * lifts), grow = smooth(on / 4.5);
      for (let i = 0; i < 64; i++) {
        const n = first - i, a = hash2(n, 6, 91) * Math.PI * 2, d = R * (1 + 0.35 * hash2(n, 7, 91));
        if (now - n / lifts < on && hash2(n, 8, 91) < 0.35 + 0.65 * grow) b.fragment(x + Math.cos(a) * d, y0 + 0.05, y + Math.sin(a) * d, y0, 11, n % 4096, now - n / lifts, LIFT, { angle: a, spread: 1.2 });
      }
    }
    if (on < COURSE.sweep) {
      const rate = 90, first = Math.floor(on * rate), grow = 0.35 + 0.65 * smooth(on / 4.5);
      for (let i = 0; i < 80; i++) {
        const n = first - i, a = hash2(n, 6, 93) * Math.PI * 2, d = 0.6 + 1.6 * hash2(n, 7, 93);
        if (n >= 0 && hash2(n, 8, 93) < grow) b.fragment(x + Math.cos(a) * d, y0 + 0.1, y + Math.sin(a) * d, y0, 17, n % 4096, on - n / rate, SWEEP, { angle: a, spread: 0.25 });
      }
    }
    // A narrow stream of embers rises over the hot middle.
    if (off > 0.2) for (let i = 0; i < 46 * Math.exp(-off * 0.12); i++) {
      const life = 1.8 + 1.8 * hash2(i, 1, 95), t = (now / life + hash2(i, 2, 95)) % 1, a = hash2(i, 3, 95) * Math.PI * 2, d = R * 0.45 * hash2(i, 4, 95) ** 0.6, c = (calm ? 0.8 : 1.2) * (1 - t) * Math.min(1, t * 8);
      b.disc(x + Math.cos(a) * d + Math.sin(now * 1.7 + i) * 0.3 * t + 1.6 * t * t, y0 + 0.2 + 6 * t, y + Math.sin(a) * d - 0.8 * t, 0.09 + 0.06 * hash2(i, 5, 95), c * 4, c * 1.25, c * 0.22);
    }
    if (off > 0.6) for (let i = 0; i < 4; i++) {
      const every = 1.7, n = Math.floor(off / every + i / 4), age = (off / every + i / 4 - n) * every, a = hash2(n, i, 61) * Math.PI * 2, d = R * 0.55 * hash2(n, i, 62) ** 0.6;
      if (age < 1.3 && n * every - (i / 4) * every > 0.3) for (let j = 0; j < 5; j++) b.fragment(x + Math.cos(a) * d, y0 + 0.05, y + Math.sin(a) * d, y0, 5, n * 40 + i * 8 + j, age, SPIT, { angle: a + j, spread: 2.4 });
    }
    b.from(false);
  }

  draw(b: Strokes, ribbons: Ribbons, calm: boolean): void {
    const { t, now, ray, load, hush, out } = this;
    const { x, y } = this, { x: ox, y: oy } = this.deck;
    this.scorch.draw(b, now);
    this.air(b, now, calm);
    const { prisms } = this.plan, since = t - this.charge, late = since - COURSE.sweep - FADE;
    // When it has gone the eye still sees it for a moment.
    const sky = !!this.plan.lead, ghost = !sky && late > -FADE && late < COURSE.after ? 0.16 * (1 - Math.max(0, late) / COURSE.after) ** 1.5 : 0;
    if (this.plan.body !== 3 && (out > 0 || ghost > 0)) {
      const k = out * (calm ? 0.6 : 1), g = Math.max(ghost, 0);
      if (g > 0) ribbons.put(LINE.shaft, ray.x, ray.h, ray.y, ray.tx, 0, ray.ty, 0.3, 0.3, 9 * g, 9 * g, 9 * g, 0, 0, 36);
      let ax = this.mouth.x, ay = this.mouth.y, ah = this.mouth.h;
      for (let i = 0; i < prisms.length; i++) {
        const p = prisms[i] as { x: number; y: number }, px = ox + p.x, py = oy + p.y, h = WALL_H + guns.PRISM.up;
        // High over the heads of everyone, from the gun to the lens and on to the next.
        if (out > 0) ribbons.put(LINE.razor, ax, ah, ay, px, h, py, 0.42, 0.42, k, k, k, 0.3, 0, 40 + i);
        if (g > 0) ribbons.put(LINE.shaft, ax, ah, ay, px, h, py, 0.3, 0.3, 9 * g, 9 * g, 9 * g, 0, 0, 46 + i);
        // The lens flashes as the light reaches it, and shines from then on.
        const flash = Math.exp(-Math.max(0, since + (this.plan.lead ?? 0) - 0.05 * i) * 9) * (calm ? 0.3 : 1);
        b.disc(px, h, py, 1.1 + 1.3 * flash, (0.9 + 3.5 * flash) * k, (0.9 + 3.5 * flash) * k, (0.87 + 3.4 * flash) * k);
        [ax, ay, ah] = [px, py, h];
      }
      if (out > 0 && !sky) ribbons.put(LINE.razor, ax, ah, ay, ray.tx, GROUND_Y, ray.ty, 0.42, 0.3, k, k, k, 0.3, 0, 39);
      b.disc(this.mouth.x, this.mouth.h, this.mouth.y, 1.2, 1.7 * k, 1.7 * k, 1.66 * k);
    }
    if (t < this.shot) {
      const pull = load * (1 - hush);
      // Power that is drawn along the lines: short, dull runs of light, closer and faster.
      const { runs } = this.plan;
      for (let r = 0; r < runs.length; r++) {
        const run = runs[r] as readonly Spot[];
        let long = 0;
        for (let i = 1; i < run.length; i++) long += Math.hypot(run[i]![0] - run[i - 1]![0], run[i]![1] - run[i - 1]![1]);
        for (let j = 0; j < 3; j++) {
          let d = ((3.2 * (t / this.shot) + 5 * (t / this.shot) ** 2 + j / 3) % 1) * long;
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
      b.from(false); // the machine's own dust and steam lie over its rooms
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
      const on = t - this.charge, lit = t - this.shot;
      b.from(false);
      if (lit < 1.6) for (let i = 0; i < 40; i++) {
        const px = ox + 0.4 + 8.2 * hash2(i, 1, 79), py = oy + 0.4 + 8.2 * hash2(i, 2, 79), u = lit / (0.8 + 0.8 * hash2(i, 3, 79));
        if (u < 1) b.smoke(px, 1.2 - 0.6 * u, py, 0.2 + 0.7 * u, DUST, 1, 0.3 * Math.min(1, u * 8) * (1 - u), i, i * 2, 0.4);
      }
      const end = on - COURSE.sweep;
      if (sky) {
        // The vent in its corner blows steam while it burns, hard when the light goes out, and long after; the shaft smokes.
        const [vx, vy] = guns.SKY.vent, k = end < 0 ? 0.35 * smooth(lit / 0.8) : 0.3 * Math.exp(-end * 0.22) + 0.9 * Math.exp(-Math.max(0, end - 0.5) * 0.8);
        for (let i = 0; i < 40; i++) {
          const u = (now * (0.7 + 0.5 * k) + i / 40) % 1, a = 0.62 + 0.9 * (hash2(i, 1, 87) - 0.5), far = 2.6 * (1 - (1 - u) ** 2) * (0.35 + 0.65 * k) * (0.7 + 0.5 * hash2(i, 2, 87));
          b.smoke(x + vx + Math.cos(a) * far, WALL_H + 0.45 + u * 1.3, y + vy + Math.sin(a) * far * 0.7 - 0.5 * u * u, 0.16 + 1.05 * u, STEAM, 1.1 + 1.5 * smooth((end - 0.4) / 1.4), 0.7 * Math.min(1, k * 1.3) * Math.min(1, u * 9) * (1 - u), i, i * 1.7, 0.6);
        }
        if (end > 0) for (let i = 0; i < 18; i++) {
          const u = (now * 0.4 + i / 18) % 1, a = hash2(i, 1, 89) * Math.PI * 2, d = 0.45 * hash2(i, 2, 89) ** 0.5;
          b.smoke(x + Math.cos(a) * d + 0.7 * u * u, WALL_H + 0.3 + u * 1.8, y + Math.sin(a) * d - 0.5 * u, 0.22 + 0.8 * u, STEAM, 2.2, 0.4 * Math.exp(-end * 0.2) * Math.min(1, u * 5) * (1 - u), i, i, 0.5);
        }
      } else if (end > 0) {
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
const DUST: [number, number, number] = [0.5, 0.43, 0.35];
const STEAM: [number, number, number] = [0.6, 0.58, 0.55];
