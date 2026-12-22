// The attack: the lever goes down, the home lights go out room by room, the guns wake, two hundred monsters press
// against the walls, one otter is hit and carried off, one gun loses its power and one is wrecked, then it is over.
// Everything here is staged for looking at [Claude, for testing]; no number is a rule of the game.
import { Living, OFFSET, UP } from './living.js';
import { SPOTS } from './home.js';
import { Agent } from './agents.js';
import { TIER } from '../view/view.js';
import { STEP_H, GROUND_Y } from '../view/dims.js';
import { GONE, KINDS } from '../kit/monster.js';
import { mouth, eye } from '../kit/turret.js';
import { muzzle } from '../kit/otter.js';
import { BLANKETS } from '../kit/beds.js';
import { clamp01, smooth } from '../kit/common.js';
import { rng, hash2 } from '../core/rng.js';

const LEN = 48, PULL = 2.6, STOP = 25, UPAGAIN = 41, DT = 1 / 30, H = {}, C = { outfit: 'combat' }, PI = Math.PI;
const POWER = { x: 3, at: 27, back: 34 }; // gun 3 is switched off for lack of power for a while
const WRECK = { x: 5, hurt: 19, dead: 24.5 }; // gun 5 is damaged, then wrecked
const DAMAGE = [[7, 0, 15, 19, 23], [0, 6, 17, 22, 40], [11, 8, 13, 18, 26, 31], [6, 8, 20, 27, 99], [17, 2, 16, 24, 99]]; // x, y, seconds of stage 1, 2, 3, wreck
const post = (i) => `post${i}`;
const LEGS = [
  [[0, 'bed0', 'sleep'], [3.0, 'gear5', 'gear', H], [9, post(4), 'fire', C], [42, 'gear5', 'gear', { ...C, back: true }]],
  [[0, 'hearth1', 'relax'], [2.9, 'gear1', 'gear'], [8.1, post(1), 'fire', C], [42, 'gear1', 'gear', { ...C, back: true }]],
  [[0, 'bed2', 'sleep'], [3.1, 'gear4', 'gear'], [9.2, post(5), 'fire', C], [21.4, 'saved', 'reach', C], [22.6, 'hospDoor', 'reach', { ...C, w: 'haul' }], [27.5, post(7), 'fire', C], [42.4, 'gear4', 'gear', { ...C, back: true }]],
  [[0, 'lever', 'reach'], [3.6, 'gear2', 'gear'], [8.4, post(3), 'fire', C], [40, 'lever', 'reach', C]],
  [[0, 'hearth4', 'relax'], [2.8, 'gear0', 'gear'], [7.9, post(2), 'fire', C], [42.2, 'gear0', 'gear', { ...C, back: true }]],
  [[0, 'bed5', 'sleep'], [3.0, 'gear6', 'gear'], [9.1, post(6), 'fire', C], [27, 'hosp1', 'sleep']],
  [[0, 'research', 'study'], [2.9, 'gear3', 'gear'], [8.2, post(0), 'fire', C], [42.1, 'gear3', 'gear', { ...C, back: true }]],
  [[0, 'drill', 'dig'], [2.9, 'gear7', 'gear'], [8.4, 'mend0', 'build', C], [24, 'mend1', 'build', C], [36, 'mend0', 'build', C], [42.2, 'gear7', 'gear', { ...C, back: true }]],
  [[0, 'watch2', 'idle'], [3.4, 'fuelE', 'reach', { c: 'shale' }], [7, 'visit', 'reach'], [41, 'fuelE', 'idle']],
  [[0, 'hosp0', 'sleep']],
];
const spots = { ...SPOTS, saved: [15.9, 2.5, 0], hospDoor: [15.3, 5.62, PI / 2], mend0: [10.6, 6.45, PI / 2], mend1: [6.2, 6.6, PI / 2] };

/** Points round the outer wall, every 0.78 tile: where a file of monsters stands. */
const FILES = (() => {
  const out = [], g = 0.78;
  for (let x = 0.4; x < 18; x += g) out.push([x, 0, 0, -1], [x, 9, 0, 1]);
  for (let z = 0.4; z < 9; z += g) out.push([0, z, -1, 0], [18, z, 1, 0]);
  for (const [x, z, a, b] of [[0, 0, -1, -1], [18, 0, 1, -1], [0, 9, -1, 1], [18, 9, 1, 1]]) out.push([x, z, a * 0.707, b * 0.707]);
  return out;
})();

export class RaidScene extends Living {
  constructor(view, o) { super(view, o); this.length = LEN; this.start = 0; this.agents = LEGS.map((l, i) => new Agent(i, l, spots, this.ways, 0)); this.reset(); }
  reset() {
    this.r = rng(77); this.t = 0; this.mon = []; this.files = FILES.map(() => []); this.dead = []; this.shots = []; this.shells = []; this.id = 0; this.killed = 0;
    for (const g of this.guns) Object.assign(g, { aim: g.rest, beam: g.rest, wake: 0, since: -1, shot: 0, next: 0, mode: 'on', hurt: 0, target: null });
    this.aim = LEGS.map(() => ({ next: 0, since: 9, target: null, face: null }));
    for (let i = 0; i < 200; i++) this.spawn(9 + this.r() * 15);
    for (const [x, y] of DAMAGE) this.base.hurt(x, y, 0);
  }
  spawn(dist) {
    // the shortest file gets the newcomer, so that they spread along all sides
    let f = Math.floor(this.r() * FILES.length); for (let k = 0; k < 3; k++) { const g = Math.floor(this.r() * FILES.length); if (this.files[g].length < this.files[f].length) f = g; }
    const F = FILES[f], side = (this.r() - 0.5) * 7;
    const m = { id: ++this.id, kind: this.id % KINDS, seed: this.id, x: F[0] + F[2] * dist - F[3] * side, z: F[1] + F[3] * dist + F[2] * side, y: GROUND_Y, floor: GROUND_Y, f, jx: (this.r() - 0.5) * 0.26, jz: (this.r() - 0.5) * 0.3, face: 0, act: 'walk', speed: 3, hp: this.r() < 0.35 ? 2 : 1, hit: undefined, scale: 0.94 + this.r() * 0.2, strike: 0 };
    this.mon.push(m); this.files[f].push(m);
  }
  kill(m) { if (m.act === 'die') return; m.act = 'die'; m.since = 0; const F = this.files[m.f]; F.splice(F.indexOf(m), 1); this.mon.splice(this.mon.indexOf(m), 1); this.dead.push(m); this.killed++; }
  strike(m, dmg = 1) { m.hp -= dmg; m.hit = 0; if (m.hp <= 0) this.kill(m); }
  /** The nearest monster a gun at (x, z) can see on the side it looks to. */
  pick(x, z, reach, nx, nz, seed) {
    let best = null, bd = reach;
    for (const m of this.mon) { const dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz) + hash2(m.id, seed) * 1.6; if (d < bd && (dx * nx + dz * nz) > -0.4 * d) { bd = d; best = m; } }
    return best;
  }
  tick() {
    const t = (this.t += DT);
    if (t < STOP && this.mon.length < 200) this.spawn(11 + this.r() * 3);
    for (let i = 0; i < FILES.length; i++) {
      const F = FILES[i], list = this.files[i];
      list.sort((a, b) => (a.x * F[2] + a.z * F[3]) - (b.x * F[2] + b.z * F[3]));
      for (let k = 0; k < list.length; k++) {
        const m = list[k], corner = F[2] && F[3] ? 0.75 : 0, d = 0.52 + corner + k * 0.74, tx = F[0] + F[2] * d - F[3] * m.jx + (k ? m.jz : 0), tz = F[1] + F[3] * d + F[2] * m.jx + (k ? m.jz : 0), dx = tx - m.x, dz = tz - m.z, l = Math.hypot(dx, dz);
        if (l > 0.12) { const v = Math.min(l, (l > 1 ? 3 : 1.6) * DT); m.x += (dx / l) * v; m.z += (dz / l) * v; }
        const want = l > 0.5 ? Math.atan2(dz, dx) : Math.atan2(-F[3], -F[2]);
        let q = want - m.face; while (q > PI) q -= 2 * PI; while (q < -PI) q += 2 * PI; m.face += q * 0.18;
        m.act = l > 0.5 ? 'walk' : k === 0 ? 'strike' : 'push';
        m.speed = m.act === 'walk' ? 3 : 0;
        if (m.hit !== undefined) { m.hit += DT; if (m.hit > 0.6) m.hit = undefined; }
      }
    }
    for (const m of this.dead) m.since += DT;
    while (this.dead.length && this.dead[0].since > 3.4) this.dead.shift();
    // ---- the guns wake as the power reaches them
    for (const g of this.guns) {
      const dist = Math.hypot(g.x - 4.5, g.z - 4.5), up = PULL + 0.7 + dist * 0.07;
      const off = g.n === POWER.x && t > POWER.at && t < POWER.back;
      g.mode = off ? 'nopower' : 'on';
      if (g.n === WRECK.x) g.hurt = t > WRECK.dead ? 'wreck' : t > WRECK.hurt ? 1 : 0;
      g.wake = off ? 0 : clamp01((t - up) / 1.1) * (1 - clamp01((t - UPAGAIN) / 1.4));
      if (g.since >= 0) g.since += DT;
      const dead = g.hurt === 'wreck' || off, cx = g.x < 1 ? -1 : g.x > 17 ? 1 : 0, cz = g.z < 1 ? -1 : g.z > 8 ? 1 : 0, big = g.id === 'mortar';
      if (!g.target || g.target.act === 'die' || hash2(Math.floor(t * 2), g.n) < 0.1) g.target = dead || g.wake < 0.2 ? null : this.pick(g.x, g.z, big ? 11 : 8, cx, cz, g.n);
      const want = g.target && !dead ? Math.atan2(g.target.z - g.z, g.target.x - g.x) : off ? g.aim : g.rest;
      let q = want - g.aim; while (q > PI) q -= 2 * PI; while (q < -PI) q += 2 * PI;
      g.aim += Math.max(-7 * DT, Math.min(7 * DT, q));
      // the searchlight follows by itself and slowly: beams that jump with every new target would flicker over the crowd
      let b = g.aim - g.beam; while (b > PI) b -= 2 * PI; while (b < -PI) b += 2 * PI;
      if (!dead) g.beam += Math.max(-0.45 * DT, Math.min(0.45 * DT, b));
      if (dead || g.wake < 0.98 || !g.target || Math.abs(q) > 0.12 || t < g.next) continue;
      if (big) {
        if (Math.hypot(g.target.x - g.x, g.target.z - g.z) < 2.4) { g.target = null; continue; }
        g.since = 0; g.shot++; g.next = t + 4 + hash2(g.shot, g.n) * 0.4;
        this.shells.push({ x: g.target.x, z: g.target.z, a: -0.9, id: ++this.id, hit: false });
      } else {
        g.since = 0; g.shot++; g.next = t + 0.5;
        const to = g.target, a = mouth(g).slice();
        this.shots.push({ a, b: [to.x, to.y + 0.2, to.z], s: 0, big: true });
        this.strike(to, 1);
        if (to.act === 'die') g.target = null;
      }
    }
    for (const s of this.shells) { s.a += DT; if (!s.hit && s.a >= 0) { s.hit = true; for (const m of [...this.mon]) if (Math.hypot(m.x - s.x, m.z - s.z) < 1.5) this.strike(m, 3); } }
    while (this.shells.length && this.shells[0].a > 9) this.shells.shift();
    for (const s of this.shots) s.s += DT;
    while (this.shots.length && this.shots[0].s > 0.2) this.shots.shift();
    // ---- the otters' guns
    this.crewNow = this.agents.map((a) => a.at(Math.min(t, LEN - 0.01), this.height));
    this.crewNow.forEach((s, i) => {
      const A = this.aim[i];
      A.since += DT;
      if (i === 5 && t > 18.3 && t < 27) return;
      if (s.act !== 'fire' || s.there < 0.15) return;
      const nx = Math.cos(s.leg.s[2]), nz = Math.sin(s.leg.s[2]);
      if (!A.target || A.target.act === 'die') A.target = this.pick(s.x, s.z, 7.5, nx, nz, i + 40);
      if (!A.target) { A.face = null; return; }
      const want = Math.atan2(A.target.z - s.z, A.target.x - s.x);
      if (A.face === null) A.face = s.leg.s[2];
      let q = want - A.face; while (q > PI) q -= 2 * PI; while (q < -PI) q += 2 * PI; A.face += Math.max(-6 * DT, Math.min(6 * DT, q));
      if (Math.abs(q) < 0.15 && t > A.next) { A.next = t + 1; A.since = 0; s.face = A.face; this.shots.push({ a: muzzle(s).slice(), b: [A.target.x, A.target.y + 0.2, A.target.z], s: 0, big: false }); this.strike(A.target, 1); }
    });
    // what is left at the end falls apart where it stands
    if (t > 34 && this.mon.length && this.r() < 0.5) this.kill(this.mon[Math.floor(this.r() * this.mon.length)]);
  }
  frame(time) {
    const { view, props, base } = this, fx = view.fx, want = ((time % LEN) + LEN) % LEN;
    if (want < this.t - DT) this.reset();
    let n = 0; while (this.t + DT <= want && n++ < 2000) this.tick();
    if (!this.crewNow) this.tick();
    const t = this.t, down = smooth((t - PULL) / 0.35) * (1 - smooth((t - UPAGAIN) / 0.4));
    for (const [x, y, a, b, c, d] of DAMAGE) base.hurt(x, y, t > (d ?? 1e9) ? 'wreck' : t > (c ?? 1e9) ? 3 : t > b ? 2 : t > a ? 1 : 0);
    props.begin(); this.putSteps(); this.stock(40);
    const crew = this.crewNow.map((s, i) => {
      const c = s, A = this.aim[i];
      if (c.act === 'gear') { const k = clamp01(c.there / 4); c.k = c.leg.o.back ? 1 - k : k; c.outfit = 'work'; }
      if (c.act === 'fire') { c.since = A.since; if (A.face !== null) c.face = A.face; if (t > 38) c.act = 'ready'; }
      return c;
    });
    // one is hit on its step, falls, and is carried to the sick room
    const w = crew[5], h = crew[2];
    if (t > 18.3 && t < 27) {
      Object.assign(w, { x: 16.45, z: 2.6, y: STEP_H, outfit: 'combat', act: t < 18.9 ? 'hit' : 'down', since: t - 18.3, face: PI * 0.9, prev: undefined, mix: 1 });
      if (h.act === 'haul') { h.load = 5; } else h.load = undefined;
      if (h.act === 'haul' || (t > 24 && h.leg.spot === 'hospDoor')) w.skip = true;
      if (t > 24 && h.leg.spot === 'hospDoor' && h.act !== 'haul') Object.assign(w, { x: spots.hosp1[0], z: spots.hosp1[1], y: spots.hosp1[3].y, face: PI / 2, act: 'sleep', outfit: 'work', skip: false });
    } else { h.load = undefined; }
    const inBed = t > 24 && (h.leg.spot !== 'saved' && h.act !== 'haul');
    const wearing = LEGS.map((_, i) => crew[i].outfit === 'combat' || (crew[i].act === 'gear' && crew[i].there > 0.2 && !crew[i].leg.o.back));
    const sets = { 5: 0, 1: 1, 4: 2, 2: 3, 0: 4, 6: 5, 3: 6, 7: 7 }; // set -> otter that takes it
    for (const d of this.devices) {
      const s = props.put(d.id, (d.s ||= { x: d.x, z: d.z, yaw: d.yaw, mode: 'idle' })), dark = down > 0.5;
      if (d.id === 'heart') { s.fuel = 0.85 - t * 0.008; s.tier = this.o.tier || 1; s.burn = 1 + 0.25 * down; }
      else if (d.id === 'lever') s.down = down;
      else if (d.id === 'combatRack') s.taken = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (wearing[sets[i]] ? 1 : 0));
      else if (d.id === 'bed') { const i = Math.round(d.x - 10.5); s.used = crew.some((c) => c.leg.spot === `bed${i}` && c.act === 'sleep' && c.mix > 0.6 && c !== w) || (i === 5 && t < 3) ? 1 : 0; s.color = BLANKETS[i]; }
      else if (d.id === 'hospital') { s.used = d.x < 15 || inBed ? 1 : 0; s.mode = dark ? 'nopower' : 'work'; }
      else if (['potato', 'mushroom', 'fiberwood'].includes(d.id)) { s.grow = 0.8; s.wither = 0; s.mode = dark ? 'nopower' : 'work'; }
      else if (['collector', 'rack'].includes(d.id)) s.mode = 'idle';
      else s.mode = dark ? 'nopower' : d.id === 'smelter' || d.id === 'freezer' || (d.id === 'drill' && t < 2.6) || (d.id === 'research' && t < 2.6) ? 'work' : 'idle';
    }
    for (const g of this.guns) props.put(g.id, g);
    this.crew(crew.filter((c) => !c.skip), t);
    for (const c of crew) c.skip = false;
    for (const m of this.mon) props.put('monster', m);
    for (const m of this.dead) { if (m.since < GONE) props.put('monster', m); }
    for (const s of this.shots) fx.tracer(s.a, s.b, s.s, s.big);
    for (const s of this.shells) fx.burst(s.x, GROUND_Y, s.z, s.id, s.a);
    // searchlights: four guns; each lights the side its gun guards, far out over the crowd, and stays lit while the gun is awake.
    // By day nobody would see them, and two of them throw shadows, so they stay off.
    let lamps = this.o.day ? 4 : 0;
    for (const g of this.guns) if (g.id === 'turret' && g.wake > 0.02 && g.mode === 'on' && g.hurt !== 'wreck' && lamps < 4) { const e = eye(g); const a = g.beam, d = 7; view.lights.cone(e[0], e[1] + 0.3, e[2], e[0] + Math.cos(a) * d, GROUND_Y + 0.2, e[2] + Math.sin(a) * d, 'search', g.wake); lamps++; }
    // home light off, emergency light on: one room after another, the farthest first, the heart last
    const order = [...base.rooms].sort((a, b) => b.dist - a.dist);
    order.forEach((r, i) => { const at = PULL + 0.35 + (i / Math.max(1, order.length - 1)) * 1.65, off = smooth((t - at) / 0.28), back = smooth((t - UPAGAIN - 0.4 - (order.length - 1 - i) * 0.5) / 0.6); r.warm = Math.max(1 - off, back) * (r.name === 'bedroom' && t < PULL ? 0.2 : 1); r.emergency = off * (1 - back) * smooth((t - at - 0.1) / 0.5); });
    base.sync({ time: t, anchor: 1, cable: t < UPAGAIN ? clamp01((t - PULL - 0.2) / 1.6) : 0 });
    props.draw(fx, t);
    this.monsters = this.mon.length;
    return { time: t, tier: this.o.day ? TIER.day : TIER.night, home: 1, power: down, gen: 1, ground: true, pods: base.pods, lift: base.lift, bounds: base.bounds, offset: OFFSET, dir: UP, rooms: base.rooms };
  }
  caption() { const t = this.t; return t < PULL ? `${this.o.day ? '낮' : '밤'}, 습격 직전` : t < 5 ? '레버 내림: 집이 어두워지고 포탑이 깸' : t < UPAGAIN ? `습격 중 · 괴물 ${this.mon.length}` : '레버 올림: 집이 돌아옴'; }
}
