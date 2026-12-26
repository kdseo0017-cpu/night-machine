/**
 * The great white beam and its whole course: it charges, holds its breath, strikes one round place, pours into it for five
 * seconds, swells once more and snaps off. For looking only; every number is [Claude, for testing].
 *
 * Proposed for the day it goes into the game, not built (2026-12-26): other large flashes keep out from 0.2 s before its
 * shot to 0.8 s after it, because its own blow already uses up what a second may hold; dust, push and sound stay.
 */
import * as THREE from 'three';
import type { Board } from '../../../src/sim/battle/battle';
import type { Show } from '../../../src/ui/show';
import { GROUND_Y, WALL_H } from '../../../src/ui/look/dims';
import type { Bake, Moment } from '../../../src/ui/look/gl/baked';
import { type Cloud } from '../../../src/ui/look/gl/clouds';
import { CORE, SWELLS, Torn, type Standing } from '../../../src/ui/look/fx/torn';
import { Scorch } from '../../../src/ui/look/fx/scorch';
import { LINE, RAZOR, SWELL, type Ribbons } from '../../../src/ui/look/fx/ribbon';
import type { LightRig } from '../../../src/ui/look/lights';
import type { Vec3 } from '../../../src/ui/look/gl/geo';
import type { Rig } from '../../../src/ui/look/models';
import { shaft } from '../../../src/ui/look/gl/veil';
import { hash2, smoothstep } from '../../../src/ui/look/noise';
import type { Burst, Strokes } from '../../../src/ui/look/strokes';
import type { Range } from '../packs/light';
import { poseTower, type Design } from './towers';
import * as guns from './guns';

/** Seconds. `hush` = the breath of silence at the end of the charge; `groan` = how long it dies away. */
export const COURSE = { charge: 6, short: 2.4, hush: 0.12, sweep: 5, groan: 3.5, rest: 26 } as const;
const RISE = 0.05;
const FADE = 0.035;
/** Seconds the light takes for each stretch of its way, from the gun to the lens, on to the next one, and to the ground (director, 2026-12-26: about 0.05). */
const LEAP = 0.05;
/** Seconds it takes to fall out of the sky: two or three pictures. [Claude, for testing] */
const FALL = 0.075;
/**
 * The blows: seconds after the strike, and how hard. Fronts of air, not flashes: the light does not beat with them. The
 * same table stands in tools/range/bake/surge.cpp, whose dust and vapour are driven by them. Three are great (`SWELLS`),
 * the small ones between them leave a calm from which the great ones rise. [Claude, for testing]
 */
export const BEATS: readonly (readonly [number, number])[] = [[0, 1], [0.44, 0.2], [0.8, 0.27], [1.24, 0.18], [1.6, 1], [2.04, 0.2], [2.4, 0.25], [2.78, 0.18], [3.22, 1.1], [3.58, 0.22], [4.0, 0.27], [4.36, 0.3], [4.66, 0.37]];
/**
 * It bears down (director, 2026-12-26; for the eye alone, the harm stays even). Before the second and the third great blow
 * it draws breath: the light grows thin and the shaking stops. Then a thicker body of light runs the whole way from the
 * gun, and with its landing come the bite of the core, the sand, the cracks and the push of the camera, all at once. The
 * second eases off; the third holds, climbs and snaps off with the light. Seconds; shares of its width and of its light.
 * [Claude, for testing]
 */
const BEAR = { breath: 0.15, thin: 0.15, dim: 0.07, wide: [0, 0.9, 1.05], climb: 0.45, ease: 0.5, soft: 0.3, light: [0, 0.07, 0.1] } as const;
/** Tiles across of the core, as the plates are asked: at the blow, after the second and the third, and for a moment more. In the picture that is 3.9, 4.5, 5 and 5.2. [Claude, for testing] */
const GROWS = { first: 3.9, slow: 0.12, second: 4.65, third: 5.3, over: 0.2 };
/** The first front runs about 14 tiles, the later ones a little less. */
const frontOf = (i: number, s: number): number => (i === 0 ? 1.5 + 14 * (1 - Math.exp(-2.6 * s)) : 2 + 13 * (1 - Math.exp(-2.6 * s)));
/** How hard it shakes: at the blow, all the while, and at the very end (director, 2026-12-26: 1.25 in the last 0.4 seconds). */
const QUAKE = { blow: 0.85, on: 0.6, end: 1.25, last: 0.4 };
/** Under a light from a tower no column stands in the picture: there the blow and the ground have to say how heavy it is. `earth`: how much more of it flies. [Claude, for testing] */
const HEAVY = { blow: 1.2, on: 0.32, earth: 1.8 };
type Spot = readonly [number, number];
type Spot2 = { x: number; y: number };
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
/**
 * Under a light from a tower: how much broader the vapour is, what share of it is seen while the light burns, and how
 * strongly the light shines on it and on the world. The core has to be the brightest by a step. [Claude, for testing]
 */
const FOOT = { wide: 1.4, veil: 0.24, self: 0.24, world: 0.72 };
/** How strongly it shines on the world, 0-1: full at once, and a little more to the end. The computed light wavers too much for that. */
const steady = (on: number): number => 0.82 + 0.18 * smooth(on / 4.4);
/** The same of a light that bears down: softly up with each push, and highest where it ends. */
const strained = (on: number, lead: number): number => {
  let k = 0.84;
  for (let i = 1; i < SWELLS.length; i++) {
    const s = on - (SWELLS[i] as number), last = i === SWELLS.length - 1;
    k -= BEAR.dim * drawn(s, lead) * k;
    if (s > 0) k += (BEAR.light[i] as number) * smooth(s / BEAR.soft) * (last ? 1 : 1 - smooth((s - BEAR.soft) / BEAR.ease));
  }
  return k + 0.06 * smooth((on - 4.4) / 0.6);
};
/** 0-1: how far it holds its breath, `s` seconds after the landing (below 0 before it), when the thick light needs `lead` seconds for its way. */
const drawn = (s: number, lead: number): number => (s > 0.06 ? 0 : smooth((s + lead + BEAR.breath) / 0.1) * (1 - smooth(s / 0.06)));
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
  /** Seconds between the shot and the strike, if the light goes up into the sky first and comes down on the place. */
  sky?: number;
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
    at: { x: 1.5, y: 6.5 }, prisms: [{ x: 4.5, y: -0.5 }, { x: -0.5, y: -17.5 }],
    runs: [[[3.6, 6.05], [3.6, 6.4], [3.0, 6.4]], [[4.1, 7.35], [3.0, 7.35]]], bank: { x: 5.0, y: 7.45, yaw: 0 }, body: 0,
  },
  {
    // It looks straight up; far above, out of sight, the light is turned and falls on the place.
    at: { x: 1.5, y: 6.5 }, prisms: [],
    runs: [[[3.6, 6.05], [3.6, 6.4], [3.0, 6.4]], [[4.1, 7.35], [3.0, 7.35]]], bank: { x: 5.0, y: 7.45, yaw: 0 }, body: 3, sky: 0.42,
  },
  {
    // The gun stands inside and shoots at a lens on the wall; that turns the light up, and it falls out of the sky.
    at: { x: 1.5, y: 6.5 }, prisms: [{ x: 4.5, y: 0.5 }],
    runs: [[[3.6, 6.05], [3.6, 6.4], [3.0, 6.4]], [[4.1, 7.35], [3.0, 7.35]]], bank: { x: 5.0, y: 7.45, yaw: 0 }, body: 0, sky: 0.42,
  },
];
const HERE = PLANS[0] as Plan;
/** Two more bodies, to be seen as pictures. */
export const OTHERS: readonly Plan[] = [{ ...HERE, body: 1 }, { ...HERE, body: 2 }];
/** The towers: which of the four, and tiles from the deck to the middle of the glass. [Claude, for testing] */
export const TOWER: { design: Design; head: number } = { design: 0, head: 9 };
/** They were drawn for two by two tiles. */
const GROWN = 1.5;
const EARTH: Burst = { out: [4, 13], up: [2.5, 8.5], size: [0.06, 0.24], life: 2.4, hot: 0.05, glow: 0.3, color: [0.3, 0.22, 0.15], tone: [0.5, 1.2], from: 0.5 };
/** Tiles over the deck at which a beam counts as all the way up: there it glows least and is drawn a little wider. */
const HIGH = 12;
/** The light that a stretch of the way sheds on what lies under it: how far, how strong, and from what share of its
 * height, or the band on the ground would be too wide to be seen as one. [Claude, for testing] */
const SHED = { reach: 7, k: 17, low: 0.26 };
const SPIT: Burst = { out: [2, 8], up: [2.2, 6.5], size: [0.05, 0.17], life: 1.3, hot: 1, glow: 0.62, color: [0.06, 0.05, 0.045], tone: [0.7, 1.4], from: 0.35 };
const SPLASH: Burst = { out: [5, 15], up: [4, 10], size: [0.08, 0.2], life: 2.4, hot: 1, glow: 1.3, color: [0.07, 0.055, 0.05], tone: [0.7, 1.4], from: 0.4 };
const LIFT: Burst = { out: [0.3, 2.6], up: [3.5, 7.5], size: [0.14, 0.42], life: 1.6, hot: 0.55, glow: 0.7, color: [0.2, 0.15, 0.11], tone: [0.5, 1.3], from: 0.3 };
/** The same at the edge of a core: dark against the white, only some of them glowing. */
const CHIP: Burst = { ...LIFT, out: [1, 6.5], up: [2.5, 7], hot: 0, color: [0.05, 0.045, 0.04] };
/** Seconds before the blow from which on the place is lit from above. [Claude, for testing] */
const PILOT = 2.6;
/** Torn out of the ground at the foot and swept away low over it, as long as it burns. */
/** What the later pushes sweep along: clods of the same ground. */
const CLODS: Burst = { out: [11, 24], up: [0.5, 3], size: [0.05, 0.2], life: 0.85, hot: 0, color: [0.13, 0.095, 0.065], tone: [0.5, 1.3], from: 0.4 };
const SWEEP: Burst = { out: [13, 28], up: [0.5, 2.8], size: [0.06, 0.27], life: 0.85, hot: 0, color: [0.3, 0.29, 0.28], tone: [0.15, 1.4], from: 0.4 };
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
  private x = 0;
  private y = 0;
  /** Where the light leaves for the ground: the gun itself, or the prism. */
  private readonly from = { x: 0, y: 0 };
  private readonly deck = { x: 0, y: 0, w: 0, h: 0 };
  private turned = 0;
  private day = 0;
  plan: Plan = PLANS[0] as Plan;
  /** Which tower carries the light, and how high over the deck the middle of its glass is. */
  tower: { design: Design; head: number } = { design: TOWER.design, head: TOWER.head };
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
  private soft = false;
  mark: { x: number; y: number } | null = null;

  constructor(private readonly range: Range) {
    this.torn = new Torn(range.scene, range.soil);
  }
  /** 0-1: how much the eye closes: hard at the blow, less while it stands, and blind for a moment when it is gone. */
  get glare(): number {
    const { on, off } = this.standing;
    if (on < 0) return this.out > 0 ? 0.5 : 0;
    return off < 0 ? 0.62 + 0.14 * Math.exp(-on * 1.6) : 1 - smooth((off - 0.7) / 1.5);
  }
  get shimmer(): number {
    return this.standing.on < 0 ? 0 : this.standing.off < 0 ? 1 : Math.exp(-this.standing.off * 0.3);
  }
  hide(): void {
    this.torn.hide();
  }
  /** Everything it throws up, computed beforehand: dust, glowing vapour and soot round a thin core (tools/range/bake/surge.cpp). False = nothing of it is seen now. */
  matter(cloud: Cloud | undefined, bake: Bake | null, calm: boolean): boolean {
    const { x, y, radius: R, on } = this.standing;
    this.power = 0;
    this.soft = calm;
    if (!cloud || !bake) return false;
    const last = (bake.frames[bake.frames.length - 1] as Moment).t, fade = on < 0 ? 0 : 1 - smooth((on - last + 1.8) / 2.6);
    if (fade <= 0.003) {
      cloud.hide();
      return false;
    }
    cloud.breath = this.breath * (this.heavy ? (calm ? 0 : 0.4) : calm ? 0.5 : 1); // so broad a bank must not go to and fro: it would flash
    // Under a light that comes from a tower the core burns in the ground (fx/torn.ts), and the vapour is only a veil round it.
    const foot = this.heavy ? FOOT.veil * (1 - 0.3 * this.day) : 0;
    cloud.play(x, GROUND_Y, y, Math.max(0.03, on), (R / STRIKE.radius) * (foot ? FOOT.wide : 1), STRIKE.fire * (1 - (foot ? 0.1 : 0.48) * smooth((on - 0.8) / 2.6)) * (calm ? 0.45 : 1), STRIKE.inner * (on < COURSE.sweep ? 1 : Math.exp(-(on - COURSE.sweep) * 9)), (calm ? 0.5 : 1), on < COURSE.sweep ? STRIKE.self * smooth((on + 0.02) / 0.03) * (this.heavy ? strained(on, this.lead) : steady(on)) * (1 + 0.8 * Math.exp(-on * 2.4)) * (calm ? (foot ? 0.85 : 1.3) * gentle(on) : 1) * (foot ? FOOT.self : 1) : 0, fade * (1 - 0.25 * smooth((on - COURSE.sweep) / 3)), foot);
    const { deck } = this, beside = Math.abs(x - deck.x - deck.w / 2) - deck.w / 2, below = y - deck.y - deck.h;
    cloud.room = below > 0 && beside < 1.5 * R ? Math.max(3, below - 1.5) : 1e3;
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
    // The places it has burnt stay: they go when the ground is another one (fx/torn.ts).
    this.standing.on = this.standing.off = -1;
  }
  fire(): void {
    if (this.t > this.charge + COURSE.sweep || this.t < this.charge - 2) this.t = this.charge - 2;
  }

  /** The second in which the light leaves the gun; it strikes at `charge`. */
  private get shot(): number {
    return this.charge - this.lead;
  }
  private get lead(): number {
    return this.plan.sky ?? LEAP * (this.plan.prisms.length + 1);
  }
  /** 0-1: how far the light has come on stretch `i` of its way. */
  private way(i: number): number {
    return clamp01((this.t - this.shot) / LEAP - i);
  }
  /** How thick the light is where it needs `late` seconds from the gun: 1 = as at first. */
  private thick(late: number, calm: boolean): number {
    if (!this.heavy) return 1;
    let k = 1;
    const { on } = this.standing, { lead } = this;
    for (let i = 1; i < SWELLS.length; i++) {
      const s = on - (SWELLS[i] as number) + lead - late, last = i === SWELLS.length - 1;
      if (!calm) k -= BEAR.thin * smooth((on - (SWELLS[i] as number) + lead + BEAR.breath) / 0.1) * (1 - smooth(s / 0.03));
      if (s > 0) k += (calm ? 0.5 : 1) * (BEAR.wide[i] as number) * smooth(s / 0.05) * (last ? 1 : 1 - smooth((s - 0.08) / BEAR.ease));
    }
    return k + (calm ? 0.5 : 1) * BEAR.climb * smooth((on - 4.4) / 0.6);
  }
  /** How the glass of tower `i` is jerked as the thick light goes through it: once, and at rest again. */
  private jerk(i: number): number {
    if (!this.heavy || this.soft) return 0;
    let k = 0;
    for (let j = 1; j < SWELLS.length; j++) {
      const s = this.standing.on - (SWELLS[j] as number) + this.lead - LEAP * (i + 1);
      if (s > 0 && s < 0.8) k += (BEAR.wide[j] as number) * 0.2 * Math.sin(s * 17) * Math.exp(-s * 9);
    }
    return k;
  }
  /** What the ground is told: how far the core reaches (tiles from its middle), and the clock by which its cracks run on: slow, and a leap at each push. */
  private get strain(): { reach: number; clock: number } {
    const on = Math.max(0, Math.min(COURSE.sweep, this.standing.on)), { lead } = this, [, two, three] = SWELLS;
    const bite = (at: number): number => smooth((on - at + 0.02) / 0.14), breath = this.soft ? 0 : drawn(on - two, lead) + drawn(on - three, lead);
    const across = GROWS.first + GROWS.slow * (smooth(on / two) + smooth((on - two - 0.3) / 1.2)) + (GROWS.second - GROWS.first - GROWS.slow) * bite(two) + (GROWS.third - GROWS.second - GROWS.slow) * bite(three) + GROWS.over * bite(three) * (1 - smooth((on - three - 0.14) / 0.3));
    return { reach: across / 2, clock: 1.1 * smooth(on / 0.35) + 0.25 * on + 1.15 * bite(two) + 1.3 * bite(three) + 0.6 * smooth((on - 4.2) / 0.8) - 0.12 * breath };
  }
  /** How many of the three chips of its shot are still full (docs/DECISIONS.md: a beam takes three): one goes dark with each push. */
  private chip(i: number): number {
    const at = this.charge + (SWELLS[i] as number) - this.lead;
    return this.t < at ? 0.35 + 0.65 * clamp01(this.t / 1.5) : this.t > this.charge + COURSE.sweep + 12 ? 0 : Math.exp(-(this.t - at) * 9);
  }
  /** Every lens in its light: over-bright as it is reached, and shining on as long as the light goes through it. */
  readonly lenses: { x: number; h: number; y: number; k: number }[] = [];
  private see(calm: boolean): void {
    const { prisms } = this.plan;
    this.lenses.length = prisms.length;
    for (let i = 0; i < prisms.length; i++) {
      const p = prisms[i] as { x: number; y: number }, since = this.t - this.shot - LEAP * (i + 1), l = (this.lenses[i] ??= { x: 0, h: 0, y: 0, k: 0 });
      [l.x, l.h, l.y] = [this.deck.x + p.x, this.tower.head, this.deck.y + p.y];
      l.k = since < 0 ? 0 : this.out * (0.22 + 1.2 * Math.exp(-Math.max(0, since - 0.1) * 4.5)) * (calm ? 0.35 : 1);
    }
  }
  /** The fronts of bent air that are under way. */
  private readonly rings = Array.from({ length: 3 }, () => ({ far: 0, push: 0, seed: 0 }));
  fronts(calm: boolean): readonly { far: number; push: number; seed: number }[] {
    const { on } = this.standing, { rings } = this;
    let n = 0;
    for (let i = BEATS.length - 1; i >= 0 && n < rings.length; i--) {
      const [at, k] = BEATS[i] as readonly [number, number], s = on - at;
      if (s <= 0 || s > 1.2 || (this.heavy && !SWELLS.some((x) => x === at))) continue; // from a tower: only with the swells of dust
      const r = rings[n++] as { far: number; push: number; seed: number };
      [r.far, r.seed] = [frontOf(i, s), i * 3.7 + 9];
      r.push = (i === 0 ? 2.4 : 2.3 * k) * smooth(s / 0.06) * (1 - smooth((s - 0.35) / 0.8)) * (calm ? 0.6 : 1) * (this.heavy ? 0.6 : 1);
    }
    for (; n < rings.length; n++) (rings[n] as { push: number }).push = 0;
    return rings;
  }
  /** How much of its colour the ground loses near it: under a core sand has to stay sand. */
  get pale(): number {
    return this.heavy ? 0.5 : 0.92;
  }
  /** 0-1: how far the ground round it is over-lit; below 0 = not at all, for there a core has its edge. */
  get spread(): number {
    return this.heavy ? -1 : smooth(this.standing.on / 1.6);
  }
  /** The light comes down from a tower and is itself the column. */
  private get heavy(): boolean {
    return this.plan.prisms.length > 0 && !this.plan.sky;
  }
  /** 0-1: how far the last blow has pushed out the vapour round the foot: out at once, back slowly. */
  private get breath(): number {
    const { on, off } = this.standing;
    let much = 0;
    if (off < 0) for (const [at, k] of BEATS) if (on > at && at > 0) much += k * smooth((on - at) / 0.09) * Math.exp(-(on - at) * 5.5);
    return Math.min(1.2, much * 1.3);
  }
  /** 0-1: how far the picture round the light has sunk: slowly down, slowly back, and never with the blows. */
  get dusk(): number {
    const { on, off } = this.standing;
    return on < 0 ? 0 : smooth(on / 2.4) * (1 - smooth(off / 2.4));
  }
  /** How hard the ground shakes, 1 = heavy: it stirs before the shot, is strong at the blow, never rests, swells at the end, and is gone with the light. */
  get quake(): number {
    const { on, off } = this.standing;
    if (off >= 0) return 0;
    if (on < 0) return this.t < this.shot ? 0.16 * smooth((this.load - 0.7) / 0.3) * (1 - this.hush) : 0.2;
    const left = -off, { blow, on: still } = this.heavy ? HEAVY : QUAKE;
    let beat = 0;
    for (const [at, k] of BEATS) if (on > at) beat = Math.max(beat, k * Math.exp(-(on - at) * 5));
    if (this.heavy && this.soft) return 0;
    if (this.heavy) {
      // Calm enough between the pushes that each of them is felt; still while it draws breath; and from the third on it only grows.
      const [, two, three] = SWELLS, held = 1 - drawn(on - two, this.lead) - drawn(on - three, this.lead), after = (at: number): number => (on < at ? 0 : Math.exp(-(on - at) * 3.2));
      return held * Math.max(mix(HEAVY.on, blow, Math.exp(-on * 2.4)), 0.95 * after(two), on < three ? 0 : mix(0.8, QUAKE.end, Math.max(after(three) * 0.7, smooth((on - three - 0.5) / 1.2))));
    }
    return Math.max(still + 0.2 * beat, mix(still, blow, Math.exp(-on * 2)), mix(still, QUAKE.end, smooth((QUAKE.last - left) / (QUAKE.last * 0.6))));
  }
  /** The light that goes up from the gun, for the shaft that is laid over the picture; null = it aims at the ground itself. */
  get rising(): { x: number; h: number; y: number; k: number; age: number } | null {
    if (!this.plan.sky) return null;
    return { x: this.from.x, h: this.plan.body === 3 ? WALL_H + guns.SKY.up : this.tower.head + 0.3, y: this.from.y, k: this.out * (this.t < this.charge ? 1 : 0.5 + 0.5 * Math.exp(-(this.t - this.charge) * 6)), age: Math.max(0, this.t - this.shot) };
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
    // Where all of them stand is asked once, not for every place it tries.
    const xs: number[] = [], ys: number[] = [];
    for (const m of board.b.monsters) {
      const v = show.monsters.get(m.id);
      xs.push(v ? v.x : m.x + 0.5);
      ys.push(v ? v.y : m.y + 0.5);
    }
    const count = (x: number, y: number): number => {
      let n = 0;
      for (let i = 0; i < xs.length; i++) {
        const dx = (xs[i] as number) - x, dy = (ys[i] as number) - y;
        if (dx * dx + dy * dy < R * R) n += box.y - (ys[i] as number) < PRESS.within ? 1 : PRESS.others;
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
    Object.assign(this.deck, { x: deck.x, y: deck.y, w: deck.size, h: deck.size });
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
    // From the blow on it holds on to the place in the ground that it has struck, also when the machine drives.
    if (on >= 0) {
      this.place.x -= show.passed.x;
      this.place.y -= show.passed.y;
    }
    this.scorch.pass(show.passed.x, show.passed.y);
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
    // In the leap the one lamp with shadows stands in the glass itself: there its own iron would throw black wedges over the base.
    glass.castShadow = out <= 0 || on >= 0;
    let before: readonly [number, number, number] = [this.x, WALL_H + guns.GREAT.up, this.y];
    for (let i = 0; i < prisms.length; i++) {
      const p = prisms[i] as { x: number; y: number }, next = prisms[i + 1], { design, head } = this.tower;
      const here = [deck.x + p.x, head, deck.y + p.y] as const, then = next ? [deck.x + next.x, head, deck.y + next.y] as const : this.plan.sky ? [here[0], 99, here[2]] as const : [spot.x, 0, spot.y] as const;
      poseTower(glass, {
        design, x: here[0], y: WALL_H, z: here[2], come: here.map((v, j) => v - (before[j] as number)), go: then.map((v, j) => v - (here[j] as number)),
        jerk: this.jerk(i), wake: smooth((u - 0.45) / 0.3) * (1 - smooth((end - 2.4) / 3.4)), load: t < this.shot ? load * (1 - hush) : 0, out: this.lenses[i] ? out * Math.min(1, 4 * (this.lenses[i] as { k: number }).k) : 0,
      });
      before = here;
    }
    const { shot } = this, lit = t - shot;
    const shake = out > 0 ? 0.014 * Math.sin(now * 71) : load > 0.5 && t < shot ? 0.006 * (load - 0.5) * 2 * (1 - hush) * Math.sin(now * 67) : 0;
    const kick = lit < 0 ? 0 : (1 - Math.exp(-lit * 24)) * (end < 0 ? 0.5 + 0.16 * Math.cos(lit * 9) * Math.exp(-lit * 2.6) : 0.5 * (1 - smooth((end - 0.6) / 2.4)));
    // Its shells open in two heavy pushes, and shut when it has cooled.
    const open = t < shot ? 0.4 * smooth((u - 0.08) / 0.14) + 0.6 * smooth((u - 0.44) / 0.2) : 1 - smooth((end - 3.4) / 2.6);
    const heat = t < shot ? load ** 1.25 : end < 0 ? 1 : 0.72 * Math.exp(-end * 0.42);
    const live = (0.93 + 0.07 * Math.sin(now * 19) * Math.sin(now * 31)) * (1 - 0.6 * hush);
    const which = this.plan.body;
    // Its barrel rises while it charges, until the light can leave straight along it for the glass of the first tower.
    const [reach, rise] = guns.greatMouth(0.75, 0), tip = first && which === 0 ? ready * Math.atan2(this.tower.head - WALL_H - rise, Math.hypot(first.x - at.x, first.y - at.y) - reach) : 0;
    if (which === 3) guns.poseSky(bodies[3], { x: this.x, y: WALL_H, z: this.y, open, heat, kick: 2 * kick + 6 * shake, live, out });
    else if (which > 0) {
      const at = { x: this.x, y: WALL_H, z: this.y, aim: this.aim, fill: t < this.charge ? load : heat, live, out, scale: GROWN };
      if (which === 1) guns.posePot(bodies[1], at);
      else guns.poseDish(bodies[2], at);
    } else guns.poseGreat(bodies[0], { x: this.x, y: WALL_H, z: this.y, aim: this.aim, open, heat, kick: kick + shake, live, out, tip, chips: [this.chip(0), this.chip(1), this.chip(2)] });

    if (this.plan.sky && was < shot && t >= shot) range.shove('blast', 0, 1);
    if (was < this.charge && t >= this.charge) {
      range.shove('strike', this.deck.x + 4.5 - spot.x, this.deck.y + 4.5 - spot.y);
      // Everyone on board flinches, and the outer walls feel it.
      for (const o of board.b.otters) {
        const v = show.otters.get(o.id);
        if (v) v.hurt = 1;
      }
    }
    // Each later push is felt as one low blow of the camera.
    if (this.heavy && !this.soft) for (let i = 1; i < SWELLS.length; i++) if (was - this.charge < (SWELLS[i] as number) && on >= (SWELLS[i] as number)) range.shove(i === SWELLS.length - 1 ? 'wall' : 'strike', this.deck.x + 4.5 - spot.x, this.deck.y + 4.5 - spot.y);
    // They turn their backs to the light and cower as long as it stands.
    if (on > 0.5 && end < 0.4) for (const o of board.b.otters) {
      const v = show.otters.get(o.id);
      if (v) v.angle = Math.atan2(o.y + 0.5 - spot.y, o.x + 0.5 - spot.x);
    }
    this.stand(on, show, dt);
    this.burn(board, show, now);
    if (which < 3) {
      const own = [guns.GREAT, guns.POT, guns.DISH][which] as { front: number; up: number }, grown = which ? GROWN : 1, front = own.front * grown - (which ? 0 : kick);
      const [far, high] = tip > 0 ? guns.greatMouth(tip, kick) : [front, own.up * grown];
      this.mouth.x = ray.x = this.x + Math.cos(this.aim) * far;
      this.mouth.y = ray.y = this.y + Math.sin(this.aim) * far;
      this.mouth.h = ray.h = WALL_H + high;
      if (prism) {
        [ray.x, ray.y] = [this.from.x, this.from.y];
        ray.h = this.tower.head;
      }
      ray.tx = spot.x;
      ray.ty = spot.y;
    }
  }

  private stand(on: number, show: Show, dt: number): void {
    const { standing: s, spot } = this;
    [s.x, s.y, s.radius, s.on, s.off] = [spot.x, spot.y, this.size / 2, on, on - COURSE.sweep];
    // With flashes reduced the core comes up slowly.
    this.torn.set(s, show.ground, dt, this.heavy && on >= 0 ? (s.off < 0 ? 1 : 1 - smooth(s.off / FADE)) * (this.soft ? 0.3 + 0.7 * smooth(on / 0.9) : 1) : 0, this.strain);
  }
  /** What stands in it is a black outline and gone; round it they burn, layer by layer; farther off they are pushed back. */
  private burn(board: Board, show: Show, now: number): void {
    const { spot, standing } = this, { on, off } = standing, R = standing.radius;
    if (on < 0 || off > 3) return;
    const front = R + 17 * (1 - Math.exp(-2.3 * on));
    let beat = 0;
    for (let i = board.b.monsters.length - 1; i >= 0; i--) {
      const m = board.b.monsters[i];
      if (!m) continue;
      const v = show.monsters.get(m.id), x = v ? v.x : m.x + 0.5, y = v ? v.y : m.y + 0.5;
      const far = Math.hypot(x - spot.x, y - spot.y), away = Math.atan2(y - spot.y, x - spot.x), chance = hash2(m.id, 1, 71);
      if (far < R + 0.15 && off < 0) {
        // They stand as black outlines, and are torn outward: one after the other, for all at once would be one more flash.
        if (v) v.heat = 0.16;
        // In front of a core that has an edge those at its rim stand longest.
        const out = (far - R * CORE) / (R - R * CORE), stands = !this.heavy ? 0.26 + 0.04 * (far / R) + 0.5 * chance : out < 0 ? 0.16 + 0.5 * chance : 0.45 + 0.9 * out + 1.3 * chance;
        if (this.heavy && v) {
          v.stun = Math.max(v.stun, 0.15);
          v.act = 'stand';
          v.x += Math.cos(away) * 0.5 * smooth(on / 0.3);
          v.y += Math.sin(away) * 0.5 * smooth(on / 0.3);
        }
        if (on > stands) {
          this.range.kill(m.id, { angle: away, thrown: 0, heat: 1, after: 0, ash: true });
          this.scorch.ash(now, x, y, away, 1);
        }
        continue;
      }
      if (far > front) continue;
      const since = on - reached(far - R), rim = far - R;
      if (v) {
        // The blow: bent away from it and dazed for a moment; and nobody walks on into the blaze.
        const push = 2.6 * Math.exp(-rim * 0.13) * smooth(since / 0.16) * (1 - smooth((since - 0.5) / 2.2));
        // And again with every front that comes by.
        beat = 0;
        for (let j = 1; j < BEATS.length; j++) {
          const [at, k] = BEATS[j] as readonly [number, number], s = on - at - reached(rim);
          if (s > 0 && s < 1.2) beat += 0.6 * k * Math.exp(-rim * 0.13) * smooth(s / 0.1) * (1 - smooth((s - 0.12) / 0.9));
        }
        const back = off < 0 ? 0.9 * smooth((on - 0.6) / 2.5) * smoothstep(R * 2.4, 0, rim) : 0;
        // They stagger, turn their backs and forget the wall as long as it stands.
        const sway = off < 0.6 ? 0.13 * Math.sin(now * (5 + 3 * chance) + m.id) * smoothstep(R * 3, 0, rim) : 0;
        v.x += Math.cos(away) * (push + back + beat) - Math.sin(away) * sway;
        v.y += Math.sin(away) * (push + back + beat) + Math.cos(away) * sway;
        this.outside(board, v, m.x + 0.5, m.y + 0.5);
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
          this.scorch.ash(now, x, y, away, 1);
        }
      } else if (rim < R * 1.1 && chance < 0.8) {
        // One after the other to the very end: a black outline for a moment, then torn away.
        const ends = 0.35 + 4.4 * hash2(m.id, 2, 71) ** 0.8 * Math.min(1, 0.35 + rim / R);
        if (v && since > ends - 0.35) v.heat = 0.16;
        if (since > ends) {
          const ash = off < 0 && rim < R * (0.45 + 0.45 * chance);
          this.range.kill(m.id, { angle: away, thrown: 0.6, heat: 0.15, after: 0, ash });
          if (ash) this.scorch.ash(now, x, y, away, 1);
        }
      }
    }
  }

  /** Whoever is thrown against the wall stays before it: nobody may be seen in the rooms. `x`, `y` = where he truly is. */
  private outside(board: Board, v: Spot2, x: number, y: number): void {
    const { box } = board.d, by = 0.45, [w, e, n, s] = [box.x - by, box.x + box.w + by, box.y - by, box.y + box.h + by];
    if (v.x <= w || v.x >= e || v.y <= n || v.y >= s) return;
    if (y < box.y) v.y = Math.max(n - 0.5, Math.min(n, y));
    else if (y > box.y + box.h) v.y = s;
    else if (x < box.x) v.x = w;
    else if (x > box.x + box.w) v.x = e;
  }

  light(rig: LightRig, calm: boolean): void {
    const { t, out } = this, soft = calm ? 0.45 : 1;
    const k = t < this.shot ? this.load ** 2 * (1 - 0.8 * this.hush) : Math.exp(-Math.max(0, t - this.charge - COURSE.sweep) * 0.9);
    rig.flash(this.x, WALL_H + 1.7, this.y, 5.5, out > 0 ? WHITE : HOT, (out > 0 ? 3.5 * out : 7 * k) * soft);
    const { standing } = this, R = standing.radius, on = standing.on, off = standing.off;
    // The picture of the first touch is already lit: the matter is drawn after the lamps.
    const power = on >= 0 && on < 0.1 ? 1 : this.power;
    // While it charges the place is already lit from above, faint and cold, more and more; whoever stands there casts a shadow.
    const left = this.charge - t, sky = !!this.plan.sky;
    if (left > 0 && left < PILOT) {
      const u = 1 - left / PILOT, k = (0.12 + u ** 2.2) * (1 + 0.2 * Math.sin(t * 23) * Math.sin(t * 11)) * soft;
      if (sky && out > 0) {
        // The light that leaves the gun is the moment: hard, and with long shadows through the rooms.
        rig.blast(this.from.x, WALL_H + 2.4, this.from.y, 30, WHITE, 78 * out * soft, 1.3);
        rig.flash(this.spot.x, 7, this.spot.y, 14, WHITE, (330 + 130 * smooth(1 - left / this.lead)) * soft);
      } else if (out > 0) {
        // The light leaps: from wherever it is now it throws hard shadows through the rooms.
        // The last lens stands on the wall: it stays weaker, for what it lights outside is dark again a moment later.
        const at = this.lenses.reduce<{ x: number; y: number; h: number }>((p, l) => (l.k > 0 ? l : p), this.mouth), last = at === this.lenses[this.lenses.length - 1];
        rig.blast(at.x, at === this.mouth ? Math.max(WALL_H + 2, at.h + 0.5) : at.h, at.y, 30, WHITE, (at === this.mouth ? 90 : last ? 66 : 130) * soft, 1.37);
      } else rig.blast(this.spot.x - 1, 4.5, this.spot.y + 1, 18, WHITE, 32 * k, 1.5);
      rig.flash(this.spot.x, 1.2, this.spot.y, 7, WHITE, 22 * k);
    }
    if (sky && out > 0) {
      rig.flash(this.from.x, WALL_H + 2.6, this.from.y, 15, WHITE, (on < 0 ? 9 : 20) * out * soft);
      rig.flash(this.from.x, WALL_H + 0.8, this.from.y, 4, WHITE, 14 * out * soft);
    }
    // The smoke that hangs there opens where the light goes through it, and closes slowly.
    const through = on < 0 ? 0 : off < 0 ? smooth(on / 0.12) : 1 - smooth(off / 0.9);
    if (through > 0) shaft(this.spot.x, this.spot.y, this.size * 0.5, through);
    if (on >= 0 && off < 0) {
      // One lamp throws the shadows; it is as strong as the light that can be seen.
      const k = 1.8 * power * (this.heavy ? strained(on, this.lead) : steady(on)) * (calm ? gentle(on) : 1) * (this.heavy ? FOOT.world : 1);
      // It dies away slowly to about twenty tiles: beyond that it is still night, and the long shadows run out into it.
      rig.blast(standing.x, 3.2, standing.y, 30, WHITE, 78 * k, 1.455);
      rig.flash(standing.x, 0.7, standing.y, 5.5, WHITE, 70 * k);
      // What lights the dust: from the middle outward, and a little from above, or its billows would have no shape.
      rig.flash(standing.x, 3.5, standing.y, R * 5, WHITE, (this.heavy ? 12 : 24) * k);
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
      // What the light sheds on its way lies under its true place on the map: wide and faint under the high stretches, narrow
      // and bright where it leaves and where it comes down.
      let ax = this.mouth.x, ay = this.mouth.y, ah = this.mouth.h;
      const { head } = this.tower, strong = out * soft;
      for (let i = 0; i <= prisms.length; i++) {
        const p = prisms[i], last = !p, u = this.way(i);
        if (u <= 0 || (last && this.plan.sky)) break;
        const [bx, by, bh] = p ? [deck.x + p.x, deck.y + p.y, head] : [this.spot.x, this.spot.y, 0.4];
        const low = (h: number): number => 0.4 + h * SHED.low;
        rig.line(ax, low(ah), ay, mix(ax, bx, u), low(mix(ah, bh, u)), mix(ay, by, u), SHED.reach, WHITE, SHED.k * strong);
        if (p) {
          const k = this.lenses[i]?.k ?? 0;
          // Its shaft stands in the light of its own glass, from the head down to the foot.
          rig.flash(bx, WALL_H + (head - WALL_H) * 0.6, by + 2.4, 5.5, WHITE, 4 * Math.min(1, 4 * k) * strong);
          // The one on the outer wall shines on the field as well: it is lit there once, by the strike, and must not sink again after it.
          rig.flash(bx, bh, by, head + 7, WHITE, i === prisms.length - 1 ? 5 * Math.min(1, 4 * k) * out : 26 * k);
        }
        [ax, ay, ah] = [bx, by, bh];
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
    const y0 = GROUND_Y, more = this.heavy ? HEAVY.earth : 1;
    // Heavy molten splashes, thrown in arcs by the blow; and stones.
    if (on < 2.6) for (let i = 0; i < 64 * more; i++) {
      const a = hash2(i, 4, 91) * Math.PI * 2, melt = i < 12;
      b.fragment(x + Math.cos(a) * R * 0.6 * hash2(i, 8, 91), y0 + 0.1, y + Math.sin(a) * R * 0.6 * hash2(i, 9, 91), y0, melt ? 71 : 73, i, on, melt ? SPLASH : EARTH, { angle: a, spread: 0.3 });
    }
    // Pieces of the ground lift at the rim, more and larger ones the longer it stands.
    if (off < 0) {
      const lifts = 40 * more, first = Math.floor(now * lifts), grow = smooth(on / 4.5);
      for (let i = 0; i < 64 * more; i++) {
        const n = first - i, a = hash2(n, 6, 91) * Math.PI * 2, d = this.heavy ? R * (CORE * 0.9 + 0.5 * hash2(n, 7, 91)) : R * (1 + 0.35 * more * hash2(n, 7, 91));
        if (now - n / lifts < on && hash2(n, 8, 91) < 0.35 + 0.65 * grow) b.fragment(x + Math.cos(a) * d, y0 + 0.05, y + Math.sin(a) * d, y0, 11, n % 4096, now - n / lifts, this.heavy ? CHIP : LIFT, { angle: a, spread: 1.2 });
      }
    }
    if (on < COURSE.sweep) {
      // With every blow a ring of dust and ash, in bundles, low over the ground.
      for (let n = 0; n < BEATS.length; n++) {
        const [at, k] = BEATS[n] as readonly [number, number], age = on - at;
        if (age < 0 || age > SWEEP.life) continue;
        const many = !this.heavy ? (n === 0 ? 150 : 90 * k) : n === 0 ? 300 : SWELLS.some((s) => s === at) ? 90 : 24;
        for (let i = 0; i < many; i++) {
          const bundle = hash2(i % 17, n, 93) * Math.PI * 2, a = bundle + (hash2(i, n, 94) - 0.5) * 0.5, d = 2 + 1.2 * hash2(i, n, 95) + (this.heavy ? 0.8 : 0);
          b.fragment(x + Math.cos(a) * d, y0 + 0.1, y + Math.sin(a) * d, y0, 17 + n, i, age - 0.08 * hash2(i, n, 96), this.heavy && n > 0 ? CLODS : SWEEP, { angle: a, spread: 0.12 });
        }
      }
    }
    // White-hot grains are torn off the edge of the core, low and outward, and lose their light within a few tiles.
    if (this.heavy && off < 0) for (let i = 0; i < 90; i++) {
      const life = 0.35 + 0.5 * hash2(i, 1, 101), run = now / life + hash2(i, 2, 101), n = Math.floor(run), t = run - n;
      if (t * life > on || hash2(i, n % 997, 102) > 0.55 + 0.45 * smooth(on / 4)) continue;
      const a = hash2(i, n % 997, 103) * Math.PI * 2, a2 = a + 0.9 * (hash2(i, n % 997, 104) - 0.5), v = 3 + 9 * hash2(i, n % 997, 105) ** 2, up = 1 + 4 * hash2(i, n % 997, 106), d = R * CORE * (0.85 + 0.25 * hash2(i, n % 997, 107));
      const at = (u: number): Vec3 => [x + Math.cos(a) * d + Math.cos(a2) * v * u, y0 + 0.1 + Math.max(0, up * u - 6 * u * u), y + Math.sin(a) * d + Math.sin(a2) * v * u];
      const p = at(Math.max(0, t * life - 0.03)), q = at(t * life), c = 3 * (1 - t) ** 1.5 * (calm ? 0.6 : 1);
      b.streak(...p, ...q, 0.05 + 0.07 * hash2(i, 3, 101) ** 2, c, c * (0.95 - 0.3 * t), c * (0.88 - 0.6 * t));
    }
    // A narrow stream of embers rises over the hot middle.
    const lit = 1 - 0.45 * this.day; // in the sun a spark that is as bright as by night is a white speck
    if (off > 0.2) for (let i = 0; i < 46 * Math.exp(-off * 0.12); i++) {
      const life = 1.8 + 1.8 * hash2(i, 1, 95), t = (now / life + hash2(i, 2, 95)) % 1, a = hash2(i, 3, 95) * Math.PI * 2, d = R * 0.45 * hash2(i, 4, 95) ** 0.6, c = (calm ? 0.8 : 1.2) * (1 - t) * Math.min(1, t * 8);
      b.disc(x + Math.cos(a) * d + Math.sin(now * 1.7 + i) * 0.3 * t + 1.6 * t * t, y0 + 0.2 + 6 * t, y + Math.sin(a) * d - 0.8 * t, (0.09 + 0.06 * hash2(i, 5, 95)) * lit, c * 4 * lit, c * 1.25 * lit * lit, c * 0.22 * lit * lit);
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
    this.see(calm);
    this.scorch.draw(b, now);
    this.air(b, now, calm);
    const { prisms } = this.plan;
    const sky = !!this.plan.sky, since = t - this.charge;
    const jit = (i: number): number => 0.022 * Math.sin(now * (43 + 7 * i) + i * 2.1);
    // While it charges a hair of light already joins the gun, the lenses and the place, and trembles.
    const hair = this.plan.body === 3 || t >= this.shot ? 0 : smooth((load - 0.3) / 0.55) * (1 - hush) * (calm ? 0.7 : 1);
    if (hair > 0.01) {
      let ax = this.mouth.x, ay = this.mouth.y, ah = this.mouth.h;
      for (let i = 0; i <= prisms.length; i++) {
        const l = this.lenses[i], c = hair * (0.3 + 0.5 * load) * (0.75 + 0.25 * Math.sin(now * 23 + i * 2) * Math.sin(now * 37 + i)) * (1 + 1.2 * this.day);
        if (!l && sky) break;
        const [bx, bh, by] = l ? [l.x, l.h, l.y] : [ray.tx, 0, ray.ty];
        b.streak(ax + jit(i), ah, ay + jit(i + 3), bx + jit(i + 1), bh, by + jit(i + 4), 0.07, c, c, c);
        [ax, ay, ah] = [bx, by, bh];
      }
    }
    const down = out * (calm ? 0.6 : 1) * (1 - 0.9 * smooth((since - 0.2) / 0.7)); // then what wells up has swallowed it
    // Out of the sky it comes as thin as it left: down the picture, and into what wells up to meet it.
    if (sky && since >= -FALL && out > 0) ribbons.put(LINE.razor, this.spot.x, 0.4, this.spot.y - 26, this.spot.x, 0.4, this.spot.y - 26 * (1 - clamp01((since + FALL) / FALL)), 0.36, 0.36, down, down, down, 0.3, 0, 38, 0);
    if (this.plan.body !== 3 && out > 0) {
      const k = out * (calm ? 0.6 : 1);
      let ax = this.mouth.x, ay = this.mouth.y, ah = this.mouth.h;
      for (let i = 0; i < prisms.length; i++) {
        const p = prisms[i] as { x: number; y: number }, px = ox + p.x, py = oy + p.y, h = this.tower.head;
        // High over the heads of everyone, from the gun to the lens and on to the next.
        const u = this.way(i);
        const w0 = this.thick(LEAP * i, calm), w1 = this.thick(LEAP * (i + 1), calm);
        if (out > 0 && u > 0) ribbons.put(LINE.razor, ax + jit(i), ah, ay + jit(i + 5), mix(ax, px, u) + jit(i + 1) * u, mix(ah, h, u), mix(ay, py, u) + jit(i + 6) * u, RAZOR * w0, RAZOR * w1, k, k, k, 0.3, ah / HIGH, 40 + i, mix(ah, h, u) / HIGH);
        [ax, ay, ah] = [px, py, h];
      }
      const u = this.way(prisms.length);
      if (out > 0 && !sky && u > 0) {
        // The last stretch swells from the glass to the place, and there it is the column itself.
        const long = Math.hypot(ray.tx - ax, 0.4 - ah, ray.ty - ay), v = u * (1 + SWELL.on / long), w0 = this.thick(LEAP * prisms.length, calm), w1 = this.thick(LEAP * (prisms.length + 1), calm), thick = (0.55 + 0.45 * smooth((since + 0.02) / 0.25)) * (1 + 0.45 * (mix(w0, w1, 0.5) - 1));
        if (prisms.length > 0) ribbons.put(LINE.swell, ax, ah, ay, mix(ax, ray.tx, v), mix(ah, 0.4, v), mix(ay, ray.ty, v), 3 * SWELL.half, 3 * SWELL.half, k, k, k, thick, 0, 39);
        else ribbons.put(LINE.razor, ax + jit(0), ah, ay + jit(5), mix(ax, ray.tx, u), mix(ah, 0.4, u), mix(ay, ray.ty, u), 0.36, 0.36, k, k, k, 0.3, ah / HIGH, 39, mix(ah, 0.4, u) / HIGH);
      }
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
