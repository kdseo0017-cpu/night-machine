// The start terrain: a grey-brown waste with sparse traces of hardy life (docs/ART_DIRECTION.md, "Start terrain").
//
//   - calm, warm, darker than the steel of the base: large soft patches of tone, no network of dark cracks
//   - wide shallow rock steps: big flat slabs a hand high, with a sloped rim that catches the light on one side
//   - sparse big angular rocks: these are what the eye follows when the machine runs
//   - low grass and moss in the hostile grammar: chunky tufts and angular patches, matte, dull olive and khaki
//
// Two parts, both cheap:
//   the tile   one piece of ground, 64 x 64 tiles, seamless in x and z, drawn as a 2 x 2 grid of copies and slid
//              by the machine's offset: it can flow in any direction for ever without a rebuild. It is two
//              meshes: the flat part (dirt, rock steps, moss) and the part that throws shadows (stones, grass).
//   the rocks  big rocks come from a fixed pseudo-random lattice over the whole world; only the ones near the
//              view are instanced. A rock that would lie in the lane the machine drives in is never drawn.
import * as THREE from 'three';
import { Mesher, paint, lin, shardFaces, addFaces } from '../kit/geo.js';
import { GROUND_Y } from './dims.js';
import { rng, fbm, hash2 } from '../core/rng.js';
import { Batch } from './batch.js';

const P = 64, COLS = 3, ROWS = 2, GRID = 1;
// The copies must cover the view plus the little that small pieces hang over a tile's edge: three copies across
// and two down reach up to 64 tiles to either side and 32 up and down, whatever the zoom or the window's shape.
const VIEW_PAD = 2;
// Everything stays below the level monsters stand on (GROUND_Y), like round 4's ground: marks on the ground
// and feet are never buried by a rock step.
const BASE = GROUND_Y - 0.17, TUFT_TOP = GROUND_Y + 0.2;
const CELL = 5, ROCK_SHARE = 0.4, LANE_MARGIN = 3.2; // a big rock in two of every five 5 x 5 cells; the lane also keeps the crowd rows clear
const TAU = Math.PI * 2;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

// linear albedo. The ground is BROWN earth (director, 2026-12-22): warm against the base's cool steel and against the
// charcoal monsters, which drowned in the earlier grey. Grass
// and moss are dull olive and khaki, never brighter or more saturated than the base.
const DIRT = [lin('#94704c'), lin('#a57f57'), lin('#805f41')]; // mid, sandy, dark
const ROCK = lin('#967a5c'), ROCK_RIM = lin('#866b50');
const MOSS = [lin('#62644c'), lin('#6c6b53'), lin('#5a5d48')];
const GRASS = [lin('#727453'), lin('#7d7a59'), lin('#6a6d4e')], STRAW = lin('#918766');
/** How much life one 64 x 64 tile carries at each density: clusters, lone tufts, lone moss patches. [ops test values] */
export const LIFE = [
  { clusters: 8, tufts: 10, moss: 6 },
  { clusters: 26, tufts: 34, moss: 20 },
  { clusters: 62, tufts: 90, moss: 50 },
];

const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const matte = (c) => paint(c, 1, 0);
const wrap = (v) => ((v % P) + P) % P;

/** An irregular angular outline around (cx, cz): n points, radius R, squashed by `flat` along a random axis. */
function outline(r, cx, cz, R, n, rough, flat) {
  const a0 = r() * TAU, phi = r() * Math.PI, cp = Math.cos(phi), sp = Math.sin(phi), out = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + (r() - 0.5) * 0.7) * TAU) / n, rad = R * (1 - rough * r());
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad * flat;
    out.push([cx + x * cp - z * sp, cz + x * sp + z * cp]);
  }
  return out;
}
const inside = (poly, x, z) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const shrink = (poly, cx, cz, by) => poly.map((p) => { const dx = p[0] - cx, dz = p[1] - cz, l = Math.hypot(dx, dz) || 1, g = Math.min(by, l * 0.6); return [p[0] - (dx / l) * g, p[1] - (dz / l) * g]; });
const moved = (poly, dx, dz) => poly.map((p) => [p[0] + dx, p[1] + dz]);

/** The tile as two meshers: `flat` (dirt, rock steps, moss: only receives shadows) and `life` (stones, grass: casts them). */
function buildTile(life) {
  const r = rng(51015), F = new Mesher(), S = new Mesher();
  /** A face that looks up (whatever order its points come in). */
  const face = (G, pts, P0) => {
    let ny = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; ny += (a[2] - b[2]) * (a[0] + b[0]); }
    G.fan(ny < 0 ? pts.slice().reverse() : pts, P0);
  };
  /** A flat cap from its centre, so an outline with a hollow still fills cleanly. */
  const cap = (G, poly, cx, cz, y, P0) => {
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; face(G, [[cx, y, cz], [a[0], y, a[1]], [b[0], y, b[1]]], P0); }
  };

  // ---- the dirt: one calm sheet; its tone drifts in large soft patches (the noise repeats with the tile)
  const tone = (x, z) => {
    const f = fbm(x / 16, z / 16, 31, 3, P / 16), g = fbm(x / 8 + 3, z / 8, 47, 2, P / 8);
    const c = f < 0.5 ? mix3(DIRT[2], DIRT[0], f * 2) : mix3(DIRT[0], DIRT[1], (f - 0.5) * 2);
    return mul3(c, 0.9 + g * 0.2);
  };
  const n = P / GRID, row = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) row.push(F.v(i * GRID, BASE, j * GRID, 0, 1, 0, matte(tone(i * GRID, j * GRID))));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = row[j * (n + 1) + i]; F.q(a, a + n + 1, a + n + 2, a + 1); }

  // ---- wide shallow rock steps. A step that hangs over the tile's edge is also drawn on the far side, so every
  //      copy of the tile is whole by itself.
  const ledges = [];
  const ledge = (cx, cz, R, y0, h, depth) => {
    const poly = outline(r, cx, cz, R, 6 + Math.floor(r() * 4), 0.26, 0.5 + r() * 0.5), w = 0.14 + r() * 0.2;
    const top = shrink(poly, cx, cz, w), k = 0.92 + r() * 0.16, y1 = y0 + h;
    const cRim = matte(mul3(mix3(ROCK_RIM, tone(cx, cz), 0.35), k)), dip = (r() - 0.35) * 0.03;
    // the top is a few broad facets, each a touch lighter or darker: a slab of rock, not a paper cut-out
    const tops = top.map(() => matte(mul3(mix3(ROCK, tone(cx, cz), 0.35), k * (0.95 + r() * 0.1))));
    for (const dx of [-P, 0, P]) for (const dz of [-P, 0, P]) {
      if (cx + dx + R < 0 || cx + dx - R > P || cz + dz + R < 0 || cz + dz - R > P) continue;
      const t = moved(top, dx, dz), o = moved(poly, dx, dz);
      for (let i = 0; i < t.length; i++) { const a = t[i], b = t[(i + 1) % t.length]; face(F, [[cx + dx, y1 + dip, cz + dz], [a[0], y1, a[1]], [b[0], y1, b[1]]], tops[i]); }
      for (let i = 0; i < o.length; i++) {
        const j = (i + 1) % o.length;
        face(F, [[t[i][0], y1, t[i][1]], [t[j][0], y1, t[j][1]], [o[j][0], y0 - 0.03, o[j][1]], [o[i][0], y0 - 0.03, o[i][1]]], cRim);
      }
      ledges.push({ poly: t, y: y1 });
    }
    // a second, smaller step on top of some
    if (depth < 1 && r() < 0.45) ledge(cx + (r() - 0.5) * R * 0.5, cz + (r() - 0.5) * R * 0.4, R * (0.42 + r() * 0.2), y1, 0.035 + r() * 0.035, depth + 1);
  };
  for (let i = 0; i < 34; i++) ledge(r() * P, r() * P, 2.2 + r() * r() * 4.6, BASE, 0.04 + r() * 0.045, 0);
  const heightAt = (x, z) => {
    let y = BASE;
    for (const l of ledges) if (l.y > y && inside(l.poly, x, z)) y = l.y;
    return y;
  };
  /** The height under a disc of radius R, or null where it would straddle the edge of a step. */
  const level = (x, z, R) => {
    const y = heightAt(x, z);
    for (let i = 0; i < 6; i++) if (Math.abs(heightAt(x + Math.cos(i * 1.047) * R, z + Math.sin(i * 1.047) * R) - y) > 1e-6) return null;
    return y;
  };

  // ---- small loose stones (they pass under the machine)
  for (let i = 0; i < 230; i++) {
    const x = r() * P, z = r() * P, size = 0.05 + r() * r() * 0.16, y = heightAt(x, z);
    const faces = shardFaces(r, size, size * (0.45 + r() * 0.3), size * (0.6 + r() * 0.5), 6, { depth: [0.42, 0.9] });
    const cc = mul3(mix3(ROCK, tone(x, z), 0.3), 0.85 + r() * 0.3);
    S.at(x, y + size * 0.2, z, r() * TAU, () => addFaces(S, faces, null, { paintFn: (nx, ny) => matte(mul3(cc, ny > 0.5 ? 1.12 : ny > -0.1 ? 0.78 : 0.5)) }), (r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
  }

  // ---- scree: beds of flat chips, so the dirt is not one empty fill (no shadows: they are part of the floor)
  const chip = (x, z, R) => {
    x = wrap(x); z = wrap(z);
    const y = heightAt(x, z), poly = outline(r, x, z, R, 4 + Math.floor(r() * 2), 0.4, 0.5 + r() * 0.5), c = mul3(mix3(ROCK, tone(x, z), 0.55), 0.84 + r() * 0.3);
    const tx = (r() - 0.5) * 0.5, tz = (r() - 0.5) * 0.5;
    face(F, poly.map((p) => [p[0], y + 0.012 + R * 0.25 + (p[0] - x) * tx + (p[1] - z) * tz, p[1]]), matte(c));
  };
  for (let i = 0; i < 26; i++) {
    const cx = r() * P, cz = r() * P, R = 1.5 + r() * 3;
    for (let k = 0, nC = 10 + Math.floor(r() * 22); k < nC; k++) { const a = r() * TAU, d = Math.sqrt(r()) * R; chip(cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0.05 + r() * r() * 0.13); }
  }
  for (let i = 0; i < 260; i++) chip(r() * P, r() * P, 0.04 + r() * r() * 0.1);

  // ---- traces of life: the same places at every density, more of them as it goes up
  const L = LIFE[life];
  /** Moss: a few overlapping angular sheets, lighter toward the middle. */
  const moss = (q, x, z, R) => {
    x = wrap(x); z = wrap(z);
    const y = level(x, z, R * 0.8);
    if (y === null) return false;
    const c = MOSS[Math.floor(q() * 3)], k = 0.92 + q() * 0.16, lobes = 2 + Math.floor(q() * 3);
    for (let i = 0; i < lobes; i++) {
      const a = q() * TAU, d = i ? R * (0.35 + q() * 0.45) : 0, lx = x + Math.cos(a) * d, lz = z + Math.sin(a) * d, lr = R * (i ? 0.45 + q() * 0.3 : 0.8);
      if (level(lx, lz, lr * 0.8) !== y) continue;
      cap(F, outline(q, lx, lz, lr, 5 + Math.floor(q() * 3), 0.4, 0.6 + q() * 0.4), lx, lz, y + 0.006 + i * 0.002, matte(mul3(c, k * (0.9 + q() * 0.08))));
    }
    const ix = x + (q() - 0.5) * R * 0.3, iz = z + (q() - 0.5) * R * 0.3;
    cap(F, outline(q, ix, iz, R * 0.5, 5, 0.35, 0.7), ix, iz, y + 0.02, matte(mul3(c, k * 1.08)));
    return true;
  };
  /**
   * Grass: a chunky clump, not blades. A low star-shaped mound of broad facets with a second, smaller star on
   * top; from above it reads as one faceted rosette about half a tile to a tile across.
   */
  const star = (x, y, z, R, h, n, turn, cIn, cOut, q, closed) => {
    const top = [x, Math.min(y + h, TUFT_TOP), z], ring = [];
    for (let i = 0; i < n * 2; i++) {
      const a = turn + (i * Math.PI) / n + (q() - 0.5) * 0.3, rad = i % 2 ? R * (0.5 + q() * 0.16) : R * (0.74 + q() * 0.26);
      ring.push([x + Math.cos(a) * rad, y + (i % 2 ? 0 : 0.035), z + Math.sin(a) * rad]);
    }
    for (let i = 0; i < n * 2; i++) {
      const a = ring[i], b = ring[(i + 1) % (n * 2)], shade = 0.9 + q() * 0.2;
      const pa = matte(mul3(i % 2 ? cIn : cOut, shade)), pb = matte(mul3(i % 2 ? cOut : cIn, shade));
      S.tri(top, b, a, matte(mul3(cIn, shade * 0.92)), pb, pa);
    }
    // the underside closes the shape: it is what throws the clump's shadow
    if (closed) for (let i = 1; i + 1 < n * 2; i++) S.tri(ring[0], ring[i], ring[i + 1], matte(mul3(cIn, 0.5)));
  };
  const tuft = (q, x, z, s) => {
    x = wrap(x); z = wrap(z);
    const y = heightAt(x, z), c = GRASS[Math.floor(q() * 3)], k = 0.9 + q() * 0.2, n = 4 + Math.floor(q() * 3), R = (0.3 + q() * 0.18) * s, turn = q() * TAU;
    const tip = mul3(mix3(c, STRAW, 0.45 + q() * 0.4), k), side = q() * TAU;
    star(x, y, z, R, 0.13 * s, n, turn, mul3(c, k * 0.84), tip, q, true);
    // a smaller lump grown against its side, and a crown on top: the outline is a clump, not a neat star
    star(x + Math.cos(side) * R * 0.7, y, z + Math.sin(side) * R * 0.7, R * (0.5 + q() * 0.2), 0.1 * s, 4, turn + 0.9, mul3(c, k * 0.8), tip, q, false);
    star(x + (q() - 0.5) * R * 0.3, y + 0.06 * s, z + (q() - 0.5) * R * 0.3, R * (0.45 + q() * 0.12), 0.13 * s, 4, turn + 0.5, mul3(c, k), mul3(mix3(c, STRAW, 0.75), k * 1.04), q, false);
  };
  const qt = rng(8102), qm = rng(8103);
  for (let i = 0; i < L.clusters; i++) {
    // a cluster: one or two moss patches with clumps gathered on and around them
    const q = rng(9000 + i), cx = q() * P, cz = q() * P, R = 1.2 + q() * 2.0;
    for (let k = 0, tries = 0, nM = 1 + Math.floor(q() * 2); k < nM && tries < 8; tries++) if (moss(q, cx + (q() - 0.5) * R, cz + (q() - 0.5) * R, 0.6 + q() * 0.8)) k++;
    for (let k = 0, nT = 2 + Math.floor(q() * 5); k < nT; k++) { const a = q() * TAU, d = Math.sqrt(q()) * R; tuft(q, cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0.8 + q() * 0.5); }
  }
  for (let i = 0; i < L.tufts; i++) tuft(qt, qt() * P, qt() * P, 0.8 + qt() * 0.4);
  for (let i = 0, tries = 0; i < L.moss && tries < L.moss * 6; tries++) if (moss(qm, qm() * P, qm() * P, 0.4 + qm() * 0.6)) i++;
  return { flat: F, life: S };
}

/** A big angular rock about one tile across: a cut block, sometimes with a second block fused to it. */
function rockGeometry(seed, twin) {
  const r = rng(seed), R = new Mesher();
  const one = (x, z, hx, hy, hz) => {
    const faces = shardFaces(r, hx, hy, hz, 8, { depth: [0.5, 0.92] });
    R.at(x, hy * 0.72, z, r() * TAU, () => addFaces(R, faces, null, { paintFn: (nx, ny) => matte(mul3(ROCK, ny > 0.55 ? 1.12 : ny > -0.1 ? 0.74 : 0.45)) }), (r() - 0.5) * 0.4, (r() - 0.5) * 0.4);
  };
  one(0, 0, 0.5, 0.36, 0.4);
  if (twin) one(0.34, 0.22, 0.3, 0.24, 0.26);
  return R.geometry({ mat: false });
}

export class WasteGround {
  constructor(mats, scene) {
    this.mats = mats;
    this.scene = scene;
    this.tile = null;
    this.tufts = null;
    this.life = -1;
    this.rocks = [0, 1, 2].map((i) => new Batch(scene, `rock${i}`, rockGeometry(700 + i * 31, i === 1), mats.ground, 96, { cast: true }));
    this.lane = { nx: 2, nz: 0, lo: 0, hi: 0 };
    this.last = { x: 1e9, y: 1e9, cx: 1e9, cy: 1e9, hx: 0 };
  }

  show(on) {
    if (this.tile) this.tile.visible = this.tufts.visible = on;
    for (const b of this.rocks) b.mesh.visible = on;
  }

  sink(y) {
    if (this.tile) this.tile.position.y = this.tufts.position.y = y;
    for (const b of this.rocks) b.mesh.position.y = y;
  }

  /** bounds: the hull's footprint; dir: the travel direction. Big rocks stay out of the lane the hull sweeps. */
  layout(bounds, ground, dir) {
    if (ground.life !== this.life) {
      this.life = ground.life;
      for (const k of ['tile', 'tufts']) if (this[k]) { this.scene.remove(this[k]); this[k].geometry.dispose(); this[k].dispose(); }
      const T = buildTile(this.life);
      const make = (mesher, name, cast) => {
        const o = new THREE.InstancedMesh(mesher.geometry({ mat: false }), cast ? this.mats.grass : this.mats.ground, COLS * ROWS);
        o.name = name;
        o.frustumCulled = false;
        o.receiveShadow = true;
        o.castShadow = cast;
        o.renderOrder = -3; // the ground is drawn first: the ruts are laid over it before anything else is drawn
        this.scene.add(o);
        return o;
      };
      this.tile = make(T.flat, 'wasteTile', false);
      this.tufts = make(T.life, 'wasteLife', true);
      this.last.x = 1e9;
    }
    const nx = -dir.y, nz = dir.x; // across the travel direction
    const v0 = bounds.x0 * nx + bounds.z0 * nz, v1 = bounds.x1 * nx + bounds.z0 * nz, v2 = bounds.x0 * nx + bounds.z1 * nz, v3 = bounds.x1 * nx + bounds.z1 * nz;
    const lo = Math.min(v0, v1, v2, v3), hi = Math.max(v0, v1, v2, v3);
    const ln = this.lane;
    if (nx !== ln.nx || nz !== ln.nz || lo !== ln.lo || hi !== ln.hi) { ln.nx = nx; ln.nz = nz; ln.lo = lo; ln.hi = hi; this.last.x = 1e9; }
  }

  /** offset: how far the machine has moved over the world; camera: where the view looks (machine coordinates). */
  update(offset, camera, half) {
    this.show(true);
    const L = this.last;
    if (offset.x === L.x && offset.y === L.y && camera.x === L.cx && camera.y === L.cy && half.x === L.hx) return; // standing still: nothing to upload
    L.hx = half.x;
    const VIEW_X = Math.min(62, half.x + VIEW_PAD), VIEW_Z = Math.min(30, half.y + VIEW_PAD);
    L.x = offset.x; L.y = offset.y; L.cx = camera.x; L.cy = camera.y;
    // the round-5 camera fits on two copies across; a wider one (the firing range) takes the third
    const cols = VIEW_X * 2 <= P ? 2 : COLS;
    this.tile.count = this.tufts.count = cols * ROWS;
    // the tile: the world slides by -offset under the machine; the copies stay around the view
    const sx = wrap(-offset.x), sz = wrap(-offset.y);
    const ox = sx + Math.floor((camera.x - VIEW_X - sx) / P) * P, oz = sz + Math.floor((camera.y - VIEW_Z - sz) / P) * P;
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < cols; i++) {
      _m.makeTranslation(ox + i * P, 0, oz + j * P);
      this.tile.setMatrixAt(j * cols + i, _m);
      this.tufts.setMatrixAt(j * cols + i, _m);
    }
    this.tile.instanceMatrix.needsUpdate = true;
    this.tufts.instanceMatrix.needsUpdate = true;

    // the big rocks: cells of a lattice fixed to the world, as far as the view reaches
    for (const b of this.rocks) b.begin();
    const wx = camera.x + offset.x, wz = camera.y + offset.y, ln = this.lane;
    const rz = VIEW_Z + 4, rx = VIEW_X + 8;
    for (let cz = Math.floor((wz - rz) / CELL); cz <= Math.floor((wz + rz) / CELL); cz++) for (let cx = Math.floor((wx - rx) / CELL); cx <= Math.floor((wx + rx) / CELL); cx++) {
      if (hash2(cx, cz, 71) >= ROCK_SHARE) continue;
      const size = 0.7 + hash2(cx, cz, 72) ** 2 * 1.4;
      const x = (cx + 0.15 + hash2(cx, cz, 73) * 0.7) * CELL - offset.x, z = (cz + 0.15 + hash2(cx, cz, 74) * 0.7) * CELL - offset.y;
      const v = x * ln.nx + z * ln.nz;
      if (v > ln.lo - LANE_MARGIN - size * 0.6 && v < ln.hi + LANE_MARGIN + size * 0.6) continue; // in the lane: never there
      const k = 0.86 + hash2(cx, cz, 75) * 0.28, warm = (hash2(cx, cz, 76) - 0.5) * 0.1;
      _e.set(0, hash2(cx, cz, 77) * TAU, 0);
      _m.compose(_p.set(x, BASE - 0.03, z), _q.setFromEuler(_e), _s.set(size, size * (0.8 + hash2(cx, cz, 78) * 0.5), size));
      this.rocks[Math.floor(hash2(cx, cz, 79) * 3) % 3].put(_m, _c.setRGB(k * (1 + warm), k, k * (1 - warm)));
    }
    for (const b of this.rocks) b.end();
  }
}
