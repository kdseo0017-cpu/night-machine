// Geometry kit. A "Mesher" collects simple solids into ONE mesh, so a whole layer of the world is one draw call.
//
// Round 4 grammar (docs/ART_DIRECTION.md, section 2):
//   - settler solids are chunky boxes and cylinders whose edges carry ONE fixed bevel, 0.07 tile in world units,
//     clamped to 30 % of the shortest side on thin or tiny parts;
//   - the bevel is a single chamfer whose vertices keep the normals of the flat faces next to it, so light rolls
//     over it like over a rounded edge (that is where the edge highlights come from);
//   - there are no textures: every vertex carries a colour and a "paint" (roughness, metalness, glow share).
//   - hostile shapes use tri() / fan(): flat facets with their own normals, nothing rounded.
//
// Look kit additions: a vertex also knows which moving part it belongs to (part()), which light of its thing it
// glows with (paint.g) and which of the thing's own colours it takes (paint.t). rig.js turns these into motion.
import * as THREE from 'three';

export const BEVEL = 0.07;
/** The bevel rule: min(fixed radius, 30 % of the shortest side). */
export const bevelOf = (a, b, c) => Math.min(BEVEL, 0.3 * Math.min(a, b, c));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3();
const _v = new THREE.Vector3(), _nv = new THREE.Vector3(), _nm = new THREE.Matrix3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/** sRGB hex -> linear [r, g, b], optionally scaled (values over 1 glow through the bloom). */
export function lin(hex, k = 1) {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
}

/**
 * A paint: colour plus how the surface answers light.
 *   r = roughness, m = metalness, g = glow channel (0 = none), t = tint channel (0 = the tint of the whole thing)
 */
export function paint(hex, r = 0.6, m = 0, g = 0, t = 0) {
  return { c: Array.isArray(hex) ? hex : lin(hex), r, m, g, t };
}
/** A glowing paint: its colour times the level of glow channel ch; dark glass while the level is 0. */
export const glowPaint = (hex, k, ch, t = 0) => ({ c: lin(hex, k), r: 0.3, m: 0, g: ch, t });
/** A paint that takes the thing's own colour number t (a scarf, a blanket); hex only shades it. */
export const tintPaint = (t, k = 1, r = 0.85, m = 0) => ({ c: [k, k, k], r, m, g: 0, t });
/** The same paint, lighter or darker. */
export const tone = (p, k) => ({ c: [p.c[0] * k, p.c[1] * k, p.c[2] * k], r: p.r, m: p.m, g: p.g, t: p.t || 0 });
export const mixPaint = (a, b, t) => ({ c: [a.c[0] + (b.c[0] - a.c[0]) * t, a.c[1] + (b.c[1] - a.c[1]) * t, a.c[2] + (b.c[2] - a.c[2]) * t], r: a.r + (b.r - a.r) * t, m: a.m + (b.m - a.m) * t, g: a.g, t: a.t || 0 });
/** Paint for unlit glowing meshes: only the colour is used. */
export const glow = (hex, k = 1) => ({ c: lin(hex, k), r: 1, m: 0, g: 0, t: 0 });

export class Mesher {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.mt = [];
    this.x = []; // optional extra float per vertex (emitters: channel / distance)
    this.idx = [];
    this.mat = new THREE.Matrix4();
    this.stack = [];
    this.extra = 0;
    this.extra2 = 0;
    this.bn = []; // the moving part every vertex belongs to (0 = the body that stands still)
    this.bone = 0;
    this.bones = [{ name: 'base', x: 0, y: 0, z: 0, parent: -1 }];
  }

  /**
   * A moving part. Everything fn adds is modelled in place (where it sits at rest) and turns about the pivot (x, y, z).
   * parent: the name of the part it hangs on. Calling part() again with the same name adds to that part.
   */
  part(name, x, y, z, fn, parent = null) {
    let i = this.bones.findIndex((b) => b.name === name);
    if (i < 0) { i = this.bones.length; this.bones.push({ name, x, y, z, parent: parent ? this.bones.findIndex((b) => b.name === parent) : 0 }); }
    const was = this.bone;
    this.bone = i;
    fn(this);
    this.bone = was;
    return this;
  }
  get vertexCount() { return this.p.length / 3; }
  get empty() { return this.idx.length === 0; }
  get triangles() { return this.idx.length / 3; }

  /** Run fn with a local frame: translate, then rotate (y, then x, then z), then scale. */
  at(x, y, z, rotY, fn, rotX = 0, rotZ = 0, scale = 1) {
    this.stack.push(this.mat.clone());
    _e.set(rotX, rotY, rotZ, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_t.set(x, y, z), _q, _s.set(scale, scale, scale));
    this.mat.multiply(_m);
    fn();
    this.mat.copy(this.stack.pop());
    return this;
  }

  /** One vertex; returns its index. */
  v(x, y, z, nx, ny, nz, P) {
    if (this.stack.length === 0) {
      // Outside of every frame of at(): as it is.
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      this.p.push(x, y, z);
      this.n.push(nx / l, ny / l, nz / l);
    } else {
      _v.set(x, y, z).applyMatrix4(this.mat);
      _nm.setFromMatrix4(this.mat);
      _nv.set(nx, ny, nz).applyMatrix3(_nm).normalize();
      this.p.push(_v.x, _v.y, _v.z);
      this.n.push(_nv.x, _nv.y, _nv.z);
    }
    this.c.push(P.c[0], P.c[1], P.c[2]);
    this.mt.push(P.r, P.m, P.g || 0, P.t || 0);
    this.bn.push(this.bone);
    this.x.push(this.extra, this.extra2);
    return this.p.length / 3 - 1;
  }
  q(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  t(a, b, c) { this.idx.push(a, b, c); }

  /** Flat quad from four corners (counter-clockwise seen from the front) with one normal. */
  quad(a, b, c, d, nrm, P) {
    const i0 = this.v(a[0], a[1], a[2], nrm[0], nrm[1], nrm[2], P);
    this.v(b[0], b[1], b[2], nrm[0], nrm[1], nrm[2], P);
    this.v(c[0], c[1], c[2], nrm[0], nrm[1], nrm[2], P);
    this.v(d[0], d[1], d[2], nrm[0], nrm[1], nrm[2], P);
    this.q(i0, i0 + 1, i0 + 2, i0 + 3);
    return this;
  }

  /** Flat facet with its own normal, from the winding a -> b -> c (hostile shapes: nothing is smoothed). */
  tri(a, b, c, P, Pb = P, Pc = P) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    _c.crossVectors(_a, _b);
    if (_c.lengthSq() < 1e-14) return this;
    _c.normalize();
    const i0 = this.v(a[0], a[1], a[2], _c.x, _c.y, _c.z, P);
    this.v(b[0], b[1], b[2], _c.x, _c.y, _c.z, Pb);
    this.v(c[0], c[1], c[2], _c.x, _c.y, _c.z, Pc);
    this.t(i0, i0 + 1, i0 + 2);
    return this;
  }
  /** Flat convex polygon (list of points in order), one normal. */
  fan(pts, P) {
    if (pts.length < 3) return this;
    // Newell normal: robust for slightly non-planar polygons
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    const i0 = this.vertexCount;
    for (const p of pts) this.v(p[0], p[1], p[2], nx / l, ny / l, nz / l, P);
    for (let i = 1; i + 1 < pts.length; i++) this.t(i0, i0 + i, i0 + i + 1);
    return this;
  }

  /**
   * Chunky box centred on (cx, cy, cz): the four top edges and the four upright edges are bevelled by the rule.
   *   o.bevel   override the bevel size (0 = sharp box)
   *   o.top     paint for the top face;  o.side: paint for the sides
   *   o.bottom  also close the underside (parts that are seen from below or held in the air)
   */
  box(cx, cy, cz, sx, sy, sz, P, o = {}) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    let b = o.bevel ?? bevelOf(sx, sy, sz);
    b = Math.max(0, Math.min(b, hx - 1e-4, hz - 1e-4, sy - 1e-4));
    const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz, yb = y1 - b;
    const PT = o.top || P, PS = o.side || P;
    const V = (x, y, z, nx, ny, nz, p) => this.v(x, y, z, nx, ny, nz, p);
    const t0 = V(x0 + b, y1, z1 - b, 0, 1, 0, PT), t1 = V(x1 - b, y1, z1 - b, 0, 1, 0, PT), t2 = V(x1 - b, y1, z0 + b, 0, 1, 0, PT), t3 = V(x0 + b, y1, z0 + b, 0, 1, 0, PT);
    this.q(t0, t1, t2, t3);
    const s0 = V(x0 + b, y0, z1, 0, 0, 1, PS), s1 = V(x1 - b, y0, z1, 0, 0, 1, PS), s2 = V(x1 - b, yb, z1, 0, 0, 1, PS), s3 = V(x0 + b, yb, z1, 0, 0, 1, PS);
    const m0 = V(x1 - b, y0, z0, 0, 0, -1, PS), m1 = V(x0 + b, y0, z0, 0, 0, -1, PS), m2 = V(x0 + b, yb, z0, 0, 0, -1, PS), m3 = V(x1 - b, yb, z0, 0, 0, -1, PS);
    const e0 = V(x1, y0, z1 - b, 1, 0, 0, PS), e1 = V(x1, y0, z0 + b, 1, 0, 0, PS), e2 = V(x1, yb, z0 + b, 1, 0, 0, PS), e3 = V(x1, yb, z1 - b, 1, 0, 0, PS);
    const w0 = V(x0, y0, z0 + b, -1, 0, 0, PS), w1 = V(x0, y0, z1 - b, -1, 0, 0, PS), w2 = V(x0, yb, z1 - b, -1, 0, 0, PS), w3 = V(x0, yb, z0 + b, -1, 0, 0, PS);
    this.q(s0, s1, s2, s3); this.q(m0, m1, m2, m3); this.q(e0, e1, e2, e3); this.q(w0, w1, w2, w3);
    if (b > 1e-4) {
      // bevels reuse the face vertices, so their normals blend from one face to the next
      this.q(s3, s2, t1, t0); this.q(m3, m2, t3, t2); this.q(e3, e2, t2, t1); this.q(w3, w2, t0, t3);
      this.q(s1, e0, e3, s2); this.q(e1, m0, m3, e2); this.q(m1, w0, w3, m2); this.q(w1, s0, s3, w2);
      this.t(s2, e3, t1); this.t(e2, m3, t2); this.t(m2, w3, t3); this.t(w2, s3, t0);
    }
    if (o.bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], PS);
    return this;
  }

  /** Flat horizontal rectangle at height y (marks, thin inlays). */
  plane(cx, y, cz, sx, sz, P) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], P);
  }

  /**
   * Cylinder / cone / prism. axis 'y' (default) stands up; 'x' and 'z' lie down. r2 = radius at the far end.
   *   o.bevel   chamfer of the far rim (default: the bevel rule; 0 = sharp)
   *   o.top     paint of the far cap;  o.cap: false leaves it open;  o.capStart closes the near end
   */
  cyl(cx, cy, cz, r, h, seg, P, o = {}) {
    const r2 = o.r2 ?? r, axis = o.axis || 'y', turn = o.turn || 0, cap = o.cap !== false, PT = o.top || P;
    let b = cap && r2 > 0.002 ? (o.bevel ?? bevelOf(r2 * 2, h, r2 * 2)) : 0;
    b = Math.max(0, Math.min(b, r2 * 0.6, h * 0.6));
    const pos = (a, rr, tt) => {
      const ca = Math.cos(a) * rr, sa = Math.sin(a) * rr, d = (tt - 0.5) * h;
      if (axis === 'y') return [cx + ca, cy + d, cz + sa];
      if (axis === 'x') return [cx + d, cy + ca, cz + sa];
      return [cx + sa, cy + ca, cz + d];
    };
    const nrm = (a, slope) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      if (axis === 'y') return [ca, slope, sa];
      if (axis === 'x') return [slope, ca, sa];
      return [sa, ca, slope];
    };
    const up = axis === 'y' ? [0, 1, 0] : axis === 'x' ? [1, 0, 0] : [0, 0, 1];
    const flip = axis !== 'x';
    const slope = (r - r2) / h, tb = 1 - b / h;
    const smooth = o.smooth !== false && seg > 6;
    const ring = (rr, tt, n, p) => {
      const out = [];
      for (let i = 0; i <= seg; i++) {
        const a = turn + (i / seg) * Math.PI * 2;
        const P3 = pos(a, rr, tt), N = n || nrm(a, slope);
        out.push(this.v(P3[0], P3[1], P3[2], N[0], N[1], N[2], p));
      }
      return out;
    };
    const band = (A, B) => { for (let i = 0; i < seg; i++) { if (flip) this.q(A[i + 1], A[i], B[i], B[i + 1]); else this.q(A[i], A[i + 1], B[i + 1], B[i]); } };
    if (smooth) {
      const A = ring(r, 0, null, P), B = ring(r2, tb, null, P);
      band(A, B);
      if (cap && r2 > 0.002) {
        const C = ring(r2 - b, 1, up, PT);
        if (b > 1e-4) band(B, C);
        const T = pos(0, 0, 1), ci = this.v(T[0], T[1], T[2], up[0], up[1], up[2], PT);
        for (let i = 0; i < seg; i++) { if (flip) this.t(ci, C[i + 1], C[i]); else this.t(ci, C[i], C[i + 1]); }
      }
    } else {
      // prism: every side is its own flat face, the rim chamfer blends side -> top
      const cRing = cap && r2 > 0.002 ? ring(r2 - b, 1, up, PT) : null;
      for (let i = 0; i < seg; i++) {
        const a0 = turn + (i / seg) * Math.PI * 2, a1 = turn + ((i + 1) / seg) * Math.PI * 2, N = nrm((a0 + a1) / 2, slope);
        const A = pos(a0, r, 0), B = pos(a1, r, 0), C = pos(a1, r2, tb), D = pos(a0, r2, tb);
        const iA = this.v(A[0], A[1], A[2], N[0], N[1], N[2], P), iB = this.v(B[0], B[1], B[2], N[0], N[1], N[2], P);
        const iC = this.v(C[0], C[1], C[2], N[0], N[1], N[2], P), iD = this.v(D[0], D[1], D[2], N[0], N[1], N[2], P);
        if (flip) this.q(iB, iA, iD, iC); else this.q(iA, iB, iC, iD);
        if (cRing && b > 1e-4) { if (flip) this.q(iC, iD, cRing[i], cRing[i + 1]); else this.q(iD, iC, cRing[i + 1], cRing[i]); }
      }
      if (cRing) {
        const T = pos(0, 0, 1), ci = this.v(T[0], T[1], T[2], up[0], up[1], up[2], PT);
        for (let i = 0; i < seg; i++) { if (flip) this.t(ci, cRing[i + 1], cRing[i]); else this.t(ci, cRing[i], cRing[i + 1]); }
      }
    }
    if (o.capStart && r > 0.002) {
      const dn = [-up[0], -up[1], -up[2]], S = ring(r, 0, dn, P);
      const T = pos(0, 0, 0), ci = this.v(T[0], T[1], T[2], dn[0], dn[1], dn[2], P);
      for (let i = 0; i < seg; i++) { if (flip) this.t(ci, S[i], S[i + 1]); else this.t(ci, S[i + 1], S[i]); }
    }
    return this;
  }

  /** Smooth ellipsoid (or dome when half = true: only the upper half). o.paintFn(nx, ny, nz) may pick a paint per vertex. */
  ball(cx, cy, cz, rx, ry, rz, P, o = {}) {
    const seg = o.seg || 10, rings = o.rings || 6, half = !!o.half;
    const k0 = this.vertexCount;
    const vmax = half ? Math.PI / 2 : Math.PI;
    for (let j = 0; j <= rings; j++) {
      const th = (j / rings) * vmax; // 0 = top
      for (let i = 0; i <= seg; i++) {
        const ph = (i / seg) * Math.PI * 2;
        const nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph);
        const p = o.paintFn ? o.paintFn(nx, ny, nz) : P;
        this.v(cx + nx * rx, cy + ny * ry, cz + nz * rz, nx / rx, ny / ry, nz / rz, p);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = k0 + j * (seg + 1) + i, b = a + seg + 1;
      this.idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    return this;
  }

  /**
   * Upright prism over a convex outline poly = [[x, z], ...] (any winding), from y0 to y1, its top rim cut by the bevel rule.
   *   o.bevel, o.top, o.side as for box();  o.drop: how far the rim goes down (default = bevel)
   *   o.flat: the rim is made of flat facets (as the wall blocks have) instead of rolling over;  o.foot: paint at the bottom
   */
  prism(poly, y0, y1, P, o = {}) {
    let area = 0;
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const pts = area > 0 ? poly.slice().reverse() : poly, n = pts.length; // reversed z axis: this order faces up
    let small = 1e9;
    const N = pts.map((a, i) => { const b = pts[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1e-6; small = Math.min(small, l); return [-dz / l, dx / l]; });
    const wide = Math.abs(area) / 2 / Math.max(...pts.map((a) => Math.max(...pts.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1]))))); // a rough width
    let b = o.bevel ?? Math.min(BEVEL, 0.3 * Math.min(wide, y1 - y0));
    b = Math.max(0, Math.min(b, wide * 0.45));
    const drop = Math.min(o.drop ?? b, (y1 - y0) * 0.9), yb = y1 - drop, PT = o.top || P, PS = o.side || P, PF = o.foot || PS, PR = o.rim || PT;
    const inn = pts.map((p, i) => {
      const a = N[(i + n - 1) % n], c = N[i], k = 1 + a[0] * c[0] + a[1] * c[1], m = Math.min(2.2, 1 / Math.max(k, 0.2));
      return [p[0] - (a[0] + c[0]) * b * m, p[1] - (a[1] + c[1]) * b * m];
    });
    const top = inn.map((p) => this.v(p[0], y1, p[1], 0, 1, 0, PT));
    for (let i = 1; i + 1 < n; i++) this.t(top[0], top[i], top[i + 1]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = pts[i], c = pts[j], nx = -N[i][0], nz = -N[i][1], ox = -nx, oz = -nz;
      const s0 = this.v(a[0], y0, a[1], ox, 0, oz, PF), s1 = this.v(c[0], y0, c[1], ox, 0, oz, PF), s2 = this.v(c[0], yb, c[1], ox, 0, oz, PS), s3 = this.v(a[0], yb, a[1], ox, 0, oz, PS);
      this.q(s0, s1, s2, s3);
      if (b < 1e-4) continue;
      if (o.flat) {
        const l = Math.hypot(b, drop) || 1, ny = b / l, nh = drop / l;
        const r0 = this.v(a[0], yb, a[1], ox * nh, ny, oz * nh, PR), r1 = this.v(c[0], yb, c[1], ox * nh, ny, oz * nh, PR), r2 = this.v(inn[j][0], y1, inn[j][1], ox * nh, ny, oz * nh, PR), r3 = this.v(inn[i][0], y1, inn[i][1], ox * nh, ny, oz * nh, PR);
        this.q(r0, r1, r2, r3);
      } else this.q(s3, s2, top[j], top[i]);
    }
    return this;
  }

  /**
   * A turned solid about the y axis: profile = [[radius, y], ...] from the bottom to the top. A third entry 1 makes that
   * point a hard edge. o.top paints everything above o.topY; o.paintFn(i) picks a paint per profile step.
   */
  lathe(cx, cy, cz, profile, seg, P, o = {}) {
    const turn = o.turn || 0, rows = [];
    const slope = (i) => { const a = profile[i], b = profile[i + 1], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1e-6; return [dy / l, -dr / l]; };
    for (let i = 0; i + 1 < profile.length; i++) {
      const p = o.paintFn ? o.paintFn(i) : P, here = slope(i);
      const ends = [[i, i > 0 && !profile[i][2] ? slope(i - 1) : null], [i + 1, i + 2 < profile.length && !profile[i + 1][2] ? slope(i + 1) : null]];
      const pair = ends.map(([k, other]) => {
        const nr = here[0] + (other ? other[0] : 0), ny = here[1] + (other ? other[1] : 0), row = [];
        for (let s = 0; s <= seg; s++) { const a = turn + (s / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); row.push(this.v(cx + ca * profile[k][0], cy + profile[k][1], cz + sa * profile[k][0], ca * nr, ny, sa * nr, p)); }
        return row;
      });
      rows.push(pair);
      for (let s = 0; s < seg; s++) {
        if (profile[i][0] > 1e-5) this.t(pair[0][s + 1], pair[0][s], pair[1][s]);
        if (profile[i + 1][0] > 1e-5) this.t(pair[0][s + 1], pair[1][s], pair[1][s + 1]);
      }
    }
    return this;
  }

  /**
   * A smooth tube along points = [[x, y, z, radius], ...] with rounded ends (arms, tails, hoses, canes).
   * o.flatY squashes it in height; o.paintFn(i, up) picks a paint per ring and by how far the normal looks up.
   */
  tube(points, seg, P, o = {}) {
    const n = points.length, fy = o.flatY ?? 1, rows = [];
    const dir = (i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)]; _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); return [_a.x, _a.y, _a.z]; };
    const ring = (c, r, d, lean) => {
      _a.set(d[0], d[1], d[2]);
      _b.set(0, 1, 0); if (Math.abs(_a.y) > 0.9) _b.set(1, 0, 0);
      _c.crossVectors(_a, _b).normalize(); _b.crossVectors(_c, _a).normalize();
      const ux = _c.x, uy = _c.y, uz = _c.z, vx = _b.x, vy = _b.y, vz = _b.z, row = [];
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), nx = ux * ca + vx * sa, ny = uy * ca + vy * sa, nz = uz * ca + vz * sa;
        const p = o.paintFn ? o.paintFn(rows.length, ny) : P;
        row.push(this.v(c[0] + nx * r, c[1] + ny * r * fy, c[2] + nz * r, nx + d[0] * lean, ny + d[1] * lean, nz + d[2] * lean, p));
      }
      rows.push(row);
    };
    const end = (i, sgn) => { const c = points[i], d = dir(i), r = c[3]; for (const [k, f] of sgn < 0 ? [[0.98, 0.18], [0.7, 0.7]] : [[0.7, 0.7], [0.98, 0.18]]) ring([c[0] + d[0] * sgn * r * k, c[1] + d[1] * sgn * r * k * fy, c[2] + d[2] * sgn * r * k], r * f, d, sgn * (k > 0.9 ? 4 : 1)); };
    if (o.cap !== false) end(0, -1);
    for (let i = 0; i < n; i++) ring(points[i], points[i][3], dir(i), 0);
    if (o.cap !== false) end(n - 1, 1);
    for (let i = 0; i + 1 < rows.length; i++) for (let s = 0; s < seg; s++) this.q(rows[i][s], rows[i + 1][s], rows[i + 1][s + 1], rows[i][s + 1]);
    return this;
  }

  merge(other) {
    const off = this.vertexCount;
    for (const v of other.p) this.p.push(v);
    for (const v of other.n) this.n.push(v);
    for (const v of other.c) this.c.push(v);
    for (const v of other.mt) this.mt.push(v);
    for (const v of other.x) this.x.push(v);
    for (const v of other.bn) this.bn.push(v);
    for (const i of other.idx) this.idx.push(i + off);
    return this;
  }

  /** attrs: which per-vertex data the material needs. */
  geometry({ colors = true, mat = true, extra = false, normals = true, bones = false } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (mat) g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mt, 4));
    if (extra) g.setAttribute('aX', new THREE.Float32BufferAttribute(this.x, 2));
    if (bones) g.setAttribute('aBone', new THREE.BufferAttribute(new Uint8Array(this.bn), 1));
    g.setIndex(this.idx);
    return g;
  }
}

// ---------------------------------------------------------------------------------------------------- shards
// Hostile shapes are convex polyhedra cut out of a box by random planes: flat fracture faces, sharp ridges.

/** Faces (each a list of [x, y, z]) of an axis-aligned box. */
export function boxFaces(hx, hy, hz) {
  const p = (x, y, z) => [x * hx, y * hy, z * hz];
  return [
    [p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], // top
    [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], // bottom
    [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], // +z
    [p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1)], // -z
    [p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1)], // +x
    [p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1)], // -x
  ];
}

/** Cut a convex polyhedron by the plane n . p = d, keeping the side n . p <= d. Returns the new face list. */
export function cutFaces(faces, n, d) {
  const out = [], cutPts = [];
  const side = (p) => n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - d;
  for (const f of faces) {
    const kept = [];
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length], sa = side(a), sb = side(b);
      if (sa <= 0) kept.push(a);
      if ((sa < 0 && sb > 0) || (sa > 0 && sb < 0)) {
        const t = sa / (sa - sb), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        kept.push(p);
        cutPts.push(p);
      }
    }
    if (kept.length >= 3) out.push(kept);
  }
  if (cutPts.length >= 3) {
    // the cap: order the cut points around their centre
    const c = [0, 0, 0];
    for (const p of cutPts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
    c[0] /= cutPts.length; c[1] /= cutPts.length; c[2] /= cutPts.length;
    const ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = [n[1] * ref[2] - n[2] * ref[1], n[2] * ref[0] - n[0] * ref[2], n[0] * ref[1] - n[1] * ref[0]];
    const ul = Math.hypot(u[0], u[1], u[2]);
    u[0] /= ul; u[1] /= ul; u[2] /= ul;
    const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const ang = (p) => Math.atan2((p[0] - c[0]) * w[0] + (p[1] - c[1]) * w[1] + (p[2] - c[2]) * w[2], (p[0] - c[0]) * u[0] + (p[1] - c[1]) * u[1] + (p[2] - c[2]) * u[2]);
    const sorted = cutPts.map((p) => [ang(p), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const cap = [];
    for (const p of sorted) {
      const l = cap[cap.length - 1];
      if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 1e-5) cap.push(p);
    }
    if (cap.length >= 3) out.push(cap);
  }
  return out;
}

/**
 * A shard: a box (half sizes hx, hy, hz) with `cuts` random planes sliced off.
 * r = seeded random function; depth = how deep the cuts go (0.55 .. 0.95 of the box half size).
 */
export function shardFaces(r, hx, hy, hz, cuts = 7, { depth = [0.5, 0.95], keepBottom = true } = {}) {
  let faces = boxFaces(hx, hy, hz);
  for (let i = 0; i < cuts; i++) {
    let nx = r() * 2 - 1, ny = r() * 2 - 1, nz = r() * 2 - 1;
    if (keepBottom && ny < -0.2) ny = -ny; // leave the underside whole: it sits on the ground
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const reach = Math.abs(nx) * hx + Math.abs(ny) * hy + Math.abs(nz) * hz;
    faces = cutFaces(faces, [nx, ny, nz], reach * (depth[0] + r() * (depth[1] - depth[0])));
  }
  return faces;
}

/** Add faces (lists of points) to a mesher as flat facets, with an optional transform fn(p) -> p and per-face paint. */
export function addFaces(mesher, faces, P, { map = null, paintFn = null } = {}) {
  // outward winding: flip a face if its normal points at the centre
  const c = [0, 0, 0];
  let n = 0;
  for (const f of faces) for (const p of f) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; n++; }
  c[0] /= n; c[1] /= n; c[2] /= n;
  for (const f of faces) {
    let nx = 0, ny = 0, nz = 0, mx = 0, my = 0, mz = 0;
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
      mx += a[0]; my += a[1]; mz += a[2];
    }
    mx /= f.length; my /= f.length; mz /= f.length;
    const outward = nx * (mx - c[0]) + ny * (my - c[1]) + nz * (mz - c[2]) >= 0;
    const l = Math.hypot(nx, ny, nz) || 1;
    const pts = (outward ? f : [...f].reverse()).map((p) => (map ? map(p) : p));
    const sgn = outward ? 1 : -1;
    mesher.fan(pts, paintFn ? paintFn((nx / l) * sgn, (ny / l) * sgn, (nz / l) * sgn, f) : P);
  }
  return mesher;
}

/** Positions only, from several meshers: the simplified shape that casts shadows. */
export function shadowGeometry(meshers) {
  const p = [], idx = [];
  let off = 0;
  for (const m of meshers) {
    for (const v of m.p) p.push(v);
    for (const i of m.idx) idx.push(i + off);
    off += m.vertexCount;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  return g;
}
