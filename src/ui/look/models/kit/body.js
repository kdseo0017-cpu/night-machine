// A wall of straight edges, as one body: concrete and what comes after it. Every place on its top knows how far it is from
// the nearest side that stands open (`d`, 0 to 0.5), and a profile over d says how high it is there and of what. So a line
// runs on along the wall and round its corners by itself, and no tile shows. Tiles that touch have the same points on
// their border. It depends on nothing farther away than REACH of wall.js.
//   around(x, y, look, same) -> what stands around a tile. same(x, y) = the tile there is of the same body.
//   lay(m, around, profile, options) -> puts the tile into m.
// Where it stands open to the south one sees its front, as high as that of granite: its upper half is laid back on the rim,
// or one would hardly see it from above, its lower half is the real upright face. Both take the light of an upright face.
// A profile: { out: [[d, height, paint, round], ...], in: the same toward the rooms, far: how far the outer side stands out
// over its tile }. A point's paint reaches to the next point; the last one has none. round = 1: no edge at its ends.
import { tone } from './geo.js';
import { WALL_H } from '../view/dims.js';

const DOWN = { dx: 0, dy: 1 };
export const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], ACROSS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const AROUND = [...SIDES, ...ACROSS];
/** So wide is the strip that is drawn out where the body stands out over its tile. */
const DRAWN = 0.28;
/** The front: how far its laid part reaches into the tile, and how far that falls toward the edge; as in wall.js. */
export const FRONT = 0.17;
const FALL = 0.035;
/** How the front darkens from its top (0) to its foot (1), where it stands on the deck. */
const DARKER = [[0, 1], [0.5, 0.86], [0.8, 0.7], [1, 0.36]];

export function around(X, Y, look, same) {
  const cells = AROUND.map(([dx, dy]) => ({ dx, dy, at: look.at(X + dx, Y + dy), out: look.out?.(X + dx, Y + dy) ?? true, same: look.at(X + dx, Y + dy) === 'wall' && same(X + dx, Y + dy) }));
  const side = (dx, dy) => cells.find((c) => c.dx === dx && c.dy === dy), front = side(0, 1).at !== 'wall';
  // To a door or a breach in the south it shows its front too.
  const open = cells.filter((c) => c.at === null || (front && c.dx === 0 && c.dy === 1));
  // A wall between rooms has no outer side: both of its sides then are.
  const inner = !open.some((c) => c.at === null && c.out);
  return { X, Y, look, cells, open, side, inner, front, wall: (dx, dy) => side(dx, dy).at === 'wall', free: (dx, dy) => side(dx, dy).at === null, outer: (c) => c.out || inner };
}

/**
 * options: front(f) lays the front, see below; paintOf(P, x, z, gone, [dx, dz, outside]) = the paint at a place, and the side it lies nearest to;
 * lost(x, z) = how much of the height is broken away there, 0..1; fine = so many cells to a tile at least;
 * skip(x, z) = nothing there; sides = false: the top alone; face = the paint of the upright sides.
 */
export function lay(m, a, profile, { paintOf = (P) => P, front = null, lost = null, fine = 0, skip = null, sides = true, face }) {
  const { X, Y, open, outer } = a, sets = [profile.out, profile.in ?? profile.out], far = a.inner ? 0 : profile.far ?? 0;
  const round = (v) => Math.round(v * 1e4) / 1e4, more = Array.from({ length: fine }, (_, i) => i / fine), ridge = sets.some((s) => s[s.length - 2][1] !== s[s.length - 1][1]);
  /** Cuts only where they are needed: a stretch without corners is long strips. */
  const cutsOf = (toward) => {
    const cuts = [0, 1, ...more];
    for (const c of open) { const t = toward(c); if (t !== 0) for (const [d] of sets[outer(c) ? 0 : 1]) if (d < 0.5) cuts.push(t < 0 ? d : toward(DOWN) ? 1 - d - FRONT : 1 - d); }
    if (ridge && cuts.length > 2) cuts.push(0.5);
    return [...new Set(cuts.map(round))].sort((p, q) => p - q);
  };
  const us = cutsOf((c) => c.dx), vs = cutsOf((c) => c.dy);
  const near = (u, v) => {
    let d = 0.5, out = !open.some((c) => !outer(c));
    for (const c of open) { const t = Math.max(c.dx > 0 ? 1 - u : c.dx < 0 ? u : -1, c.dy > 0 ? 1 - v - FRONT : c.dy < 0 ? v : -1); if (t < d - 1e-6) { d = t; out = outer(c); } }
    return { d, out };
  };
  const push = (t) => far * Math.max(0, 1 - t / DRAWN), stands = (dx, dy) => a.free(dx, dy) && a.side(dx, dy).out, [w, e, n, s] = [stands(-1, 0), stands(1, 0), stands(0, -1), stands(0, 1)];
  const place = (u, v) => [X + u - (w ? push(u) : 0) + (e ? push(1 - u) : 0), Y + v - (n ? push(v) : 0) + (s ? push(1 - v) : 0)];
  const stretch = (set, d) => { let i = 0; while (i < set.length - 2 && d > set[i + 1][0]) i++; return i; };
  const between = (p, q, d) => p[1] + (q[1] - p[1]) * Math.min(1, Math.max(0, (d - p[0]) / (q[0] - p[0])));
  /** Rise per tile on a stretch, as it is after the outer side has been drawn out. */
  const rise = (set, i, out) => { const [p, q] = [set[i], set[i + 1]]; return q ? (q[1] - p[1]) / (q[0] - p[0] + (out ? push(p[0]) - push(q[0]) : 0)) : 0; };
  const away = (x, z) => (lost ? lost(x, z) : 0), E = 0.04;
  /** A point of the grid and all that is asked of it, worked out once: six triangles meet in it, and what is lost there is dear to find out. */
  const point = (u, v) => {
    const [x, z] = place(u, v);
    return { u, v, x, z, d: near(u, v).d, g: away(x, z), hx: lost ? (away(x + E, z) - away(x - E, z)) / (2 * E) : 0, hz: lost ? (away(x, z + E) - away(x, z - E)) / (2 * E) : 0 };
  };
  const piece = (A, B, C) => {
    const cu = (A.u + B.u + C.u) / 3, cv = (A.v + B.v + C.v) / 3, { d, out } = near(cu, cv), set = sets[out ? 0 : 1], i = stretch(set, d), [p, q] = [set[i], set[i + 1]];
    if (d < set[0][0] || d > q[0] || !p[2]) return;
    const [gu, gv] = [(near(cu + 1e-3, cv).d - near(cu - 1e-3, cv).d) / 2e-3, (near(cu, cv + 1e-3).d - near(cu, cv - 1e-3).d) / 2e-3], far0 = out && !a.inner, toward = [-Math.round(gu), -Math.round(gv), far0], own = rise(set, i, far0);
    // Round: at each end it leans as the mean of the two stretches that meet there.
    const lean = p[3] === 1 ? [i > 0 ? (rise(set, i - 1, far0) + own) / 2 : own, (rise(set, i + 1, far0) + own) / 2] : [own, own];
    const corner = ({ x, z, d: dd, g, hx, hz }) => {
      const t = Math.min(1, Math.max(0, (dd - p[0]) / (q[0] - p[0]))), k = lean[0] + (lean[1] - lean[0]) * t;
      return m.v(x, between(p, q, dd) - g * WALL_H, z, -k * gu + hx, 1, -k * gv + hz, paintOf(p[2], x, z, g, toward));
    };
    m.t(corner(A), corner(B), corner(C));
  };
  const points = [];
  const grid = (i, j) => (points[j * us.length + i] ??= point(us[i], vs[j]));
  for (let j = 0; j + 1 < vs.length; j++) for (let i = 0; i + 1 < us.length; i++) {
    const cu = (us[i] + us[i + 1]) / 2, cv = (vs[j] + vs[j + 1]) / 2;
    if (skip && skip(X + cu, Y + cv)) continue;
    const [A, B, C, D] = [grid(i, j + 1), grid(i + 1, j + 1), grid(i + 1, j), grid(i, j)], mid = near(cu, cv).d;
    // Cut it along the fold, if one runs through it.
    if (Math.abs((A.d + C.d) / 2 - mid) <= Math.abs((B.d + D.d) / 2 - mid)) { piece(A, B, C); piece(A, C, D); } else { piece(A, B, D); piece(B, C, D); }
  }
  /**
   * front({ X, Y, x0, x1, out, plank, rent }): rent([[x, s], ...], paint(i), lift) lays what hangs down from its top to s at each
   * x, with straight edges between. plank(x from, to, s from, to, paint, lift) lays a piece of it, s = 0 at its top and
   * 1 at its foot; what is lifted lies before the rest.
   */
  function faceOf() {
    const at = a.side(0, 1), out = at.out && at.at === null, set = sets[outer(at) ? 0 : 1], x0 = place(0, 1)[0], x1 = place(1, 1)[0], z0 = place(0.5, 1 - FRONT)[1], z1 = place(0.5, 1)[1], top = set[0][1];
    const dim = (q) => { const i = DARKER.findIndex(([k]) => k >= q), [[k0, t0], [k1, t1]] = [DARKER[Math.max(0, i - 1)], DARKER[i]]; return k1 === k0 ? t1 : t0 + ((t1 - t0) * (q - k0)) / (k1 - k0); };
    const plank = (xa, xb, sa, sb, P, lift = 0) => {
      const [l, r] = [Math.max(x0, xa), Math.min(x1, xb)];
      if (r - l < 0.004) return;
      const parts = Math.max(1, Math.round((r - l) / (lost ? 0.1 : 0.5))), rows = [sa, ...[...(lost ? [0.25] : []), 0.5, 0.8].filter((k) => k > sa + 1e-4 && k < sb - 1e-4), sb];
      const V = (x, q, laid) => {
        const g = away(x, laid ? z0 + (z1 - z0) * Math.min(1, q * 2) : z1 - 0.03), y = (laid ? top - FALL * q * 2 + lift : (top - FALL) * (2 - 2 * q)) - (laid || q === 0.5 ? g * WALL_H : 0);
        return m.v(x, y, laid ? z0 + (z1 - z0) * q * 2 : z1 + lift, 0, 0.3, 1, tone(paintOf(P, x, z1 + q, g, [0, 1, out]), dim(q)));
      };
      for (let j = 0; j + 1 < rows.length; j++) {
        const laid = rows[j] < 0.5 - 1e-6, row = Array.from({ length: parts + 1 }, (_, i) => { const x = l + ((r - l) * i) / parts; return [V(x, rows[j], laid), V(x, rows[j + 1], laid)]; });
        for (let i = 0; i < parts; i++) m.q(row[i][1], row[i + 1][1], row[i + 1][0], row[i][0]);
      }
    };
    const rent = (line, P, lift) => {
      const at = [];
      line.forEach(([x, s], i) => {
        const [px, ps] = line[i - 1] ?? [x, s];
        if ((ps - 0.5) * (s - 0.5) < 0) at.push([px + ((x - px) * (0.5 - ps)) / (s - ps), 0.5]);
        at.push([x, s]);
      });
      const put = (x, q, laid, Q) => m.v(x, laid ? top - FALL * q * 2 + lift : (top - FALL) * (2 - 2 * q), laid ? z0 + (z1 - z0) * q * 2 : z1 + lift, 0, 0.3, 1, tone(Q, dim(q)));
      for (let i = 0; i + 1 < at.length; i++) for (const laid of [true, false]) {
        const [[xa, sa], [xb, sb]] = [at[i], at[i + 1]], [from, clip] = laid ? [0, (s) => Math.min(0.5, s)] : [0.5, (s) => Math.max(0.5, s)], Q = P(i);
        if (Math.max(clip(sa), clip(sb)) - from < 1e-4) continue;
        m.q(put(xa, clip(sa), laid, Q), put(xb, clip(sb), laid, Q), put(xb, from, laid, Q), put(xa, from, laid, Q));
      }
    };
    front({ X, Y, x0, x1, out, plank, rent });
  }
  if (!sides) return;
  if (a.front && front) faceOf();
  // ---- its upright sides, also where another wall, a door or a breach follows
  for (const [dx, dy] of SIDES) {
    const c = a.side(dx, dy);
    if (c.same || (dy > 0 && a.front && front)) continue;
    const low = c.at === 'wall' ? 0.45 : 0, light = dy > 0 ? 1 : 0.8;
    const line = (dx ? vs : us).map((k) => {
      const [u, v] = dx ? [(dx + 1) / 2, k] : [k, (dy + 1) / 2], { d, out } = near(u, v), set = sets[out ? 0 : 1], i = stretch(set, d), [x, z] = place(u, v), y = Math.max(low, between(set[i], set[i + 1], Math.max(d, set[0][0])) - (a.front && front ? FALL * Math.max(0, v - 1 + FRONT) / FRONT : 0) - away(x, z) * WALL_H);
      // Dark where it stands on the deck, so that one sees how high it is.
      return [m.v(x, low, z, dx, 0.1, dy, tone(paintOf(face, x, z, 0, [dx, dy]), 0.34 * light)), m.v(x, low + (y - low) * 0.4, z, dx, 0.1, dy, tone(paintOf(face, x, z, 0, [dx, dy]), 0.8 * light)), m.v(x, y, z, dx, 0.1, dy, tone(paintOf(face, x, z, 0, [dx, dy]), light))];
    });
    for (let k = 0; k + 1 < line.length; k++) { const [p, q] = dx > 0 || dy < 0 ? [line[k + 1], line[k]] : [line[k], line[k + 1]]; m.q(p[0], q[0], q[1], p[1]); m.q(p[1], q[1], q[2], p[2]); }
  }
}
