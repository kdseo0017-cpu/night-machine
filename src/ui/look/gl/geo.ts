// Geometry kit. A "Mesher" collects simple solids into ONE mesh, so a whole layer of the world is one draw call.
//
// The grammar (docs/ART_DIRECTION.md, section 2):
//   - settler solids are chunky boxes and cylinders whose edges carry ONE fixed bevel, 0.07 tile in world units,
//     clamped to 30 % of the shortest side on thin or tiny parts;
//   - the bevel is a single chamfer whose vertices keep the normals of the flat faces next to it, so light rolls
//     over it like over a rounded edge (that is where the edge highlights come from);
//   - there are no textures: every vertex carries a colour and a "paint" (roughness, metalness, glow share).
//   - hostile shapes use tri() / fan(): flat facets with their own normals, nothing rounded.
import * as THREE from 'three';
import type { Rng } from '../noise';

export type Vec3 = [number, number, number];
/** Colour plus how the surface answers light: r = roughness, m = metalness, g = glow share. */
export interface Paint {
  c: Vec3;
  r: number;
  m: number;
  g: number;
}
export interface BoxOptions {
  /** Overrides the bevel size (0 = sharp box). */
  bevel?: number;
  top?: Paint;
  side?: Paint;
  /** Also closes the underside: parts that are seen from below or held in the air. */
  bottom?: boolean;
}
export interface CylOptions {
  bevel?: number;
  /** Radius at the far end. */
  r2?: number;
  axis?: 'x' | 'y' | 'z';
  turn?: number;
  cap?: boolean;
  capStart?: boolean;
  smooth?: boolean;
  top?: Paint;
}
export interface BallOptions {
  seg?: number;
  rings?: number;
  half?: boolean;
  paintFn?: (nx: number, ny: number, nz: number) => Paint;
}
export type Face = Vec3[];

export const BEVEL = 0.07;
/** The bevel rule: min(fixed radius, 30 % of the shortest side). */
export const bevelOf = (a: number, b: number, c: number): number => Math.min(BEVEL, 0.3 * Math.min(a, b, c));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3();
const _v = new THREE.Vector3(), _nv = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/** sRGB hex -> linear [r, g, b], optionally scaled (values over 1 glow through the bloom). */
export function lin(hex: string, k = 1): Vec3 {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
}

export function paint(hex: string | Vec3, r = 0.6, m = 0, g = 0): Paint {
  return { c: Array.isArray(hex) ? hex : lin(hex), r, m, g };
}
/** The same paint, lighter or darker. */
export const tone = (p: Paint, k: number): Paint => ({ c: [p.c[0] * k, p.c[1] * k, p.c[2] * k], r: p.r, m: p.m, g: p.g });
export const mixPaint = (a: Paint, b: Paint, t: number): Paint => ({ c: [a.c[0] + (b.c[0] - a.c[0]) * t, a.c[1] + (b.c[1] - a.c[1]) * t, a.c[2] + (b.c[2] - a.c[2]) * t], r: a.r + (b.r - a.r) * t, m: a.m + (b.m - a.m) * t, g: a.g });
/** Paint for unlit glowing meshes: only the colour is used. */
export const glow = (hex: string, k = 1): Paint => ({ c: lin(hex, k), r: 1, m: 0, g: 0 });

/** Corners there is room for at first. */
const ROOM = 64;
function grown(list: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const more = new Float32Array(2 * list.length);
  more.set(list);
  return more;
}

export class Mesher {
  /** Place, normal, colour and paint of the corners, and the triangles: written straight into the arrays the graphics card gets, which grow. */
  private p = new Float32Array(3 * ROOM);
  private n = new Float32Array(3 * ROOM);
  private c = new Float32Array(3 * ROOM);
  private mt = new Float32Array(4 * ROOM);
  private idx = new Uint32Array(6 * ROOM);
  /** Corners so far, and numbers in `idx`. */
  private count = 0;
  private ends = 0;
  private readonly mat = new THREE.Matrix4();
  private readonly stack: THREE.Matrix4[] = [];
  /** What `mat` does to a normal; null = there is no local frame, and nothing is turned or moved. */
  private turned: THREE.Matrix3 | null = null;

  get vertexCount(): number { return this.count; }
  get empty(): boolean { return this.ends === 0; }
  get triangles(): number { return this.ends / 3; }

  /** Run fn with a local frame: translate, then rotate (y, then x, then z), then scale. */
  at(x: number, y: number, z: number, rotY: number, fn: () => void, rotX = 0, rotZ = 0, scale = 1): this {
    this.stack.push(this.mat.clone());
    _e.set(rotX, rotY, rotZ, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_t.set(x, y, z), _q, _s.set(scale, scale, scale));
    this.mat.multiply(_m);
    const { turned } = this;
    this.turned = new THREE.Matrix3().setFromMatrix4(this.mat);
    fn();
    this.mat.copy(this.stack.pop() as THREE.Matrix4);
    this.turned = turned;
    return this;
  }

  /** One vertex; returns its index. */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, P: Paint): number {
    _v.set(x, y, z);
    _nv.set(nx, ny, nz);
    if (this.turned) {
      _v.applyMatrix4(this.mat);
      _nv.applyMatrix3(this.turned);
    }
    _nv.normalize();
    const i = this.count++;
    if (4 * i >= this.mt.length) {
      this.p = grown(this.p);
      this.n = grown(this.n);
      this.c = grown(this.c);
      this.mt = grown(this.mt);
    }
    const { p, n, c, mt } = this, k = 3 * i;
    p[k] = _v.x; p[k + 1] = _v.y; p[k + 2] = _v.z;
    n[k] = _nv.x; n[k + 1] = _nv.y; n[k + 2] = _nv.z;
    c[k] = P.c[0]; c[k + 1] = P.c[1]; c[k + 2] = P.c[2];
    mt[4 * i] = P.r; mt[4 * i + 1] = P.m; mt[4 * i + 2] = P.g;
    return i;
  }
  q(a: number, b: number, c: number, d: number): void { this.t(a, b, c); this.t(a, c, d); }
  t(a: number, b: number, c: number): void {
    if (this.ends + 3 > this.idx.length) {
      const more = new Uint32Array(2 * this.idx.length);
      more.set(this.idx);
      this.idx = more;
    }
    this.idx[this.ends++] = a;
    this.idx[this.ends++] = b;
    this.idx[this.ends++] = c;
  }

  /** Flat quad from four corners (counter-clockwise seen from the front) with one normal. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, nrm: Vec3, P: Paint): this {
    const i0 = this.v(a[0], a[1], a[2], nrm[0], nrm[1], nrm[2], P);
    this.v(b[0], b[1], b[2], nrm[0], nrm[1], nrm[2], P);
    this.v(c[0], c[1], c[2], nrm[0], nrm[1], nrm[2], P);
    this.v(d[0], d[1], d[2], nrm[0], nrm[1], nrm[2], P);
    this.q(i0, i0 + 1, i0 + 2, i0 + 3);
    return this;
  }

  /** Flat facet with its own normal, from the winding a -> b -> c (hostile shapes: nothing is smoothed). */
  tri(a: Vec3, b: Vec3, c: Vec3, P: Paint, Pb = P, Pc = P): this {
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
  fan(pts: readonly Vec3[], P: Paint): this {
    if (pts.length < 3) return this;
    // Newell normal: robust for slightly non-planar polygons
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i] as Vec3, b = pts[(i + 1) % pts.length] as Vec3;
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
   */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, P: Paint, o: BoxOptions = {}): this {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    let b = o.bevel ?? bevelOf(sx, sy, sz);
    b = Math.max(0, Math.min(b, hx - 1e-4, hz - 1e-4, sy - 1e-4));
    const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz, yb = y1 - b;
    const PT = o.top || P, PS = o.side || P;
    const V = (x: number, y: number, z: number, nx: number, ny: number, nz: number, p: Paint): number => this.v(x, y, z, nx, ny, nz, p);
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
  plane(cx: number, y: number, cz: number, sx: number, sz: number, P: Paint): this {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], P);
  }

  /**
   * Cylinder / cone / prism. axis 'y' (default) stands up; 'x' and 'z' lie down. r2 = radius at the far end.
   *   o.bevel   chamfer of the far rim (default: the bevel rule; 0 = sharp)
   *   o.top     paint of the far cap;  o.cap: false leaves it open;  o.capStart closes the near end
   */
  cyl(cx: number, cy: number, cz: number, r: number, h: number, seg: number, P: Paint, o: CylOptions = {}): this {
    const r2 = o.r2 ?? r, axis = o.axis || 'y', turn = o.turn || 0, cap = o.cap !== false, PT = o.top || P;
    let b = cap && r2 > 0.002 ? (o.bevel ?? bevelOf(r2 * 2, h, r2 * 2)) : 0;
    b = Math.max(0, Math.min(b, r2 * 0.6, h * 0.6));
    const pos = (a: number, rr: number, tt: number): Vec3 => {
      const ca = Math.cos(a) * rr, sa = Math.sin(a) * rr, d = (tt - 0.5) * h;
      if (axis === 'y') return [cx + ca, cy + d, cz + sa];
      if (axis === 'x') return [cx + d, cy + ca, cz + sa];
      return [cx + sa, cy + ca, cz + d];
    };
    const nrm = (a: number, slope: number): Vec3 => {
      const ca = Math.cos(a), sa = Math.sin(a);
      if (axis === 'y') return [ca, slope, sa];
      if (axis === 'x') return [slope, ca, sa];
      return [sa, ca, slope];
    };
    const up: Vec3 = axis === 'y' ? [0, 1, 0] : axis === 'x' ? [1, 0, 0] : [0, 0, 1];
    const flip = axis === 'y';
    const slope = (r - r2) / h, tb = 1 - b / h;
    const smooth = o.smooth !== false && seg > 6;
    const ring = (rr: number, tt: number, n: Vec3 | null, p: Paint): number[] => {
      const out: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const a = turn + (i / seg) * Math.PI * 2;
        const P3 = pos(a, rr, tt), N = n || nrm(a, slope);
        out.push(this.v(P3[0], P3[1], P3[2], N[0], N[1], N[2], p));
      }
      return out;
    };
    const at = (list: readonly number[], i: number): number => list[i] as number;
    const band = (A: readonly number[], B: readonly number[]): void => { for (let i = 0; i < seg; i++) { if (flip) this.q(at(A, i + 1), at(A, i), at(B, i), at(B, i + 1)); else this.q(at(A, i), at(A, i + 1), at(B, i + 1), at(B, i)); } };
    if (smooth) {
      const A = ring(r, 0, null, P), B = ring(r2, tb, null, P);
      band(A, B);
      if (cap && r2 > 0.002) {
        const C = ring(r2 - b, 1, up, PT);
        if (b > 1e-4) band(B, C);
        const T = pos(0, 0, 1), ci = this.v(T[0], T[1], T[2], up[0], up[1], up[2], PT);
        for (let i = 0; i < seg; i++) { if (flip) this.t(ci, at(C, i + 1), at(C, i)); else this.t(ci, at(C, i), at(C, i + 1)); }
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
        if (cRing && b > 1e-4) { if (flip) this.q(iC, iD, at(cRing, i), at(cRing, i + 1)); else this.q(iD, iC, at(cRing, i + 1), at(cRing, i)); }
      }
      if (cRing) {
        const T = pos(0, 0, 1), ci = this.v(T[0], T[1], T[2], up[0], up[1], up[2], PT);
        for (let i = 0; i < seg; i++) { if (flip) this.t(ci, at(cRing, i + 1), at(cRing, i)); else this.t(ci, at(cRing, i), at(cRing, i + 1)); }
      }
    }
    if (o.capStart && r > 0.002) {
      const dn: Vec3 = [-up[0], -up[1], -up[2]], S = ring(r, 0, dn, P);
      const T = pos(0, 0, 0), ci = this.v(T[0], T[1], T[2], dn[0], dn[1], dn[2], P);
      for (let i = 0; i < seg; i++) { if (flip) this.t(ci, at(S, i), at(S, i + 1)); else this.t(ci, at(S, i + 1), at(S, i)); }
    }
    return this;
  }

  /** Smooth ellipsoid (or dome when half = true: only the upper half). o.paintFn(nx, ny, nz) may pick a paint per vertex. */
  ball(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, P: Paint, o: BallOptions = {}): this {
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
      this.t(a, a + 1, b);
      this.t(a + 1, b + 1, b);
    }
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), { count, ends } = this;
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, 3 * count), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, 3 * count), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, 3 * count), 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(this.mt.slice(0, 4 * count), 4));
    g.setIndex(new THREE.BufferAttribute(count > 65535 ? this.idx.slice(0, ends) : Uint16Array.from(this.idx.subarray(0, ends)), 1));
    return g;
  }
}

// ---------------------------------------------------------------------------------------------------- shards
// Hostile shapes are convex polyhedra cut out of a box by random planes: flat fracture faces, sharp ridges.

/** Faces (each a list of [x, y, z]) of an axis-aligned box. */
export function boxFaces(hx: number, hy: number, hz: number): Face[] {
  const p = (x: number, y: number, z: number): Vec3 => [x * hx, y * hy, z * hz];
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
export function cutFaces(faces: readonly Face[], n: Vec3, d: number): Face[] {
  const out: Face[] = [], cutPts: Vec3[] = [];
  const side = (p: Vec3): number => n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - d;
  for (const f of faces) {
    const kept: Vec3[] = [];
    for (let i = 0; i < f.length; i++) {
      const a = f[i] as Vec3, b = f[(i + 1) % f.length] as Vec3, sa = side(a), sb = side(b);
      if (sa <= 0) kept.push(a);
      if ((sa < 0 && sb > 0) || (sa > 0 && sb < 0)) {
        const t = sa / (sa - sb), p: Vec3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        kept.push(p);
        cutPts.push(p);
      }
    }
    if (kept.length >= 3) out.push(kept);
  }
  if (cutPts.length >= 3) {
    // the cap: order the cut points around their centre
    const c: Vec3 = [0, 0, 0];
    for (const p of cutPts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
    c[0] /= cutPts.length; c[1] /= cutPts.length; c[2] /= cutPts.length;
    const ref: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u: Vec3 = [n[1] * ref[2] - n[2] * ref[1], n[2] * ref[0] - n[0] * ref[2], n[0] * ref[1] - n[1] * ref[0]];
    const ul = Math.hypot(u[0], u[1], u[2]);
    u[0] /= ul; u[1] /= ul; u[2] /= ul;
    const w: Vec3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const ang = (p: Vec3): number => Math.atan2((p[0] - c[0]) * w[0] + (p[1] - c[1]) * w[1] + (p[2] - c[2]) * w[2], (p[0] - c[0]) * u[0] + (p[1] - c[1]) * u[1] + (p[2] - c[2]) * u[2]);
    const sorted = cutPts.map((p) => [ang(p), p] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const cap: Vec3[] = [];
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
export function shardFaces(r: Rng, hx: number, hy: number, hz: number, cuts = 7, { depth = [0.5, 0.95] as readonly [number, number], keepBottom = true } = {}): Face[] {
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

/** Adds faces to a mesher as flat facets, wound outward, with an optional transform and per-face paint. */
export function addFaces(mesher: Mesher, faces: readonly Face[], P: Paint, { map, paintFn }: { map?: (p: Vec3) => Vec3; paintFn?: (nx: number, ny: number, nz: number) => Paint } = {}): Mesher {
  const c: Vec3 = [0, 0, 0];
  let n = 0;
  for (const f of faces) for (const p of f) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; n++; }
  c[0] /= n; c[1] /= n; c[2] /= n;
  for (const f of faces) {
    let nx = 0, ny = 0, nz = 0, mx = 0, my = 0, mz = 0;
    for (let i = 0; i < f.length; i++) {
      const a = f[i] as Vec3, b = f[(i + 1) % f.length] as Vec3;
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
      mx += a[0]; my += a[1]; mz += a[2];
    }
    mx /= f.length; my /= f.length; mz /= f.length;
    const outward = nx * (mx - c[0]) + ny * (my - c[1]) + nz * (mz - c[2]) >= 0;
    const l = Math.hypot(nx, ny, nz) || 1, sgn = outward ? 1 : -1;
    const pts = (outward ? f : [...f].reverse()).map((p) => (map ? map(p) : p));
    mesher.fan(pts, paintFn ? paintFn((nx / l) * sgn, (ny / l) * sgn, (nz / l) * sgn) : P);
  }
  return mesher;
}
