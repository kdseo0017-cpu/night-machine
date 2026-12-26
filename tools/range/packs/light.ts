/**
 * The railgun and the great white beam that burns one round place, some forms of each, for looking and choosing. Nothing here is
 * a rule of the game: how fast they load, how far they reach and what they kill is only what the pictures need.
 */
import * as THREE from 'three';
import type { Board } from '../../../src/sim/battle/battle';
import type { Spot } from '../../../src/ui/session';
import type { Show } from '../../../src/ui/show';
import { WALL_H } from '../../../src/ui/look/dims';
import type { Guest, Stage } from '../../../src/ui/look/fx';
import { loadBake, type Bake } from '../../../src/ui/look/gl/baked';
import { Bleach } from '../../../src/ui/look/fx/bleach';
import { Glare } from '../../../src/ui/look/fx/glare';
import { Cloud } from '../../../src/ui/look/gl/clouds';
import type { Cool } from '../../../src/ui/look/gl/post';
import { Melt } from '../../../src/ui/look/fx/melt';
import { Shaft } from '../../../src/ui/look/fx/shaft';
import { RAIL, RailShots, type RailForm } from '../../../src/ui/look/fx/rail';
import { Ribbons } from '../../../src/ui/look/fx/ribbon';
import type { Strokes } from '../../../src/ui/look/strokes';
import type { LightRig } from '../../../src/ui/look/lights';
import type { Rig } from '../../../src/ui/look/models';
import { style } from '../../../src/ui/look/gl/lit';
import { hash2, smoothstep } from '../../../src/ui/look/noise';
import { buildModel } from '../../../src/ui/look/stamp';
import type { Tier } from '../../../src/ui/look/tiers';
import { buildTower, type Design } from '../light/towers';
import { Great, OTHERS, PLANS, SIZES, TOWER, type Plan } from '../light/great';
import * as guns from '../light/guns';
import { buildGate } from '../light/gates';
import { Crystal } from '../light/crystal';
import { Trial } from '../light/trial';

style.lines = true; // the weapons on trial shine as lines, too (gl/lit.ts)

/** Where a gun stands: its middle on the map, in tiles from the corner of the base, and which way is out. */
export interface Place {
  x: number;
  y: number;
  angle: number;
}
export interface Form {
  id: string;
  name: '가' | '나' | '다' | '라';
  /** Tiles it takes, across and deep. */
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
  kill(id: number, how: { angle: number; thrown: number; heat: number; after: number; ash?: boolean }): void;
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
    id: 'sweep', name: '흰 빛줄기', counts: [1],
    forms: [
      { id: 'sweep-1', name: '가', tiles: [3, 3], places: () => [], note: '세 칸 크기의 큰 포. 양쪽 쇠 껍데기가 벌어지며 속 코일이 뒤에서 앞으로 검붉은색에서 흰색까지 달아오르고, 잠깐 조용해진 뒤 쏩니다.' },
      { id: 'sweep-2', name: '나', tiles: [3, 3], places: () => [], note: '같은 포가 기지 안쪽에 서서, 높은 철탑 위의 등대 렌즈를 쏩니다. 렌즈가 빛을 벽 너머 땅으로 꺾어 내립니다.' },
      { id: 'sweep-3', name: '다', tiles: [3, 3], places: () => [], note: '하늘을 보는 포. 무거운 쇠 뚜껑 두 장이 레일을 따라 벌어지고 깊은 곳의 코일이 달아오른 뒤 빛이 곧장 위로 솟습니다. 잠깐 숨을 멈춘 다음, 하늘에서 빛이 떨어져 땅에 박힙니다.' },
      { id: 'sweep-4', name: '라', tiles: [3, 3], places: () => [], note: '기지 안쪽의 포가 외벽 위의 렌즈를 쏘면, 렌즈가 빛을 하늘로 꺾어 올립니다. 잠깐 뒤 하늘에서 빛이 떨어집니다.' },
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
  /** The way of the light, laid over the vapour: it has to be seen how it enters it. */
  private readonly path: Ribbons;
  private readonly melt: Melt;
  private readonly shots = new RailShots();
  private readonly models: Rig[];
  private readonly lines: Rig[];
  private readonly live = new THREE.Group();
  private readonly great: Great;
  private bake: Bake | null = null;
  private cloud: Cloud | undefined;
  private readonly bleach: Bleach;
  private readonly shaft: Shaft;
  private readonly glare: Glare;
  private gone = false;
  private laid = false;
  /** The baked smoke is there, or will never come. */
  ready = false;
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
    this.path = new Ribbons(range.over, 21);
    this.melt = new Melt(range.scene, range.soil);
    this.models = [guns.buildLong, guns.buildWheel, guns.buildJaws, guns.buildGreat, guns.buildFeed, () => buildTower(TOWER.design, TOWER.head - WALL_H), guns.buildPot, guns.buildDish, guns.buildSky].map((build) => buildModel(build));
    this.lines = PLANS.map(({ runs }) => buildModel(() => guns.buildLines(runs)));
    this.live.add(...this.models, ...this.lines);
    range.scene.add(this.live);
    this.great = new Great(range);
    void loadBake(range.renderer, 'surge', range.quality, () => this.gone).then((bake) => {
      this.ready = true;
      if (this.gone) return bake?.dispose();
      this.bake = bake;
      if (bake) this.cloud = new Cloud(range.over, 20, bake);
    });
    this.bleach = new Bleach(range.over);
    this.shaft = new Shaft(range.over);
    this.glare = new Glare(range.over);
  }

  /** Another tower: one of the four, so many tiles high. */
  raise(design: Design, head: number): void {
    const old = this.models[5] as Rig, rig = buildModel(() => buildTower(design, head - WALL_H));
    this.live.remove(old);
    old.dispose();
    this.live.add(rig);
    this.models[5] = rig;
    this.great.tower = { design, head };
  }

  /** Another body for the great gun, with a prism tower of its own: one of `GATES` (light/gates.js), or null = the first one. It can only be seen with the gun on the floor and a tower. `clear`: the glass of that tower as a clear crystal (light/crystal.ts). */
  body(kind: number | null, clear = false): void {
    const { design, head } = this.great.tower;
    const gun = (): Rig => (kind === null ? guns.buildGreat() : buildGate(kind)[0]), tower = (): Rig => (kind === null ? buildTower(design, head - WALL_H) : buildGate(kind)[1]);
    for (const [i, build] of [[3, gun], [5, tower]] as const) {
      const old = this.models[i] as Rig, rig = buildModel(build);
      this.live.remove(old);
      old.dispose();
      this.live.add(rig);
      this.models[i] = rig;
    }
    this.great.trial?.crystal?.dispose();
    const crystal = clear && kind !== null ? new Crystal() : null;
    if (crystal) this.live.add(crystal.group);
    this.great.trial = kind === null ? null : new Trial(kind, crystal);
  }

  /** The great beam strikes there next, in tiles from the corner of the base. */
  aimFor(x: number, y: number): void {
    this.great.mark = { x, y };
  }
  /** How long one whole course lasts. */
  get course(): number {
    return this.weapon === 0 ? (SHOT[this.form] as { every: number }).every : this.great.course;
  }

  set(weapon: number, form: number, count: number): void {
    [this.weapon, this.form] = [weapon, form];
    const places = (weapons[weapon] as Weapon).forms[form]?.places(count) ?? [];
    this.guns = places.map((p, i) => ({ ...p, i, t: -0.5 * i, aim: p.angle, want: p.angle, fired: false, shots: 0, turned: i, told: 0 }));
    this.shots.clear();
    this.great.plan = [...PLANS, ...OTHERS][form] as Plan;
    this.great.size = SIZES[Math.min(SIZES.length, count) - 1] as number;
    this.great.begin(0);
    this.dazzle = 0;
  }

  /** They fire as soon as they can, or the beam is two seconds before it. */
  fire(): void {
    if (this.weapon === 1) this.great.fire();
    else for (const g of this.guns) g.t = Math.max(g.t, (SHOT[this.form] as { every: number }).every);
  }

  update(dt: number, board: Board, show: Show): void {
    const { deck } = board.b;
    this.origin = { x: deck.x, y: deck.y };
    this.middle = { x: show.scene.heart.x, y: show.scene.heart.y };
    this.day = show.daylight * (1 - show.gloom);
    this.now += dt;
    this.since += dt;
    this.melt.update(this.now, show.ground);
    this.shots.update(dt);
    for (const m of this.models) m.begin();
    for (const m of this.lines) m.begin();
    if (this.weapon === 0) for (const g of this.guns) this.railgun(g, dt, board, show);
    else {
      const { bank } = this.great.plan;
      this.great.update(dt, this.now, board, show, [this.models[3] as Rig, this.models[6] as Rig, this.models[7] as Rig, this.models[8] as Rig], this.models[5] as Rig);
      // The foot of its lines: dark while it rests, brighter the more it takes, brightest while it burns.
      guns.poseFeed(this.models[4] as Rig, { x: this.origin.x + bank.x, z: this.origin.y + bank.y, yaw: bank.yaw });
      guns.poseFeed(this.lines[Math.max(0, PLANS.indexOf(this.great.plan))] as Rig, { x: this.origin.x, z: this.origin.y, glow: this.great.foot, heat: this.great.wire });
    }
    this.range.quake(this.weapon === 1 ? this.great.quake : 0);
    for (const m of this.models) m.end();
    for (const m of this.lines) m.end();
    // The eye closes a little before the light comes, and opens again slowly.
    const want = this.weapon === 1 ? this.great.glare : 0;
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

  // ---- light and picture

  light(rig: LightRig, calm: boolean): void {
    this.shots.light(rig, calm);
    if (this.weapon === 1) this.great.light(rig, calm);
  }

  draw(brush: Strokes, where: { ground: number; sun: number; calm: boolean }): void {
    const { ribbons, path } = this;
    ribbons.begin();
    path.begin();
    this.shots.draw(brush, ribbons, this.day);
    if (this.weapon === 1) this.great.draw(brush, path, where.calm);
    ribbons.end();
    path.end();
    this.laid = false;
    if (this.weapon === 1) {
      const { x, y, on, off } = this.great.standing;
      this.laid = this.great.matter(this.cloud, this.bake, where.calm) || path.used;
      const lost = on < 0 ? 0 : this.great.pale * smooth(on / 0.08) * (1 - smooth(off / 0.25));
      if (this.bleach.show(x, y, lost, this.great.fronts(where.calm), this.great.dusk, this.great.spread)) this.laid = true;
      if (this.glare.show(this.great.lenses, this.great.trial?.way, !!this.great.trial?.crystal)) this.laid = true;
      const up = this.great.rising;
      if (!up) this.shaft.hide();
      else if (this.shaft.show(up.x, up.h, up.y, up.k * (where.calm ? 0.55 : 1), up.age)) this.laid = true;
    } else {
      this.cloud?.hide();
      this.bleach.hide();
      this.shaft.hide();
      this.glare.hide();
    }
  }

  over(): boolean {
    return this.laid;
  }
  get dim(): number {
    return this.weapon === 1 ? this.great.dim : 0;
  }
  /** Round a body on trial the air stands still. */
  cool(): Cool | null {
    return (this.weapon === 1 && this.great.trial?.cool) || null;
  }
  get heat(): number {
    return this.weapon === 1 ? this.great.shimmer : 0;
  }
  adapt(tier: Tier): void {
    const k = this.dazzle * mix(0.35, 0.72, this.day);
    if (k < 0.005) return;
    for (const c of [tier.sun, tier.hemiSky, tier.hemiGround]) c.multiplyScalar(1 - k);
  }

  dispose(): void {
    this.gone = true;
    this.cloud?.dispose();
    this.bleach.dispose();
    this.shaft.dispose();
    this.glare.dispose();
    this.great.trial?.crystal?.dispose();
    this.bake?.dispose();
    this.ribbons.dispose();
    this.path.dispose();
    this.melt.dispose();
    this.great.dispose();
    this.live.removeFromParent();
    for (const m of [...this.models, ...this.lines]) (m as unknown as { dispose(): void }).dispose();
  }
}
export const make = (range: Range): LightGuest => new LightGuest(range);
