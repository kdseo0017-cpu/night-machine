// Four pairs of bodies for the great beam, on trial: the tower (three by three tiles, on the floor) and the prism (one tile
// of a wall, about nine tiles high). For looking only: nothing in the game names them. All sizes: Claude, for testing.
// Each pair is one family; the four differ in outline and in how they open: two leaves that draw apart, a round house with a
// slit, a lamp room whose storm plates sink, a stack of old rings that lifts. y = 0 is the floor (tower) or the top of the
// wall (prism); forward is +x.
import { lerp, Mesher, Rig, smooth, TAU } from '../../../src/ui/look/models/kit/kit.js';

const P = (r, g, b, rough, metal) => ({ c: [r, g, b], r: rough, m: metal, g: 0, t: 0 });
const BLACK = P(0.046, 0.047, 0.049, 0.52, 0.4), COAL = P(0.028, 0.0285, 0.03, 0.62, 0.3), EDGE = P(0.15, 0.149, 0.146, 0.45, 0.55);
const WHITE = P(0.42, 0.41, 0.385, 0.62, 0.1), WORN = P(0.27, 0.265, 0.25, 0.7, 0.15), BONE = P(0.5, 0.48, 0.43, 0.34, 0);
const STONE = P(0.2, 0.2, 0.198, 0.93, 0), STONE2 = P(0.145, 0.145, 0.143, 0.94, 0), HOLE = P(0.006, 0.006, 0.007, 0.9, 0), RUBBER = P(0.012, 0.012, 0.012, 0.8, 0);
/** Thick glass, dull at rest: what it shines comes in a channel of its own. */
const glass = (ch, k = 1) => ({ c: [0.8 * k, 0.9 * k, 0.89 * k], r: 0.12, m: 0, g: ch, t: 0 });
/** Channels: the rim of the glass, its heart, and what lies behind it. */
const RIM = 1, HEART = 2, CORE = 3;

const eight = (e, c) => [[-e + c, -e], [e - c, -e], [e, -e + c], [e, e - c], [e - c, e], [-e + c, e], [-e, e - c], [-e, -e + c]];

/** A piece of a thick hoop round the z axis: radii r0-r1, from z0 to z1, angles a0-a1 (0 = forward, a quarter = up). */
function arch(m, r0, r1, z0, z1, a0, a1, seg, paint, edge = paint) {
  const at = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
  const face = (r, out) => {
    let last = null;
    for (let i = 0; i <= seg; i++) {
      const a = lerp(a0, a1, i / seg), n = [Math.cos(a) * out, Math.sin(a) * out, 0], [p, q] = [at(r, a, z0), at(r, a, z1)], row = [m.v(...p, ...n, paint), m.v(...q, ...n, paint)];
      if (last) { if (out > 0) m.q(last[1], last[0], row[0], row[1]); else m.q(last[0], last[1], row[1], row[0]); }
      last = row;
    }
  };
  face(r1, 1); face(r0, -1);
  for (let i = 0; i < seg; i++) {
    const a = lerp(a0, a1, i / seg), b = lerp(a0, a1, (i + 1) / seg);
    m.quad(at(r0, a, z1), at(r1, a, z1), at(r1, b, z1), at(r0, b, z1), [0, 0, 1], edge);
    m.quad(at(r0, b, z0), at(r1, b, z0), at(r1, a, z0), at(r0, a, z0), [0, 0, -1], edge);
  }
  if (a1 - a0 < TAU - 0.01) for (const [a, s] of [[a0, -1], [a1, 1]]) {
    const n = [-Math.sin(a) * s, Math.cos(a) * s, 0], c = [at(r0, a, z0), at(r1, a, z0), at(r1, a, z1), at(r0, a, z1)];
    if (s > 0) c.reverse();
    m.quad(...c, n, edge);
  }
}
/** The same round the upright axis, from y0 to y1. */
const drum = (m, r0, r1, y0, y1, a0, a1, seg, paint, edge) => m.at(0, 0, 0, 0, () => arch(m, r0, r1, -y1, -y0, a0, a1, seg, paint, edge), Math.PI / 2);
/** A ring with a hole, its edges broken. */
const hoop = (m, y, h, r, hole, paint, edge = paint, b = 0.05, bore = paint) => m.lathe(0, y, 0, [[hole, h - b, 1], [hole, b, 1], [hole + b, 0, 1], [r - b, 0, 1], [r, b, 1], [r, h - b, 1], [r - b, h, 1], [hole + b, h, 1], [hole, h - b, 1]], 48, paint, { paintFn: (i) => (i < 2 || i > 6 ? bore : i === 5 ? edge : paint) });
/** A slab whose outline is seen from the side ([x, y]), as thick as z(y) says at either face. */
function slab(m, line, z0, z1, side, rim) {
  const n = line.length, mid = line.reduce((a, [x, y]) => [a[0] + x / n, a[1] + y / n], [0, 0]);
  const near = line.map(([x, y]) => [x, y, z1(y)]), far = line.map(([x, y]) => [x, y, z0(y)]);
  // each face is laid so that its normal leads away from the middle
  const lay = (pts, look, paint) => {
    const [a, b, c] = pts, u = b.map((v, k) => v - a[k]), v = c.map((q, k) => q - a[k]), g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    m.fan(g[0] * look[0] + g[1] * look[1] + g[2] * look[2] < 0 ? pts.slice().reverse() : pts, paint);
  };
  lay(near, [0, 0, 1], side); lay(far, [0, 0, -1], side);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; lay([near[i], far[i], far[j], near[j]], [(line[i][0] + line[j][0]) / 2 - mid[0], (line[i][1] + line[j][1]) / 2 - mid[1], 0], rim); }
}
/** Four iron feet that hold a mast on the wall. */
function clamps(m, w = 0.22) {
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * TAU) / 4, () => { m.box(0.4, 0.08, 0, 0.26, 0.16, w, BLACK, { bevel: 0.025, top: EDGE }); m.box(0.5, -0.17, 0, 0.07, 0.5, w, BLACK, { bevel: 0.02 }); });
}

// ---- 1 the gate: two leaves of old steel, as thick as a man is tall; the light stands in the slit between them

const LEAF = { high: 3.9, foot: 0.3, draw: 0.36 };
function gate(m) {
  m.prism(eight(1.46, 0.2), 0, 0.17, STONE2, { top: STONE, bevel: 0.04 });
  m.part('head', 0, 0, 0, () => {
    m.cyl(0, 0.235, 0, 1.36, 0.13, 56, BLACK, { bevel: 0.03 });
    // the sill they slide on
    for (const x of [-0.72, 0.72]) m.box(x, 0.32, 0, 0.17, 0.06, 2.3, EDGE, { bevel: 0.015 });
    // what stands between them: one upright rod of glass
    m.cyl(0, LEAF.foot + 1.62, 0, 0.17, 3.0, 20, glass(HEART), { bevel: 0.05 });
    m.cyl(0, LEAF.foot + 0.06, 0, 0.3, 0.16, 24, EDGE, { bevel: 0.03 });
  });
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, 0, 0, () => {
    const { high, foot } = LEAF, out = (y) => lerp(0.7, 0.5, (y - foot) / (high - foot));
    const line = [[-1.04, foot], [1.04, foot], [1.04, 0.95], [0.8, high - 0.62], [0.36, high], [-0.92, high - 0.42]];
    const inner = () => 0.03;
    // the inner faces are lined with white iron: shut, nothing shows of it
    const lining = line.map(([x, y]) => [x * 0.985, y > foot ? y - 0.02 : y]);
    slab(m, lining, () => (s > 0 ? 0.004 : -0.05), () => (s > 0 ? 0.05 : -0.004), WHITE, COAL);
    if (s > 0) slab(m, line, inner, out, BLACK, EDGE); else slab(m, line, (y) => -out(y), (y) => -inner(y), BLACK, EDGE);
    // two great plates clad it, the upper one lapped over the lower; what weather and years did to them is not the same
    const x0 = (y) => lerp(-0.96, -0.84, (y - foot) / (high - foot)), x1 = (y) => lerp(0.97, 0.7, Math.max(0, (y - 0.95) / (high - 1.57)));
    for (const [a, b, d, paint] of [[foot + 0.1, 1.62, 0.05, COAL], [1.56, high - 0.72, 0.09, BLACK]]) {
      const line = [[x0(a), a], [x1(a), a], [x1(b), b], [x0(b), b]], o = (y) => out(y) + d;
      if (s > 0) slab(m, line, () => 0.2, o, paint, EDGE); else slab(m, line, (y) => -o(y), () => -0.2, paint, EDGE);
    }
    // heavy shoes on the sill
    for (const x of [-0.72, 0.72]) m.box(x, 0.4, s * 0.5, 0.34, 0.24, 0.72, BLACK, { bevel: 0.04, top: EDGE });
  }, 'head');
}
function gatePrism(m, up) {
  clamps(m, 0.3);
  const top = up - 0.78, half = (y) => lerp(0.42, 0.25, y / top), thick = (y) => lerp(0.36, 0.2, y / top);
  // one pier of two plates: the seam runs down its whole length
  for (const s of [-1, 1]) {
    const line = [[-half(0), 0], [half(0), 0], [half(top), top], [-half(top), top]];
    if (s > 0) slab(m, line, () => 0.022, thick, BLACK, EDGE); else slab(m, line, (y) => -thick(y), () => -0.022, BLACK, EDGE);
  }
  m.box(0, top / 2, 0, 0.36, top, 0.04, HOLE, { bevel: 0 });
  m.part('head', 0, up, 0, () => {
    m.box(0, top + 0.07, 0, 0.62, 0.14, 0.66, BLACK, { bevel: 0.03, top: EDGE });
    m.at(0, up + 0.1, 0, 0, () => m.box(0, 0, 0, 0.36, 1.15, 0.26, glass(HEART), { bevel: 0.05, bottom: true }));
    for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, up, 0, () => {
      const line = [[-0.4, top + 0.14], [0.4, top + 0.14], [0.34, up + 0.72], [0.14, up + 0.94], [-0.36, up + 0.82]];
      slab(m, line, () => (s > 0 ? 0.03 : -0.21), () => (s > 0 ? 0.21 : -0.03), BLACK, EDGE);
      slab(m, line.map(([x, y]) => [x * 0.96, y - 0.015]), () => (s > 0 ? 0.008 : -0.04), () => (s > 0 ? 0.04 : -0.008), WHITE, COAL);
    }, 'head');
  });
}

// ---- 2 the observatory: a heavy round house that turns as a whole; its shutter opens from the rim to past the top

/** A half ball with a slit of half width `w` that runs from the rim (forward) up to the angle `far`; hollow and dark within. */
function dome(m, y, R, w, far, paint, seg = 40) {
  const th = Math.acos(w / R);
  const patch = (t0, t1, a0, a1, nt, na, r, out, col) => {
    const rows = [];
    for (let i = 0; i <= nt; i++) { const row = []; for (let j = 0; j <= na; j++) { const t = lerp(t0, t1, i / nt), a = lerp(a0, a1, j / na), n = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)]; row.push(m.v(n[0] * r, y + n[1] * r, n[2] * r, n[0] * out, n[1] * out, n[2] * out, col)); } rows.push(row); }
    for (let i = 0; i < nt; i++) for (let j = 0; j < na; j++) { const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]; if (out > 0) m.q(a, b, c, d); else m.q(d, c, b, a); }
  };
  for (const [r, out, col] of [[R, 1, paint], [R - 0.07, -1, COAL]]) {
    patch(0.001, th, 0, Math.PI, 16, seg, r, out, col); patch(Math.PI - th, Math.PI - 0.001, 0, Math.PI, 16, seg, r, out, col);
    if (far < Math.PI - 0.01) patch(th, Math.PI - th, far, Math.PI, 6, 14, r, out, col);
  }
  // the two rails of the slit stand a little proud
  const rr = Math.sqrt(R * R - w * w);
  m.at(0, y, 0, 0, () => { for (const s of [-1, 1]) arch(m, rr - 0.08, rr + 0.075, s > 0 ? w : -w - 0.075, s > 0 ? w + 0.075 : -w, 0, far, 30, BLACK, EDGE); });
}
function observatory(m) {
  m.prism(eight(1.46, 0.5), 0, 0.14, STONE2, { top: STONE, bevel: 0.04 });
  m.lathe(0, 0.14, 0, [[1.4, 0], [1.4, 0.16, 1], [1.33, 0.22, 1], [1.27, 1.12], [1.27, 1.16, 1], [1.38, 1.2, 1], [1.38, 1.34, 1], [0, 1.34]], 56, STONE, { paintFn: (i) => (i < 2 ? STONE2 : i > 3 ? BLACK : STONE) });
  // an iron door, as high as whoever looks after it
  m.at(0, 0, 0, Math.PI * 0.75, () => { m.box(1.3, 0.56, 0, 0.14, 0.72, 0.46, BLACK, { bevel: 0.02 }); m.box(1.37, 0.54, 0, 0.03, 0.62, 0.36, EDGE, { bevel: 0.01 }); });
  m.part('head', 0, 0, 0, () => {
    m.cyl(0, 1.55, 0, 1.36, 0.14, 56, BLACK, { bevel: 0.03 });
    dome(m, 1.6, 1.32, 0.42, 2.05, WHITE);
    m.cyl(0, 1.63, 0, 1.2, 0.02, 40, glass(CORE, 0.6), { bevel: 0 });
    m.part('tip', 0, 1.75, 0, () => {
      // the great tube with its lens, that looks out through the slit
      m.cyl(0.3, 1.75, 0, 0.34, 1.3, 26, BLACK, { axis: 'x', bevel: 0.02, capStart: true });
      m.cyl(0.92, 1.75, 0, 0.385, 0.16, 26, EDGE, { axis: 'x', bevel: 0.03, capStart: true });
      m.cyl(1.0, 1.75, 0, 0.335, 0.04, 26, glass(HEART), { axis: 'x', bevel: 0.015 });
    }, 'head');
    // the shutter is of two pieces that run up over the top and down the back, one under the other
    m.part('left', 0, 1.6, 0, () => m.at(0, 1.6, 0, 0, () => arch(m, 1.29, 1.36, -0.415, 0.415, 0.03, 1.08, 20, WORN, BLACK)), 'head');
    m.part('right', 0, 1.6, 0, () => m.at(0, 1.6, 0, 0, () => arch(m, 1.365, 1.43, -0.48, 0.48, 1.04, 2.1, 20, WORN, BLACK)), 'head');
  });
}
function observatoryPrism(m, up) {
  const top = up - 0.3;
  clamps(m, 0.3);
  m.lathe(0, 0, 0, [[0.46, 0], [0.46, 0.24, 1], [0.4, 0.3, 1], [0.31, 1.2], [0.27, top - 0.5], [0.4, top - 0.12, 1], [0.47, top - 0.1, 1], [0.47, top, 1], [0, top]], 34, STONE, { paintFn: (i) => (i < 2 ? STONE2 : i > 4 ? BLACK : STONE) });
  m.part('head', 0, 0, 0, () => {
    m.cyl(0, top + 0.12, 0, 0.44, 0.24, 34, BLACK, { bevel: 0.03 });
    m.ball(0, top + 0.36, 0, 0.27, 0.27, 0.27, glass(HEART), { seg: 22, rings: 12 });
    // two half shells that part: the slit goes right across
    for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, top, 0, () => {
      const R = 0.38, n = 16, rows = [];
      for (const [q, k, col] of [[R, 1, WHITE], [R - 0.05, -1, COAL]]) { rows.length = 0; for (let i = 0; i <= n; i++) { const row = []; for (let j = 0; j <= n; j++) { const t = (i / n) * (Math.PI / 2 - 0.03) + 0.001, a = (j / n) * Math.PI, v = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t) * s]; row.push(m.v(v[0] * q, top + 0.24 + v[1] * q, v[2] * q, v[0] * k, v[1] * k, v[2] * k, col)); } rows.push(row); } for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) m.q(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]); }
      m.at(0, top + 0.24, 0, 0, () => arch(m, R - 0.06, R + 0.035, s > 0 ? 0.004 : -0.075, s > 0 ? 0.075 : -0.004, 0, Math.PI, 24, BLACK, EDGE));
    }, 'head');
  });
}

// ---- 3 the great lens: the lamp room of a lighthouse; at rest four storm plates stand round it, and they sink into the floor

const LAMP = { rings: [[0.62, 0.2], [0.74, 0.2], [0.84, 0.22], [0.92, 0.26], [0.99, 0.62], [0.92, 0.26], [0.84, 0.22], [0.72, 0.2], [0.58, 0.18], [0.42, 0.15]], sink: 2.42 };
function lamp(m) {
  m.prism(eight(1.46, 0.42), 0, 0.14, STONE2, { top: STONE, bevel: 0.04 });
  hoop(m, 0.14, 0.42, 1.42, 1.02, BLACK, EDGE, 0.04);
  m.cyl(0, 0.5, 0, 1.02, 0.2, 40, COAL, { bevel: 0.01 });
  m.part('head', 0, 0, 0, () => {
    let y = 0.64;
    LAMP.rings.forEach(([r, h], i) => {
      const n = LAMP.rings[i + 1]?.[0] ?? 0.3;
      // each ring is ground: steep below, sloping above
      m.lathe(0, y, 0, [[r - 0.09, 0], [r, 0.05, 1], [r, h - 0.06, 1], [Math.min(r, n) - 0.05, h - 0.012, 1], [0.2, h - 0.012]], 44, glass(i > 2 && i < 6 ? HEART : RIM, 0.72 + 0.09 * ((i * 2) % 4)));
      y += h;
    });
    m.cyl(0, y + 0.05, 0, 0.3, 0.14, 24, BLACK, { bevel: 0.04, top: EDGE });
  });
  const top = 3.1;
  // the cage: six uprights that close over the glass like the ribs of a bell
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU, x = Math.cos(a), z = Math.sin(a), at = (r, h, w) => [x * r, h, z * r, w];
    m.tube([at(1.27, 0.5, 0.075), at(1.25, top - 0.7, 0.07), at(1.08, top - 0.1, 0.062), at(0.72, top + 0.26, 0.055), at(0.26, top + 0.4, 0.05)], 8, BLACK);
  }
  const ring = (r, h, w) => m.tube(Array.from({ length: 41 }, (_, i) => [Math.cos((i / 40) * TAU) * r, h, Math.sin((i / 40) * TAU) * r, w]), 8, BLACK, { cap: false });
  ring(1.25, top - 0.72, 0.075);
  m.cyl(0, top + 0.44, 0, 0.3, 0.12, 24, BLACK, { bevel: 0.04, top: EDGE });
  for (let i = 0; i < 4; i++) m.part(`plate${i}`, 0, 0, 0, () => drum(m, 1.08, 1.16, 0.5, 0.5 + LAMP.sink - 0.02, (i / 4) * TAU + 0.012, ((i + 1) / 4) * TAU - 0.012, 14, i % 2 ? WORN : WHITE, EDGE));
}
function lampPrism(m, up) {
  const top = up - 0.62;
  clamps(m, 0.24);
  m.cyl(0, 0.08, 0, 0.42, 0.16, 28, BLACK, { bevel: 0.03 });
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, ((i + 0.5) / 4) * TAU, () => slab(m, [[0.1, 0.1], [0.4, 0.1], [0.4, 0.2], [0.16, 1.3], [0.1, 1.3]], () => -0.025, () => 0.025, BLACK, EDGE));
  m.lathe(0, 0.1, 0, [[0.21, 0], [0.19, 1.6], [0.13, top - 0.2, 1], [0.24, top - 0.12, 1], [0.24, top - 0.04, 1], [0, top - 0.04]], 22, BLACK, { paintFn: (i) => (i > 2 ? EDGE : BLACK) });
  m.part('head', 0, up, 0, () => {
    for (const s of [-1, 1]) m.tube([[0, top, s * 0.08, 0.07], [0, top + 0.16, s * 0.42, 0.06], [0, up + 0.04, s * 0.49, 0.05]], 8, BLACK);
    m.part('tip', 0, up, 0, () => {
      for (const s of [-1, 1]) for (const [r, x] of [[0.41, 0.035], [0.31, 0.08], [0.2, 0.13]]) m.cyl(s * x, up, 0, r, 0.07, 32, glass(r < 0.25 ? HEART : RIM), { axis: 'x', bevel: 0.025, capStart: true });
      m.at(0, up, 0, Math.PI / 2, () => m.tube(Array.from({ length: 33 }, (_, i) => [Math.cos((i / 32) * TAU) * 0.44, Math.sin((i / 32) * TAU) * 0.44, 0, 0.055]), 8, EDGE, { cap: false }));
    }, 'head');
  });
}

// ---- 4 the old relay: heavy rings on a hollow core, older than everything round it; it lifts itself apart when it wakes

/** From below: foot, height, radius, hole, paint, how far it lifts. No two are alike. */
const STACK = [[0.16, 0.62, 1.42, 0.62, BLACK, 0], [0.78, 0.26, 1.08, 0.6, BONE, 0.34], [1.04, 0.78, 1.32, 0.62, COAL, 0.34], [1.82, 0.22, 0.92, 0.58, BONE, 0.78], [2.04, 0.56, 1.1, 0.64, WORN, 0.78]];
function relay(m) {
  m.prism(eight(1.46, 0.3), 0, 0.16, STONE2, { top: STONE, bevel: 0.04 });
  m.cyl(0, 1.2, 0, 0.45, 2.0, 28, glass(CORE), { bevel: 0.04 });
  m.part('core', 0, 0.2, 0, () => m.cyl(0, 1.3, 0, 0.46, 2.2, 32, glass(CORE), { bevel: 0.07 }));
  STACK.forEach(([y, h, r, hole, paint], i) => m.part(`ring${i}`, 0, y, 0, () => hoop(m, y + 0.006, h - 0.012, r, hole, paint, paint === BONE ? BONE : EDGE, paint === BONE ? 0.09 : 0.06, glass(RIM, 0.9))));
  // what the otters have done to it: a plate over a crack, and cables of their own
  m.part('ring2', 0, 0, 0, () => m.at(0, 0, 0, 0.9, () => { m.box(1.31, 1.43, 0, 0.07, 0.5, 0.66, WORN, { bevel: 0.015 }); for (const y of [1.25, 1.61]) for (const z of [-0.26, 0.26]) m.cyl(1.345, y, z, 0.028, 0.03, 6, EDGE, { axis: 'x', bevel: 0.006 }); }));
  for (const [a, r, y] of [[2.2, 1.09, 2.4], [2.42, 1.09, 2.32]]) m.part('slack', 0, 0, 0, () => {
    const x = Math.cos(a), z = Math.sin(a), side = 0.2;
    m.tube([[x * (r - 0.1), y, z * (r - 0.1), 0.05], [x * (r + 0.16), y - 0.06, z * (r + 0.16), 0.05], [x * 1.42 - z * side, y * 0.55, z * 1.42 + x * side, 0.05], [x * 1.43 - z * side * 1.6, 0.4, z * 1.43 + x * side * 1.6, 0.05], [x * 1.5 - z * side * 2, 0.06, z * 1.5 + x * side * 2, 0.05]], 8, RUBBER);
  });
}
function relayPrism(m, up) {
  const top = up - 0.42;
  clamps(m, 0.26);
  m.cyl(0, top / 2, 0, 0.13, top, 18, BLACK, { bevel: 0.01, r2: 0.1 });
  for (const [y, h, r, paint] of [[0.02, 0.4, 0.44, BLACK], [0.44, 0.16, 0.32, BONE], [0.62, 0.3, 0.36, COAL], [top * 0.46, 0.2, 0.25, BONE], [top * 0.46 + 0.22, 0.34, 0.31, WORN], [top - 0.98, 0.18, 0.28, BONE], [top - 0.78, 0.34, 0.38, COAL], [top - 0.42, 0.2, 0.3, BONE], [top - 0.2, 0.2, 0.44, BLACK]]) hoop(m, y, h, r, 0.08, paint, paint === BONE ? BONE : EDGE, 0.04);
  m.part('head', 0, 0, 0, () => {
    m.box(0, up, 0, 0.46, 0.76, 0.46, glass(HEART), { bevel: 0.06 });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.box(x * 0.245, up - 0.22, z * 0.245, 0.09, 0.42, 0.09, BLACK, { bevel: 0.015, top: EDGE });
  });
  m.tube([[0.3, top - 0.6, 0.1, 0.03], [0.4, top - 1.5, 0.16, 0.03], [0.24, top * 0.5, 0.12, 0.03], [0.36, 1.4, 0.16, 0.03], [0.4, 0.05, 0.2, 0.03]], 6, RUBBER);
}

// ---- both together

/** Every face looks the way its corners say. */
function wind(m) {
  const { p, n, idx } = m;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
    const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (g[0] * (n[a] + n[b] + n[c]) + g[1] * (n[a + 1] + n[b + 1] + n[c + 1]) + g[2] * (n[a + 2] + n[b + 2] + n[c + 2]) < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  }
}
/** `up` = from the top of the wall to the middle of the prism's glass; `mouth` = where the light leaves the tower: forward and up. */
export const FAMILIES = [
  { id: 'gate', tower: gate, prism: gatePrism, up: 7.6, mouth: [0.1, 2.5] },
  { id: 'observatory', tower: observatory, prism: observatoryPrism, up: 7.6, mouth: [0.5, 2.1] },
  { id: 'lamp', tower: lamp, prism: lampPrism, up: 7.6, mouth: [0.6, 2.2] },
  { id: 'relay', tower: relay, prism: relayPrism, up: 7.6, mouth: [0, 3.55] },
];
export function buildPair(f) {
  return FAMILIES[f] && ['tower', 'prism'].map((which) => { const m = new Mesher(); FAMILIES[f][which](m, FAMILIES[f].up); wind(m); return new Rig(`${FAMILIES[f].id}-${which}`, m, { cap: 1, glows: 4, tints: 1, room: false }); });
}
/** open = 0-1 how far it has opened, load = 0-1 how much it holds, out = 0-1 the light goes through. */
export function poseTowerOf(f, o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z }), w = smooth(s.open), tip = s.tip ?? 0.7;
  if (f === 0) r.turn('head', 0, -s.aim).move('left', 0, 0, -LEAF.draw * w).move('right', 0, 0, LEAF.draw * w);
  else if (f === 1) r.turn('head', 0, -s.aim).turn('tip', 0, 0, lerp(0.35, tip, w)).turn('left', 0, 0, 1.98 * w).turn('right', 0, 0, 0.99 * w);
  else if (f === 2) { r.turn('head', 0, -s.aim); for (let i = 0; i < 4; i++) r.move(`plate${i}`, 0, -LAMP.sink * smooth(Math.max(0, Math.min(1, s.open * 1.6 - i * 0.2))), 0); }
  else STACK.forEach(([, , , , , lift], i) => r.move(`ring${i}`, 0, lift * w, 0));
  if (f === 3) r.size('core', 1, 1 + 0.56 * w, 1).size('slack', 1, 1 + 0.34 * w, 1);
  r.glow(RIM, 0.035 + 0.18 * s.load ** 2 + 0.5 * s.out).glow(HEART, 0.045 + (f === 2 ? 0.4 : 0.9) * s.load ** 2 + (f === 2 ? 1.6 : 5) * s.out).glow(CORE, 0.02 + 0.6 * s.load ** 2 + 3 * s.out).done();
}
export function posePrismOf(f, o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z }).turn('head', 0, -s.aim), w = smooth(s.open);
  if (f === 0) r.move('left', 0, 0, -0.17 * w).move('right', 0, 0, 0.17 * w);
  else if (f === 1) r.move('left', 0, 0, -0.1 * w).move('right', 0, 0, 0.1 * w);
  else if (f === 2) r.turn('tip', 0, 0, lerp(Math.PI / 2, s.tip ?? 0.1, w));
  r.glow(RIM, 0.035 + 0.3 * s.load ** 2 + 1.3 * s.out).glow(HEART, 0.045 + 0.6 * s.load ** 2 + 5 * s.out).done();
}
