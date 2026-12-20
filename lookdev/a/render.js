// Approach A: chunky pixel art (16 px per tile at 640x360, shown 2x) + the shared 2D light/shadow.
// Light is cut into hard bands with ordered dithering, so shadows stay crisp and pixel-sharp.
import { resolveScene, rocks, rng, frontRadius } from '../shared/scene.js';
import { drawFog } from '../shared/fog.js';
import { sceneLights, renderLight, mk, dirVec } from '../shared/light2d.js';

const LW = 640, LH = 360;

export const PALETTES = { cold: { search: [185, 220, 255] }, warm: { search: [255, 226, 150] } };
const BASE_PAL = { lamp: [255, 166, 84], gen: [255, 128, 48], genBoost: [255, 100, 32], red: [255, 30, 20], flash: [255, 228, 160], search: [185, 220, 255] };

// Albedo palette (unlit colors).
const K = {
  k: [14, 13, 14], ground: [96, 90, 80], ground2: [80, 75, 67], ground3: [116, 109, 97],
  rock: [128, 122, 112], rockHi: [170, 164, 152], rockLo: [62, 58, 53],
  hull: [92, 96, 98], hullLo: [52, 55, 57], rivet: [170, 172, 168],
  track: [40, 40, 40], tread: [74, 72, 68],
  floor: [148, 139, 124], floor2: [135, 127, 114], floorLo: [88, 82, 74], floorHi: [174, 164, 146],
  wall: [92, 98, 104], wallHi: [184, 190, 190], wallLo: [36, 38, 42], wallMid: [72, 77, 82],
  stripe: [220, 170, 50], doorC: [120, 124, 126],
  fur: [160, 108, 66], furD: [98, 62, 38], muz: [236, 208, 166], eye: [12, 10, 10],
  work: [244, 160, 48], workD: [170, 100, 26], arm: [96, 136, 148], armD: [46, 72, 82], helm: [64, 92, 102], gun: [28, 30, 32],
  mon: [58, 46, 42], monD: [26, 20, 20], monP: [104, 88, 78], maw: [24, 10, 8],
  wood: [122, 98, 60], woodD: [70, 54, 32], bedA: [120, 60, 52], bedB: [64, 96, 96], sheet: [200, 192, 176],
  metal: [70, 74, 76], metalHi: [120, 126, 128], gen: [44, 46, 48], genRing: [104, 110, 112], genCore: [160, 90, 48],
  plant: [80, 112, 60], soil: [64, 50, 36], blood: [44, 20, 18],
};

export async function render(canvas, sceneName, patch = {}) {
  const sc = resolveScene(sceneName, patch.layout ?? 'block', patch);
  const pal = { ...BASE_PAL, ...(PALETTES[patch.searchColor ?? 'cold']) };
  const S = sc.layout.name === 'block' ? 16 : 18;
  const view = { W: LW, H: LH, S, ox: Math.round((LW - sc.layout.w * S) / 2), oy: Math.round((LH - sc.layout.h * S) / 2) + (sc.layout.name === 'block' ? 0 : 4) };
  const P = (x, y) => [Math.round(view.ox + x * S), Math.round(view.oy + y * S)];
  const A = new Buf(LW, LH);   // albedo
  const E = new Buf(LW, LH);   // emissive (added after light)
  E.clear([0, 0, 0]);

  paintGround(A, sc, view, P);
  paintHull(A, sc, view, P);
  paintFloors(A, sc, view, P);
  paintConduits(A, E, sc, P);
  paintFurniture(A, E, sc, view, P);
  paintWalls(A, E, sc, view, P);
  for (const t of sc.turrets) paintTurret(A, E, t, sc, view, P, pal);
  const before = A.d.slice();
  for (const m of sc.monsters) paintMonster(A, m, sc, view, P);
  // monster pixels: kept solid in the light (no haze over them, light capped) and given a 1px rim toward the light
  const mon = new Uint8Array(LW * LH);
  for (let i = 0, k = 0; i < A.d.length; i += 4, k++) if (A.d[i] !== before[i] || A.d[i + 1] !== before[i + 1] || A.d[i + 2] !== before[i + 2]) mon[k] = 1;
  for (const o of sc.otters) paintOtter(A, E, o, sc, P);
  paintEffects(E, sc, view, P, pal);

  // Light (shared calculation), hard-edged.
  const day = sc.time === 'day';
  const lights = sceneLights(sc, { ...pal, leakI: 1.0 });
  const chars = [...sc.otters.filter((o) => o.act !== 'sleep').map((o) => ({ x: o.x, y: o.y, r: 0.2 })), ...sc.monsters.filter((m) => m.state !== 'dead').map((m) => ({ x: m.x, y: m.y, r: 0.55 }))];
  const deck = { x0: 0, y0: 0, x1: sc.layout.w, y1: sc.layout.h };
  const eat = (t, L, toS, S2) => {
    const r = rng(Math.floor(L.x * 13 + L.y * 7)); const [cx, cy] = toS(L.x, L.y);
    for (let k = 0; k < 34; k++) { const d = (2.6 + Math.sqrt(r()) * 2.8) * S2, an = L.cone.dir + (r() - 0.5) * L.cone.half * 2.4; const s = Math.max(1, (0.25 + r() * 0.5) * S2 * (d / (3 * S2))); t.fillStyle = '#000'; t.fillRect(Math.round(cx + Math.cos(an) * d - s / 2), Math.round(cy + Math.sin(an) * d - s / 2), Math.round(s), Math.round(s)); }
  };
  const { canvas: lc } = renderLight(view, sc, lights, {
    ambient: day ? [108, 113, 120] : sc.time === 'dark' ? [0, 0, 0] : sc.dusk ? [28, 31, 40] : [5, 6, 9], ambientIn: day ? [12, 10, 8] : sc.time === 'dark' ? [30, 33, 42] : [26, 28, 36], deck: !day ? { x0: -0.9, y0: -0.6, x1: sc.layout.w + 0.9, y1: sc.layout.h + 0.4 } : deck, chars, softness: 0, wallLift: 1, eatNoise: eat,
  });
  const Ld = lc.getContext('2d').getImageData(0, 0, LW, LH).data;
  // Haze: searchlight beams and light escaping the breach, visible in the air outside.
  const hazeLights = lights.filter((l) => l.kind === 'search' || (l.kind === 'lamp' && sc.breach));
  const { canvas: hc } = renderLight(view, sc, hazeLights, { ambient: [0, 0, 0], chars, softness: 0, wallLift: 0, eatNoise: eat });
  const Hd = hc.getContext('2d').getImageData(0, 0, LW, LH).data;

  // Compose with banded light + Bayer dithering, grain, vignette, dark-era mask.
  const out = new Buf(LW, LH);
  const r = rng(1234);
  const dark = darkMask(sc, view, P);
  const draft = sc.breach ? draftMask(sc, view, P) : null;
  const bands = 9;
  for (let y = 0; y < LH; y++) {
    for (let x = 0; x < LW; x++) {
      const i = (y * LW + x) * 4;
      const th = 0.5 + ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * 0.55;
      const q = (v) => Math.min(bands, Math.floor((v / 255) * bands + th)) / bands;
      let lr = q(Ld[i]), lg = q(Ld[i + 1]), lb = q(Ld[i + 2]);
      const isMon = mon[y * LW + x] === 1;
      if (isMon) { lr = Math.min(lr, 0.62); lg = Math.min(lg, 0.62); lb = Math.min(lb, 0.66); }
      const boost = 1.45;
      let R = A.d[i] * lr * boost, G = A.d[i + 1] * lg * boost, B = A.d[i + 2] * lb * boost;
      // haze outside the deck
      const outside = x < view.ox || x >= view.ox + sc.layout.w * S || y < view.oy || y >= view.oy + sc.layout.h * S;
      if (outside) {
        const hz = isMon ? 0 : sc.breach ? 0.85 : sc.beamEaten ? 0.35 : 0.16;
        const hq = (v) => (Math.floor((v / 255) * 4 + th) / 4) * 255 * hz;
        R += hq(Hd[i]); G += hq(Hd[i + 1]); B += hq(Hd[i + 2]);
      }
      if (draft) { const f = draft[y * LW + x]; R *= f; G *= f; B *= f * (0.75 + 0.25 * f); }
      R += E.d[i]; G += E.d[i + 1]; B += E.d[i + 2];
      let dm = dark[y * LW + x];
      if (sc.beamEaten && dm > 0) dm = Math.max(0, dm - (Hd[i] + Hd[i + 2]) / 255 * 1.6);
      if (dm > 0) {
        const keep = 1 - dm;
        R *= keep; G *= keep; B *= keep;
      }
      // vignette + grain
      const dx = (x - LW / 2) / (LW / 2), dy = (y - LH / 2) / (LH / 2);
      const vig = Math.max(0, 1 - 0.55 * Math.pow(Math.min(1, Math.hypot(dx * 0.8, dy)), 2.2));
      const n = (r() - 0.5) * (day ? 14 : 10) * Math.min(1, (R + G + B) / 90);
      out.d[i] = clamp(R * vig + n); out.d[i + 1] = clamp(G * vig + n); out.d[i + 2] = clamp(B * vig + n); out.d[i + 3] = 255;
    }
  }
  // Swallowed monsters: solid black ink over them (drawn in pixels after light).
  inkMonsters(out, sc, P);
  if (sc.fog) {
    // Vision-off test: black over everything no otter or turret can see (walls and closed doors block sight).
    const fc = mk(LW, LH), fx = fc.getContext('2d');
    drawFog(fx, sc, view);
    const fd = fx.getImageData(0, 0, LW, LH).data;
    for (let i = 0; i < fd.length; i += 4) { const k = 1 - fd[i + 3] / 255; if (k < 1) { out.d[i] *= k; out.d[i + 1] *= k; out.d[i + 2] *= k; } }
  }
  const low = mk(LW, LH);
  low.getContext('2d').putImageData(new ImageData(out.d, LW, LH), 0, 0);
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(low, 0, 0, canvas.width, canvas.height);
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

class Buf {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  clear(c) { for (let i = 0; i < this.d.length; i += 4) { this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255; } }
  px(x, y, c) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255; }
  add(x, y, c, a = 1) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 4; this.d[i] += c[0] * a; this.d[i + 1] += c[1] * a; this.d[i + 2] += c[2] * a; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c); }
  get(x, y) { const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2]]; }
  shade(x, y, f) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 4; this.d[i] *= f; this.d[i + 1] *= f; this.d[i + 2] *= f; }
}

// Rotated shape stamp: fn(u, v) in local pixel units returns a color or null. Adds a dark outline.
function stamp(B, cx, cy, ang, R, fn, outline = K.k) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const x0 = Math.floor(cx - R), x1 = Math.ceil(cx + R), y0 = Math.floor(cy - R), y1 = Math.ceil(cy + R);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const got = new Array(w * h).fill(null);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
    got[(y - y0) * w + (x - x0)] = fn(u, v);
  }
  if (outline) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (got[y * w + x]) continue;
      const n = (x > 0 && got[y * w + x - 1]) || (x < w - 1 && got[y * w + x + 1]) || (y > 0 && got[(y - 1) * w + x]) || (y < h - 1 && got[(y + 1) * w + x]);
      if (n) B.px(x0 + x, y0 + y, outline);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = got[y * w + x]; if (c) B.px(x0 + x, y0 + y, c); }
}
const inEl = (u, v, cu, cv, ru, rv) => ((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 <= 1;
function segDist(u, v, a, b, c, d) { const px = c - a, py = d - b; const t = Math.max(0, Math.min(1, ((u - a) * px + (v - b) * py) / (px * px + py * py))); return Math.hypot(u - a - px * t, v - b - py * t); }

// ---------- ground ----------
function paintGround(B, sc, v, P) {
  const r = rng(77);
  for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
    const n = r();
    B.px(x, y, n < 0.08 ? K.ground2 : n > 0.95 ? K.ground3 : K.ground);
  }
  // blotches
  for (let k = 0; k < 160; k++) { const x = r() * LW, y = r() * LH, s = 2 + r() * 6; for (let j = -s; j <= s; j++) for (let i = -s; i <= s; i++) if (i * i + j * j * 2 < s * s && r() < 0.7) B.px(x + i, y + j, K.ground2); }
  if (sc.moving) for (let k = 0; k < 220; k++) { const x = r() * LW | 0, y = r() * LH | 0, l = 4 + (r() * 14 | 0); const c = r() < 0.6 ? K.ground2 : K.ground3; for (let j = 0; j < l; j++) B.px(x, y + j, c); }
  // ruts behind the machine
  const L = sc.layout;
  for (const tx of [-0.8, L.w + 0.8]) {
    const [x] = P(tx, 0), [, y0] = P(0, L.h + 0.6);
    for (let y = y0; y < LH; y++) for (let i = -6; i <= 6; i++) { if ((y - y0) % 4 === 0) B.px(x + i, y, K.rockLo); else B.shade(x + i, y, 0.82); }
  }
  for (const k of rocks(L.name === 'block' ? 7 : 11, 30)) {
    const [x0, y0] = P(k.x * (L.w / 9), k.y * (L.h / 9));
    const s = Math.max(3, k.size * v.S * 0.55);
    if (sc.moving) for (let j = 1; j < s * 2.5; j++) for (let i = -1; i <= 1; i++) if ((j + i) % 3) B.shade(x0 + i, y0 - j, 1.08);
    stamp(B, x0, y0, 0, s + 1, (u, w) => {
      const rr = s * (0.8 + 0.2 * Math.sin(Math.atan2(w, u) * 3 + k.seed));
      if (u * u + w * w * 1.4 > rr * rr) return null;
      return u + w < -s * 0.4 ? K.rockHi : u + w > s * 0.5 ? K.rockLo : K.rock;
    });
  }
}

function paintHull(B, sc, v, P) {
  const L = sc.layout;
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -1.22 : L.w + 0.38, x1 = side < 0 ? -0.38 : L.w + 1.22;
    const [sx0, sy0] = P(x0, -0.6), [sx1, sy1] = P(x1, L.h + 0.6);
    B.rect(sx0, sy0, sx1 - sx0, sy1 - sy0, K.track);
    for (let y = sy0 + 1 + (sc.moving ? 1 : 0); y < sy1 - 1; y += 4) { B.rect(sx0 + 1, y, sx1 - sx0 - 2, 2, K.tread); B.rect(sx0 + 1, y, sx1 - sx0 - 2, 1, K.metalHi); }
    for (let y = sy0; y < sy1; y++) { B.px(sx0, y, K.k); B.px(sx1 - 1, y, K.k); }
    if (sc.moving) { const [dx, dy] = P((x0 + x1) / 2, L.h + 0.9); const r = rng(side + 9); for (let k = 0; k < 40; k++) B.px(dx + (r() - 0.5) * 20, dy + r() * 16, K.ground3); }
  }
  // plow
  const [px0, py0] = P(-0.2, -0.95), [px1, py1] = P(L.w + 0.2, -0.38);
  for (let y = py0; y < py1; y++) { const inset = Math.round(((py1 - y) / (py1 - py0)) * 8); for (let x = px0 + inset; x < px1 - inset; x++) B.px(x, y, ((x + y) >> 2) % 2 ? K.stripe : K.k); }
  const [hx0, hy0] = P(-0.38, -0.38), [hx1, hy1] = P(L.w + 0.38, L.h + 0.38);
  B.rect(hx0, hy0, hx1 - hx0, hy1 - hy0, K.hull);
  for (let x = hx0; x < hx1; x++) { B.px(x, hy0, K.hullLo); B.px(x, hy1 - 1, K.k); if ((x - hx0) % 6 === 3) { B.px(x, hy0 + 2, K.rivet); B.px(x, hy1 - 3, K.rivet); } }
  for (let y = hy0; y < hy1; y++) { B.px(hx0, y, K.hullLo); B.px(hx1 - 1, y, K.k); }
}

function paintFloors(B, sc, v, P) {
  const S = v.S, r = rng(5);
  for (const t of sc.layout.tiles) {
    if (t.kind === 'outside') continue;
    const [x, y] = P(t.x, t.y);
    const base = (t.x + t.y) % 2 ? K.floor : K.floor2;
    B.rect(x, y, S, S, base);
    for (let i = 0; i < S; i++) { B.px(x + i, y + S - 1, K.floorLo); B.px(x + S - 1, y + i, K.floorLo); B.px(x + i, y, K.floorHi); }
    for (let j = 3; j < S - 2; j += 4) for (let i = 3 + ((j >> 2) % 2) * 2; i < S - 2; i += 4) B.px(x + i, y + j, K.floorHi);
    if (r() < 0.5) { const gx = x + 2 + (r() * (S - 6) | 0), gy = y + 2 + (r() * (S - 6) | 0); for (let k = 0; k < 6; k++) B.shade(gx + (r() * 4 | 0), gy + (r() * 3 | 0), 0.75); }
  }
}

function conduitPaths(sc) {
  if (sc.layout.name !== 'block') return { def: [], home: [] };
  const g = [4.5, 4.5];
  return {
    def: [[g, [4.5, 0.85], [0.9, 0.85]], [[4.5, 0.85], [8.1, 0.85]], [g, [3.15, 4.5], [3.15, 8.1], [0.9, 8.1]], [g, [7.5, 4.5], [7.5, 8.1], [8.1, 8.1]]],
    home: [[g, [4.5, 2.4]], [g, [6.6, 4.5], [6.6, 5.6]], [g, [2.6, 4.5], [2.6, 6.4]]],
  };
}
function walkPath(path, P, cb) {
  for (let k = 0; k < path.length - 1; k++) {
    const [x0, y0] = P(...path[k]), [x1, y1] = P(...path[k + 1]);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) cb(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), i);
  }
}
function paintConduits(B, E, sc, P) {
  const { def, home } = conduitPaths(sc);
  for (const p of [...def, ...home]) walkPath(p, P, (x, y) => { B.px(x, y, K.metal); B.px(x + 1, y, K.k); B.px(x, y + 1, K.k); });
  if (sc.genBoost) for (const p of def) walkPath(p, P, (x, y, i) => { if (i % 6 < 2) E.add(x, y, [255, 120, 40], 0.8); });
  else if (sc.roomLights && sc.time !== 'day') for (const p of home) walkPath(p, P, (x, y, i) => { if (i % 3 === 0) E.add(x, y, [255, 140, 60], 0.35); });
}

// ---------- walls, doors, furniture ----------
function paintWalls(B, E, sc, v, P) {
  const L = sc.layout, S = v.S;
  const isW = (x, y) => { const t = L.tileAt(x, y); return !!t && (t.kind === 'wall' || t.kind === 'door'); };
  for (const t of L.tiles) {
    const [x, y] = P(t.x, t.y);
    if (t.kind === 'wreck') {
      B.rect(x, y, S, S, [18, 16, 16]);
      const r = rng(t.x * 7 + t.y);
      // stumps of the wall on the connected sides
      const up = isW(t.x, t.y - 1), dn = isW(t.x, t.y + 1);
      if (up) { B.rect(x, y, S, 4, K.wallMid); for (let i = 0; i < S; i += 2) B.rect(x + i, y + 4, 2, 1 + (r() * 3 | 0), K.wallMid); }
      if (dn) { B.rect(x, y + S - 4, S, 4, K.wallMid); for (let i = 0; i < S; i += 2) B.rect(x + i, y + S - 5 - (r() * 3 | 0), 2, 2, K.wallMid); }
      // torn plates bent outward (east), rubble
      for (let k = 0; k < 6; k++) { const px = x + S - 3 + (r() * 9 | 0), py = y + 2 + (r() * (S - 4) | 0); B.rect(px, py, 2 + (r() * 3 | 0), 1 + (r() * 2 | 0), r() < 0.5 ? K.wall : K.wallLo); }
      for (let k = 0; k < 10; k++) { const px = x + (r() * S | 0), py = y + 4 + (r() * (S - 8) | 0); B.px(px, py, r() < 0.5 ? K.wallMid : K.floorLo); }
      for (let k = 0; k < 3; k++) { let px = x + 4 + r() * 8, py = y + 4 + r() * 8; for (let j = 0; j < 7; j++) { B.px(px, py, [150, 96, 60]); px += 1; py += (r() - 0.5) * 2; } }
      continue;
    }
    if (t.kind === 'door') {
      const axis = L.doors.find((d) => d.x === t.x && d.y === t.y)?.axis;
      B.rect(x, y, S, S, K.k);
      const leaf = (ax, ay, aw, ah) => { for (let j = 0; j < ah; j++) for (let i = 0; i < aw; i++) B.px(ax + i, ay + j, ((ax + i + ay + j) >> 1) % 3 === 0 ? K.stripe : K.doorC); };
      if (axis === 'h') { B.rect(x, y + 3, 2, S - 6, K.wallMid); B.rect(x + S - 2, y + 3, 2, S - 6, K.wallMid); if (!t.open) { leaf(x + 2, y + 5, 6, S - 10); leaf(x + 8, y + 5, 6, S - 10); } else { leaf(x + 2, y + 5, 2, S - 10); leaf(x + 12, y + 5, 2, S - 10); } }
      else { B.rect(x + 3, y, S - 6, 2, K.wallMid); B.rect(x + 3, y + S - 2, S - 6, 2, K.wallMid); if (!t.open) { leaf(x + 5, y + 2, S - 10, 6); leaf(x + 5, y + 8, S - 10, 6); } else { leaf(x + 5, y + 2, S - 10, 2); leaf(x + 5, y + 12, S - 10, 2); } }
      continue;
    }
    if (t.kind !== 'wall') continue;
    B.rect(x, y, S, S, K.wall);
    const n = !isW(t.x, t.y - 1), s = !isW(t.x, t.y + 1), w = !isW(t.x - 1, t.y), e = !isW(t.x + 1, t.y);
    for (let i = 0; i < S; i++) {
      if (n) { B.px(x + i, y, K.wallHi); B.px(x + i, y + 1, K.wallHi); }
      if (w) { B.px(x, y + i, K.wallHi); }
      if (s) { B.px(x + i, y + S - 1, K.k); B.px(x + i, y + S - 2, K.wallLo); B.px(x + i, y + S - 3, K.wallLo); }
      if (e) { B.px(x + S - 1, y + i, K.k); B.px(x + S - 2, y + i, K.wallLo); }
    }
    // heavy plate: brushed streaks and a rivet row along the run of the wall, no tile frame
    const horiz = !(n && s) ? (isW(t.x - 1, t.y) || isW(t.x + 1, t.y)) : true;
    for (let j = 3; j < S - 3; j += 3) for (let i = 2; i < S - 2; i++) if (((i * 7 + j * 3 + t.x * 5) % 11) === 0) B.px(x + i, y + j, K.wallMid);
    for (let i = 2; i < S - 1; i += 4) { if (horiz) { B.px(x + i, y + (S >> 1), K.wallHi); B.px(x + i, y + (S >> 1) + 1, K.wallLo); } else { B.px(x + (S >> 1), y + i, K.wallHi); B.px(x + (S >> 1) + 1, y + i, K.wallLo); } }
    const r = rng(t.x * 31 + t.y * 7);
    if (r() < 0.35) { const rx = x + 2 + (r() * 10 | 0); for (let j = 5; j < 12; j++) if (r() < 0.8) B.px(rx, y + j, [130, 76, 40]); }
    // outward drop shadow on the ground/deck
    if (s) for (let i = 1; i <= S; i++) B.shade(x + i, y + S, 0.6);
    if (e) for (let j = 1; j <= S; j++) B.shade(x + S, y + j, 0.6);
  }
}

function paintFurniture(B, E, sc, v, P) {
  const S = v.S;
  const combat = sc.otters.filter((o) => o.outfit === 'combat').length;
  for (const f of sc.layout.furniture) {
    if (f.kind === 'rack' && sc.time !== 'day') { const [rx, ry] = P(f.x, f.y); for (let k = 0; k < f.h; k++) { E.add(rx + 13, ry + k * S + 2, [80, 230, 120], 1); E.add(rx + 13, ry + k * S + 3, [80, 230, 120], 0.6); } }
    const [x, y] = P(f.x, f.y);
    const w = f.w * S, h = f.h * S;
    for (let j = 2; j <= h; j++) B.shade(x + w - 1, y + j, 0.6);
    for (let i = 2; i <= w; i++) B.shade(x + i, y + h - 1, 0.6);
    if (f.kind === 'bed') {
      B.rect(x + 1, y + 1, w - 3, h - 3, K.k); B.rect(x + 2, y + 2, w - 5, h - 5, K.woodD);
      B.rect(x + 3, y + 3, w - 7, 5, K.sheet); B.rect(x + 3, y + 3, w - 7, 1, [230, 224, 210]);
      B.rect(x + 2, y + 10, w - 5, h - 13, f.x % 2 ? K.bedA : K.bedB);
      for (let j = y + 13; j < y + h - 4; j += 4) B.rect(x + 2, j, w - 5, 1, K.k);
    } else if (f.kind === 'workbench') {
      B.rect(x + 1, y + 2, w - 2, h - 5, K.k); B.rect(x + 2, y + 3, w - 4, h - 7, K.wood); B.rect(x + 2, y + 3, w - 4, 1, [160, 130, 84]);
      B.rect(x + 4, y + 5, 6, 2, K.metalHi); B.rect(x + 13, y + 4, 2, 6, K.metalHi); B.rect(x + w - 9, y + 4, 5, 5, K.metal); B.rect(x + 18, y + 8, 4, 1, [190, 50, 40]);
    } else if (f.kind === 'generator') {
      const cx = x + S / 2, cy = y + S / 2;
      stamp(B, cx, cy, 0, 12, (u, w2) => {
        const d = Math.hypot(u, w2);
        if (d > 10.5) return null;
        if (d > 7.5) return (Math.floor((Math.atan2(w2, u) / Math.PI) * 8 + 8) % 2) ? K.genRing : K.gen;
        if (d > 5.5) return K.metalHi;
        if (d > 3.5) return K.gen;
        return K.genCore;
      });
    } else if (f.kind === 'lever') {
      B.rect(x + 3, y + 3, 10, 10, K.k); B.rect(x + 4, y + 4, 8, 8, K.metal); B.rect(x + 7, y + 5, 2, 6, K.k);
      const hy = sc.lever ? y + 10 : y + 4;
      B.rect(x + 5, hy, 6, 2, K.stripe); B.rect(x + 5, hy + 1, 6, 1, [150, 110, 30]);
    } else if (f.kind === 'rack') {
      B.rect(x + 1, y, w - 2, h, K.k); B.rect(x + 2, y + 1, w - 4, h - 2, K.metal);
      const hanging = Math.max(0, f.h - 1 - combat);
      for (let k = 0; k < f.h; k++) {
        const sy = y + k * S;
        for (let i = 1; i < w - 1; i++) { B.px(x + i, sy, K.k); B.px(x + i, sy + 1, K.metalHi); }
        if (k < hanging) {
          B.rect(x + 4, sy + 7, 8, 7, K.k); B.rect(x + 5, sy + 8, 6, 5, K.arm); B.rect(x + 5, sy + 8, 6, 1, [150, 190, 200]); B.rect(x + 4, sy + 8, 1, 3, K.armD); B.rect(x + 11, sy + 8, 1, 3, K.armD);
          B.rect(x + 5, sy + 2, 6, 5, K.k); B.rect(x + 6, sy + 3, 4, 3, K.helm); B.rect(x + 6, sy + 5, 4, 1, [60, 200, 230]);
          for (let j = 0; j < 8; j++) B.px(x + 12 - (j >> 1), sy + 6 + j, K.gun);
        } else B.rect(x + 7, sy + 3, 2, 3, K.metalHi);
      }
    } else if (f.kind === 'crate') {
      B.rect(x + 2, y + 2, 12, 12, K.woodD); B.rect(x + 3, y + 3, 10, 10, K.wood);
      for (let i = 0; i < 10; i++) { B.px(x + 3 + i, y + 3 + i, K.woodD); B.px(x + 12 - i, y + 3 + i, K.woodD); }
    } else if (f.kind === 'shelf') {
      B.rect(x + 2, y + 2, 12, 12, K.k); B.rect(x + 3, y + 3, 10, 10, K.metal);
      B.rect(x + 4, y + 4, 2, 3, K.wood); B.rect(x + 7, y + 4, 2, 3, K.bedB); B.rect(x + 10, y + 4, 2, 3, K.bedA); B.rect(x + 4, y + 9, 3, 3, K.wood); B.rect(x + 9, y + 9, 2, 3, K.sheet);
    } else if (f.kind === 'planter') {
      B.rect(x + 1, y + 1, 14, 14, K.k); B.rect(x + 2, y + 2, 12, 12, K.soil);
      for (const [px, py] of [[4, 4], [9, 5], [5, 10], [11, 11], [8, 8]]) B.rect(x + px, y + py, 3, 2, K.plant);
    }
  }
}

function paintTurret(B, E, t, sc, v, P, pal) {
  const [x, y] = P(t.cx, t.cy);
  for (let j = 0; j < 13; j++) for (let i = 0; i < 13; i++) if ((i - 6) ** 2 + (j - 6) ** 2 < 40) B.shade(x - 4 + i, y - 2 + j, 0.5);
  // base ring standing on the wall
  stamp(B, x, y, 0, 10, (u, w) => { const d = Math.hypot(u, w); return d < 8.6 ? (d > 6.8 ? (u + w < 0 ? K.metalHi : K.metal) : (d > 5.6 ? K.k : K.wallMid)) : null; });
  stamp(B, x, y, t.aim, 17, (u, w) => {
    if (u > 3 && u < 15 && (Math.abs(w - 2.6) < 1.1 || Math.abs(w + 2.6) < 1.1)) return u > 13 ? K.k : K.gun;
    if (u > -5 && u < 5 && Math.abs(w) < 4.6) {
      if (u > 3 && Math.abs(w) < 1.4) return sc.turretsOn || sc.searchlights ? [230, 240, 255] : [60, 64, 66];
      if (u < -3.5 && w > 2) return K.stripe;
      return w < -3 ? K.metalHi : K.wallMid;
    }
    return null;
  });
  if (sc.turretsOn || sc.searchlights) { const lx = x + Math.cos(t.aim) * 4, ly = y + Math.sin(t.aim) * 4; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) E.add(lx + i, ly + j, pal.search, i === 0 && j === 0 ? 1 : 0.5); }
  else if (sc.time !== 'day') E.add(x - Math.cos(t.aim) * 3, y - Math.sin(t.aim) * 3, [255, 80, 40], 0.8);
}

// ---------- characters ----------
const OTTER_WORK = [
  '..kk....kk..',
  '.kdfk..kfdk.',
  '.kffffffffk.',
  'kffffffffffk',
  'kfeffffffefk',
  'kffmmmmmmffk',
  '.kfmmkkmmfk.',
  '..kffmmffk..',
  '.kOooooooOk.',
  'kfoOooooOofk',
  'kfooooooooofk',
  '.kooooooook.',
  '..kdk..kdk..',
];
const OTTER_WORK_BACK = [
  '..kk....kk..',
  '.kdfk..kfdk.',
  '.kffffffffk.',
  'kffffffffffk',
  'kffffffffffk',
  'kfdffffffdfk',
  '.kffffffffk.',
  '..kffffffk..',
  '.kOooooooOk.',
  'kfoOooooOofk',
  'kfooooooooofk',
  '.kooodkooook.',
  '..kdk.dkdk..',
];
const OTTER_COMBAT = [
  'kk.kkkkkk.kk',
  'kdkHHHHHHkdk',
  'kHHHHHHHHHHk',
  'kHvvvvvvvvHk',
  'kffeffffeffk',
  'kffmmmmmmffk',
  '.kfmmkkmmfk.',
  '.kkffmmffkk.',
  'kAaaAaaAaaAk',
  'kgGGGGGGGGGGGGG',
  'kfaaaaaaaafk',
  '.kAaaaaaaAk.',
  '..kAk..kAk..',
];
const OTTER_COMBAT_BACK = [
  'kk.kkkkkk.kk',
  'kdkHHHHHHkdk',
  'kHHHHHHHHHHk',
  'kHHHHHHHHHHk',
  'kHHHHHHHHHHk',
  'kfffffffffffk',
  '.kffffffffk.',
  '.kkffffffkk.',
  'kAaaAaaAaaAk',
  'kAaggggggaaAk',
  'kfaaaaaaaafk',
  '.kAaadkaaAk.',
  '..kAk.dkAk..',
];
const OCOL = { G: [120, 128, 132], k: K.k, f: K.fur, d: K.furD, m: K.muz, e: K.eye, o: K.work, O: K.workD, H: K.helm, v: [60, 200, 230], a: K.arm, A: K.armD, g: K.gun };

function paintOtter(B, E, o, sc, P) {
  let [x, y] = P(o.x, o.y);
  if (o.act === 'sleep') {
    // head on the pillow, the rest under the blanket
    const sp = ['.kk..kk.', 'kdfkkfdk', 'kffffffk', 'kfkffkfk', 'kffmmffk', '.kffffk.'];
    sp.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') B.px(x - 4 + i, y - 7 + j, OCOL[ch]); }));
    return;
  }
  const combat = o.outfit === 'combat';
  const back = o.facing === 'n';
  const sprite = combat ? (back ? OTTER_COMBAT_BACK : OTTER_COMBAT) : (back ? OTTER_WORK_BACK : OTTER_WORK);
  const flip = o.facing === 'w';
  const ox = x - 6, oy = y - 10;
  // shadow
  for (let i = -5; i <= 6; i++) for (let j = 0; j < 3; j++) if (i * i / 36 + (j - 1) ** 2 < 1.2) B.shade(x + i, y + 2 + j, 0.5);
  // tail
  const tx = flip ? 1 : -1;
  for (let k = 0; k < 5; k++) { B.px(x + tx * (5 + k), y - 1 + (k >> 1), K.k); B.px(x + tx * (5 + k), y - 2 + (k >> 1), K.furD); }
  sprite.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    const px = flip ? ox + 11 - i : ox + i;
    B.px(px, oy + j, OCOL[ch]);
    if (ch === 'v') E.add(px, oy + j, [40, 170, 210], 0.9);
    if (combat && sc.time !== 'day') {
      // small self-lift so the combat gear reads in an unlit room: helmet rim, face, gun glint, amber shoulder tag
      const lift = { H: [70, 92, 104], G: [110, 116, 120], g: [50, 54, 56], f: [64, 44, 30], m: [70, 62, 52], d: [40, 28, 20] }[ch];
      if (lift) E.add(px, oy + j, lift, j <= 2 ? 0.8 : 0.45);
      if (j === 8 && (i === 1 || i === 10)) E.add(px, oy + j, [255, 160, 50], 0.85);
    }
  }));
  if (o.act === 'carry' && !combat) { const cx = flip ? ox - 3 : ox + 9; B.rect(cx, oy + 8, 6, 5, K.woodD); B.rect(cx + 1, oy + 9, 4, 3, K.wood); }
  if ((o.act === 'run' || o.act === 'flee')) { const [fx, fy] = dirVec(o.facing); for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) B.px(x - fx * (8 + j) + (fy ? (k - 1) * 3 : 0), y - 4 - fy * (8 + j) + (fx ? (k - 1) * 3 : 0), [200, 200, 190]); }
}

function paintMonster(B, m, sc, v, P) {
  const [x, y] = P(m.x, m.y);
  const S = v.S * 1.6;
  const dead = m.state === 'dead';
  if (dead) for (let j = -7; j <= 7; j++) for (let i = -10; i <= 10; i++) if ((i / 10) ** 2 + (j / 7) ** 2 < 1) B.px(x + i, y + j, K.blood);
  for (let j = -4; j <= 4; j++) for (let i = -11; i <= 11; i++) if ((i / 11) ** 2 + (j / 4) ** 2 < 1) B.shade(x + i + 2, y + j + 3, 0.5);
  const reach = m.state === 'cling' ? 1.15 : m.state === 'enter' ? 0.8 : 1;
  const legs = [];
  for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
    const bx = (0.28 - i * 0.26) * S, fwd = (m.state === 'cling' ? 0.35 : 0.1) - i * 0.25;
    const kx = bx + fwd * 0.6 * S * reach, ky = side * 0.42 * S * reach;
    const fx = bx + fwd * 1.3 * S * reach - (dead ? 0.2 * S : 0), fy = side * (dead ? 0.2 : 0.62) * S * reach;
    legs.push([bx, side * 0.08 * S, kx, ky, 1.3], [kx, ky, fx, fy, 0.9]);
  }
  stamp(B, x, y, m.angle, S * 1.3, (u, w) => {
    if (inEl(u, w, 0.52 * S, 0, 0.16 * S, 0.12 * S)) return u > 0.6 * S && Math.abs(w) < Math.max(0.6, (u - 0.5 * S) * 0.6) ? K.maw : K.mon;
    for (const [cu, r0] of [[-0.42, 0.13], [-0.2, 0.17], [0.06, 0.2], [0.3, 0.15]]) {
      if (inEl(u, w, cu * S, 0, r0 * 1.25 * S, r0 * S)) return inEl(u, w, cu * S - 1, -1, r0 * 0.8 * S, r0 * 0.45 * S) ? K.monP : K.mon;
    }
    for (const [a, b, c, d, wd] of legs) if (segDist(u, w, a, b, c, d) < wd) return m.swallow && Math.hypot(u, w) > S * (1.15 - m.swallow) ? K.k : K.monD;
    return null;
  });
}

// ---------- effects (emissive) ----------
function glow(E, x, y, r, c, a) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j) / r; if (d < 1) E.add(x + i, y + j, c, a * (1 - d) * (1 - d)); } }
function paintEffects(E, sc, v, P, pal) {
  for (const l of sc.lamps) if (l.on) { const [x, y] = P(l.x, l.y); glow(E, x, y, 5, pal.lamp, 0.8); E.add(x, y, [255, 240, 200]); E.add(x + 1, y, [255, 240, 200]); }
  const gen = sc.layout.furniture.find((f) => f.kind === 'generator');
  if (gen) { const [x, y] = P(gen.x + 0.5, gen.y + 0.5); glow(E, x, y, sc.genBoost ? 14 : 7, [255, 110, 40], sc.genBoost ? 1 : 0.6); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j < 6) E.add(x + i, y + j, sc.genBoost ? [255, 230, 180] : [255, 150, 70]); }
  if (sc.time !== 'day') for (const d of sc.doorLamps) { const [x, y] = P(d.x, d.y); glow(E, x, y, sc.alarm ? 7 : 4, [255, 40, 30], 0.9); E.add(x, y, [255, 120, 100]); E.add(x + 1, y, [255, 120, 100]); }
  if (sc.alarm) { const lev = sc.layout.furniture.find((f) => f.kind === 'lever'); if (lev) { const [x, y] = P(lev.x + 0.5, lev.y + 0.2); glow(E, x, y, 6, [255, 50, 30], 0.9); } }
  for (const t of sc.turrets) {
    if (!t.firing) continue;
    const [x, y] = P(t.cx, t.cy);
    const mx = x + Math.cos(t.aim) * 12, my = y + Math.sin(t.aim) * 12;
    glow(E, mx, my, 10, pal.flash, 0.8);
    glow(E, mx, my, 9, [255, 250, 230], 1);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j <= 5) E.add(mx + i, my + j, [255, 255, 240]);
    for (let k = 0; k < 13; k++) { E.add(mx + Math.cos(t.aim) * k, my + Math.sin(t.aim) * k, [255, 250, 220]); E.add(mx + Math.cos(t.aim) * k, my + Math.sin(t.aim) * k + 1, [255, 230, 170], 0.7); }
    for (const s of [-1, 1]) for (let k = 0; k < 8; k++) E.add(mx + Math.cos(t.aim + s * 1.2) * k, my + Math.sin(t.aim + s * 1.2) * k, [255, 240, 200]);
    // tracers
    for (const [off, st] of [[2, 22], [-2, 40]]) {
      for (let k = 0; k < 16; k++) { const d = st + k; E.add(x + Math.cos(t.aim) * d - Math.sin(t.aim) * off, y + Math.sin(t.aim) * d + Math.cos(t.aim) * off, [255, 220, 150], 1 - k / 18); }
    }
  }
  for (const o of sc.otters) {
    if (o.outfit !== 'combat' || o.act !== 'aim') continue;
    const [x, y] = P(o.x, o.y); const [fx] = dirVec(o.facing);
    const mx = x + fx * 9, my = y - 1;
    glow(E, mx, my, 5, pal.flash, 0.9);
    for (let k = 0; k < 10; k++) E.add(mx + fx * (10 + k), my, [255, 220, 150], 1 - k / 10);
  }
  if (sc.breach) {
    const [bx, by] = sc.breach.split(',').map(Number); const [x, y] = P(bx + 0.5, by + 0.5); const r = rng(8);
    for (let k = 0; k < 10; k++) E.add(x + (r() - 0.3) * 10, y + (r() - 0.5) * 16, [255, 180, 100], 0.9);
  }
}

// Dark-era mask: 1 = fully swallowed by the dark. Ragged pixel edge eats into the tracks.
function darkMask(sc, v, P) {
  const m = new Float32Array(LW * LH);
  if (sc.time !== 'dark' && !sc.darkFront) return m;
  const L = sc.layout, r = rng(31);
  if (sc.darkFront) {
    const [cx, cy] = P(L.w / 2, L.h / 2);
    const bite = new Float32Array(720).map(() => r());
    const rad = new Float32Array(720).map((_, i) => frontRadius(sc, (i / 720) * Math.PI * 2 - Math.PI, bite[i] * 0.22) * v.S);
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const dx = x - cx, dy = y - cy, an = Math.atan2(dy, dx);
      const d = Math.hypot(dx, dy) - rad[Math.min(719, Math.floor(((an + Math.PI) / (Math.PI * 2)) * 720))];
      m[y * LW + x] = d > 0 ? 1 : d > -1.5 ? 0.85 : 0;
    }
    return m;
  }
  // the dark gnaws at the hull: ragged, smoothed bites that eat into the treads
  const [x0, y0] = P(-1.12, -0.85), [x1, y1] = P(L.w + 1.12, L.h + 0.52);
  const smooth = (arr) => arr.map((_, i) => { let t = 0; for (let k = -3; k <= 3; k++) t += arr[(i + k + arr.length) % arr.length]; return t / 7; });
  const bitesX = smooth(new Float32Array(LW).map(() => Math.pow(r(), 2) * 22)), bitesY = smooth(new Float32Array(LH).map(() => Math.pow(r(), 2) * 22));
  for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
    const inside = x >= x0 + bitesY[y] && x < x1 - bitesY[(y * 7) % LH] && y >= y0 + bitesX[x] && y < y1 - bitesX[(x * 5) % LW];
    m[y * LW + x] = inside ? 0 : 1;
  }
  return m;
}

function inkMonsters(out, sc, P) {
  for (const mo of sc.monsters) {
    if (!mo.swallow) continue;
    const [x, y] = P(mo.x, mo.y); const r = rng(Math.floor(mo.x * 10 + mo.y * 3));
    for (let k = 0; k < 26; k++) {
      const toDark = Math.atan2(y - LH / 2, x - LW / 2); const an = toDark + (r() - 0.5) * 2.4, d = 3 + r() * 10, s = (2 + r() * 5) * mo.swallow * 1.6;
      const cx = x + Math.cos(an) * d, cy = y + Math.sin(an) * d;
      for (let j = -s; j <= s; j++) for (let i = -s; i <= s; i++) if (i * i + j * j < s * s) { const px = Math.round(cx + i), py = Math.round(cy + j); if (px >= 0 && py >= 0 && px < LW && py < LH) { const q = (py * LW + px) * 4; out.d[q] = out.d[q + 1] = out.d[q + 2] = 0; } }
    }
  }
}

// Cold outside dark pushing into the room through the breach: a ragged tongue of shadow on the floor.
function draftMask(sc, v, P) {
  const m = new Float32Array(LW * LH).fill(1);
  const [bx, by] = sc.breach.split(',').map(Number);
  const [x0, y0] = P(bx, by + 0.5);
  const r = rng(19);
  const wob = new Float32Array(64).map(() => r());
  for (let y = y0 - 30; y < y0 + 30; y++) for (let x = x0 - 40; x < x0 + 1; x++) {
    if (x < 0 || y < 0 || x >= LW || y >= LH) continue;
    const dx = (x0 - x) / 36, dy = (y - y0) / 25;
    const w = 0.55 + 0.45 * wob[(Math.floor(dy * 16) + 32) & 63];
    const d = Math.hypot(dx * 0.9, dy / w);
    if (d < 1) m[y * LW + x] = Math.min(1, 0.15 + 0.85 * d * d);
  }
  return m;
}
