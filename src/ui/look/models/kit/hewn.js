// The rock of the first walls (wall.js) on any shape: what is built of stone indoors has the same forms as what is built of
// steel, and differs from it in colour and surface alone [director 2026-12-25]. It has the paint of the walls, so the
// planes, steps and chips that gl/rock.ts draws on them are on it too.
//   granite(k, step, still) is a paint: `k` = how light the stone is against the top of a wall, `step` = how far apart its
//     points lie, for the edges to be uneven between them.
//     `still` = true: the faces stay where they are drawn. For what stands almost upright under a lid: a face that ends up
//     edge-on shows through the lid as a hair line where the picture is smoothed.
//   hewn(m, n, fn) runs `fn`, which draws on `m` as always, and then works over all that has been painted so: it is darker
//     where it stands upright and darkest at the floor, and its edges are chipped, as a chisel leaves them. Every number `n`
//     is another piece of the same rock.
import { mixPaint, tone } from './geo.js';
import { granite as rough, freshGranite } from './wall.js';
import { hash2, vnoise } from '../core/rng.js';

/** How far apart the points lie on faces that stand upright. */
const UPRIGHT = 0.15;

/** The lamps of a room are warm: a little cooler, the rock is as grey in there as the walls are outside. */
const COOL = [0.95, 1, 1.1];
const cool = (P) => ({ ...P, c: P.c.map((c, i) => c * COOL[i]) });

export const granite = (k = 1, step = 0.1, still = false) => ({ ...cool(tone(rough(0, 0), k)), rock: { k, step, still } });

const len = (v) => Math.hypot(v[0], v[1], v[2]) || 1;

export function hewn(m, n, fn) {
  const rock = new Map(), quads = [], corners = [], plain = m.v;
  m.v = (...a) => { const i = plain.apply(m, a); if (a[6].rock) rock.set(i, a[6].rock); return i; };
  // The faces of stone are held back; `m` has them in its prototype, so these hide them only here.
  m.q = (...a) => { if (rock.has(a[0])) quads.push(a); else m.idx.push(a[0], a[1], a[2], a[0], a[2], a[3]); };
  m.t = (...a) => { if (rock.has(a[0])) corners.push(a); else m.idx.push(...a); };
  fn(m);
  delete m.v; delete m.q; delete m.t;
  const point = (i) => m.p.slice(i * 3, i * 3 + 3), normal = (i) => m.n.slice(i * 3, i * 3 + 3);
  const colour = (i, P) => { for (let k = 0; k < 3; k++) m.c[i * 3 + k] = P.c[k]; };
  const push = (p, s, like) => {
    m.p.push(...p); m.n.push(...s); m.c.push(1, 1, 1); m.mt.push(1, 0, 0, 0); m.bn.push(m.bn[like]); m.x.push(m.x[like * 2], m.x[like * 2 + 1]);
    return m.p.length / 3 - 1;
  };
  /** The point that lies `t` of the way from a to b. */
  const mix = (a, b, t) => {
    const [q, w] = [point(b), normal(b)], n = normal(a).map((c, k) => c + (w[k] - c) * t), l = len(n), i = push(point(a).map((c, k) => c + (q[k] - c) * t), n.map((c) => c / l), a);
    rock.set(i, rock.get(a));
    return i;
  };
  const parts = (a, b) => {
    const q = point(b), d = point(a).map((c, k) => q[k] - c), l = len(d);
    return Math.max(1, Math.round(l / (Math.abs(d[1]) > l * 0.8 ? Math.max(UPRIGHT, rock.get(a).step) : rock.get(a).step)));
  };
  const edges = new Map();
  /** The points along an edge, the same ones for both faces at it: so no gap opens between them. */
  const along = (a, b, n) => {
    if (a > b) return along(b, a, n).slice().reverse();
    const key = `${a} ${b} ${n}`;
    if (!edges.has(key)) edges.set(key, Array.from({ length: n + 1 }, (_, k) => (k === 0 ? a : k === n ? b : mix(a, b, k / n))));
    return edges.get(key);
  };
  const faces = [...corners];
  for (const [a, b, c, d] of quads) {
    const nu = Math.max(parts(a, b), parts(d, c)), nv = Math.max(parts(a, d), parts(b, c)), left = along(a, d, nv), right = along(b, c, nv);
    const rows = left.map((l, k) => (k === 0 ? along(a, b, nu) : k === nv ? along(d, c, nu) : Array.from({ length: nu + 1 }, (_, i) => (i === 0 ? l : i === nu ? right[k] : mix(l, right[k], i / nu)))));
    for (let k = 0; k < nv; k++) for (let i = 0; i < nu; i++) {
      const [p, q, r, s] = [rows[k][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i]];
      // The diagonal goes this way or that, or it shows as a pattern.
      if (hash2(i + n * 31, k, 67) < 0.5) faces.push([p, q, r], [p, r, s]); else faces.push([q, r, s], [q, s, p]);
    }
  }
  // A face that lies aslant between two others is a broken edge.
  const edge = new Set(), aslant = faces.map((face) => {
    const [p, q, r] = face.map(point), u = q.map((k, o) => k - p[o]), v = r.map((k, o) => k - p[o]);
    const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = len(w);
    const is = face.some((i) => { const s = normal(i); return (s[0] * w[0] + s[1] * w[1] + s[2] * w[2]) / l < 0.95; });
    if (is) for (const i of face) edge.add(i);
    return is;
  });
  /** How much has chipped off here: a little everywhere, and a real chip now and then. */
  const chip = ([x, y, z]) => 0.002 + 0.006 * vnoise((x + y) * 23 + n, (z - y) * 23, 66) + Math.min(0.018, 0.1 * Math.max(0, vnoise((x + n * 1.3) * 11 + y * 7, (z - n) * 11 + y * 5, 65) - 0.6));
  const chipped = new Map(), face = new Map();
  for (const i of new Set(faces.flat())) {
    const p = point(i), s = normal(i), flat = Math.abs(s[1]) > 0.5, up = Math.min(1, Math.max(0, s[1]) / 0.55), side = Math.abs(s[0]) > Math.abs(s[2]);
    const [u, v] = flat ? [p[0], p[2]] : side ? [p[2] + 0.7, p[1]] : [p[0], p[1] + 0.7];
    const P = tone(cool(rough(u + n * 3.7, v + n * 2.9)), rock.get(i).k * (up + (1 - up) * 0.62 * (0.6 + 0.4 * Math.min(1, p[1] / 0.35))));
    chipped.set(i, chip(p));
    face.set(i, P);
    colour(i, P);
    const off = rock.get(i).still ? 0 : edge.has(i) ? -chip(p) : 0.004 * (vnoise(u * 9, v * 9, 69) - 0.5);
    for (let k = 0; k < 3; k++) m.p[i * 3 + k] += s[k] * off;
  }
  // What has just been broken is paler; so an edge has points of its own.
  const broken = new Map(), fresh = (i) => {
    let j = broken.get(i);
    if (j === undefined) {
      j = push(point(i), normal(i), i);
      colour(j, mixPaint(face.get(i), tone(cool(freshGranite), 1.05 * Math.min(1.1, rock.get(i).k)), Math.min(0.9, 0.12 + 60 * Math.max(0, chipped.get(i) - 0.007))));
      broken.set(i, j);
    }
    return j;
  };
  faces.forEach((f, k) => m.idx.push(...(aslant[k] ? f.map(fresh) : f)));
}
