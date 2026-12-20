// Tiny low-poly modelling kit: everything is baked into a few merged, vertex-coloured meshes.
import * as THREE from 'three';

const _c = new THREE.Color();
/** sRGB hex -> linear rgb array, optionally brighter than 1 for glowing (HDR) parts. */
export function lin(hex, mul = 1) {
  _c.set(hex);
  return [_c.r * mul, _c.g * mul, _c.b * mul];
}
const asCol = (c) => (Array.isArray(c) ? c : lin(c));

const cache = new Map();
function geo(key, make) {
  let g = cache.get(key);
  if (!g) {
    const src = make();
    const ni = src.index ? src.toNonIndexed() : src;
    g = { pos: ni.attributes.position.array, uv: ni.attributes.uv ? ni.attributes.uv.array : null };
    cache.set(key, g);
  }
  return g;
}

/** Deterministic random numbers so every screenshot is the same. */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  const f = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

export const shearMat = (k) => new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, -k, 1, 0, 0, 0, 0, 1);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

export class Ctx {
  constructor() {
    this.batches = {};
    this.stack = [new THREE.Matrix4()];
  }
  top() {
    return this.stack[this.stack.length - 1];
  }
  batch(name) {
    return (this.batches[name] ??= { pos: [], col: [], uv: [] });
  }
  /** Run fn with an extra transform: translate, turn around the up axis, optional shear (the "lean to the camera" cheat). */
  place(x, y, z, ry, fn, shear = 0, scale = 1) {
    const m = new THREE.Matrix4().makeTranslation(x, y, z);
    if (shear) m.multiply(shearMat(shear));
    if (ry) m.multiply(new THREE.Matrix4().makeRotationY(ry));
    if (scale !== 1) m.multiply(new THREE.Matrix4().makeScale(scale, scale, scale));
    this.stack.push(this.top().clone().multiply(m));
    fn();
    this.stack.pop();
  }
  _add(b, col, g, x, y, z, rx, ry, rz, sx, sy, sz) {
    const bt = this.batch(b);
    const c = asCol(col);
    _e.set(rx || 0, ry || 0, rz || 0, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)).premultiply(this.top());
    const p = g.pos;
    const e = _m.elements;
    for (let i = 0; i < p.length; i += 3) {
      const px = p[i], py = p[i + 1], pz = p[i + 2];
      bt.pos.push(e[0] * px + e[4] * py + e[8] * pz + e[12], e[1] * px + e[5] * py + e[9] * pz + e[13], e[2] * px + e[6] * py + e[10] * pz + e[14]);
      if (c.length === 4) bt.col.push(c[0], c[1], c[2], c[3]);
      else bt.col.push(c[0], c[1], c[2]);
    }
    if (g.uv) for (let i = 0; i < g.uv.length; i++) bt.uv.push(g.uv[i]);
  }
  /** Box by centre. */
  box(b, col, w, h, d, x, y, z, rx, ry, rz) {
    this._add(b, col, geo('box', () => new THREE.BoxGeometry(1, 1, 1)), x, y, z, rx, ry, rz, w, h, d);
  }
  /** Box whose top is narrower than its bottom (a chamfered block). */
  block(b, col, w, h, d, inset, x, y, z, ry) {
    const key = `block${(inset / w).toFixed(3)}:${(inset / d).toFixed(3)}`;
    const g = geo(key, () => {
      const g0 = new THREE.BoxGeometry(1, 1, 1);
      const p = g0.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * (1 - (2 * inset) / w), p.getY(i), p.getZ(i) * (1 - (2 * inset) / d));
      return g0;
    });
    this._add(b, col, g, x, y, z, 0, ry, 0, w, h, d);
  }
  /** Cylinder / cone by centre; the axis is up unless turned. */
  cyl(b, col, rt, rb, h, seg, x, y, z, rx, ry, rz) {
    const ratio = rb === 0 ? 0 : rt / rb;
    const key = `cyl${seg}:${ratio.toFixed(3)}`;
    const r = rb === 0 ? rt : rb;
    const g = geo(key, () => (rb === 0 ? new THREE.CylinderGeometry(1, 0, 1, seg) : new THREE.CylinderGeometry(ratio, 1, 1, seg)));
    this._add(b, col, g, x, y, z, rx, ry, rz, r, h, r);
  }
  /** Ellipsoid by centre. */
  sph(b, col, r, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, detail = 1) {
    const g = geo(`ico${detail}`, () => new THREE.IcosahedronGeometry(1, detail));
    this._add(b, col, g, x, y, z, 0, ry, 0, r * sx, r * sy, r * sz);
  }
  /** Flat quad facing up, centred; carries uv 0..1 for soft sprites. */
  quad(b, col, w, d, x, y, z, ry) {
    const g = geo('quad', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    this._add(b, col, g, x, y, z, 0, ry, 0, w, 1, d);
  }
  /** Raw triangle with a colour per corner (used for light cones and gradients). Points are [x,y,z]. */
  tri(b, p1, c1, p2, c2, p3, c3) {
    const bt = this.batch(b);
    const m = this.top();
    for (const [p, c] of [[p1, c1], [p2, c2], [p3, c3]]) {
      _v.set(p[0], p[1], p[2]).applyMatrix4(m);
      bt.pos.push(_v.x, _v.y, _v.z);
      bt.col.push(...c);
      bt.uv.push(0, 0);
    }
  }
  /** Turn one batch into a mesh. */
  build(name, material, { cast = true, receive = true, layer = 0, order = 0 } = {}) {
    const bt = this.batches[name];
    if (!bt || !bt.pos.length) return null;
    const g = new THREE.BufferGeometry();
    const n = bt.pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(bt.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(bt.col, bt.col.length / n));
    if (bt.uv.length === n * 2) g.setAttribute('uv', new THREE.Float32BufferAttribute(bt.uv, 2));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.frustumCulled = false;
    mesh.layers.set(layer);
    mesh.renderOrder = order;
    mesh.name = name;
    return mesh;
  }
}
