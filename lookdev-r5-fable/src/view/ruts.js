// Ruts (round 5). From straight above, motion is sold by the world: every track pod presses a pair of ruts into
// the ground. They are fixed to the world, so they fall behind as the machine travels, and they weather away with
// distance. A stopped machine still has the ruts of its way here behind it.
//
// One mesh, one draw call: a long strip behind each line of pods, drawn right after the ground and before
// everything else. It only darkens what is already there (multiply), so it takes the light of whatever lights the
// ground: nothing of it shows in the dark.
import * as THREE from 'three';
import { GROUND_Y, POD } from './dims.js';

const MAX_LINES = 8, LEN = 15, HALF = POD.wid / 2 + 0.2;

export class Ruts {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(MAX_LINES * 4 * 3), 3);
    this.uv = new THREE.BufferAttribute(new Float32Array(MAX_LINES * 4 * 2), 2);
    const idx = [];
    for (let i = 0; i < MAX_LINES; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setAttribute('position', this.pos);
    g.setAttribute('aUv', this.uv);
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      name: 'ruts',
      uniforms: { uOff: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(0, -1) } },
      vertexShader: /* glsl */ `
        attribute vec2 aUv; // across (tiles from the pod's middle), along (tiles behind the pod)
        varying vec2 vUv; varying vec2 vW;
        void main() {
          vUv = aUv;
          vW = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uOff; uniform vec2 uDir;
        varying vec2 vUv; varying vec2 vW;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          vec2 w = vW + uOff; // fixed to the world
          float u = abs(vUv.x) + (noise(w * 2.3) - 0.5) * 0.035;
          // two troughs, one per belt, with soft shoulders
          float trough = smoothstep(${(POD.wid / 2 + 0.02).toFixed(3)}, ${(POD.wid / 2 - 0.05).toFixed(3)}, u) * smoothstep(0.16, 0.23, u);
          // the prints of the plates, across the trough
          float s = dot(w, uDir) / 0.37;
          float lug = smoothstep(0.3, 0.46, abs(fract(s + (noise(w * 1.7) - 0.5) * 0.3) - 0.5));
          // the loose dirt pushed up beside each trough is a little lighter
          float berm = smoothstep(0.1, 0.05, abs(u - ${(POD.wid / 2 + 0.07).toFixed(3)})) + 0.6 * smoothstep(0.08, 0.03, abs(u - 0.1));
          // weathering: old ruts break up and fade
          float age = max(vUv.y, 0.0) / ${LEN.toFixed(1)};
          float n = noise(w * 0.9) * 0.6 + noise(w * 3.1) * 0.4;
          float keep = 1.0 - smoothstep(0.0, 1.0, age + (n - 0.5) * 0.5 * smoothstep(0.0, 0.3, age));
          float dark = trough * (0.25 + 0.07 * lug) * keep;
          gl_FragColor = vec4(vec3(1.0 - dark + berm * 0.07 * keep), 1.0);
        }`,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'ruts';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2; // after the ground (-3), before everything that stands on it
    scene.add(this.mesh);
    this.listRef = null;
    this.podsRef = null;
    this.dx = 1e9; this.dy = 1e9;
    this.ox = 1e9; this.oy = 1e9;
    this.lines = [];
  }

  sync(list) {
    const M = list.machine, pods = M.pods, d = M.dir;
    this.material.uniforms.uOff.value.set(M.offset.x, M.offset.y);
    // the ruts a standing machine has behind it stay where they are, even when a pod is taken away
    const still = list === this.listRef && M.offset.x === this.ox && M.offset.y === this.oy;
    this.ox = M.offset.x; this.oy = M.offset.y;
    if (list === this.listRef && pods === this.podsRef && d.x === this.dx && d.y === this.dy) return;
    this.listRef = list; this.podsRef = pods; this.dx = d.x; this.dy = d.y;
    this.material.uniforms.uDir.value.set(d.x, d.y);
    // pods that follow one another share a rut: one strip per line, from the pod that leads it. A pod that has
    // not driven yet (trail 0: it came with a module that was just attached) has no rut.
    const nx = -d.y, ny = d.x, old = still ? this.lines : [], lines = [];
    for (const p of pods) {
      if (p.trail === 0) continue;
      const across = p.cx * nx + p.cy * ny, along = p.cx * d.x + p.cy * d.y;
      const l = lines.find((q) => Math.abs(q.across - across) < 0.45);
      if (!l) lines.push({ across, lead: along, rear: along, x: p.cx, y: p.cy });
      else { if (along > l.lead) { l.lead = along; l.x = p.cx; l.y = p.cy; l.across = across; } l.rear = Math.min(l.rear, along); }
    }
    for (const o of old) {
      const l = lines.find((q) => Math.abs(q.across - o.across) < 0.45);
      if (l) l.rear = Math.min(l.rear, o.rear); else lines.push(o);
    }
    this.lines = lines;
    // a strip runs from the leading pod of its line to LEN behind the last one; its age counts from the last one
    const P = this.pos.array, U = this.uv.array, y = GROUND_Y + 0.012, n = Math.min(MAX_LINES, lines.length);
    for (let i = 0; i < n; i++) {
      const l = lines[i], k = i * 12, j = i * 8, under = l.lead - l.rear, len = under + LEN;
      const bx = l.x - d.x * len, by = l.y - d.y * len;
      P[k] = l.x - nx * HALF; P[k + 1] = y; P[k + 2] = l.y - ny * HALF;
      P[k + 3] = l.x + nx * HALF; P[k + 4] = y; P[k + 5] = l.y + ny * HALF;
      P[k + 6] = bx + nx * HALF; P[k + 7] = y; P[k + 8] = by + ny * HALF;
      P[k + 9] = bx - nx * HALF; P[k + 10] = y; P[k + 11] = by - ny * HALF;
      U[j] = -HALF; U[j + 1] = -under; U[j + 2] = HALF; U[j + 3] = -under; U[j + 4] = HALF; U[j + 5] = LEN; U[j + 6] = -HALF; U[j + 7] = LEN;
    }
    this.pos.needsUpdate = true;
    this.uv.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n * 6);
    this.mesh.visible = n > 0;
  }
}
