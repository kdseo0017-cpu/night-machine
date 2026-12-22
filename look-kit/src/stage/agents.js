// The otters of a scene follow a timetable: at second t go to a spot, then do something there until the next line.
// Everything is a plain function of time, so any moment of the loop can be drawn on its own.
//   legs: [t, spot, act, { c: goods carried on the way, w: act while walking, outfit, mood, at }]
import { clamp01, smooth, lerp } from '../kit/common.js';

export const SPEED = 3; // tiles per second, as in the config of build 1
const turn = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

/** Shortest ways over a small map. cost(x, y): 0 = blocked, 1 = free, more = rather not. */
export class Ways {
  constructor(w, h, cost) { this.w = w; this.h = h; this.cost = cost; }
  free(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.cost(x, y) : 0; }
  find(ax, az, bx, bz) {
    const { w } = this, A = Math.floor(ax) + Math.floor(az) * w, B = Math.floor(bx) + Math.floor(bz) * w;
    if (A === B) return [[ax, az], [bx, bz]];
    const dist = new Map([[A, 0]]), prev = new Map(), open = [A], done = new Set();
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[bi])) bi = i;
      const c = open.splice(bi, 1)[0];
      if (done.has(c)) continue;
      done.add(c);
      if (c === B) break;
      const x = c % w, y = Math.floor(c / w);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy, n = nx + ny * w, k = n === B ? Math.max(1, this.free(nx, ny)) : this.free(nx, ny);
        if (!k || (dx && dy && (this.free(x + dx, y) !== 1 || this.free(x, y + dy) !== 1))) continue;
        const d = dist.get(c) + Math.hypot(dx, dy) * k;
        if (d < (dist.get(n) ?? 1e9)) { dist.set(n, d); prev.set(n, c); open.push(n); }
      }
    }
    if (!prev.has(B)) return [[ax, az], [bx, bz]];
    const pts = [[bx, bz]];
    for (let c = prev.get(B); c !== undefined && c !== A; c = prev.get(c)) pts.push([(c % w) + 0.5, Math.floor(c / w) + 0.5]);
    pts.push([ax, az]);
    pts.reverse();
    return this.straighten(pts);
  }
  clear(a, b) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12);
    for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), y = lerp(a[1], b[1], i / n); for (const [ox, oy] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) if (this.free(Math.floor(x + ox), Math.floor(y + oy)) !== 1) return false; }
    return true;
  }
  straighten(p) { const out = [p[0]]; let i = 0; while (i < p.length - 1) { let j = p.length - 1; while (j > i + 1 && !this.clear(p[i], p[j])) j--; out.push(p[j]); i = j; } return out; }
}

export class Agent {
  /** spots: { name: [x, z, face, { y, from: [x, z] }] }; loop: length of the timetable, or 0 = it plays once. */
  constructor(who, legs, spots, ways, loop) {
    this.who = who; this.loop = loop;
    const L = legs.map(([t, spot, act, o = {}]) => { const s = spots[spot]; if (!s) throw new Error(`no spot ${spot}`); return { t, spot, s, act, o }; }).sort((a, b) => a.t - b.t);
    L.forEach((l, i) => {
      const p = i ? L[i - 1] : loop ? L[L.length - 1] : null, near = (q) => (q.s[3]?.from ? q.s[3].from : [q.s[0], q.s[1]]);
      if (!p || p === l) { l.pts = [[l.s[0], l.s[1]]]; l.cum = [0]; l.len = 0; l.arrive = l.t; l.p = p; return; }
      const a = near(p), b = near(l);
      l.pts = ways.find(a[0], a[1], b[0], b[1]);
      l.cum = [0]; for (let k = 1; k < l.pts.length; k++) l.cum.push(l.cum[k - 1] + Math.hypot(l.pts[k][0] - l.pts[k - 1][0], l.pts[k][1] - l.pts[k - 1][1]));
      l.len = l.cum[l.cum.length - 1];
      l.out = p.s[3]?.from ? 0.45 : 0; l.in = l.s[3]?.from ? 0.5 : 0; // climbing out of and into a bed
      l.arrive = l.t + l.out + l.len / SPEED + l.in; l.p = p;
    });
    this.legs = L; this.s = { who, x: 0, y: 0, z: 0, face: 0, act: 'idle' };
  }
  leg(t) { const L = this.legs; let i = L.length - 1; while (i >= 0 && L[i].t > t) i--; return i < 0 ? (this.loop ? L[L.length - 1] : L[0]) : L[i]; }
  /** Fills and returns this otter's state at second t (0..loop). height(x, z): how high the floor is. */
  at(t, height) {
    const l = this.leg(t), s = this.s, p = l.p || l;
    let e = t - l.t; if (e < 0) e += this.loop;
    const o = l.o, dur = l.arrive - l.t;
    Object.assign(s, { outfit: o.outfit || 'work', mood: o.mood, prev: undefined, mix: 1, k: undefined, since: undefined, goods: null, y: 0, step: undefined, leg: l, there: e - dur });
    if (e < dur && l.len + l.out + l.in > 0) {
      const w = clamp01((e - l.out) * SPEED / Math.max(1e-6, l.len)) * l.len;
      this.along(l, w, s); s.y = height(s.x, s.z);
      s.act = o.w || (o.c ? 'carry' : 'walk'); s.step = w; s.goods = o.c || null;
      if (e < l.out) { const k = smooth(e / l.out); s.x = lerp(p.s[0], l.pts[0][0], k); s.z = lerp(p.s[1], l.pts[0][1], k); s.y = lerp(p.s[3].y || 0, height(l.pts[0][0], l.pts[0][1]), k) + 0.12 * Math.sin(k * Math.PI); s.prev = p.act; s.mix = k; s.face = turn(p.s[2], s.face, k); s.step = undefined; }
      else if (e > dur - l.in) { const k = smooth((e - dur + l.in) / l.in); s.x = lerp(l.pts[l.pts.length - 1][0], l.s[0], k); s.z = lerp(l.pts[l.pts.length - 1][1], l.s[1], k); s.y = lerp(s.y, l.s[3].y || 0, k) + 0.12 * Math.sin(k * Math.PI); s.prev = 'walk'; s.act = l.act; s.mix = k; s.face = turn(s.face, l.s[2], k); }
      else if (!l.out && e < 0.18) { s.prev = p.act; s.mix = e / 0.18; s.face = turn(p.s[2], s.face, smooth(e / 0.18)); }
      return s;
    }
    s.x = l.s[0]; s.z = l.s[1]; s.y = l.s[3]?.y ?? height(s.x, s.z); s.act = l.act;
    const k = clamp01(s.there / 0.22);
    if (k < 1 && l.len > 0 && !l.in) { const f = this.along(l, l.len, H).face; s.face = turn(f, l.s[2], smooth(k)); s.prev = o.w || (o.c ? 'carry' : 'walk'); s.mix = k; s.goods = o.c && k < 0.6 ? o.c : null; } else s.face = l.s[2];
    return s;
  }
  along(l, w, out) {
    const { pts, cum } = l; let i = 1;
    while (i < pts.length - 1 && cum[i] < w) i++;
    if (pts.length < 2) { out.x = pts[0][0]; out.z = pts[0][1]; out.face = l.s[2]; return out; }
    const a = pts[i - 1], b = pts[i], k = clamp01((w - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1])), f = Math.atan2(b[1] - a[1], b[0] - a[0]);
    out.x = lerp(a[0], b[0], k); out.z = lerp(a[1], b[1], k); out.face = f;
    // round the corners of the way: look toward the next piece of it shortly before the bend
    if (i < pts.length - 1) { const left = cum[i] - w; if (left < 0.35) { const c = pts[i + 1]; out.face = turn(f, Math.atan2(c[1] - b[1], c[0] - b[0]), 0.5 * (1 - left / 0.35)); } }
    if (i > 1) { const gone = w - cum[i - 1]; if (gone < 0.35) { const z = pts[i - 2]; out.face = turn(f, Math.atan2(a[1] - z[1], a[0] - z[0]), 0.5 * (1 - gone / 0.35)); } }
    return out;
  }
}
const H = {};
