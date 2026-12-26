// The moving things of the kit. A thing is ONE mesh whose vertices know which part they belong to; all copies of
// a thing are ONE instanced draw call. What differs per copy (where each part is, how strongly each light glows,
// the colours of a scarf or a lamp) sits in one row of a small float texture that the vertex shader reads.
//
//   One thing:    const o = build(options); scene.add(o); pose(o, state, time)
//   Many things:  o.begin(); for (const s of states) pose(o, s, time); o.end();
//
// Inside a module:  r.put(state) -> r.turn('arm', ...).move(...).glow(1, level).tint(1, r, g, b).done()
import * as THREE from 'three';
import { lit, RIG_PARS, RIG_MOVE } from '../view/lit.js';

/** How the kit makes its surface material. The game may put its own factory here before the first build(). */
export const kitMaterial = {
  make: (rig, room) => lit(new THREE.MeshStandardMaterial({ name: 'kit', vertexColors: true, roughness: 0.6, metalness: 0 }), { room, vmat: true, rig }),
};

/** So many copies that lie still are kept, more than ever lie in the picture. */
const STILL = 1500;
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

function depthMaterial(uniforms) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${RIG_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nnmRigFetch();\n${RIG_MOVE}`);
  };
  d.customProgramCacheKey = () => 'nm-rig-depth';
  return d;
}

export class Rig extends THREE.InstancedMesh {
  /**
   * mesher: a Mesher with its parts.  cap: copies to make room for (grows by itself).  glows: number of glow channels
   * (paint.g = 1..glows).  tints: number of own colours (paint.t = 0..tints-1; 0 tints everything without its own).
   */
  constructor(name, mesher, { cap = 1, glows = 1, tints = 1, cast = true, receive = true, room = true } = {}) {
    const bones = mesher.bones, nb = bones.length, gt = Math.ceil(glows / 4), width = nb * 3 + gt + tints;
    const uniforms = { uRigTex: { value: null }, uRigAt: { value: new THREE.Vector2(nb * 3, nb * 3 + gt) } };
    super(mesher.geometry({ bones: true }), kitMaterial.make(uniforms, room), cap);
    this.name = name;
    this.uniforms = uniforms;
    this.bones = bones;
    this.index = new Map(bones.map((b, i) => [b.name, i]));
    this.glows = glows; this.tints = tints; this.width = width;
    this.cap = 0;
    this.loc = new Float32Array(nb * 9); // rotation xyz, offset xyz, scale xyz
    this.rest = Float32Array.from({ length: nb * 9 }, (_, i) => (i % 9 > 5 ? 1 : 0));
    this.row = new Float32Array(width * 4);
    this.mat = this.row.subarray(0, nb * 12); // where every part is: the first part of the row
    this.tri = mesher.triangles;
    this.castShadow = cast;
    this.receiveShadow = receive;
    this.frustumCulled = false;
    if (cast) this.customDepthMaterial = depthMaterial(uniforms);
    this.many = false;
    this.n = 0;
    this.room(cap);
    this.count = 0;
  }

  /** Make room for n copies. */
  room(n) {
    if (n <= this.cap) return;
    const cap = Math.max(n, this.cap * 2), data = new Float32Array(this.width * 4 * cap), mats = new Float32Array(16 * cap);
    if (this.cap) { data.set(this.data); mats.set(this.instanceMatrix.array); this.tex.dispose(); }
    this.data = data;
    this.tex = new THREE.DataTexture(data, this.width, cap, THREE.RGBAFormat, THREE.FloatType);
    this.tex.needsUpdate = true;
    this.uniforms.uRigTex.value = this.tex;
    this.instanceMatrix = new THREE.InstancedBufferAttribute(mats, 16);
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cap = cap;
  }

  begin() { this.many = true; this.n = 0; return this; }
  end() { this.many = false; this.count = this.n; this.visible = this.n > 0; return this; }
  /** Show nothing (single use of a set of rigs). */
  empty() { this.count = 0; this.visible = false; this.n = 0; }

  /** Take the next copy: place it, and set all its parts back to rest, its lights to dark, its colours to white. */
  put(s) {
    const i = this.many ? this.n++ : (s.i ?? 0);
    this.room(i + 1);
    if (!this.many) { this.count = Math.max(this.count, i + 1); this.visible = true; }
    this.at = i;
    const k = s.scale ?? 1;
    _e.set(s.pitch || 0, s.yaw || 0, s.roll || 0, 'YXZ');
    _m.compose(_p.set(s.x || 0, s.y || 0, s.z || 0), _q.setFromEuler(_e), _s.set(k, k, k));
    const a = this.instanceMatrix.array, o = i * 16, e = _m.elements;
    let same = true;
    for (let j = 0; j < 16; j++) { const v = Math.fround(e[j]); if (a[o + j] !== v) { a[o + j] = v; same = false; } }
    if (!same) this.instanceMatrix.needsUpdate = true;
    this.loc.set(this.rest);
    this.row.fill(0, this.bones.length * 12);
    this.row.fill(1, this.uniforms.uRigAt.value.y * 4);
    return this;
  }
  /** Where the numbers of a part begin. Whoever poses hundreds in a picture asks once and gives the methods below the number instead of the name. */
  b(name) { if (typeof name === 'number') return name; const i = this.index.get(name); if (i === undefined) throw new Error(`${this.name} has no part ${name}`); return i * 9; }
  has(name) { return this.index.has(name); }
  /** Turn a part about its pivot (radians; order y, x, z). Adds to an earlier turn. */
  turn(name, x = 0, y = 0, z = 0) { const o = this.b(name), l = this.loc; l[o] += x; l[o + 1] += y; l[o + 2] += z; return this; }
  /** Shift a part (tiles). Adds to an earlier shift. */
  move(name, x = 0, y = 0, z = 0) { const o = this.b(name), l = this.loc; l[o + 3] += x; l[o + 4] += y; l[o + 5] += z; return this; }
  size(name, x = 1, y = x, z = x) { const o = this.b(name), l = this.loc; l[o + 6] *= x; l[o + 7] *= y; l[o + 8] *= z; return this; }
  hide(name) { return this.size(name, 0); }
  show(name, on) { return on ? this : this.size(name, 0); }
  /** How strongly glow channel ch (1..) shines. */
  glow(ch, level) { this.row[this.bones.length * 12 + ch - 1] = level; return this; }
  tint(t, r, g, b) { const o = (this.uniforms.uRigAt.value.y + t) * 4, w = this.row; w[o] = r; w[o + 1] = g; w[o + 2] = b; return this; }
  tintA(t, c) { return this.tint(t, c[0], c[1], c[2]); }

  /**
   * Work out where every part is and store the copy. A crowd comes here hundreds of times in every picture, so it is written
   * out without loops: a part's own turn, size and place, and then all of it by the part it hangs on.
   */
  done() {
    const { bones, loc, mat, row } = this, nb = bones.length, moves = this.baseMoves();
    for (let i = 0, l = 0, o = 0; i < nb; i++, l += 9, o += 12) {
      const { x, y, z, parent } = bones[i], sx = loc[l + 6], sy = loc[l + 7], sz = loc[l + 8], rx = loc[l], ry = loc[l + 1], rz = loc[l + 2];
      let l0 = sx, l1 = 0, l2 = 0, l4 = 0, l5 = sy, l6 = 0, l8 = 0, l9 = 0, l10 = sz;
      if (rx || ry || rz) {
        const a = Math.cos(rx), B = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz), ce = c * e, cf = c * f, de = d * e, df = d * f;
        l0 = (ce + df * B) * sx; l1 = (de * B - cf) * sy; l2 = a * d * sz;
        l4 = a * f * sx; l5 = a * e * sy; l6 = -B * sz;
        l8 = (cf * B - de) * sx; l9 = (df + ce * B) * sy; l10 = a * c * sz;
      }
      const l3 = x + loc[l + 3] - (l0 * x + l1 * y + l2 * z), l7 = y + loc[l + 4] - (l4 * x + l5 * y + l6 * z), l11 = z + loc[l + 5] - (l8 * x + l9 * y + l10 * z);
      if (parent < 0 || (parent === 0 && !moves)) {
        mat[o] = l0; mat[o + 1] = l1; mat[o + 2] = l2; mat[o + 3] = l3; mat[o + 4] = l4; mat[o + 5] = l5; mat[o + 6] = l6; mat[o + 7] = l7; mat[o + 8] = l8; mat[o + 9] = l9; mat[o + 10] = l10; mat[o + 11] = l11;
        continue;
      }
      for (let w = parent * 12, r = o; r < o + 12; w += 4, r += 4) {
        const A = mat[w], C = mat[w + 1], D = mat[w + 2];
        mat[r] = A * l0 + C * l4 + D * l8;
        mat[r + 1] = A * l1 + C * l5 + D * l9;
        mat[r + 2] = A * l2 + C * l6 + D * l10;
        mat[r + 3] = A * l3 + C * l7 + D * l11 + mat[w + 3];
      }
    }
    if (this.keep) { this.keep.row = row.slice(); this.keep = null; }
    return this.store();
  }
  /**
   * For what lies still and is asked for in every picture, right after put(): was the copy with this number in the same state
   * before? Then it is taken from there, and nothing is worked out; else what done() makes of it is kept.
   */
  still(id, ...state) {
    this.known ??= new Map();
    const was = this.known.get(id);
    if (was?.row && was.state.every((v, i) => v === state[i])) { this.row.set(was.row); this.store(); return true; }
    if (this.known.size >= STILL) this.known.clear();
    this.known.set(id, (this.keep = { state, row: null }));
    return false;
  }
  /** Writes the row down. Only what is new goes to the card; from the first number that differs on all of it is written. */
  store() {
    const { row } = this, D = this.data, at = this.at * this.width * 4;
    for (let j = 0; j < row.length; j++) {
      if (D[at + j] === row[j]) continue;
      D.set(row, at);
      this.tex.needsUpdate = true;
      break;
    }
    return this;
  }
  /** The body that stands still may be moved too (a pod that folds, a thing that shakes). */
  baseMoves() { const l = this.loc; return l[0] || l[1] || l[2] || l[3] || l[4] || l[5] || l[6] !== 1 || l[7] !== 1 || l[8] !== 1; }

  /** Where a point of the thing (model space, on a part) is now, in the parent's space of the rig: fills out [x, y, z]. */
  spot(out, name, x, y, z) {
    const o = this.index.get(name) * 12, m = this.mat, e = this.instanceMatrix.array, i = this.at * 16;
    const X = m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3], Y = m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7], Z = m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11];
    for (let q = 0; q < 3; q++) out[q] = e[i + q] * X + e[i + 4 + q] * Y + e[i + 8 + q] * Z + e[i + 12 + q];
    return out;
  }
  dispose() { super.dispose(); this.geometry.dispose(); this.material.dispose(); if (this.customDepthMaterial) this.customDepthMaterial.dispose(); this.tex.dispose(); }
}

/** Several rigs behind one object: the kinds of goods, the stages of a wall, the bodies of the monsters. */
export class RigSet extends THREE.Group {
  constructor(name, rigs) {
    super();
    this.name = name;
    this.rigs = rigs;
    this.many = false;
    for (const k of Object.keys(rigs)) this.add(rigs[k]);
  }
  begin() { this.many = true; for (const k in this.rigs) this.rigs[k].begin(); return this; }
  end() { this.many = false; for (const k in this.rigs) this.rigs[k].end(); return this; }
  put(key, s) {
    const r = this.rigs[key];
    if (!r) throw new Error(`${this.name} has no kind ${key}`);
    if (!this.many) for (const k in this.rigs) if (k !== key) this.rigs[k].empty();
    return r.put(s);
  }
  dispose() { for (const k in this.rigs) this.rigs[k].dispose(); }
}

/** Triangles of one copy (of the heaviest kind in a set). */
export const trianglesOf = (o) => (o instanceof RigSet ? Math.max(...Object.values(o.rigs).map((r) => r.tri)) : o.tri || 0);
