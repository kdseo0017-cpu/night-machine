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

const R = new Float64Array(9), L = new Float64Array(12), ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

function depthMaterial(uniforms) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${RIG_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nnmRigFetch();\n${RIG_MOVE}\ntransformed *= step( 0.5, texelFetch( uRigTex, ivec2( int( uRigAt.y + 0.5 ), gl_InstanceID ), 0 ).w ); // shade( false )`);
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
    this.mat = new Float32Array(nb * 12);
    this.row = new Float32Array(width * 4);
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
    this.loc.fill(0);
    for (let b = 0; b < this.bones.length; b++) { this.loc[b * 9 + 6] = 1; this.loc[b * 9 + 7] = 1; this.loc[b * 9 + 8] = 1; }
    this.row.fill(0, this.bones.length * 12);
    this.row.fill(1, this.uniforms.uRigAt.value.y * 4);
    return this;
  }
  b(name) { const i = this.index.get(name); if (i === undefined) throw new Error(`${this.name} has no part ${name}`); return i * 9; }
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
  /** Whether this copy throws a shadow; it does unless told otherwise. */
  shade(on) { this.row[this.uniforms.uRigAt.value.y * 4 + 3] = on ? 1 : 0; return this; }
  tintA(t, c) { return this.tint(t, c[0], c[1], c[2]); }

  /** Work out where every part is and store the copy. */
  done() {
    const { bones, loc, mat, row } = this, nb = bones.length;
    for (let i = 0; i < nb; i++) {
      const b = bones[i], l = i * 9, o = i * 12, sx = loc[l + 6], sy = loc[l + 7], sz = loc[l + 8];
      if (loc[l] || loc[l + 1] || loc[l + 2]) {
        const a = Math.cos(loc[l]), B = Math.sin(loc[l]), c = Math.cos(loc[l + 1]), d = Math.sin(loc[l + 1]), e = Math.cos(loc[l + 2]), f = Math.sin(loc[l + 2]);
        const ce = c * e, cf = c * f, de = d * e, df = d * f;
        R[0] = ce + df * B; R[1] = de * B - cf; R[2] = a * d; R[3] = a * f; R[4] = a * e; R[5] = -B; R[6] = cf * B - de; R[7] = df + ce * B; R[8] = a * c;
      } else R.set(ID);
      for (let q = 0; q < 3; q++) {
        const h = q * 4, g = q * 3;
        L[h] = R[g] * sx; L[h + 1] = R[g + 1] * sy; L[h + 2] = R[g + 2] * sz;
        L[h + 3] = (q === 0 ? b.x : q === 1 ? b.y : b.z) + loc[l + 3 + q] - (L[h] * b.x + L[h + 1] * b.y + L[h + 2] * b.z);
      }
      const p = b.parent;
      if (p <= 0 && !this.baseMoves()) { for (let q = 0; q < 12; q++) mat[o + q] = L[q]; continue; }
      if (p < 0) { for (let q = 0; q < 12; q++) mat[o + q] = L[q]; continue; }
      const w = p * 12;
      for (let q = 0; q < 3; q++) {
        const A = mat[w + q * 4], C = mat[w + q * 4 + 1], D = mat[w + q * 4 + 2], E = mat[w + q * 4 + 3];
        mat[o + q * 4] = A * L[0] + C * L[4] + D * L[8];
        mat[o + q * 4 + 1] = A * L[1] + C * L[5] + D * L[9];
        mat[o + q * 4 + 2] = A * L[2] + C * L[6] + D * L[10];
        mat[o + q * 4 + 3] = A * L[3] + C * L[7] + D * L[11] + E;
      }
    }
    row.set(mat, 0);
    const D = this.data, at = this.at * this.width * 4;
    let same = true;
    for (let j = 0; j < row.length; j++) if (D[at + j] !== row[j]) { D[at + j] = row[j]; same = false; }
    if (!same) this.tex.needsUpdate = true;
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
