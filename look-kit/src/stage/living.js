// The base with everything in it. One class for the living base, the attack and the drive: they share the walls, the
// devices, the goods and the otters, and differ in what a frame does with them.
import { Base } from './base.js';
import { Props } from './props.js';
import { Agent, Ways } from './agents.js';
import { PLAN, DEVICES, TURRETS, MORTARS, STEPS, RING, SPOTS, TIMETABLE, STOCK, MOVES, CROPS, DAY, cost, height, isOuterWall } from './home.js';
import { TIER, DUSK, mixTier } from '../view/view.js';
import { STEP_H } from '../view/dims.js';
import { hands, burden } from '../kit/otter.js';
import { rackSpot, floorSpot } from '../kit/goods.js';
import { SHELF, FREEZER_SHELF } from '../kit/racks.js';
import { BLANKETS } from '../kit/beds.js';
import { clamp01, smooth } from '../kit/common.js';

const wallYaw = (x, y) => (y <= 1 && x > 0 && !(x === 1 && y > 1) ? 0 : y >= 7 ? Math.PI : x <= 1 ? Math.PI / 2 : -Math.PI / 2);
const HAND = {}, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Living {
  /** o: { step: 'a' | 'b' | 'c' | 'both', ring: the whole inside of the outer wall is lined with steps } */
  constructor(view, o = {}) {
    this.view = view; this.o = o;
    this.base = new Base(view, PLAN);
    this.props = new Props(view.scene);
    this.cells = o.ring ? RING : STEPS;
    const at = new Set(this.cells.map(([x, y]) => `${x},${y}`));
    this.height = o.ring ? (x, z) => (at.has(`${Math.floor(x)},${Math.floor(z)}`) ? STEP_H : 0) : height;
    this.setStep(o.step || 'a');
    this.devices = DEVICES.map((d) => ({ ...d, key: `${d.x},${d.z}` }));
    this.guns = [...TURRETS.map((g, i) => ({ ...g, id: 'turret', n: i })), ...MORTARS.map((g, i) => ({ ...g, id: 'mortar', n: i + 10 }))].map((g) => ({ ...g, rest: Math.atan2(g.z - 4.5, (g.x - 9) * 0.4), aim: Math.atan2(g.z - 4.5, (g.x - 9) * 0.4), wake: 0, since: -1, shot: 0, mode: 'on', hurt: 0 }));
    this.ways = new Ways(18, 9, cost);
    this.tier = {};
  }
  /** Which kind of firing step: 'a' one layer along the wall, 'b' single pieces, 'c' a platform that joins, 'both' = a and b, half the base each. */
  setStep(kind) {
    this.step = kind;
    const c = kind === 'c', a = kind === 'a' ? this.cells : kind === 'b' || c ? [] : this.cells.filter(([x]) => x <= 9), b = kind === 'b' ? this.cells : kind === 'a' || c ? [] : this.cells.filter(([x]) => x > 9);
    this.props.build('walkway', { cells: a.length ? a : [[-50, -50]], isWall: isOuterWall });
    this.props.build('platform', { cells: c ? this.cells : [[-50, -50]], isWall: isOuterWall });
    this.stepA = a.length > 0; this.stepC = c;
    this.stepB = b.map(([x, y]) => ({ x: x + 0.5, z: y + 0.5, yaw: wallYaw(x, y) }));
  }
  putSteps() { if (this.stepC) this.props.put('platform', this.zero ||= {}); if (this.stepA) this.props.put('walkway', this.zero ||= {}); for (const s of this.stepB) this.props.put('step', s); }
  goods(kind, x, y, z, yaw = 0, scale = 1) { this.props.put('goods', { kind, x, y, z, yaw, scale }); }
  /** What lies in the racks and on the floor at second t of the day. */
  stock(t) {
    const S = {};
    for (const k in STOCK) S[k] = { ...STOCK[k].start };
    for (const [at, k, kind, n] of MOVES) if (at <= t) S[k][kind] = (S[k][kind] || 0) + n;
    for (const k in S) {
      const o = STOCK[k]; let i = 0;
      for (const kind in S[k]) for (let n = 0; n < S[k][kind] && i < 8; n++, i++) { const p = o.floor ? floorSpot(i) : rackSpot(i, o.freezer ? FREEZER_SHELF : SHELF); this.goods(kind, o.x + p[0], p[1], o.z + p[2], p[3], o.freezer ? 0.86 : 1); }
    }
  }
  /** The otters' states, with what they carry; opens doors in front of them. */
  crew(list, t) {
    for (const s of list) {
      s.i = undefined;
      this.props.put('otter', s);
      if (s.goods && (s.act === 'carry' || s.act === 'reach')) { hands(s, t, HAND); this.goods(s.goods, HAND.x, HAND.y, HAND.z, HAND.yaw, 0.95); }
      if (s.load !== undefined) this.props.put('otter', burden(s, s.load));
    }
    for (const d of this.base.doors) { let best = 9; for (const s of list) best = Math.min(best, near(s, d)); const want = best < 0.95 ? 1 : 0; d.want = want; d.open = d.lock ? 0 : smooth(clamp01((1.35 - best) / 0.55)); }
  }
  dispose() { this.base.dispose(); this.props.dispose(); }
}

const lampLevel = (t) => 1 - 0.86 * smooth((t - 41) / 3) * (1 - smooth((t - 55) / 3)); // the bedroom sleeps
/** How dark it is at second t of the day: 0 day, 1 dusk, 2 night. */
export const darkness = (t) => (t < 2.5 ? 1 - smooth((t + 0.5) / 3) : t < 27 ? 0 : t < 33 ? smooth((t - 27) / 6) : t < 35 ? 1 : t < 41 ? 1 + smooth((t - 35) / 6) : t < 55 ? 2 : t < 58 ? 2 - smooth((t - 55) / 3) : 1 - smooth((t - 59.5) / 3) * 0);
export function dayTier(out, d) { return d <= 1 ? mixTier(out, TIER.day, DUSK, d) : mixTier(out, DUSK, TIER.night, d - 1); }

/** A day of ten otters in sixty seconds. */
export class HomeScene extends Living {
  constructor(view, o) { super(view, o); this.agents = TIMETABLE.map((l, i) => new Agent(i, l, SPOTS, this.ways, DAY)); this.length = DAY; this.start = 6; }
  frame(time, dt, safe) {
    const { view, props, base } = this, t = ((time % DAY) + DAY) % DAY, crew = this.agents.map((a) => a.at(t, this.height)), at = (spot, act) => crew.some((s) => s.leg.spot === spot && s.act === act && s.there >= 0);
    for (const s of crew) {
      if (s.act === 'gear') { const k = clamp01(s.there / 4); s.k = s.leg.o.back ? 1 - k : k; s.outfit = 'work'; }
      else if (s.leg.o.back) s.outfit = 'combat';
      if (s.act === 'tired') s.mood = undefined;
    }
    props.begin(); this.putSteps(); this.stock(t);
    const fuel = 0.78 - 0.4 * (t / DAY) + (t > 14.2 ? 0.2 : 0) + (t > 18.2 ? 0.2 : 0), guard = crew[8], away = guard.leg.o.outfit === 'combat' || (guard.act === 'gear' && guard.there > 0);
    for (const d of this.devices) {
      const s = props.put(d.id, (d.s ||= { x: d.x, z: d.z, yaw: d.yaw, mode: 'idle' }));
      if (d.id === 'heart') { s.fuel = fuel; s.tier = this.o.tier || 1; s.burn = 1; }
      else if (d.id === 'drill') { s.mode = at('drill', 'dig') ? 'work' : 'idle'; s.ore = t > 36 && t < 52; s.fill = 0.3 + 0.7 * ((t / 9) % 1); }
      else if (d.id === 'smelter') s.mode = 'work';
      else if (d.id === 'stove') { s.mode = at('stove', 'cook') ? 'work' : 'idle'; }
      else if (d.id === 'workbench') s.mode = at('bench', 'build') ? 'work' : 'idle';
      else if (d.id === 'research') s.mode = at('research', 'study') ? 'work' : 'idle';
      else if (d.id === 'refinery') { s.mode = at('refine', 'study') ? 'work' : 'idle'; s.product = t < 20 ? 'chemfuel' : 'polymer'; }
      else if (d.id === 'freezer') s.mode = 'work';
      else if (d.id === 'combatRack') s.taken = [0, 0, 0, 0, away ? 1 : 0, 0, 0, 0];
      else if (d.id === 'bed') { const i = Math.round(d.x - 10.5), who = crew.find((c) => c.leg.spot === `bed${i}` && c.act === 'sleep' && c.mix > 0.6); s.used = who ? 1 : 0; s.color = BLANKETS[i]; }
      else if (d.id === 'hospital') { s.used = d.x < 15 ? 1 : 0; s.mode = 'work'; }
      else if (CROPS[d.key] !== undefined) { const g = (t - CROPS[d.key] + DAY) % DAY; s.grow = Math.min(1, g / (DAY - 5)); s.mode = 'work'; }
    }
    for (const g of this.guns) { g.aim = g.rest; props.put(g.id, g); }
    this.crew(crew, t);
    const dark = darkness(t);
    dayTier(this.tier, dark);
    for (const r of base.rooms) { r.emergency = 0; r.warm = r.name === 'bedroom' ? lampLevel(t) : r.name === 'sick' ? 1 - 0.5 * smooth((t - 41) / 3) * (1 - smooth((t - 55) / 3)) : 1; }
    base.sync({ time: t, anchor: 1, travel: 0, speed: 0, cable: 0 });
    props.draw(view.fx, t);
    return { time: t, tier: this.tier, home: 1, power: 0, gen: 1, ground: true, pods: base.pods, lift: base.lift, bounds: base.bounds, offset: OFFSET, dir: UP, rooms: base.rooms };
  }
  caption(t) { const d = darkness(t % DAY); return d < 0.5 ? '낮' : d < 1.5 ? (t % DAY < 20 ? '새벽' : '저녁') : '밤'; }
}
export const OFFSET = { x: 0, y: 0 }, UP = { x: 0, y: -1 };

/** The three kinds of firing step in the same base, lined all round: one kind only, or (a) and (b) half and half. */
export class StepScene extends Living {
  constructor(view, o) {
    super(view, { ...o, ring: true, step: o.step || 'both' });
    this.length = 0; this.start = 0;
    this.posts = [[3.5, 1.5], [1.5, 4.5], [5.5, 7.5], [12.5, 1.5], [16.5, 6.5], [15.5, 7.5]].map(([x, z], i) => ({ who: i, x, z, y: STEP_H, face: z < 2 ? -Math.PI / 2 : z > 7 ? Math.PI / 2 : x < 2 ? Math.PI : 0, act: 'ready', outfit: 'combat' }));
  }
  frame(t) {
    const { props, base } = this;
    props.begin(); this.putSteps();
    for (const d of this.devices) if (['heart', 'lever', 'combatRack', 'bed'].includes(d.id)) props.put(d.id, { x: d.x, z: d.z, yaw: d.yaw, fuel: 0.8, sets: 2, color: BLANKETS[Math.round(d.x) % 8] });
    for (const g of this.guns) props.put(g.id, g);
    // they walk a little along the run, so that it can be judged as something to walk on
    const crew = this.posts.map((p, i) => { const k = (t * 0.12 + i * 0.37) % 1, go = k > 0.5, a = go ? (k - 0.5) * 2 : 0, along = p.face === 0 || p.face === Math.PI ? 'z' : 'x', dist = Math.sin(a * Math.PI * 2) * 1.2, s = { ...p }; if (go) { s[along] += dist; const fw = Math.cos(a * Math.PI * 2) > 0; s.act = 'walk'; s.step = Math.abs(dist); s.face = along === 'x' ? (fw ? 0 : Math.PI) : fw ? Math.PI / 2 : -Math.PI / 2; } return s; });
    this.crew(crew, t);
    for (const r of base.rooms) { r.warm = 1; r.emergency = 0; }
    base.sync({ time: t, anchor: 1, cable: 0 });
    props.draw(this.view.fx, t);
    return { time: t, tier: this.o.night ? TIER.night : TIER.day, home: 1, power: 0, gen: 1, ground: true, pods: base.pods, lift: base.lift, bounds: base.bounds, offset: OFFSET, dir: UP, rooms: base.rooms };
  }
}
