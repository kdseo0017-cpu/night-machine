// Signs projected on the ground (docs/ART_DIRECTION.md, section 4): the placement preview, a turret's range,
// the mortar's arc, the outline of what the pointer is over. They are drawn as LIGHT thrown on the world
// (additive, soft, never above the bloom threshold), not as paint or as screen UI.
//
//   cells  one draw call for every tile of the preview: tiles in range and seen get a white edge along the
//          outline of the seen area that fades to nothing inward; hidden tiles are hatched; the tile the
//          turret would take is green (fits) or red (blocked). The pointer outline is one more cell.
//   ghost  the turret being placed, as a hologram
//   arc    the mortar shell's path: a dotted line whose dots run toward where the shell will land
import * as THREE from 'three';
import { sharedUniforms } from './lit.js';
import { SIGN } from './look.js';
import { WALL_H, GROUND_Y, SHELL_PEAK } from './dims.js';
import { standHeight } from '../core/layout.js';
import { isWall } from '../core/tiles.js';

const CAP = 640;
const KIND = { range: 0, hidden: 1, ok: 2, blocked: 3, hover: 4 };

function cellMaterial() {
  return new THREE.ShaderMaterial({
    name: 'signCells',
    uniforms: { ...sharedUniforms('uTime'), uRange: { value: SIGN.range }, uHidden: { value: SIGN.hidden }, uOk: { value: SIGN.ok }, uBlocked: { value: SIGN.blocked }, uHover: { value: SIGN.hover } },
    vertexShader: /* glsl */ `
      attribute vec4 iA; // tile centre (x, height, z), kind
      attribute vec4 iB; // is there an outline on the north, east, south, west side?
      attribute vec4 iC; // inner corners: NE, SE, SW, NW
      varying vec2 vUv; varying vec2 vW; varying vec4 vE; varying vec4 vC; varying float vK;
      void main() {
        float s = iA.w > 3.5 ? 1.16 : 1.0;
        vec3 wp = vec3(iA.x + position.x * s, iA.y, iA.z + position.z * s);
        vUv = position.xz * s; vW = wp.xz; vE = iB; vC = iC; vK = iA.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uRange; uniform vec3 uHidden; uniform vec3 uOk; uniform vec3 uBlocked; uniform vec3 uHover; uniform float uTime;
      varying vec2 vUv; varying vec2 vW; varying vec4 vE; varying vec4 vC; varying float vK;
      void main() {
        float d = 9.0;
        if (vE.x > 0.5) d = min(d, vUv.y + 0.5);
        if (vE.y > 0.5) d = min(d, 0.5 - vUv.x);
        if (vE.z > 0.5) d = min(d, 0.5 - vUv.y);
        if (vE.w > 0.5) d = min(d, vUv.x + 0.5);
        if (vC.x > 0.5) d = min(d, length(vUv - vec2(0.5, -0.5)));
        if (vC.y > 0.5) d = min(d, length(vUv - vec2(0.5, 0.5)));
        if (vC.z > 0.5) d = min(d, length(vUv - vec2(-0.5, 0.5)));
        if (vC.w > 0.5) d = min(d, length(vUv - vec2(-0.5, -0.5)));
        float line = 1.0 - smoothstep(0.07, 0.15, d);
        vec3 col;
        if (vK < 0.5) col = uRange * (line + 0.6 * exp(-d * 2.1)); // the edge of what the turret sees, fading inward
        else if (vK < 1.5) {
          // in range but hidden: thin hatching
          float h = abs(fract((vW.x + vW.y) * 2.5) - 0.5) * 2.0;
          col = uHidden * (1.0 - smoothstep(0.16, 0.3, h));
        } else if (vK < 3.5) {
          vec2 a = abs(vUv);
          float edge = max(a.x, a.y), rim = smoothstep(0.36, 0.44, edge) * (1.0 - smoothstep(0.47, 0.5, edge));
          float cross = vK > 2.5 ? 1.0 - smoothstep(0.03, 0.08, min(abs(vUv.x - vUv.y), abs(vUv.x + vUv.y)) * 0.707) : 0.0;
          col = (vK > 2.5 ? uBlocked : uOk) * (0.36 + rim + cross * step(edge, 0.4) * 0.8);
        } else {
          // the pointer is over this: a rounded outline that breathes
          vec2 q = abs(vUv) - vec2(0.44);
          float r = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.08;
          col = uHover * ((1.0 - smoothstep(0.0, 0.035, abs(r))) + 0.3 * exp(-abs(r) * 14.0)) * (0.8 + 0.2 * sin(uTime * 4.0));
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
}

function arcMaterial() {
  return new THREE.ShaderMaterial({
    name: 'signArc',
    uniforms: { ...sharedUniforms('uCamFwd', 'uTime'), uFrom: { value: new THREE.Vector4() }, uTo: { value: new THREE.Vector4() }, uColor: { value: SIGN.arc } },
    vertexShader: /* glsl */ `
      attribute vec2 aT; // share of the path, side
      uniform vec4 uFrom; // x, z, screen lift, share flown
      uniform vec4 uTo; // x, z, fade, 0
      uniform vec3 uCamFwd;
      varying vec2 vT;
      vec3 at(float u) {
        float h0 = ${(WALL_H + 0.75).toFixed(2)}, arc = 4.0 * ${SHELL_PEAK.toFixed(1)} * u * (1.0 - u);
        return vec3(mix(uFrom.x, uTo.x, u), h0 + (${GROUND_Y.toFixed(2)} - h0) * u + arc, mix(uFrom.y, uTo.y, u) - arc * uFrom.z);
      }
      void main() {
        vec3 p = at(aT.x), dir = normalize(at(aT.x + 0.01) - at(aT.x - 0.01));
        vec3 side = normalize(cross(dir, uCamFwd));
        vT = aT;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * aT.y * 0.085, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec4 uFrom; uniform vec4 uTo; uniform vec3 uColor; uniform float uTime;
      varying vec2 vT;
      void main() {
        // dots that run toward the landing point; brighter where the shell has just been
        float dash = 1.0 - smoothstep(0.2, 0.34, abs(fract(vT.x * 30.0 - uTime * 2.2) - 0.5));
        float soft = 1.0 - vT.y * vT.y;
        float trail = vT.x < uFrom.w ? 0.45 + 0.9 * exp(-(uFrom.w - vT.x) * 7.0) : 0.3;
        float ends = smoothstep(0.0, 0.03, vT.x) * (1.0 - smoothstep(0.97, 1.0, vT.x));
        gl_FragColor = vec4(uColor * dash * soft * trail * ends * uTo.z, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

function ghostMaterial() {
  return new THREE.ShaderMaterial({
    name: 'signGhost',
    uniforms: { ...sharedUniforms('uCamFwd', 'uTime'), uColor: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vP;
      void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform vec3 uCamFwd; uniform float uTime;
      varying vec3 vN; varying vec3 vP;
      void main() {
        float rim = 1.0 - abs(dot(normalize(vN), uCamFwd));
        float scan = 0.8 + 0.2 * sin(vP.y * 90.0 - uTime * 5.0);
        gl_FragColor = vec4(uColor * (0.55 + 1.3 * rim * rim) * scan, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

export class Signs {
  constructor(scene, ghostGeometry) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['iA', 'iB', 'iC'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); g.setAttribute(k, a); return a; });
    g.instanceCount = 0;
    this.cells = new THREE.Mesh(g, cellMaterial());
    this.cells.name = 'signCells';
    this.cells.frustumCulled = false;
    this.cells.renderOrder = 6;
    this.cells.visible = false;
    scene.add(this.cells);
    this.key = null;

    const N = 72, pos = new Float32Array((N + 1) * 2 * 3), t = [], idx = [];
    for (let i = 0; i <= N; i++) { t.push(i / N, -1, i / N, 1); if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const ag = new THREE.BufferGeometry();
    ag.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    ag.setAttribute('aT', new THREE.Float32BufferAttribute(t, 2));
    ag.setIndex(idx);
    this.arc = new THREE.Mesh(ag, arcMaterial());
    this.arc.name = 'signArc';
    this.arc.frustumCulled = false;
    this.arc.renderOrder = 11;
    this.arc.visible = false;
    scene.add(this.arc);

    this.ghost = new THREE.Mesh(ghostGeometry, ghostMaterial());
    this.ghost.name = 'signGhost';
    this.ghost.frustumCulled = false;
    this.ghost.renderOrder = 12;
    this.ghost.visible = false;
    scene.add(this.ghost);
  }

  /** Fill the cell batch for a preview and/or a pointer target. Runs only when they change, never per frame. */
  fill(list, info) {
    const A = this.attrs[0].array, B = this.attrs[1].array, C = this.attrs[2].array;
    let n = 0;
    const put = (x, y, kind, e, c) => {
      if (n >= CAP) return;
      const i = n * 4, wall = isWall(list.map.rows, x, y);
      A[i] = x + 0.5; A[i + 1] = (wall ? WALL_H : standHeight(list.map, x + 0.5, y + 0.5)) + 0.03; A[i + 2] = y + 0.5; A[i + 3] = kind;
      for (let k = 0; k < 4; k++) { B[i + k] = e ? e[k] : 0; C[i + k] = c ? c[k] : 0; }
      n++;
    };
    const P = list.preview;
    if (P) {
      const seen = new Set(P.visible.map(([x, y]) => `${x},${y}`)), has = (x, y) => seen.has(`${x},${y}`);
      for (const [x, y] of P.visible) {
        const e = [has(x, y - 1) ? 0 : 1, has(x + 1, y) ? 0 : 1, has(x, y + 1) ? 0 : 1, has(x - 1, y) ? 0 : 1];
        // an inner corner: both neighbours are seen, the tile across the corner is not
        const c = [
          !e[0] && !e[1] && !has(x + 1, y - 1) ? 1 : 0, !e[1] && !e[2] && !has(x + 1, y + 1) ? 1 : 0,
          !e[2] && !e[3] && !has(x - 1, y + 1) ? 1 : 0, !e[3] && !e[0] && !has(x - 1, y - 1) ? 1 : 0,
        ];
        put(x, y, KIND.range, e, c);
      }
      for (const [x, y] of P.hidden) put(x, y, KIND.hidden);
      put(P.x, P.y, P.ok ? KIND.ok : KIND.blocked);
    }
    if (list.hover && info.lever) put(Math.floor(info.lever.x), Math.floor(info.lever.z), KIND.hover);
    this.cells.geometry.instanceCount = n;
    this.cells.visible = n > 0;
    for (const a of this.attrs) a.needsUpdate = true;
  }

  sync(list, info, lift) {
    const key = (list.preview ? 1 : 0) + (list.hover ? 2 : 0) + list.map.rev * 4;
    if (key !== this.key || list.preview !== this.preview) { this.key = key; this.preview = list.preview; this.fill(list, info); }
    // the ghost of the turret being placed
    const G = list.ghost;
    this.ghost.visible = !!G;
    if (G) {
      this.ghost.position.set(G.x + 0.5, G.ok ? WALL_H + 0.02 : 0.03, G.y + 0.5);
      this.ghost.rotation.y = -G.aim;
      const c = G.ok ? SIGN.ok : SIGN.blocked;
      this.ghost.material.uniforms.uColor.value.set(c.r, c.g, c.b);
    }
    // the mortar's arc: shown while the shell flies, fading out as its blast takes over
    let shell = null;
    for (const sh of list.shells) if (sh.kind === 'mortar' && sh.age < sh.flight + 0.6) shell = sh;
    this.arc.visible = !!shell;
    if (shell) {
      const U = this.arc.material.uniforms;
      U.uFrom.value.set(shell.x0, shell.y0, lift, Math.min(1, shell.age / shell.flight));
      U.uTo.value.set(shell.x1, shell.y1, shell.age > shell.flight ? Math.max(0, 1 - (shell.age - shell.flight) / 0.6) : Math.min(1, shell.age / 0.12), 0);
    }
  }
}
