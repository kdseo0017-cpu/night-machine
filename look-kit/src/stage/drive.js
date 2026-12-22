// The base on the move: anchors up, plates rolling, the collector eats loose stone, monsters run after it and cling on.
import { Living, UP } from './living.js';
import { TIER } from '../view/view.js';
import { GROUND_Y } from '../view/dims.js';
import { KINDS } from '../kit/monster.js';
import { BLANKETS } from '../kit/beds.js';
import { clamp01, smooth } from '../kit/common.js';
import { hash2 } from '../core/rng.js';

const LEN = 30, V = 2, PI = Math.PI;
const CLING = [[-0.38, 3.2, 0], [-0.4, 6.1, 0], [18.4, 2.6, PI], [18.38, 4.4, PI], [18.4, 6.4, PI], [2.6, 9.4, -PI / 2], [6.2, 9.42, -PI / 2], [7.1, 9.38, -PI / 2], [12.2, 9.4, -PI / 2], [14.9, 9.42, -PI / 2]];
export class DriveScene extends Living {
  constructor(view, o) { super(view, o); this.length = LEN; this.start = 5; this.offset = { x: 0, y: 0 }; }
  frame(time) {
    const { props, base, view } = this, t = ((time % LEN) + LEN) % LEN, fx = view.fx;
    // legs fold for five seconds, then it rolls [the folding time is a rule, the ease of the start is not]
    const fold = 1 - clamp01(t / 5), go = smooth((t - 5) / 2) * (1 - smooth((t - 27) / 1.5)), dist = t < 5 ? 0 : V * (Math.min(t, 27) - 5 - (1 - smooth((t - 5) / 2)) * 0.5);
    this.offset.y = -dist;
    props.begin(); this.putSteps(); this.stock(20);
    for (const d of this.devices) {
      const s = props.put(d.id, (d.s ||= { x: d.x, z: d.z, yaw: d.yaw, mode: 'idle' }));
      if (d.id === 'heart') { s.fuel = 0.6; s.tier = this.o.tier || 1; } else if (d.id === 'collector') s.mode = go > 0.5 ? 'work' : 'idle';
      else if (d.id === 'smelter' || d.id === 'freezer') s.mode = 'work'; else if (d.id === 'bed') s.color = BLANKETS[Math.round(d.x - 10.5)];
      else if (['potato', 'mushroom', 'fiberwood'].includes(d.id)) { s.grow = 0.7; s.mode = 'work'; }
    }
    for (const g of this.guns) props.put(g.id, g);
    this.crew(['idle', 'cook', 'study', 'relax', 'relax', 'ready', 'eat'].map((act, i) => { const P = [[8.5, 5.2, 1.2], [10.7, 6.65, PI / 2], [5, 6.68, PI / 2], [6.4, 3.6, PI], [2.95, 6.32, -1.2], [16.5, 6, 0], [12.4, 6.2, 2.4]][i]; return { who: i, act, x: P[0], z: P[1], y: this.height(P[0], P[1]), face: P[2], outfit: act === 'ready' ? 'combat' : 'work' }; }), t);
    if (t > 8) for (const [i, [x, z, face]] of CLING.entries()) if (t > 8 + i * 0.5) props.put('monster', { kind: i % KINDS, seed: i + 3, act: 'cling', x, z, y: GROUND_Y + 0.12, face });
    for (let i = 0; i < 26; i++) {
      const lag = 1.2 + hash2(i, 2) * 5 + (t < 5 ? 9 - t : 0) + Math.max(0, t - 24) * 1.2, x = -2 + hash2(i, 1) * 22, wob = Math.sin(t * 0.7 + i) * 0.5;
      props.put('monster', { kind: i % KINDS, seed: i + 60, act: 'walk', speed: go * 2, x: x + wob, z: 9.6 + lag, y: GROUND_Y, face: -PI / 2 + Math.cos(t * 0.7 + i) * 0.2 });
    }
    for (const r of base.rooms) { r.warm = 1; r.emergency = 0; }
    const dark = this.o.night;
    base.sync({ time: t, anchor: fold, travel: dist, speed: go, cable: 0, headlights: dark ? 1 : 0 });
    if (dark) for (const h of base.headlamps) view.lights.cone(h.x, 0.7, h.z, h.x, GROUND_Y, h.z - 7, 'headNight', 1);
    // dust behind the plates
    if (go > 0) for (const p of base.pods) for (let i = 0; i < 4; i++) { const u = t / 1.4 + i / 4, k = u % 1, n = Math.floor(u) * 4 + i; fx.smoke(p.x + (hash2(n, 3) - 0.5) * 1.1, GROUND_Y + 0.15 + k * 0.3, p.z + 1.2 + k * V * 1.4, 0.4 + k * 0.9, [0.3, 0.27, 0.235], 1, 0.35 * go * (1 - k), n, n, 0.6); }
    if (go > 0.2) for (const e of base.exhausts) for (let i = 0; i < 6; i++) { const u = t / 2.2 + i / 6, k = u % 1, n = Math.floor(u) * 6 + i; fx.smoke(e.x + Math.sin(n) * 0.2 * k, 1.3 + k * 1.6, e.z + k * V * 1.6, 0.35 + k * 1.3, [0.08, 0.078, 0.075], 1, 0.6 * go * (1 - k) ** 1.4, n, n, 0.8); }
    props.draw(fx, t);
    return { time: t, tier: dark ? TIER.night : TIER.day, home: 1, power: 0, gen: 1, ground: true, pods: base.pods, lift: base.lift, bounds: base.bounds, offset: this.offset, dir: UP, rooms: base.rooms };
  }
  caption(t) { const u = t % LEN; return u < 5 ? '앵커 접는 중' : u < 27 ? '주행: 매달리고 쫓아오는 괴물' : '멈추는 중'; }
}
