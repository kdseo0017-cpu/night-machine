/**
 * The railgun and the white beam that sweeps the ground, three forms of each, for looking and choosing. Nothing here is
 * a rule of the game: how fast they load, how far they reach and what they kill is only what the pictures need.
 */
import * as THREE from 'three';
import type { Board } from '../../../src/sim/battle/battle';
import type { Spot } from '../../../src/ui/session';
import type { Show } from '../../../src/ui/show';
import { GROUND_Y, WALL_H } from '../../../src/ui/look/dims';
import type { Guest, Stage } from '../../../src/ui/look/fx';
import { Melt } from '../../../src/ui/look/fx/melt';
import { RAIL, RailShots, type RailForm } from '../../../src/ui/look/fx/rail';
import { LINE, Ribbons } from '../../../src/ui/look/fx/ribbon';
import { Sweeps, type Ray } from '../../../src/ui/look/fx/sweep';
import type { Strokes } from '../../../src/ui/look/strokes';
import type { LightRig } from '../../../src/ui/look/lights';
import type { Rig } from '../../../src/ui/look/models';
import { hash2, smoothstep } from '../../../src/ui/look/noise';
import { heartOf } from '../../../src/ui/look/kit/things';
import { buildModel } from '../../../src/ui/look/stamp';
import type { Tier } from '../../../src/ui/look/tiers';
import * as guns from '../light/guns';

/** Where a gun stands: its middle on the map, in tiles from the corner of the base, and which way is out. */
export interface Place {
  x: number;
  y: number;
  angle: number;
}
export interface Form {
  id: string;
  name: '가' | '나' | '다';
  /** Tiles it takes, across and deep; 0 = none. */
  tiles: readonly [number, number];
  note: string;
  places(count: number): Place[];
}
export interface Weapon {
  id: string;
  name: string;
  counts: readonly number[];
  forms: readonly Form[];
}
/** What the page does for the weapons on trial. */
export interface Range extends Stage {
  kill(id: number, how: { angle: number; thrown: number; heat: number; after: number }): void;
  sound(name: string, at: Spot, power?: number): void;
}

const N = -Math.PI / 2;
const E = 0;
const W = Math.PI;
const wall = (count: number): Place[] => (count === 1 ? [{ x: 4.5, y: 0.5, angle: N }] : [{ x: 2.5, y: 0.5, angle: N }, { x: 6.5, y: 0.5, angle: N }, { x: 8.5, y: 3.5, angle: E }, { x: 0.5, y: 3.5, angle: W }]);
/** Two by two: the wall and the tile behind it. */
const broad = (count: number): Place[] => (count === 1 ? [{ x: 4, y: 1, angle: N }] : count === 2 ? [{ x: 2, y: 1, angle: N }, { x: 7, y: 1, angle: N }] : [{ x: 2, y: 1, angle: N }, { x: 7, y: 1, angle: N }, { x: 8, y: 5, angle: E }, { x: 1, y: 5, angle: W }]);

export const weapons: readonly Weapon[] = [
  {
    id: 'rail', name: '레일건', counts: [1, 4],
    forms: [
      { id: 'rail-1', name: '가', tiles: [1, 2], places: wall, note: '긴 레일 두 줄. 쏘면 몸통이 뒤로 튕겨 나갔다가 앞으로 기어 나오고, 다 나오면 다시 쏩니다.' },
      { id: 'rail-2', name: '나', tiles: [2, 2], places: broad, note: '큰 바퀴와 구리 코일. 바퀴가 점점 빨리 돌다가 쏘는 순간 딱 멈추고, 탄이 달려가며 나선 자국을 남깁니다.' },
      { id: 'rail-3', name: '다', tiles: [1, 1], places: wall, note: '짧고 두꺼운 집게. 양쪽 쇳덩이가 맞물리면 쏘고, 공기가 찢어지며 양옆으로 흙벽이 밀려납니다.' },
    ],
  },
  {
    id: 'sweep', name: '흰 빛줄기', counts: [1, 2],
    forms: [
      { id: 'sweep-1', name: '가', tiles: [2, 2], places: broad, note: '커다란 아크등. 뒤쪽 틈부터 하나씩 밝아지고, 다 차면 굵은 빛으로 땅을 부채꼴로 녹입니다.' },
      { id: 'sweep-2', name: '나', tiles: [0, 0], places: () => [], note: '발전기의 불을 그대로 씁니다. 쇠 날개가 하나씩 닫히고, 남은 틈으로 네 갈래 빛이 나가 땅을 긁습니다.' },
      { id: 'sweep-3', name: '다', tiles: [0, 0], places: () => [], note: '하늘에서 내려옵니다. 가는 빛이 하나씩 한 점에 모이다가, 하나로 합쳐져 땅 위를 걸어갑니다.' },
    ],
  },
];

/** Seconds from shot to shot; how far beside its line it kills, and how far out it goes. */
const SHOT = [
  { every: 1.75, half: 0.55, reach: 21 },
  { every: 2, half: 0.55, reach: 21 },
  { every: 1.3, half: 0.85, reach: 12.5 },
] as const;
/** Between two shots of all guns together: never three large flashes in a second. */
const APART = 0.42;
const WIDE = 1.05;

/** Seconds: charging, the sweep, until the next charge begins. */
const COURSE = { charge: 9, sweep: [2.7, 2.6, 3], rest: 3.5 } as const;
const RISE = 0.22;
const FADE = 0.3;
const SWEEPS = (54 * Math.PI) / 180;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (v: number): number => smoothstep(0, 1, v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const near = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

interface Gun extends Place {
  i: number;
  /** Seconds since its last shot, or into its course. */
  t: number;
  aim: number;
  want: number;
  fired: boolean;
  shots: number;
  turned: number;
  /** What the last sound was that it has made on its way. */
  told: number;
}

export class LightGuest implements Guest {
  private readonly ribbons: Ribbons;
  private readonly melt: Melt;
  private readonly shots = new RailShots();
  private readonly sweeps: Sweeps;
  private readonly models: Rig[];
  private readonly live = new THREE.Group();
  private weapon = 0;
  private form = 0;
  private guns: Gun[] = [];
  private since = 9;
  private now = 0;
  private dazzle = 0;
  private origin = { x: 0, y: 0 };
  private middle = { x: 0, y: 0 };
  private day = 0;
  private hits: { far: number; side: number }[] = [];
  private readonly coils = [0, 0, 0, 0];

  constructor(private readonly range: Range) {
    this.ribbons = new Ribbons(range.scene);
    this.melt = new Melt(range.scene);
    this.sweeps = new Sweeps(this.melt);
    this.models = [guns.buildLong, guns.buildWheel, guns.buildJaws, guns.buildDrum, guns.buildIris].map((build) => buildModel(build));
    this.live.add(...this.models);
    range.scene.add(this.live);
  }

  /** How long one whole course lasts. */
  get course(): number {
    return this.weapon === 0 ? (SHOT[this.form] as { every: number }).every : COURSE.charge + (COURSE.sweep[this.form] as number) + COURSE.rest;
  }

  set(weapon: number, form: number, count: number): void {
    [this.weapon, this.form] = [weapon, form];
    const places = (weapons[weapon] as Weapon).forms[form]?.places(count) ?? [];
    // What stands on no wall is still worked by somebody: one of them for each line.
    const all = places.length > 0 ? places : Array.from({ length: count }, (_, i) => ({ x: 0, y: 0, angle: i ? -N : N }));
    this.guns = all.map((p, i) => ({ ...p, i, t: weapon === 0 ? -0.5 * i : COURSE.charge * 0.62 - i * 1.7, aim: p.angle, want: p.angle, fired: false, shots: 0, turned: i, told: 0 }));
    this.shots.clear();
    this.sweeps.clear();
    this.dazzle = 0;
  }

  /** They fire as soon as they can, or the beam is two seconds before it. */
  fire(): void {
    for (const g of this.guns) g.t = this.weapon === 0 ? Math.max(g.t, (SHOT[this.form] as { every: number }).every) : g.t < COURSE.charge - 2 || g.t > COURSE.charge + (COURSE.sweep[this.form] as number) ? COURSE.charge - 2 - g.i * 0.9 : g.t;
  }

  update(dt: number, board: Board, show: Show): void {
    const { deck } = board.b;
    this.origin = { x: deck.x, y: deck.y };
    this.middle = { x: show.scene.heart.x + heartOf(board.b.tier).eye, y: show.scene.heart.y };
    this.day = show.daylight * (1 - show.gloom);
    this.now += dt;
    this.since += dt;
    this.melt.update(this.now, show.ground);
    this.shots.update(dt);
    this.sweeps.begin(this.now);
    for (const m of this.models) m.begin();
    if (this.weapon === 0) for (const g of this.guns) this.railgun(g, dt, board, show);
    else for (const g of this.guns) this.beam(g, dt, board, show);
    for (const m of this.models) m.end();
    // The eye closes a little before the light comes, and opens again slowly.
    const want = this.sweeps.glare;
    this.dazzle += (want - this.dazzle) * (1 - Math.exp(-dt * (want > this.dazzle ? 5 : 1.6)));
  }

  private at(board: Board, show: Show, id: number): Spot | null {
    const v = show.monsters.get(id);
    if (v) return v;
    const m = board.b.monsters.find((q) => q.id === id);
    return m ? { x: m.x + 0.5, y: m.y + 0.5 } : null;
  }

  // ---- railguns

  /** The way on which it goes through the most of them. */
  private pick(g: Gun, x: number, y: number, board: Board, show: Show): number | null {
    const { half, reach } = SHOT[this.form as RailForm];
    let best: number | null = null, most = 0;
    const all = board.b.monsters;
    const step = Math.max(1, Math.floor(all.length / 36));
    for (let i = (g.shots * 7) % step; i < all.length; i += step) {
      const p = this.at(board, show, (all[i] as { id: number }).id);
      if (!p) continue;
      const angle = Math.atan2(p.y - y, p.x - x);
      if (Math.abs(near(g.angle, angle)) > WIDE || Math.hypot(p.x - x, p.y - y) < 2.2) continue;
      let n = 0;
      for (const q of all) {
        const v = this.at(board, show, q.id);
        if (!v) continue;
        const far = (v.x - x) * Math.cos(angle) + (v.y - y) * Math.sin(angle);
        if (far > 1 && far < Math.min(reach, 14) && Math.abs((v.y - y) * Math.cos(angle) - (v.x - x) * Math.sin(angle)) < half) n++;
      }
      const worth = n - Math.abs(near(g.aim, angle)) * 0.6;
      if (best === null || worth > most) [best, most] = [angle, worth];
    }
    return best;
  }

  private railgun(g: Gun, dt: number, board: Board, show: Show): void {
    const form = this.form as RailForm;
    const { every, half, reach } = SHOT[form];
    const x = this.origin.x + g.x, y = this.origin.y + g.y;
    const was = g.t;
    g.t += dt;
    const load = clamp01(g.t / every);
    // It looks for its next line once it is half loaded, turns there, and holds still before it fires.
    if (was < every * 0.42 && g.t >= every * 0.42) g.want = this.pick(g, x, y, board, show) ?? g.want;
    if (load > 0.42) g.aim += near(g.aim, g.want) * (1 - Math.exp(-dt * 9));
    if (g.t >= every && this.since >= APART && Math.abs(near(g.aim, g.want)) < 0.05) {
      if (this.pick(g, x, y, board, show) !== null) this.shoot(g, x, y, half, reach, board, show);
      else g.t = every * 0.4;
    }
    const { t } = g;
    const kick = t < 0 ? 0 : Math.exp(-t * 7) * Math.cos(t * 16);
    const base = { x, z: y, y: WALL_H, aim: g.aim, kick };
    const model = this.models[form] as Rig;
    if (form === 0) {
      // Thrown back at once; it stands there for a moment and then creeps home.
      const back = g.shots === 0 && t < 0 ? 1 : 1 - smooth((t - 0.2) / (every - 0.32));
      guns.poseLong(model, { ...base, back: Math.min(1, back) * smooth(clamp01(t / 0.05) || (g.shots === 0 ? 1 : 0)), heat: g.shots === 0 ? 0 : Math.exp(-Math.max(0, t) * 1.1) });
    } else if (form === 1) {
      const spin = t < 0.28 ? 0 : 11.5 * ((t - 0.28) / (every - 0.28)) ** 1.35;
      g.turned = (g.turned + Math.min(12, spin) * dt) % (Math.PI * 2);
      for (let i = 0; i < 4; i++) {
        const after = t - i * 0.022;
        this.coils[i] = 0.5 * load ** 3 + (g.shots > 0 && after > 0 ? 9 * Math.exp(-after * 8) : 0);
      }
      guns.poseWheel(model, { ...base, turn: g.turned, twist: t < 0 || g.shots === 0 ? 0 : Math.exp(-t * 5) * Math.cos(t * 13), coils: this.coils });
    } else {
      const open = g.shots === 0 && t < 0 ? 1 : t < 0.05 ? t / 0.05 : 1 - smooth((t - 0.22) / (every - 0.34));
      guns.poseJaws(model, { ...base, open, heat: g.shots === 0 ? 0 : Math.exp(-Math.max(0, t) * 1.6) });
    }
    if (g.told !== g.shots && load > 0.45) {
      g.told = g.shots;
      this.range.sound(`load-${form + 1}`, { x, y });
    }
  }

  private shoot(g: Gun, x: number, y: number, half: number, reach: number, board: Board, show: Show): void {
    const form = this.form as RailForm;
    const mouth = [guns.LONG.mouth, guns.WHEEL.mouth, guns.JAWS.mouth][form] as number;
    const [ca, sa] = [Math.cos(g.aim), Math.sin(g.aim)];
    const { runs } = RAIL[form];
    this.hits = [];
    for (const m of [...board.b.monsters]) {
      const p = this.at(board, show, m.id);
      if (!p) continue;
      const far = (p.x - x) * ca + (p.y - y) * sa - mouth, side = (p.y - y) * ca - (p.x - x) * sa;
      if (far < 0 || far > reach || Math.abs(side) > half) continue;
      this.hits.push({ far, side: form === 2 ? side : side * 0.5 });
      // Straight on, or out of the torn air to either side.
      const angle = form === 2 ? g.aim + Math.sign(side || 1) * 1.1 : g.aim + side * 0.6;
      this.range.kill(m.id, { angle, thrown: form === 2 ? 1 : 0.8, heat: 0.35, after: runs > 0 ? far / runs : 0.01 });
    }
    const up = [guns.LONG.up, guns.WHEEL.up, guns.JAWS.up][form] as number;
    this.shots.fire({
      form, x: x + ca * mouth, y: y + sa * mouth, h: WALL_H + up, angle: g.aim, reach, hits: this.hits, seed: g.i * 31 + g.shots * 7 + 3,
      strong: this.since < 0.5 ? 0.6 : 1,
      vents: form === 0 ? guns.LONG.clamps.map((c) => [c - guns.LONG.back - mouth, 0.27] as const) : form === 1 ? guns.WHEEL.coils.map((c) => [c - mouth, 0.32] as const) : [[-0.96, 0.52], [-0.58, 0.52], [-0.3, 0.3]],
    });
    if (form === 2) for (let far = 2.2; far < reach - 0.5; far += 0.4) {
      // A furrow, narrow and soon dark, with gaps where the air went over it.
      if (hash2(Math.round(far * 2.5), g.shots, 9) < 0.18) continue;
      const [a, b] = [far, far + 0.42], w = (d: number): number => (hash2(Math.round(d * 10), g.shots, 5) - 0.5) * 0.12;
      const px = (d: number): number => x + ca * (mouth + d) - sa * w(d), py = (d: number): number => y + sa * (mouth + d) + ca * w(d);
      this.melt.lay(px(a), py(a), px(b), py(b), -sa, ca, -sa, ca, this.now, this.now, 0.05 + 0.07 * hash2(Math.round(far * 7), g.shots, 6), 0.3 + 0.2 * hash2(Math.round(far * 5), g.shots, 8));
    }
    this.range.shove(form === 2 ? 'blast' : 'wave', -ca, -sa);
    this.range.sound(`rail-${form + 1}`, { x, y });
    g.t = 0;
    g.shots++;
    this.since = 0;
  }

  // ---- the white beam

  private beam(g: Gun, dt: number, board: Board, show: Show): void {
    const { charge, rest } = COURSE;
    const long = COURSE.sweep[this.form] as number;
    const was = g.t;
    g.t += dt;
    if (g.t > charge + long + rest) g.t -= charge + long + rest;
    const { t } = g;
    const fill = clamp01(t < charge ? t / charge : 1 - (t - charge - long) / 0.8);
    const on = t - charge;
    const out = on < 0 || on > long + FADE ? 0 : smooth(on / RISE) * (1 - smooth((on - long) / FADE));
    // It gets under way gently and goes at an even pace.
    const go = clamp01((on - 0.12) / (long - 0.12));
    const at = go < 0.12 ? (go * go) / 0.24 / 0.94 : (go - 0.06) / 0.94;
    const live = 0.9 + 0.1 * Math.sin(this.now * 23 + g.i) * Math.sin(this.now * 37);
    if (was < charge && t >= charge) {
      this.range.sound(`sweep-${this.form + 1}`, { x: this.middle.x, y: this.origin.y });
      this.range.shove('wave', -Math.cos(g.angle), -Math.sin(g.angle));
    }
    if (t < charge && Math.floor(t / 1.5) !== Math.floor(was / 1.5)) this.range.sound(`charge-${this.form + 1}`, { x: this.middle.x, y: this.origin.y }, fill);
    const way = g.i % 2 ? -1 : 1;
    if (this.form === 0) this.drum(g, { fill, out, at, live, way, on, long });
    else if (this.form === 1) this.iris(g, { fill, out, at, live, way, on, long });
    else this.column(g, { fill, out, at, live, way, on, long });
    this.burn(board, show, g);
  }

  private rays: { ray: Ray; path: number }[] = [];
  private send(path: number, ray: Ray): void {
    this.sweeps.shine(path, ray);
    this.rays.push({ ray, path });
  }
  private burn(board: Board, show: Show, g: Gun): void {
    for (const { ray } of this.rays) {
      if (ray.k < 0.5) continue;
      for (const m of [...board.b.monsters]) {
        const p = this.at(board, show, m.id);
        if (!p || Math.hypot(p.x - ray.tx, p.y - ray.ty) > ray.at * 0.5 + 0.35) continue;
        this.range.kill(m.id, { angle: Math.atan2(p.y - ray.y, p.x - ray.x), thrown: 0.25, heat: 1, after: 0.03 * (g.i + 1) });
      }
    }
    this.rays.length = 0;
  }

  private drum(g: Gun, s: Course): void {
    const x = this.origin.x + g.x, y = this.origin.y + g.y;
    const from = g.angle - (s.way * SWEEPS) / 2, to = g.angle + (s.way * SWEEPS) / 2;
    const angle = mix(from, to, s.at);
    // While it is charged it looks back over the base; in the last second it swings out to where it begins.
    const ready = smooth((s.on + 2.2) / 1.7) * (1 - smooth((s.on - s.long - 0.5) / 2));
    g.aim = mix(g.angle, s.on > s.long ? to : s.on < 0 ? from : angle, ready);
    const far = 7.2 + 0.55 * Math.sin(s.at * 7 + g.i * 2);
    const { DRUM } = guns;
    guns.poseDrum(this.models[3] as Rig, { x, z: y, y: WALL_H, aim: g.aim, live: s.live, out: s.out, tip: 0.1 * ready, fill: s.fill });
    if (s.out > 0) this.send(g.i, { x: x + Math.cos(angle) * DRUM.front, y: y + Math.sin(angle) * DRUM.front, h: WALL_H + DRUM.up, tx: x + Math.cos(angle) * far, ty: y + Math.sin(angle) * far, wide: 1.12, at: 0.95, k: s.out });
  }

  private iris(g: Gun, s: Course): void {
    const { x, y } = this.middle;
    const from = N - SWEEPS / 2, to = N + SWEEPS / 2;
    const angle = mix(from, to, s.at);
    if (g.i === 0) {
      g.aim = s.on < -0.8 || s.on > s.long + 1 ? N : mix(N, s.on > s.long ? to : s.on < 0 ? from : angle, smooth((s.on + 0.8) / 0.7) * (1 - smooth((s.on - s.long - 0.3) / 0.7)));
      guns.poseIris(this.models[4] as Rig, { x, z: y, y: guns.IRIS.up, aim: g.aim, live: s.live, out: s.out, shut: s.fill, two: this.guns.length > 1 });
    }
    // The second slit looks the other way and hangs on the same course.
    const first = this.guns[0] as Gun;
    if (g !== first) g.t = first.t;
    if (s.out <= 0) return;
    const turn = angle + (g.i ? Math.PI : 0);
    for (let i = 0; i < 4; i++) {
      const a = turn + (i - 1.5) * 0.15, far = 6.8 + i * 1.2 + 0.22 * Math.sin(s.at * 9 + i * 2.3);
      this.send(g.i * 4 + i, { x: x + Math.cos(a) * guns.IRIS.front, y: y + Math.sin(a) * guns.IRIS.front, h: 1.7, tx: x + Math.cos(a) * far, ty: y + Math.sin(a) * far, wide: 0.24, at: 0.4 + i * 0.06, k: s.out });
    }
  }

  private column(g: Gun, s: Course): void {
    const { x, y } = this.middle;
    // It walks past the base, in a wide bend.
    const start = N - 0.66 * s.way, a = start + 1.32 * s.way * s.at + (g.i ? Math.PI : 0), far = 8.7 + 0.5 * Math.sin(s.at * 5 + g.i);
    const tx = x + Math.cos(a) * far, ty = y + Math.sin(a) * far;
    const high = 60;
    const lean = { x: -0.62, y: -0.3 };
    const one = smooth((s.on + 0.35) / 0.45);
    if (s.out > 0) this.send(g.i, { x: tx + lean.x * high, y: ty + lean.y * high, h: high, tx, ty, wide: 1.5, at: 1.5, k: s.out });
    // The mirrors, one after another; at the end they swing together into the one.
    if (s.on < 0.25) for (let i = 0; i < 6; i++) {
      const k = smooth(clamp01(s.fill * 6.6 - i) * 1.4) * (1 - s.out);
      if (k <= 0) continue;
      const b = -2.75 + i * 0.47;
      const [lx, ly] = [mix(Math.cos(b) * 0.75, lean.x, one), mix(Math.sin(b) * 0.55, lean.y, one)];
      const w = 0.2, c = (0.9 + 1.5 * one) * k * s.live;
      this.thin.push([tx + lx * high, high, ty + ly * high, tx, ty, w, c, i]);
    }
    this.spot = Math.max(this.spot, s.on < 0.25 ? s.fill * (1 - s.out) : 0);
    this.spots.push([tx, ty, s.on < 0.25 ? s.fill * (1 - s.out) : 0]);
  }
  private readonly thin: [number, number, number, number, number, number, number, number][] = [];
  private readonly spots: [number, number, number][] = [];
  private spot = 0;

  // ---- light and picture

  light(rig: LightRig, calm: boolean): void {
    this.shots.light(rig, calm);
    this.sweeps.light(rig, calm);
    for (const g of this.guns) {
      const x = this.origin.x + g.x, y = this.origin.y + g.y;
      if (this.weapon === 1 && this.form === 0) {
        const k = g.t < COURSE.charge ? (g.t / COURSE.charge) ** 2 : 0;
        rig.flash(x, WALL_H + 1.5, y, 4.5, ARC, 5 * k);
      }
    }
    if (this.weapon === 1 && this.form === 1) {
      const g = this.guns[0] as Gun, k = g.t < COURSE.charge ? g.t / COURSE.charge : 0;
      rig.flash(this.middle.x, guns.IRIS.up - 0.35, this.middle.y, 6, ARC, 7 * k ** 2 * (1 - k ** 8));
    }
    for (const [x, y, k] of this.spots) if (k > 0) rig.blast(x, GROUND_Y + 1.3, y, 9, ARC, 9 * k ** 1.6);
  }

  draw(brush: Strokes, where: { ground: number; sun: number; calm: boolean }): void {
    const { ribbons } = this;
    ribbons.begin();
    this.shots.draw(brush, ribbons, this.day);
    this.sweeps.draw(brush, ribbons, this.day, where.calm);
    for (const [x, h, y, tx, ty, w, c, i] of this.thin) {
      ribbons.put(LINE.shaft, x, h, y, tx, GROUND_Y, ty, w, w, c * 1.05, c * 1.02, c, 0.45 * this.day * Math.min(1, c), 0, i);
      ribbons.put(LINE.shaft, x, h, y, tx, GROUND_Y, ty, w * 5, w * 5, c * 0.07, c * 0.075, c * 0.085, 0, 0, i);
    }
    for (const [x, y, k] of this.spots) if (k > 0) {
      brush.disc(x, GROUND_Y + 0.12, y, 0.9, 7 * k, 6.7 * k, 6.1 * k);
      brush.disc(x, GROUND_Y + 0.12, y, 3, 0.6 * k * k, 0.55 * k * k, 0.48 * k * k);
    }
    if (this.weapon === 1 && this.form === 1) {
      // The fire under the blades: the smaller the hole, the whiter.
      const g = this.guns[0] as Gun, k = g.t < COURSE.charge ? g.t / COURSE.charge : 0;
      brush.disc(this.middle.x, guns.IRIS.up - 0.1, this.middle.y, 1.5, 3.4 * k, mix(0.9, 3.1, k) * k, mix(0.15, 2.6, k) * k);
    }
    this.thin.length = this.spots.length = 0;
    this.spot = 0;
    ribbons.end();
  }

  over(): boolean {
    return false;
  }
  get heat(): number {
    return this.sweeps.heat;
  }
  adapt(tier: Tier): void {
    const k = this.dazzle * mix(0.35, 0.72, this.day);
    if (k < 0.005) return;
    for (const c of [tier.sun, tier.hemiSky, tier.hemiGround]) c.multiplyScalar(1 - k);
  }

  dispose(): void {
    this.ribbons.dispose();
    this.melt.dispose();
    this.live.removeFromParent();
    for (const m of this.models) (m as unknown as { dispose(): void }).dispose();
  }
}
const ARC = new THREE.Color(1, 0.9, 0.76);

interface Course {
  /** 0-1: how far it is charged; how much light leaves it; how far the sweep has come. */
  fill: number; out: number; at: number;
  live: number;
  way: number;
  /** Seconds since it began to sweep, and how long that takes. */
  on: number; long: number;
}

export const make = (range: Range): LightGuest => new LightGuest(range);
