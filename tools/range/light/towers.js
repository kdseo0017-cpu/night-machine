// Towers that carry the great light over the base: one tile of a wall, slender, and as high as the light has to go. Four
// on trial, for looking only. The camera stands almost straight above, so nine tiles of height are seen as one and a half:
// a tower is known by its head, by the line of its shaft from the head down to the foot, and by its shadow.
// The top of the wall is y = 0, forward is +x.
import { lerp, Mesher, Rig, slots, smooth, TAU, tone } from '../../../src/ui/look/models/kit/kit.js';

export const DESIGNS = 4;

function paints() {
  const C = slots('flame'), S = slots('ground');
  const { frame, metal, light, dark } = C;
  return {
    frame, metal, light, dark, skin: tone(frame, 1.35), roof: tone(frame, 1.75), edge: tone(metal, 1.2), pale: tone(light, 1.05), hole: tone(dark, 0.3),
    // dressed stone, a little paler than the wall it stands on
    stone: { ...tone(S.metal, 1), c: [0.3, 0.31, 0.32], r: 0.9, m: 0 }, worn: { ...tone(S.metal, 1), c: [0.21, 0.217, 0.224], r: 0.92, m: 0 },
  };
}
/** Thick glass: grey-green and dull at rest, and what it shines by itself in a channel of its own. */
const glass = (ch, k = 1) => ({ c: [0.3 * k, 0.38 * k, 0.37 * k], r: 0.1, m: 0, g: ch, t: 1 });
const RIM = 3, HEART = 4;

/** Four iron claws that reach over the edges of the wall and hold the foot down. */
function clamps(m, C, w = 0.26) {
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * TAU) / 4, () => {
    m.box(0.4, 0.09, 0, 0.24, 0.13, w, C.metal, { bevel: 0.025, top: C.edge });
    m.box(0.5, -0.16, 0, 0.07, 0.5, w, C.metal, { bevel: 0.02 });
    m.cyl(0.4, 0.17, 0, 0.05, 0.05, 6, C.pale, { bevel: 0.01 });
  });
}

/** 1: a shaft of stone like a lighthouse's; on it, over an iron gallery, a drum of ground rings of glass under a cap. */
function lighthouse(m, C, up) {
  const top = up - 0.42;
  clamps(m, C, 0.34);
  m.lathe(0, 0, 0, [[0.47, 0], [0.47, 0.28, 1], [0.42, 0.34, 1], [0.33, 0.9], [0.285, top * 0.45], [0.25, top - 0.3], [0.3, top - 0.05]], 30, C.stone, { paintFn: (i) => (i < 2 ? C.worn : C.stone) });
  // the gallery: one plate, wide enough for a man
  m.lathe(0, top - 0.06, 0, [[0.3, 0], [0.47, 0.05, 1], [0.47, 0.11, 1], [0.44, 0.13, 1], [0, 0.13]], 30, C.skin, { paintFn: (i) => (i > 2 ? C.metal : C.skin) });
  m.part('head', 0, up, 0, () => {
    [0.27, 0.33, 0.36, 0.33, 0.27].forEach((r, i) => m.cyl(0, up + (i - 2) * 0.13, 0, r, 0.11, 28, glass(RIM), { bevel: 0.035 }));
    m.cyl(0, up + 0.37, 0, 0.23, 0.08, 24, glass(HEART), { bevel: 0.05 });
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) / 4) * TAU, x = Math.cos(a), z = Math.sin(a);
      m.tube([[x * 0.41, up - 0.36, z * 0.41, 0.03], [x * 0.41, up + 0.2, z * 0.41, 0.03], [x * 0.3, up + 0.43, z * 0.3, 0.03], [x * 0.06, up + 0.5, z * 0.06, 0.03]], 6, C.skin);
    }
    m.cyl(0, up + 0.5, 0, 0.085, 0.07, 14, C.metal, { bevel: 0.02 });
  });
}

/** 2: a mast of four iron legs, open, one can see through it; on it a great stepped lens in a fork that tips to its work. */
function mast(m, C, up) {
  const top = up - 0.66, at = (h) => lerp(0.36, 0.15, h / top), CORNERS = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  m.box(0, 0.05, 0, 0.94, 0.1, 0.94, C.metal, { bevel: 0.025 });
  clamps(m, C, 0.2);
  // few and long fields: an even net of short ones would be a pattern
  const fields = Math.max(3, Math.round(up / 1.9)), step = (i) => top * (1 - (1 - i / fields) ** 1.25);
  for (const [sx, sz] of CORNERS) m.tube([[sx * at(0), 0.08, sz * at(0), 0.055], [sx * at(top), top, sz * at(top), 0.04]], 6, C.skin);
  CORNERS.forEach(([sx, sz], k) => {
    const [tx, tz] = CORNERS[(k + 1) % 4];
    for (let i = 0; i < fields; i++) {
      const a = Math.max(0.1, step(i)), b = step(i + 1), [p, q] = (i + k) % 2 ? [[tx, tz], [sx, sz]] : [[sx, sz], [tx, tz]];
      m.tube([[p[0] * at(a), a, p[1] * at(a), 0.02], [q[0] * at(b), b, q[1] * at(b), 0.02]], 5, C.metal);
      m.tube([[sx * at(b), b, sz * at(b), 0.022], [tx * at(b), b, tz * at(b), 0.022]], 5, C.metal);
    }
  });
  m.cyl(0, top + 0.03, 0, 0.25, 0.1, 22, C.metal, { bevel: 0.02, top: C.skin });
  m.part('head', 0, up, 0, () => {
    for (const s of [-1, 1]) m.tube([[0, top + 0.1, s * 0.1, 0.06], [0, up - 0.36, s * 0.5, 0.055], [0, up + 0.04, s * 0.53, 0.05]], 8, C.skin);
    m.part('tip', 0, up, 0, () => {
      // steps of glass round a bull's eye, on both faces; an iron hoop holds them
      for (const s of [-1, 1]) for (const [r, x] of [[0.42, 0.03], [0.31, 0.065], [0.2, 0.1]]) m.cyl(s * x, up, 0, r, 0.05, 30, glass(r < 0.25 ? HEART : RIM), { axis: 'x', bevel: 0.02, capStart: true });
      const hoop = []; for (let i = 0; i <= 30; i++) hoop.push([0, up + Math.sin((i / 30) * TAU) * 0.455, Math.cos((i / 30) * TAU) * 0.455, 0.05]);
      m.tube(hoop, 8, C.edge, { cap: false });
    }, 'head');
  });
}

/** 3: one iron column, no thicker than a leg, on three fins; three fingers at its top hold a ball of solid glass, and two shells lie over it while it rests. */
function needle(m, C, up) {
  const top = up - 0.62;
  m.lathe(0, 0, 0, [[0.47, 0], [0.47, 0.08, 1], [0.43, 0.12, 1], [0.26, 0.15, 1], [0.21, 0.55], [0.135, 1.5], [0.105, top - 0.25], [0.17, top]], 24, C.skin, { paintFn: (i) => (i < 3 ? C.metal : C.skin) });
  clamps(m, C, 0.2);
  for (let i = 0; i < 3; i++) m.at(0, 0, 0, (i / 3) * TAU + 0.5, () => m.box(0.27, 0.4, 0, 0.26, 0.62, 0.055, C.skin, { bevel: 0.02 }));
  m.cyl(0, top + 0.02, 0, 0.2, 0.13, 22, C.metal, { bevel: 0.03 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5, x = Math.cos(a), z = Math.sin(a);
    m.tube([[x * 0.14, top + 0.05, z * 0.14, 0.05], [x * 0.4, up - 0.32, z * 0.4, 0.05], [x * 0.46, up, z * 0.46, 0.042], [x * 0.38, up + 0.2, z * 0.38, 0.03]], 8, C.skin);
  }
  m.ball(0, up, 0, 0.375, 0.375, 0.375, glass(RIM), { seg: 28, rings: 16 });
  // the shells: a quarter of a hollow ball each, hinged at the sides, that swing down under it
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, up, 0, () => {
    const n = 18, r = 0.42, at = (i, j) => {
      const a = (i / n) * Math.PI, b = (j / n) * (Math.PI / 2) , x = Math.sin(a) * Math.sin(b) * s, y = Math.sin(a) * Math.cos(b), z = Math.cos(a);
      return m.v(x * r, up + y * r, z * r, x, y, z, j === 0 || j === n ? C.edge : C.skin);
    };
    const rows = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => at(i, j)));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]];
      if (s > 0) m.q(a, b, c, d); else m.q(d, c, b, a);
    }
  });
}

/** 4: two flat iron posts on one turning ring, and between their ends, across the light, a long prism of glass that rolls. */
function gallows(m, C, up) {
  m.box(0, 0.04, 0, 0.94, 0.08, 0.94, C.metal, { bevel: 0.025 });
  clamps(m, C, 0.2);
  m.part('head', 0, 0, 0, () => {
    m.cyl(0, 0.13, 0, 0.44, 0.12, 30, C.skin, { bevel: 0.03 });
    const at = (h) => lerp(0.31, 0.42, h / up);
    for (const s of [-1, 1]) {
      // a flat bar, deep where it is clamped and lean where it carries
      const wide = 0.045, foot = 0.2, head = 0.085, y0 = 0.16, y1 = up + 0.12, z = (h) => s * at(h), P = [];
      for (const [h, d] of [[y0, foot], [y1, head]]) P.push([[-d, h, z(h) - wide], [d, h, z(h) - wide], [d, h, z(h) + wide], [-d, h, z(h) + wide]]);
      const [a, b] = P;
      m.quad(a[1], a[0], b[0], b[1], [0, 0, -1], C.skin); m.quad(a[3], a[2], b[2], b[3], [0, 0, 1], C.skin);
      m.quad(a[2], a[1], b[1], b[2], [1, 0, 0], C.edge); m.quad(a[0], a[3], b[3], b[0], [-1, 0, 0], C.edge);
      m.quad(b[3], b[2], b[1], b[0], [0, 1, 0], C.roof);
      m.cyl(0, up, s * 0.47, 0.13, 0.08, 18, C.metal, { axis: 'z', bevel: 0.02, capStart: true });
    }
    for (const k of [0.36, 0.7]) m.box(0, up * k, 0, 0.09, 0.09, 2 * at(up * k), C.skin, { bevel: 0.02 });
    m.part('roll', 0, up, 0, () => {
      const r = 0.36, half = 0.36, c = [0, 1, 2].map((i) => [Math.cos((i / 3) * TAU + Math.PI / 2) * r, Math.sin((i / 3) * TAU + Math.PI / 2) * r]);
      for (let i = 0; i < 3; i++) {
        const [a, b] = [c[i], c[(i + 1) % 3]], n = [(a[0] + b[0]) / r, (a[1] + b[1]) / r, 0];
        m.quad([a[0], up + a[1], -half], [a[0], up + a[1], half], [b[0], up + b[1], half], [b[0], up + b[1], -half], n, glass(RIM, 0.8 + 0.25 * i));
        // its edges are ground off and take the light first
        m.tube([[a[0] * 0.97, up + a[1] * 0.97, -half, 0.022], [a[0] * 0.97, up + a[1] * 0.97, half, 0.022]], 6, glass(HEART, 1.6));
      }
      for (const s of [-1, 1]) m.cyl(0, up, s * (half + 0.02), 0.3, 0.05, 3, C.edge, { axis: 'z', bevel: 0.01, capStart: true, turn: 0 });
    }, 'head');
  });
}

export function buildTower(design, up) {
  const m = new Mesher(), C = paints();
  [lighthouse, mast, needle, gallows][design](m, C, up);
  return new Rig(`tower${design + 1}`, m, { cap: 2, glows: 4, tints: 2 });
}

const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
export function poseTower(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z }), a = unit(s.come), b = unit(s.go), w = smooth(s.wake);
  // glass that bends light stands across the middle between the way it comes and the way it goes
  const n = unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]]), yaw = -Math.atan2(n[2], n[0]), pitch = Math.asin(n[1]);
  if (s.design === 0) r.turn('head', 0, yaw + (s.jerk || 0) * 0.6, s.jerk || 0);
  else if (s.design === 1) r.turn('head', 0, yaw).turn('tip', 0, 0, lerp(Math.PI / 2, pitch, w));
  else if (s.design === 2) r.turn('left', 0, 0, 1.75 * w).turn('right', 0, 0, -1.75 * w);
  else r.turn('head', 0, yaw).turn('roll', 0, 0, lerp(Math.PI, pitch, w));
  const k = 0.12 * w + 0.55 * s.load ** 2;
  r.tint(1, 1, 0.99, 0.97).glow(RIM, 0.01 + 0.6 * k + 2.2 * s.out).glow(HEART, 0.01 + 1.5 * k + 7 * s.out).done();
}
