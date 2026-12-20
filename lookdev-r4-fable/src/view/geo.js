// Geometry kit: a "Mesher" collects boxes, cylinders and other simple solids into ONE mesh,
// so that a whole layer of the world (all walls, all furniture of one material) is one draw call.
// Colours are linear RGB triples stored per vertex.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3();
const _v = new THREE.Vector3(), _nv = new THREE.Vector3(), _nm = new THREE.Matrix3();

/** sRGB hex -> linear [r, g, b], optionally scaled (values over 1 glow through the bloom). */
export function lin(hex, k = 1) {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
}
export const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** uv rectangle [u0, v0, u1, v1] of cell `index` in an n x n atlas (index counts from the top-left of the canvas). */
export function cellRect(index, n, inset = 0.02) {
  const cx = index % n, cy = Math.floor(index / n), s = 1 / n, e = s * inset;
  return [cx * s + e, 1 - (cy + 1) * s + e, (cx + 1) * s - e, 1 - cy * s - e];
}

export class Mesher {
  constructor(uvScale = 0.5) {
    this.p = [];
    this.n = [];
    this.uv = [];
    this.c = [];
    this.idx = [];
    this.mat = new THREE.Matrix4();
    this.stack = [];
    this.uvScale = uvScale;
  }
  get vertexCount() { return this.p.length / 3; }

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

  _vert(x, y, z, nx, ny, nz, u, v, col) {
    _v.set(x, y, z).applyMatrix4(this.mat);
    _nm.setFromMatrix4(this.mat);
    _nv.set(nx, ny, nz).applyMatrix3(_nm).normalize();
    this.p.push(_v.x, _v.y, _v.z);
    this.n.push(_nv.x, _nv.y, _nv.z);
    if (u === null) {
      // world-planar uv along the dominant axis of the normal
      const ax = Math.abs(_nv.x), ay = Math.abs(_nv.y), az = Math.abs(_nv.z), s = this.uvScale;
      if (ay >= ax && ay >= az) this.uv.push(_v.x * s, -_v.z * s);
      else if (ax >= az) this.uv.push(_v.z * s, _v.y * s);
      else this.uv.push(_v.x * s, _v.y * s);
    } else this.uv.push(u, v);
    this.c.push(col[0], col[1], col[2]);
  }

  /** Quad from four corners (counter-clockwise seen from the front). uvs: [[u,v] x 4] or null for world uv. */
  quad(a, b, c, d, nrm, col, uvs = null) {
    const i = this.vertexCount;
    const P = [a, b, c, d];
    for (let k = 0; k < 4; k++) this._vert(P[k][0], P[k][1], P[k][2], nrm[0], nrm[1], nrm[2], uvs ? uvs[k][0] : null, uvs ? uvs[k][1] : null, col);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  tri(a, b, c, nrm, col) {
    const i = this.vertexCount;
    for (const P of [a, b, c]) this._vert(P[0], P[1], P[2], nrm[0], nrm[1], nrm[2], null, null, col);
    this.idx.push(i, i + 1, i + 2);
    return this;
  }

  /**
   * Box centred on (cx, cy, cz). Options:
   *   top: uv rect for the top face (atlas cell), rot: 0..3 quarter turns of that cell
   *   side: uv rect for the side faces
   *   bevel: size of the chamfer around the top edges (worn, chunky blocks)
   *   bottom: also make the bottom face (default no: it is never seen)
   *   colTop / colSide: colour overrides
   */
  box(cx, cy, cz, sx, sy, sz, col, o = {}) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const b = Math.min(o.bevel || 0, sx / 2 - 0.001, sz / 2 - 0.001, sy);
    const cT = o.colTop || col, cS = o.colSide || col;
    const yb = y1 - b;
    // top face (and the chamfer ring), uv projected from above
    const topUv = (x, z) => {
      if (!o.top) return null;
      let fu = (x - x0) / sx, fv = (z - z0) / sz; // fv 0 = north edge
      for (let k = 0; k < (o.rot || 0); k++) [fu, fv] = [fv, 1 - fu];
      const r = o.top;
      return [r[0] + (r[2] - r[0]) * fu, r[3] + (r[1] - r[3]) * fv];
    };
    const tq = (a, bb, c, d, nrm, colr) => {
      const uvs = o.top ? [topUv(a[0], a[2]), topUv(bb[0], bb[2]), topUv(c[0], c[2]), topUv(d[0], d[2])] : null;
      this.quad(a, bb, c, d, nrm, colr, uvs);
    };
    tq([x0 + b, y1, z1 - b], [x1 - b, y1, z1 - b], [x1 - b, y1, z0 + b], [x0 + b, y1, z0 + b], [0, 1, 0], cT);
    if (b > 0) {
      const k = Math.SQRT1_2;
      tq([x0, yb, z1], [x1, yb, z1], [x1 - b, y1, z1 - b], [x0 + b, y1, z1 - b], [0, k, k], cT);
      tq([x1, yb, z0], [x0, yb, z0], [x0 + b, y1, z0 + b], [x1 - b, y1, z0 + b], [0, k, -k], cT);
      tq([x1, yb, z1], [x1, yb, z0], [x1 - b, y1, z0 + b], [x1 - b, y1, z1 - b], [k, k, 0], cT);
      tq([x0, yb, z0], [x0, yb, z1], [x0 + b, y1, z1 - b], [x0 + b, y1, z0 + b], [-k, k, 0], cT);
    }
    // sides
    const sideUv = (len) => {
      if (!o.side) return null;
      const r = o.side, fu = Math.min(1, len), fv = Math.min(1, sy);
      return [[r[0], r[1]], [r[0] + (r[2] - r[0]) * fu, r[1]], [r[0] + (r[2] - r[0]) * fu, r[1] + (r[3] - r[1]) * fv], [r[0], r[1] + (r[3] - r[1]) * fv]];
    };
    if (yb > y0) {
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, yb, z1], [x0, yb, z1], [0, 0, 1], cS, sideUv(sx));
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, yb, z0], [x1, yb, z0], [0, 0, -1], cS, sideUv(sx));
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, yb, z0], [x1, yb, z1], [1, 0, 0], cS, sideUv(sz));
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, yb, z1], [x0, yb, z0], [-1, 0, 0], cS, sideUv(sz));
    }
    if (o.bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], cS);
    return this;
  }

  /** Flat horizontal rectangle at height y (decals, floor tiles). rect = atlas cell, rot = quarter turns. */
  plane(cx, y, cz, sx, sz, col, rect = null, rot = 0) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    let uvs = null;
    if (rect) {
      const f = [[0, 1], [1, 1], [1, 0], [0, 0]].map(([fu, fv]) => {
        for (let k = 0; k < rot; k++) [fu, fv] = [fv, 1 - fu];
        return [rect[0] + (rect[2] - rect[0]) * fu, rect[3] + (rect[1] - rect[3]) * fv];
      });
      uvs = f;
    }
    return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], col, uvs);
  }

  /**
   * Cylinder / cone / prism. axis 'y' (default) stands up; 'x' and 'z' lie down. r2 = radius at the far end.
   * seg 4 with turn = PI/4 gives a square prism, seg 6 a hex nut, and so on.
   */
  cyl(cx, cy, cz, r, h, seg, col, o = {}) {
    const r2 = o.r2 ?? r, axis = o.axis || 'y', turn = o.turn || 0, cap = o.cap !== false, colTop = o.colTop || col;
    const map = (a, rr, t) => {
      const ca = Math.cos(a) * rr, sa = Math.sin(a) * rr, tt = (t - 0.5) * h;
      if (axis === 'y') return [cx + ca, cy + tt, cz + sa];
      if (axis === 'x') return [cx + tt, cy + ca, cz + sa];
      return [cx + sa, cy + ca, cz + tt];
    };
    const nmap = (a, slope) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      if (axis === 'y') return [ca, slope, sa];
      if (axis === 'x') return [slope, ca, sa];
      return [sa, ca, slope];
    };
    const slope = (r - r2) / h;
    const flip = axis === 'y';
    for (let i = 0; i < seg; i++) {
      const a0 = turn + (i / seg) * Math.PI * 2, a1 = turn + ((i + 1) / seg) * Math.PI * 2, am = (a0 + a1) / 2;
      const A = map(a0, r, 0), B = map(a1, r, 0), C = map(a1, r2, 1), D = map(a0, r2, 1);
      const smooth = o.smooth !== false && seg > 6;
      if (smooth) {
        const k = this.vertexCount;
        const n0 = nmap(a0, slope), n1 = nmap(a1, slope);
        const P = flip ? [B, A, D, C] : [A, B, C, D];
        const N = flip ? [n1, n0, n0, n1] : [n0, n1, n1, n0];
        for (let q = 0; q < 4; q++) this._vert(P[q][0], P[q][1], P[q][2], N[q][0], N[q][1], N[q][2], null, null, col);
        this.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      } else {
        const nn = nmap(am, slope);
        if (flip) this.quad(B, A, D, C, nn, col);
        else this.quad(A, B, C, D, nn, col);
      }
      if (cap && r2 > 0.0005) {
        const T = map(0, 0, 1);
        const nT = axis === 'y' ? [0, 1, 0] : axis === 'x' ? [1, 0, 0] : [0, 0, 1];
        if (flip) this.tri(T, C, D, nT, colTop);
        else this.tri(T, D, C, nT, colTop);
      }
      if (o.capStart && r > 0.0005) {
        const T = map(0, 0, 0);
        const nT = axis === 'y' ? [0, -1, 0] : axis === 'x' ? [-1, 0, 0] : [0, 0, -1];
        if (flip) this.tri(T, A, B, nT, col);
        else this.tri(T, B, A, nT, col);
      }
    }
    return this;
  }

  /** Low-poly ellipsoid (or dome when half = true: only the upper half). */
  ball(cx, cy, cz, rx, ry, rz, col, o = {}) {
    const seg = o.seg || 10, rings = o.rings || 6, half = !!o.half;
    const k0 = this.vertexCount;
    const vmax = half ? Math.PI / 2 : Math.PI;
    for (let j = 0; j <= rings; j++) {
      const th = (j / rings) * vmax; // 0 = top
      for (let i = 0; i <= seg; i++) {
        const ph = (i / seg) * Math.PI * 2;
        const nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph);
        const c = o.colFn ? o.colFn(nx, ny, nz) : col;
        // normal of an ellipsoid = position scaled by 1/r^2
        this._vert(cx + nx * rx, cy + ny * ry, cz + nz * rz, nx / rx, ny / ry, nz / rz, null, null, c);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = k0 + j * (seg + 1) + i, b = a + seg + 1;
      this.idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    return this;
  }

  /** Move every vertex made by fn through `warp(position Vector3)` (for lumpy rocks and rubble). */
  merge(other) {
    const off = this.vertexCount;
    for (const v of other.p) this.p.push(v);
    for (const v of other.n) this.n.push(v);
    for (const v of other.uv) this.uv.push(v);
    for (const v of other.c) this.c.push(v);
    for (const i of other.idx) this.idx.push(i + off);
    return this;
  }

  geometry({ colors = true, uvs = true } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (colors) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.idx);
    return g;
  }
  get empty() { return this.idx.length === 0; }
  get triangles() { return this.idx.length / 3; }
}

/** One geometry holding only the positions of several meshers: the simplified shape that casts shadows. */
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
