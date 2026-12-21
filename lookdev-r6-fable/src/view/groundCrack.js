// Round 4's ground, kept as a candidate for a later terrain theme (&ground=crack): broken bedrock. Same big detail size as the settler camp, the opposite form:
// bedrock broken along straight joints into angular slabs and shards, every piece at its own tilt, sharp fracture
// faces dropping into deep crevices, loose shards on top; fully matte and almost colourless (ash grey, dark brown,
// blue-grey). Nothing here is rounded, and nothing is a texture: it is all geometry.
//
// The ground is ONE piece of geometry that repeats every PERIOD tiles along the travel direction; it is drawn
// twice (two instances) and slid by "travel mod PERIOD", so the ground can flow past forever without a rebuild.
import * as THREE from 'three';
import { Mesher, paint, shardFaces, addFaces } from './geo.js';
import { GROUND_Y } from './dims.js';
import { rng, fbm } from '../core/rng.js';

const PERIOD = 40, HALF_W = 40;
const _m = new THREE.Matrix4();

/** Keep the part of a 2D polygon where nx * x + nz * z <= d. */
function clip(poly, nx, nz, d) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const sa = nx * a[0] + nz * a[1] - d, sb = nx * b[0] + nz * b[1] - d;
    if (sa <= 0) out.push(a);
    if ((sa < 0 && sb > 0) || (sa > 0 && sb < 0)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const area = (poly) => {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return Math.abs(s) / 2;
};
/**
 * A family of parallel joint lines n . p = d at irregular spacing (s0..s1 tiles). The offsets repeat exactly
 * with the ground's period along the travel direction, so the pattern tiles without a seam.
 */
function strips(r, angle, period, x0, x1, s0, s1) {
  const n = [Math.cos(angle), Math.sin(angle)], P = Math.abs(n[1]) * period, base = [];
  let d = 0;
  while (d < P) { base.push(d); d += s0 + r() * r() * (s1 - s0); }
  for (let i = 0; i < base.length; i++) base[i] *= P / d; // the last gap closes the period exactly
  let lo = 1e9, hi = -1e9;
  for (const x of [x0, x1]) for (const z of [-12, period + 12]) { const v = n[0] * x + n[1] * z; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const out = [];
  for (let m = Math.floor(lo / P) - 1; m <= Math.ceil(hi / P) + 1; m++) for (const b of base) { const v = b + m * P; if (v >= lo - s1 && v <= hi + s1) out.push(v); }
  return { n, d: out.sort((a, b) => a - b) };
}
const centroid = (poly) => {
  let x = 0, z = 0;
  for (const p of poly) { x += p[0]; z += p[1]; }
  return [x / poly.length, z / poly.length];
};

export class CrackGround {
  constructor(mats, scene) {
    this.mats = mats;
    this.scene = scene;
    this.plates = null;
    this.rocks = null;
    this.key = '';
    this.triangles = 0;
  }

  show(on) { if (this.plates) this.plates.visible = on; if (this.rocks) this.rocks.visible = on; }
  sink(y) { if (this.plates) this.plates.position.y = y; if (this.rocks) this.rocks.position.y = y; }

  /** Build for a base standing between x0 and x1 (with its tracks): the lane it drives in stays free of rocks. */
  layout(bounds, tracks) {
    let lx0 = bounds.x0, lx1 = bounds.x1;
    for (const t of tracks) { lx0 = Math.min(lx0, t.x0); lx1 = Math.max(lx1, t.x1); }
    const key = `${lx0},${lx1}`;
    if (key === this.key) return;
    this.key = key;
    for (const k of ['plates', 'rocks']) if (this[k]) { this.scene.remove(this[k]); this[k].geometry.dispose(); }
    const mid = (lx0 + lx1) / 2, X0 = mid - HALF_W, X1 = mid + HALF_W;
    const r = rng(90210), G = new Mesher(), R = new Mesher();
    // colour: three families at very low saturation, in large patches
    const tint = (x, z, v) => {
      const f = fbm(x * 0.1, z * 0.1, 31, 3, 0, PERIOD * 0.1), g = fbm(x * 0.075 + 9, z * 0.075, 47, 2, 0, PERIOD * 0.075);
      const base = 0.085 + f * 0.085 + v * 0.05;
      const warm = (g - 0.5) * 0.16; // > 0 dark brown, < 0 blue-grey, around 0 ash
      return [base * (1 + warm), base, base * (1 - warm * 1.2)];
    };
    const floor = GROUND_Y - 0.3;
    /** One piece of rock: a tilted top and fracture faces that drop into the cracks around it. */
    const plate = (poly, yb, sx, sz, col) => {
      if (poly.length < 3) return;
      const c = centroid(poly), y = (p) => yb + sx * (p[0] - c[0]) + sz * (p[1] - c[1]);
      const top = paint(col, 1, 0), side = paint([col[0] * 0.4, col[1] * 0.4, col[2] * 0.43], 1, 0);
      let pts = poly.map((p) => [p[0], y(p), p[1]]);
      // order the top so that it faces up
      let ny = 0;
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; ny += (a[2] - b[2]) * (a[0] + b[0]); }
      if (ny < 0) pts = pts.reverse();
      G.fan(pts, top);
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        // fracture face down into the crack, leaning out a little
        const ox = (a[0] + b[0]) / 2 - c[0], oz = (a[2] + b[2]) / 2 - c[1], ol = Math.hypot(ox, oz) || 1, k = 0.04;
        G.fan([b, a, [a[0] + (ox / ol) * k, floor, a[2] + (oz / ol) * k], [b[0] + (ox / ol) * k, floor, b[2] + (oz / ol) * k]], side);
      }
    };
    const inset = (poly, gap) => {
      const c = centroid(poly);
      return poly.map((p) => { const dx = p[0] - c[0], dz = p[1] - c[1], l = Math.hypot(dx, dz) || 1, g = Math.min(gap, l * 0.4); return [p[0] - (dx / l) * g, p[1] - (dz / l) * g]; });
    };
    const leaf = (poly, yb, col) => {
      const c = centroid(poly);
      let rad = 0;
      for (const p of poly) rad = Math.max(rad, Math.hypot(p[0] - c[0], p[1] - c[1]));
      // every piece lies at its own tilt, so the weak sun catches each face differently (never above the track tops)
      const lim = Math.min(0.24, 0.085 / Math.max(rad, 0.2)), k = 0.86 + r() * 0.3;
      plate(inset(poly, 0.012 + r() * r() * 0.05), yb, (r() - 0.5) * 2 * lim, (r() - 0.5) * 2 * lim, [col[0] * k, col[1] * k, col[2] * k]);
    };
    // Bedrock breaks along joints: long straight parallel lines in a few fixed directions.
    const JOINT = [0.36, 1.42, 2.5];
    const shatter = (poly, target, yb, depth, col) => {
      if (poly.length < 3) return;
      const A = area(poly);
      if (A < 0.015) return;
      if (A <= target || depth > 7) { leaf(poly, yb, col); return; }
      const a = JOINT[Math.floor(r() * 3)] + (r() - 0.5) * 0.34, nx2 = Math.cos(a), nz2 = Math.sin(a);
      let lo = 1e9, hi = -1e9;
      for (const p of poly) { const v = nx2 * p[0] + nz2 * p[1]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const d = lo + (hi - lo) * (0.28 + r() * 0.44), step = (r() - 0.5) * 0.11;
      shatter(clip(poly, nx2, nz2, d), target, yb + step, depth + 1, col);
      shatter(clip(poly, -nx2, -nz2, -d), target, yb - step * 0.6, depth + 1, col);
    };
    const A = strips(r, JOINT[0], PERIOD, X0, X1, 2.2, 7.5), B = strips(r, JOINT[1], PERIOD, X0, X1, 1.8, 6);
    const det = A.n[0] * B.n[1] - A.n[1] * B.n[0];
    const cross = (da, db) => [(da * B.n[1] - db * A.n[1]) / det, (A.n[0] * db - B.n[0] * da) / det];
    for (let i = 0; i + 1 < A.d.length; i++) for (let j = 0; j + 1 < B.d.length; j++) {
      let poly = [cross(A.d[i], B.d[j]), cross(A.d[i + 1], B.d[j]), cross(A.d[i + 1], B.d[j + 1]), cross(A.d[i], B.d[j + 1])];
      const s = centroid(poly);
      // the pattern repeats along the travel direction: each block belongs to exactly one period
      if (s[1] < 0 || s[1] >= PERIOD || s[0] < X0 - 4 || s[0] > X1 + 4) continue;
      poly = inset(poly, 0.02 + r() * 0.07); // the joints themselves are the wide crevices
      const col = tint(s[0], s[1], r());
      const yb = GROUND_Y - 0.06 + (fbm(s[0] * 0.2, s[1] * 0.2, 5, 2, 0, PERIOD * 0.2) - 0.5) * 0.07;
      // some blocks stay whole slabs, some are shattered into shards
      const u = r(), target = u < 0.22 ? 30 : u < 0.82 ? 1.4 + r() * 4.5 : 0.45 + r() * 0.7;
      shatter(poly, target, yb, 0, col);
      // loose shards: small ones anywhere, bigger rocks only away from the lane the machine drives in
      const shard = (x, z, size, squat) => {
        const faces = shardFaces(r, size, size * squat, size * (0.6 + r() * 0.6), 7, { depth: [0.42, 0.92] });
        const cc = tint(x, z, r()), k = 0.8 + r() * 0.5, ry = r() * 6.28, rx = (r() - 0.5) * 0.5, rz = (r() - 0.5) * 0.5;
        R.at(x, yb + size * squat * 0.5, z, ry, () => addFaces(R, faces, null, {
          paintFn: (nx3, ny3) => { const q = k * (ny3 > 0.5 ? 1.15 : ny3 > -0.1 ? 0.72 : 0.4); return paint([cc[0] * q, cc[1] * q, cc[2] * q], 1, 0); },
        }), rx, rz);
      };
      const at = () => { const f = r(), g = r(), h = r(); const w = [f, g * (1 - f), (1 - f) * (1 - g) * h, (1 - f) * (1 - g) * (1 - h)]; return [poly[0][0] * w[0] + poly[1][0] * w[1] + poly[2][0] * w[2] + poly[3][0] * w[3], poly[0][1] * w[0] + poly[1][1] * w[1] + poly[2][1] * w[2] + poly[3][1] * w[3]]; };
      const size = area(poly);
      for (let k = 0, n = Math.floor(size * 0.22 * r() * 2); k < n; k++) { const q = at(); shard(q[0], q[1], 0.05 + r() * 0.1, 0.5 + r() * 0.3); }
      for (let k = 0, n = Math.floor(size * 0.05 + r()); k < n; k++) {
        const q = at(), off = Math.max(lx0 - q[0], q[0] - lx1); // distance outside the lane (negative inside)
        if (off > 1.6 && r() < 0.45) shard(q[0], q[1], 0.2 + r() * 0.24, 0.45 + r() * 0.25);
        else if (off > 11 && r() < 0.3) shard(q[0], q[1], 0.6 + r() * 0.6, 0.5 + r() * 0.35);
      }
    }
    // the bottom of the cracks: near black
    G.plane(mid, GROUND_Y - 0.28, PERIOD / 2, HALF_W * 2 + 8, PERIOD, paint([0.006, 0.006, 0.007], 1, 0));
    const make = (mesher, name, cast) => {
      const o = new THREE.InstancedMesh(mesher.geometry({ mat: false }), this.mats.ground, 2);
      o.name = name;
      o.frustumCulled = false;
      o.receiveShadow = true;
      o.castShadow = cast;
      o.renderOrder = name === 'groundPlates' ? -3 : 0; // the ruts are laid over the plates, never over the rocks
      this.scene.add(o);
      return o;
    };
    this.plates = make(G, 'groundPlates', true);
    this.rocks = make(R, 'groundRocks', true);
    this.triangles = (G.triangles + R.triangles) * 2;
    this.offset = 1e9;
  }

  /** Slide the ground: offset is how far the machine has moved over the world; camera is where the view looks. */
  update(offset, camera, half) {
    this.show(true);
    const travel = -offset.y, zView = camera.y; // this ground only repeats along z: sideways travel is not shown
    const s = ((travel % PERIOD) + PERIOD) % PERIOD;
    const n0 = Math.floor((zView - Math.min(38, half.y + 5) - s) / PERIOD);
    const off = s + n0 * PERIOD;
    if (off === this.offset) return; // standing still: nothing to upload
    this.offset = off;
    this.slide(this.plates, off);
    this.slide(this.rocks, off);
  }

  slide(o, off) {
    o.setMatrixAt(0, _m.makeTranslation(0, 0, off));
    o.setMatrixAt(1, _m.makeTranslation(0, 0, off + PERIOD));
    o.instanceMatrix.needsUpdate = true;
  }
}
