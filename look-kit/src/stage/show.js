// The showroom: one thing at a time, all of its states side by side on the deck, each with its name under it.
import { Base } from './base.js';
import { Props } from './props.js';
import { KIT } from '../kit/index.js';
import { OFFSET, UP } from './living.js';
import { TIER, DUSK } from '../view/view.js';
import { NAME, STATE, GOODS, ACT, NOTE } from '../page/words.js';
import { LOOKS, hands, burden } from '../kit/otter.js';
import { KINDS as GOOD_KINDS, rackSpot, floorSpot } from '../kit/goods.js';
import { KINDS, GONE } from '../kit/monster.js';
import { SHELF, FREEZER_SHELF } from '../kit/racks.js';
import { LIE, BLANKETS } from '../kit/beds.js';
import { STEP_H } from '../view/dims.js';
import { clamp01 } from '../kit/common.js';

const W = 44, H = 26, PI = Math.PI;
const HAND = {};
/** An otter or monster that walks in a small circle, so that its gait can be judged. */
const circle = (x, z, t, v, R = 0.6) => { const a = (t * v) / R; return { x: x + Math.cos(a) * R, z: z + Math.sin(a) * R, face: a + PI / 2 }; };
const otter = (act, o = {}) => (P, x, z, t) => {
  const s = { act, face: 0.9, who: 0, ...o };
  if (['walk', 'carry', 'haul'].includes(act) || o.round) Object.assign(s, circle(x, z, t, o.mood === 'tired' ? 1.4 : 2.2)); else { s.x = x; s.z = z; }
  if (act === 'fire') { s.since = t % 1; s.face = -PI / 2; s.y = STEP_H; s.z = z + 0.1; P.put('step', { x, z: z + 0.1 }); P.put('wall', { x, z: z - 0.9, seed: o.who || 0 }); }
  if (act === 'hit') s.since = t % 1.5;
  if (act === 'gear') { const u = t % 11; s.k = u < 5 ? clamp01(u / 4) : 1 - clamp01((u - 6) / 4); }
  P.put('otter', s);
  if (act === 'carry') { hands(s, t, HAND); P.put('goods', { kind: o.good || 'steel', ...HAND, scale: 0.95 }); }
  if (act === 'haul') P.put('otter', burden(s, 4));
};
/** For every entry of the menu: a list of [label, (props, x, z, time) => put states], the room one takes, how many a row. */
export function itemsOf(id) {
  const M = KIT[id], names = STATE[id] || [];
  if (id === 'goods') return { w: 1.9, d: 5.2, per: 7, fixed: 1, items: GOOD_KINDS.map((k) => [GOODS[k], (P, x, z) => {
    P.put('goods', { kind: k, x, z: z - 1.55, y: 0 });
    for (let i = 0; i < 4; i++) { const p = floorSpot(i); P.put('goods', { kind: k, x: x - 0.0 + p[0], y: p[1], z: z - 0.55 + p[2], yaw: p[3] }); }
    P.put('rack', { x, z: z + 0.6 });
    for (let i = 0; i < 8; i++) { const p = rackSpot(i, SHELF); P.put('goods', { kind: k, x: x + p[0], y: p[1], z: z + 0.6 + p[2] }); }
    const s = { act: 'carry', who: GOOD_KINDS.indexOf(k) % 10, x, z: z + 1.55, face: PI / 2, step: 0 };
    P.put('otter', s); hands(s, 0, HAND); P.put('goods', { kind: k, ...HAND, scale: 0.95 });
  }]) };
  if (id === 'rack' || id === 'freezer') {
    const base = id === 'rack' ? SHELF : FREEZER_SHELF, kinds = id === 'rack' ? ['shale', 'ore', 'steel', 'component'] : ['mushrooms', 'potato', 'fineMeal', 'preservedMeal'];
    const fill = (n, s = {}) => (P, x, z) => { P.put(id, { x, z, mode: 'work', ...s }); for (let i = 0; i < n; i++) { const p = rackSpot(i, base); P.put('goods', { kind: kinds[Math.floor(i / 2) % 4], x: x + p[0], y: p[1], z: z + p[2], yaw: p[3], scale: id === 'freezer' ? 0.86 : 1 }); } };
    const out = [['비어 있음', fill(0)], ['4분의 1', fill(2)], ['절반', fill(4)], ['4분의 3', fill(6)], ['가득', fill(8)], ['손상', fill(3, { hurt: 1 })]];
    if (id === 'freezer') out.splice(5, 0, ['전력 없음', fill(6, { mode: 'nopower' })]);
    return { w: 1.8, d: 1.7, per: 7, items: out };
  }
  if (id === 'bed' || id === 'hospital') return { w: 1.8, d: 2.8, per: 4, items: M.states.map((s, i) => [names[i], (P, x, z) => { P.put(id, { x, z, color: BLANKETS[(i + 2) % 8], ...s }); if (s.used) P.put('otter', { act: 'sleep', who: id === 'bed' ? 1 : 9, x, z: z + LIE.z, y: LIE.y, face: PI / 2, prev: undefined }); }]) };
  if (id === 'deck') return { w: 4, d: 3.6, per: 4, items: [['방마다 다른 바닥', (P, x, z) => ['hall', 'kitchen', 'bedroom', 'workshop', 'farm', 'sick', 'research', 'storage', 'corridor'].forEach((room, i) => P.put('deck', { x: x - 1 + (i % 3), z: z - 1 + Math.floor(i / 3), room, y: 0.07 }))], ['열린 갑판의 가장자리', (P, x, z) => { for (let i = 0; i < 6; i++) P.put('deck', { x: x - 1 + (i % 3), z: z - 1 + Math.floor(i / 3), room: 'deck', y: 0.4 }); for (let i = 0; i < 3; i++) P.put('deck', { x: x - 1 + i, z, edge: 1, y: 0.4, yaw: 0 }); for (let i = 0; i < 2; i++) P.put('deck', { x: x + 1, z: z - i, edge: 1, y: 0.4, yaw: PI / 2 }); P.put('deck', { x: x + 1, z, corner: 1, y: 0.4 }); }]] };
  if (id === 'pod') return { w: 3, d: 4.4, per: 2, items: [['서 있음', (P, x, z) => P.put('pod', { x, z, y: 0.4 })], ['굴러감', (P, x, z, t) => P.put('pod', { x, z, y: 0.4, travel: t * 2 })]] };
  if (id === 'anchor') { const at = (P, x, z, a) => { const f = KIT.pod.anchorPhases ? KIT.pod.anchorPhases(a) : {}; P.put('anchor', { x, z, y: 0.42, side: 1, ...f, lift: 0 }); }; return { w: 2.8, d: 2.2, per: 4, items: [['접힘 (주행)', (P, x, z) => at(P, x, z, 0)], ['펴는 중', (P, x, z) => at(P, x, z, 0.35)], ['내림 (정박)', (P, x, z) => at(P, x, z, 1)], ['움직임', (P, x, z, t) => { const u = t % 12; at(P, x, z, u < 5 ? u / 5 : u < 6 ? 1 : u < 11 ? 1 - (u - 6) / 5 : 0); }]] }; }
  if (id === 'step') return { w: 5, d: 4, per: 1, items: [['벽을 따라 늘어선 모습', (P, x, z, t) => { for (let i = -3; i <= 3; i++) { P.put('wall', { x: x + i, z: z - 1, seed: i }); if (i !== 1) P.put('step', { x: x + i, z }); } P.put('otter', { act: 'fire', who: 3, outfit: 'combat', x: x - 1, z, y: STEP_H, face: -PI / 2, since: t % 1 }); P.put('otter', { act: 'ready', who: 0, outfit: 'combat', x: x + 3, z, y: STEP_H, face: -PI / 2 }); }]] };
  if (id === 'walkway' || id === 'platform') return { w: 9, d: 6, per: 1, items: [['모서리, 끝, 빈칸', (P, x, z, t, first) => {
    const cx = Math.round(x), cz = Math.round(z), cells = []; // the run is one mesh in tile coordinates
    for (let i = -4; i <= 4; i++) if (i !== 1 && i !== 3) cells.push([cx + i, cz - 2]);
    for (let j = -1; j <= 2; j++) cells.push([cx - 4, cz + j]);
    const isWall = (a, b) => b <= cz - 3 || a <= cx - 5;
    if (first) P.build(id, { cells, isWall });
    P.put(id, {});
    for (let i = -5; i <= 5; i++) P.put('wall', { x: cx + i + 0.5, z: cz - 2.5, seed: i }); for (let j = -2; j <= 3; j++) P.put('wall', { x: cx - 4.5, z: cz + j + 0.5, seed: j + 9 });
    P.put('otter', { act: 'fire', who: 1, outfit: 'combat', x: cx - 1.5, z: cz - 1.5, y: STEP_H, face: -PI / 2, since: t % 1 });
    const a = Math.sin(t * 0.8) * 1.6; P.put('otter', { act: 'walk', who: 2, x: cx - 3.5, z: cz + 0.4 + a, y: STEP_H, face: Math.cos(t * 0.8) > 0 ? PI / 2 : -PI / 2, step: a });
  }]] };
  if (id === 'otterLooks') return { w: 1.35, d: 1.75, per: 10, fixed: 1, items: [...LOOKS.map((_, i) => [`${i + 1}`, otter('idle', { who: i, face: 1.2 })]), ...LOOKS.map((_, i) => [`${i + 1} 전투복`, otter('ready', { who: i, face: 1.2, outfit: 'combat' })])] };
  if (id === 'otterWork') return { w: 2.6, d: 2.5, per: 5, items: ['walk', 'carry', 'dig', 'build', 'cook', 'plant', 'harvest', 'study', 'reach'].map((a, i) => [ACT[a], otter(a, { who: i })]) };
  if (id === 'otterLife') return { w: 2.6, d: 2.5, per: 4, items: [...['idle', 'eat', 'relax', 'sleep', 'tired', 'hungry'].map((a, i) => [ACT[a], a === 'sleep' ? (P, x, z) => { P.put('bed', { x, z, used: 1, color: BLANKETS[3] }); P.put('otter', { act: 'sleep', who: 6, x, z: z + LIE.z, y: LIE.y, face: PI / 2 }); } : otter(a, { who: i + 2 })]), ['피곤한 걸음', otter('walk', { who: 8, mood: 'tired' })], ['배고픈 걸음', otter('walk', { who: 9, mood: 'hungry' })]] };
  if (id === 'otterFight') return { w: 2.8, d: 2.7, per: 4, items: ['gear', 'ready', 'fire', 'hit', 'down', 'haul'].map((a, i) => [ACT[a], otter(a, { who: i, outfit: a === 'gear' ? 'work' : 'combat' })]).concat([['전투복 걸음', otter('walk', { who: 7, outfit: 'combat' })]]) };
  if (id === 'monster') return { w: 1.6, d: 2.1, per: 3, items: Array.from({ length: KINDS }, (_, i) => [`몸 ${i + 1}`, (P, x, z) => P.put('monster', { kind: i, act: 'wait', seed: i + 1, x, z, face: 1.1 })]) };
  if (id === 'monsterMoves') {
    const wall = (P, x, z) => { for (let i = -1; i <= 1; i++) P.put('wall', { x: x + i, z: z - 1, seed: i, hurt: 0 }); };
    return { w: 3.6, d: 4, per: 3, fixed: 1, items: [
      ['툭툭 끊기는 걸음', (P, x, z, t) => { for (let i = 0; i < 2; i++) { const c = circle(x, z, t + i * 1.6, 2, 0.95); P.put('monster', { kind: i, act: 'walk', seed: i + 3, speed: 2, ...c }); } }],
      ['벽 치기', (P, x, z) => { wall(P, x, z); P.put('monster', { kind: 5, act: 'strike', seed: 4, x: x - 0.4, z: z - 0.05, face: -PI / 2 }); P.put('monster', { kind: 1, act: 'strike', seed: 9, x: x + 0.6, z: z - 0.05, face: -PI / 2 }); }],
      ['떼로 밀기', (P, x, z) => { wall(P, x, z); for (let i = 0; i < 9; i++) P.put('monster', { kind: i % KINDS, act: i < 3 ? 'strike' : 'push', seed: i + 20, x: x - 0.85 + (i % 3) * 0.85, z: z - 0.05 + Math.floor(i / 3) * 0.68, face: -PI / 2 }); }],
      ['선체에 매달리기', (P, x, z) => { wall(P, x, z); for (let i = 0; i < 3; i++) P.put('monster', { kind: i + 2, act: 'cling', seed: i + 7, x: x - 0.9 + i * 0.9, z: z - 0.05, face: -PI / 2 }); }],
      ['맞음', (P, x, z, t) => P.put('monster', { kind: 3, act: 'wait', seed: 12, x, z, face: 1, hit: t % 1.2 })],
      ['조각과 재로 부서짐', (P, x, z, t) => { const u = t % 3.6; if (u < 0.9) P.put('monster', { kind: 0, act: 'wait', seed: 33, x, z, face: 1 }); else if (u - 0.9 < GONE + 1.6) P.put('monster', { kind: 0, act: 'die', seed: 33, x, z, face: 1, since: u - 0.9 }); }],
    ] };
  }
  if (id === 'turret' || id === 'mortar') {
    const every = id === 'turret' ? 0.5 : 4, live = (s, i) => (t) => ({ ...s, aim: i === 2 ? -1.2 + Math.sin(t * 0.9) * 1.3 : s.aim, wake: i === 1 ? clamp01(((t % 5) - 0.8) / 1.2) : s.wake, since: i === 3 ? t % every : undefined, shot: Math.floor(t / every) });
    return { w: 2, d: 2.4, per: 7, items: M.states.map((s, i) => [names[i], (P, x, z, t) => { P.put('wall', { x, z, seed: i }); P.put(id, { x, z, ...live(s, i)(t) }); }]) };
  }
  const [mw, md] = M.size || [1, 1];
  return { w: Math.max(mw + 0.55, 1.5), d: md + 1, items: M.states.map((s, i) => [names[i] || `${i + 1}`, (P, x, z, t) => { const live = { ...s, x, z, seed: s.seed ?? i }; if (id === 'drill' && s.mode === 'work') live.fill = (t / 6) % 1; if (id === 'door' && i === 1) live.open = 1; P.put(id, live); }]) };
}

export class ShowScene {
  constructor(view, o = {}) {
    this.view = view; this.o = o; this.length = 0; this.start = 0.6;
    const rows = Array.from({ length: H }, (_, y) => (y === 0 || y === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`));
    this.base = new Base(view, { rows, rooms: rows.map((r) => r.replace(/\./g, 'a').replace(/#/g, '.')), names: { a: { floor: 'show' } }, plain: true });
    this.props = new Props(view.scene);
    this.pick(o.thing || 'otterLooks');
  }
  pick(id) {
    this.id = id; this.props.dispose(); this.props.lists.clear(); this.first = true;
    const I = (this.set = itemsOf(id)), n = I.items.length;
    // as many in a row as makes them largest in a picture of the usual shape
    let per = Math.min(I.per || 7, n), most = 0;
    if (!I.fixed) for (let k = 1; k <= n; k++) { const z = Math.min(15 / (k * I.w), 8 / (Math.ceil(n / k) * I.d + 0.6)); if (z > most + 1e-6) { most = z; per = k; } }
    const rows = Math.ceil(n / per);
    this.at = I.items.map(([label], i) => ({ label, x: W / 2 + ((i % per) - (per - 1) / 2) * I.w, z: H / 2 + (Math.floor(i / per) - (rows - 1) / 2) * I.d }));
    this.area = { w: per * I.w, h: rows * I.d };
    this.note = NOTE[id] || ''; this.title = NAME[id];
  }
  /** The zoom at which all of it fits the picture nicely. */
  fit(px, w, h) { return Math.min(5.6, (w * 0.9) / px / this.area.w, (h * 0.84) / px / (this.area.h + 0.6)); }
  frame(t) {
    const { props, base, view } = this;
    props.begin();
    this.set.items.forEach(([, put], i) => put(props, this.at[i].x, this.at[i].z, t, this.first));
    this.first = false;
    const L = this.o.light || 'day', r = base.rooms[0];
    r.warm = L === 'alarm' ? 0 : L === 'day' ? 0.35 : 1; // by day the sun shows the true colours r.emergency = L === 'alarm' ? 1 : 0;
    base.sync({ time: t, cable: 0 });
    props.draw(view.fx, t);
    if (L === 'alarm') view.lights.cone(W / 2 - 6, 7, H / 2 + 6, W / 2 + Math.sin(t * 0.7) * 3, 0, H / 2, 'search', 1);
    return { time: t, tier: L === 'day' ? TIER.day : L === 'dusk' ? DUSK : TIER.night, home: 1, power: 0, gen: 0, ground: false, rooms: base.rooms, offset: OFFSET, dir: UP };
  }
  dispose() { this.base.dispose(); this.props.dispose(); }
}
